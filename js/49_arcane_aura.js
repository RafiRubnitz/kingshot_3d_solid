// =========================================================================
// Arcane aura (graphics): the magic tower's floating crystal used to be a plain green gem with no light
// around it. Now it hangs in a soft swirling halo that always faces the camera, a ring of glowing runes
// turns slowly on the tower top under it, and a thin energy beam rises from the tower into the crystal.
// Brighter and bigger with each level. All three are shader planes sharing one time uniform (advanced in
// GameEngine.update), so a full map costs three draw calls per magic tower and no per-frame CPU.
// Visual only, no gameplay randomness. `?aura=0` = old look.
// =========================================================================
(function () {
  if (/[?&]aura=0/.test(location.search)) return;
  if (typeof TowerRegistry === 'undefined' || typeof THREE === 'undefined' || typeof GameEngine === 'undefined') return;
  const def = TowerRegistry.get('magic'); if (!def) return;
  const uTime = { value: 0 };
  const P = GameEngine.prototype; const origUpdate = P.update;
  P.update = function (dt) { uTime.value += dt || 0; return origUpdate.apply(this, arguments); };

  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
  const mk = (frag, extra) => new THREE.ShaderMaterial({
    uniforms: Object.assign({ uTime, uLvl: { value: 1 } }, extra || {}),
    vertexShader: VS, fragmentShader: frag,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  // halo: radial glow + slow swirling rays + pulse
  const HALO = [
    'uniform float uTime, uLvl; varying vec2 vUv;',
    'void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); if (r > 1.0) discard;',
    '  float a = atan(p.y,p.x);',
    '  float glow = pow(max(0.0, 1.0 - r), 2.2);',
    '  float rays = pow(0.5 + 0.5*sin(a*7.0 + uTime*1.3 + r*6.0), 3.0) * pow(max(0.0, 1.0 - r), 1.4);',
    '  float pulse = 0.8 + 0.2*sin(uTime*3.1);',
    '  vec3 col = mix(vec3(0.2,0.9,0.05), vec3(0.8,1.0,0.5), glow*glow);',
    '  float k = (glow*1.5 + rays*0.8) * pulse * (0.75 + 0.2*uLvl);',
    '  gl_FragColor = vec4(col * k, 1.0); }'
  ].join('\n');
  // rune ring: two circles with ticks and blocky rune marks, rotating in the shader
  const RING = [
    'uniform float uTime, uLvl; varying vec2 vUv;',
    'float h(float n){ return fract(sin(n)*43758.5453); }',
    'void main(){ vec2 p = vUv*2.0-1.0; float r = length(p); if (r > 1.0 || r < 0.45) discard;',
    '  float a = atan(p.y,p.x) + uTime*0.5; float u = (a + 3.14159) / 6.28318;',
    '  float lines = smoothstep(0.03,0.0,abs(r-0.95)) + smoothstep(0.025,0.0,abs(r-0.55));',
    '  float cell = floor(u*24.0); float fu = fract(u*24.0);',
    '  float band = step(0.64, r) * step(r, 0.86);',
    '  float rv = (r - 0.64) / 0.22;',
    '  float g1 = step(0.25, fu) * step(fu, 0.75) * step(0.15, rv) * step(rv, 0.85) * step(0.35, h(cell+1.0));',
    '  float g2 = step(abs(fu-0.5), 0.09) * band;',
    '  float g3 = step(abs(rv-0.5), 0.1) * step(0.2, fu) * step(fu, 0.8) * step(0.5, h(cell*3.7));',
    '  float rune = max(g1 * step(h(cell*1.9), 0.55), max(g2, g3)) * band;',
    '  rune *= 0.6 + 0.4*sin(uTime*2.0 + cell);',
    '  float k = (lines*0.8 + rune*0.9) * (0.45 + 0.18*uLvl);',
    '  gl_FragColor = vec4(vec3(0.45,1.0,0.25) * k, 1.0); }'
  ].join('\n');
  // beam: soft vertical column with energy rising through it
  const BEAM = [
    'uniform float uTime, uLvl; varying vec2 vUv;',
    'void main(){ float x = abs(vUv.x - 0.5) * 2.0;',
    '  float core = pow(max(0.0, 1.0 - x), 3.0);',
    '  float flow = 0.55 + 0.45*sin(vUv.y*18.0 - uTime*7.0);',
    '  float fade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.7, vUv.y);',
    '  float k = core * flow * fade * (0.8 + 0.25*uLvl);',
    '  gl_FragColor = vec4(vec3(0.55,1.0,0.35) * k, 1.0); }'
  ].join('\n');
  const mats = {};
  function matsFor(level) {
    if (mats[level]) return mats[level];
    const m = { halo: mk(HALO), ring: mk(RING), beam: mk(BEAM) };
    for (const k in m) m[k].uniforms.uLvl = { value: level };
    return (mats[level] = m);
  }
  const plane = new THREE.PlaneGeometry(1, 1);
  const camQ = new THREE.Quaternion(), parQ = new THREE.Quaternion();
  function faceCamera(mesh) {
    mesh.onBeforeRender = function (r, s, cam) {
      cam.getWorldQuaternion(camQ);
      if (this.parent) { this.parent.getWorldQuaternion(parQ); parQ.invert(); this.quaternion.copy(parQ).multiply(camQ); }
      else this.quaternion.copy(camQ);
    };
  }

  // beam yaw: shared scratch objects instead of 2 Vector3 + 1 Euler per beam per render (?auracache=0 = old)
  const AURA_NOCACHE = new URLSearchParams(location.search).get('auracache') === '0';
  const bWp = new THREE.Vector3(), bCp = new THREE.Vector3(), bE = new THREE.Euler();
  function beamFace(r, s, cam) {
    this.getWorldPosition(bWp);
    cam.getWorldPosition(bCp);
    this.parent.getWorldQuaternion(parQ);
    const yaw = Math.atan2(bCp.x - bWp.x, bCp.z - bWp.z);
    bE.setFromQuaternion(parQ, 'YXZ');
    this.rotation.set(0, yaw - bE.y, 0);
  }

  const orig = def.buildModel;
  def.buildModel = function (level, lib) {
    const g = orig.call(this, level, lib);
    try {
      const ud = g && g.userData;
      if (!ud || !ud.orb || ud.orbBaseY == null || !ud.orb.isGroup) return g; // only the KayKit + crystal model
      const lv = Math.max(1, Math.min(3, level || 1)); const m = matsFor(lv);
      const halo = new THREE.Mesh(plane, m.halo);
      const hs = 4.2 + lv * 0.6; halo.scale.set(hs, hs, 1); halo.renderOrder = 5; faceCamera(halo);
      ud.orb.add(halo);                                   // bobs with the crystal
      const topY = ud.orbBaseY - 1.1 - lv * 0.12;
      const ring = new THREE.Mesh(plane, m.ring);
      const rs = 2.6 + lv * 0.35; ring.scale.set(rs, rs, 1);
      ring.rotation.x = -Math.PI / 2; ring.position.y = topY + 0.12; ring.renderOrder = 4;
      const beamH = ud.orbBaseY - topY;
      const beam = new THREE.Mesh(plane, m.beam);
      beam.scale.set(0.9 + lv * 0.12, beamH, 1); beam.position.y = topY + beamH / 2; beam.renderOrder = 4;
      // keep the beam upright: only turn around y toward the camera
      beam.onBeforeRender = AURA_NOCACHE ? function (r, s, cam) {
        const wp = this.getWorldPosition(new THREE.Vector3());
        const cp = cam.getWorldPosition(new THREE.Vector3());
        this.parent.getWorldQuaternion(parQ);
        const yaw = Math.atan2(cp.x - wp.x, cp.z - wp.z);
        const e = new THREE.Euler().setFromQuaternion(parQ, 'YXZ');
        this.rotation.set(0, yaw - e.y, 0);
      } : beamFace;
      for (const o of [halo, ring, beam]) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; }
      g.add(ring, beam);
    } catch (e) { /* keep the tower as it was */ }
    return g;
  };
})();
