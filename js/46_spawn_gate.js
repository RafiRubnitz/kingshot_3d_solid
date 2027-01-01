// =========================================================================
// 46. SPAWN GATE — the enemy gate at the start of the road was three red
// boxes and two orange cones. Now it is a dark siege gate: tapered basalt
// pillars with iron spikes and burning braziers, a stone arch with a horned
// skull keystone, a swirling portal inside the arch (violet on most maps,
// red-orange on the volcano, icy on snow), a glowing rune circle on the
// ground, sharpened stakes on both sides and torn war banners. Every enemy
// that enters at the gate comes out of the portal with a flash and a ring.
// Visual only: no colliders, no game numbers, own random stream (never
// Math.random, so seeded balance tools play the same games). ?gate=0 = old.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || /[?&]gate=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const origUpdate = P.update;
  const origSpawn = P.spawnEnemy;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const PALETTES = {
    dark:  { a: '#2a0b4a', b: '#a855f7', c: '#f0abfc', fire: '#c084fc' },
    fire:  { a: '#3b0a02', b: '#f97316', c: '#fde68a', fire: '#fb923c' },
    snow:  { a: '#0b2440', b: '#38bdf8', c: '#e0f2fe', fire: '#7dd3fc' },
    std:   { a: '#22073a', b: '#9333ea', c: '#f5d0fe', fire: '#fb923c' }
  };
  function palette() {
    const th = (typeof WorldLayout !== 'undefined' && WorldLayout.theme) || {};
    const id = (typeof WorldLayout !== 'undefined' && WorldLayout.activeMapId) || '';
    const kind = WorldMap.themeKind ? WorldMap.themeKind(th) : 'green';
    if (/volcan|lava/i.test(id + ' ' + (th.name || ''))) return PALETTES.fire;
    if (kind === 'snow') return PALETTES.snow;
    if (kind === 'dark') return PALETTES.dark;
    return PALETTES.std;
  }

  const shared = { t: { value: 0 } };

  function portalMat(pal) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: shared.t, cA: { value: new THREE.Color(pal.a) }, cB: { value: new THREE.Color(pal.b) }, cC: { value: new THREE.Color(pal.c) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform vec3 cA, cB, cC; varying vec2 vUv;',
        'float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }',
        'float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
        '  return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }',
        'void main(){',
        '  vec2 p = vUv*2.0-1.0; float r = length(p); if (r > 1.0) discard;',
        '  float a = atan(p.y, p.x);',
        '  float sw = a*3.0 + 5.0/(r+0.25) - uTime*2.2;',
        '  float v = n(vec2(sw*1.3, r*4.0 - uTime*0.7)) * 0.65 + n(vec2(sw*3.1, r*9.0)) * 0.35;',
        '  float arms = 0.5 + 0.5*sin(sw*2.0 + v*3.0);',
        '  vec3 col = mix(cA, cB, smoothstep(0.25, 0.9, arms*v + 0.2));',
        '  col = mix(col, cC, smoothstep(0.82, 1.0, arms*v) * 0.8);',
        '  float core = smoothstep(0.35, 0.0, r);',
        '  col = mix(col, cA*0.25, core*0.85);',
        '  float rim = smoothstep(0.78, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));',
        '  col += cC * rim * (0.9 + 0.3*sin(uTime*6.0 + a*5.0));',
        '  float alpha = (1.0 - smoothstep(0.96, 1.0, r)) * (0.82 + 0.18*arms);',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n'),
      transparent: true, side: THREE.DoubleSide, depthWrite: false
    });
  }

  function runeMat(pal) {
    return new THREE.ShaderMaterial({
      uniforms: { uTime: shared.t, cB: { value: new THREE.Color(pal.b) }, cC: { value: new THREE.Color(pal.c) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: [
        'uniform float uTime; uniform vec3 cB, cC; varying vec2 vUv;',
        'void main(){',
        '  vec2 p = vUv*2.0-1.0; float r = length(p); float a = atan(p.y,p.x) + uTime*0.25;',
        '  float ring1 = smoothstep(0.05,0.0,abs(r-0.92)) + smoothstep(0.035,0.0,abs(r-0.72));',
        '  float seg = step(0.5, fract(a*24.0/6.2832)) * smoothstep(0.08,0.0,abs(r-0.82));',
        '  float spokes = smoothstep(0.06,0.0,abs(fract(a*6.0/6.2832 - 0.5)-0.5)*r*6.0) * step(0.2,r) * step(r,0.72);',
        '  float g = ring1 + seg*0.9 + spokes*0.5;',
        '  float pulse = 0.65 + 0.35*sin(uTime*2.4);',
        '  float scorch = smoothstep(1.0, 0.3, r) * 0.55;',
        '  vec3 col = mix(vec3(0.03,0.02,0.03), mix(cB, cC, 0.35) * 1.6, clamp(g*pulse,0.0,1.0));',
        '  float alpha = max(scorch, clamp(g*pulse,0.0,1.0)) * (1.0 - smoothstep(0.95,1.0,r));',
        '  gl_FragColor = vec4(col, alpha);',
        '}'
      ].join('\n'),
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
  }

  // Perf (Dec 24): the gate's ~65 static parts (pillars, arch, skull, stakes, skull piles) never
  // move, so after building they are baked into one mesh per material + shadow flag, in the
  // gate's own frame. Same triangles, same materials, same shadows: ~57 fewer draw calls in the
  // main pass and ~50 fewer in the shadow pass. Flames, portal, runes and banners stay separate
  // (they animate). ?gatemerge=0 keeps the separate parts.
  const MERGE = !/[?&]gatemerge=0/.test(location.search);
  function mergeStatics(g, list, force) {
    if (!MERGE && !force) return;
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert();
    const buckets = new Map();
    list.forEach(o => {
      const k = o.material.uuid + (o.castShadow ? '|c' : '|n');
      let b = buckets.get(k); if (!b) { b = { mat: o.material, cast: o.castShadow, parts: [] }; buckets.set(k, b); }
      b.parts.push(o);
    });
    const m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    buckets.forEach(b => {
      let nv = 0, ni = 0;
      b.parts.forEach(o => { const ge = o.geometry; nv += ge.attributes.position.count; ni += ge.index ? ge.index.count : ge.attributes.position.count; });
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
      let vo = 0, io = 0;
      b.parts.forEach(o => {
        m4.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m4);
        const ge = o.geometry, P = ge.attributes.position, N = ge.attributes.normal, U = ge.attributes.uv;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(m4); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
          if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z; }
          if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
        }
        if (ge.index) for (let i = 0; i < ge.index.count; i++) idx[io++] = ge.index.getX(i) + vo;
        else for (let i = 0; i < P.count; i++) idx[io++] = i + vo;
        vo += P.count;
        if (o.parent) o.parent.remove(o);
        ge.dispose();
      });
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(new THREE.BufferAttribute(idx, 1));
      geo.computeBoundingSphere();
      const mm = new THREE.Mesh(geo, b.mat); mm.castShadow = b.cast; mm.receiveShadow = true; mm.name = 'gateStatic';
      g.add(mm);
    });
  }

  function buildGate(world, old) {
    const pal = palette();
    seed = 7;
    const g = new THREE.Group();
    g.position.copy(old.position); g.rotation.copy(old.rotation);
    const stone = new THREE.MeshStandardMaterial({ color: '#3a3440', roughness: 0.92, flatShading: true });
    const stoneD = new THREE.MeshStandardMaterial({ color: '#25212b', roughness: 0.95, flatShading: true });
    const iron = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.7, roughness: 0.38, flatShading: true });
    const bone = new THREE.MeshStandardMaterial({ color: '#e8dcc0', roughness: 0.7, flatShading: true });
    const wood = new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.9, flatShading: true });
    const cloth = new THREE.MeshStandardMaterial({ color: pal === PALETTES.snow ? '#1e3a5f' : '#7a1020', roughness: 0.85, side: THREE.DoubleSide });
    const glowM = new THREE.MeshBasicMaterial({ color: pal.fire });
    const glowEye = new THREE.MeshBasicMaterial({ color: pal.c });
    const fireMat = new THREE.MeshBasicMaterial({ color: pal.fire, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    const fireCore = new THREE.MeshBasicMaterial({ color: '#fff3c4', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const statics = [];
    const mesh = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); statics.push(o); return o; };
    const flames = [];

    // Pillars: tapered basalt drums, iron bands, spikes, brazier
    [-5.2, 5.2].forEach(ox => {
      mesh(new THREE.CylinderGeometry(1.35, 1.7, 1.0, 6), stoneD, ox, 0.5, 0);
      let y = 1.0;
      [[1.2, 1.35, 1.6], [1.05, 1.2, 1.5], [0.95, 1.05, 1.4], [0.9, 0.95, 1.1]].forEach((d, i) => {
        const c = mesh(new THREE.CylinderGeometry(d[0], d[1], d[2], 6), i % 2 ? stoneD : stone, ox, y + d[2] / 2, 0);
        c.rotation.y = rnd() * 0.5; y += d[2];
        if (i === 1) mesh(new THREE.CylinderGeometry(d[0] + 0.08, d[0] + 0.08, 0.22, 6), iron, ox, y - 0.15, 0);
      });
      for (let k = 0; k < 5; k++) {
        const a = k / 5 * Math.PI * 2 + 0.3;
        const sp = mesh(new THREE.ConeGeometry(0.13, 0.9, 4), iron, ox + Math.cos(a) * 0.75, y + 0.35, Math.sin(a) * 0.75);
        sp.rotation.z = -Math.cos(a) * 0.45; sp.rotation.x = Math.sin(a) * 0.45;
      }
      const bowl = mesh(new THREE.CylinderGeometry(0.85, 0.45, 0.55, 8), iron, ox, y + 0.3, 0);
      bowl.castShadow = false;
      mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.08, 8), glowM, ox, y + 0.56, 0);
      for (let k = 0; k < 3; k++) {
        const f = new THREE.Mesh(new THREE.ConeGeometry(0.55 - k * 0.12, 1.5 - k * 0.25, 6), k === 2 ? fireCore : fireMat);
        f.position.set(ox + (k - 1) * 0.12, y + 1.25, (k - 1) * 0.1); g.add(f);
        flames.push({ m: f, base: f.position.y, ph: rnd() * 6, k });
      }
      // side buttress
      const bt = mesh(new THREE.BoxGeometry(0.9, 2.6, 1.8), stoneD, ox + Math.sign(ox) * 1.25, 1.1, 0);
      bt.rotation.z = Math.sign(ox) * -0.22;
    });

    // Arch: stone voussoirs along a half circle from pillar to pillar
    const R = 5.2, cy = 5.7, n = 11;
    for (let i = 0; i < n; i++) {
      const a = Math.PI * (i + 0.5) / n;
      const b = mesh(new THREE.BoxGeometry(1.0, 1.45, 1.45), i % 2 ? stone : stoneD, Math.cos(a) * R, cy + Math.sin(a) * R * 0.55, 0);
      b.rotation.z = a - Math.PI / 2 + (rnd() - 0.5) * 0.08;
    }
    // Horned skull keystone
    const skullY = cy + R * 0.55 + 0.2;
    mesh(new THREE.BoxGeometry(1.6, 1.8, 1.7), stone, 0, skullY - 0.1, 0);
    const sk = mesh(new THREE.SphereGeometry(0.85, 8, 6), bone, 0, skullY + 0.25, 0.75); sk.scale.set(1, 0.95, 0.85);
    mesh(new THREE.BoxGeometry(0.95, 0.45, 0.6), bone, 0, skullY - 0.45, 0.95);
    [-0.32, 0.32].forEach(ex => mesh(new THREE.SphereGeometry(0.17, 6, 4), glowEye, ex, skullY + 0.3, 1.42).castShadow = false);
    [-1, 1].forEach(s => {
      const h1 = mesh(new THREE.ConeGeometry(0.28, 1.6, 6), bone, s * 1.05, skullY + 0.85, 0.55);
      h1.rotation.z = -s * 0.95;
      const h2 = mesh(new THREE.ConeGeometry(0.16, 0.9, 6), bone, s * 1.65, skullY + 1.55, 0.55);
      h2.rotation.z = -s * 0.15;
    });

    // Portal inside the arch (ellipse that fills the opening)
    const portal = new THREE.Mesh(new THREE.CircleGeometry(1, 48), portalMat(pal));
    portal.scale.set(4.35, 4.6, 1); portal.position.set(0, 4.45, 0); portal.renderOrder = 3;
    g.add(portal);
    const portalBack = portal.clone(); portalBack.position.z = -0.35; portalBack.scale.set(4.0, 4.2, 1); g.add(portalBack);

    // Rune circle on the ground in front of the gate
    const runes = new THREE.Mesh(new THREE.CircleGeometry(1, 48), runeMat(pal));
    runes.rotation.x = -Math.PI / 2; runes.scale.setScalar(6.2); runes.position.set(0, 0.12, 2.6); runes.renderOrder = 2;
    g.add(runes);

    // Sharpened stake wings on both sides, leaning outward
    [-1, 1].forEach(s => {
      for (let k = 0; k < 7; k++) {
        const len = 2.4 + rnd() * 1.4;
        const st = mesh(new THREE.CylinderGeometry(0.16, 0.2, len, 5), wood, s * (7.2 + k * 0.95), len * 0.42, 1.2 + k * 0.55 + (rnd() - 0.5) * 0.4);
        st.rotation.x = 0.55; st.rotation.z = -s * 0.15;
        const tip = mesh(new THREE.ConeGeometry(0.17, 0.55, 5), wood, 0, 0, 0);
        g.remove(tip); tip.position.y = len / 2 + 0.25; st.add(tip);
      }
      const rail = mesh(new THREE.CylinderGeometry(0.11, 0.11, 7, 5), wood, s * 10.0, 0.9, 2.8);
      rail.rotation.z = Math.PI / 2; rail.rotation.y = -s * 0.5;
    });

    // Torn war banners hanging from the arch
    const banners = [];
    [-2.6, 2.6].forEach(bx => {
      const geo = new THREE.PlaneGeometry(1.15, 2.6, 1, 4);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) { // ragged bottom edge
        if (pos.getY(i) < -1.2) pos.setY(i, pos.getY(i) + (pos.getX(i) > 0 ? 0.45 : 0));
      }
      geo.translate(0, -1.3, 0);
      const pivot = new THREE.Group(); pivot.position.set(bx, cy + Math.sqrt(Math.max(0, 1 - (bx / R) ** 2)) * R * 0.55 - 0.55, 0.78);
      const b = new THREE.Mesh(geo, cloth); b.castShadow = true; pivot.add(b);
      const emblem = new THREE.Mesh(new THREE.CircleGeometry(0.28, 6), glowEye); emblem.position.set(0, -0.9, 0.02); pivot.add(emblem);
      g.add(pivot); banners.push({ p: pivot, ph: rnd() * 6 });
    });

    // Skull piles at the pillar feet
    [-1, 1].forEach(s => {
      for (let k = 0; k < 4; k++) {
        const sk2 = mesh(new THREE.SphereGeometry(0.24, 6, 4), bone, s * (3.6 + rnd() * 0.8), 0.22 + (k === 3 ? 0.3 : 0), 1.1 + rnd() * 0.8);
        sk2.scale.set(1, 0.9, 1.1);
      }
    });

    mergeStatics(g, statics);
    g.traverse(o => { if (o.isMesh) o.raycast = function () {}; });
    old.visible = false;
    world.group.add(g);
    return { g, statics: MERGE ? null : statics, portal, portalBack, runes, flames, banners, pal, x: old.position.x, y: old.position.y, z: old.position.z, yaw: old.rotation.y, burst: 0 };
  }

  // Banner physics: each torn banner is a rigid cloth plate hinged on its top edge
  // (a physical pendulum, I = mL²/3, centre of mass at L/2). Torque from real
  // gravity (GameConfig.GRAVITY = 9.81 m/s² in world units) pulls it back to
  // vertical; flat-plate drag ½ρC_d·A·|u|u of the wind relative to the moving
  // cloth pushes it. Edge-on wind barely catches it (drag ~10%). The wind is the
  // map's weather wind + its gusts, turned into the gate's own frame, plus a light
  // breeze; each enemy that comes out of the portal sends an air pulse outward.
  // Fixed 120 Hz substeps, semi-implicit Euler, so frame rate never changes it.
  // Visual only. ?gatephys=0 = the old sine sway.
  const PHYS = !/[?&]gatephys=0/.test(location.search);
  const BL = 2.6;            // banner length (world units, hinge to hem)
  const BETA = 0.6;          // ½ρC_d·A/m per unit wind² (1/u): ~25° lean in a 10 u/s wind
  const DAMP = 1.2;          // cloth + hinge friction (1/s)
  const HSTEP = 1 / 120;
  function worldWind(eng, t) {
    const w = eng._weather, k = w && w.k;
    let wx = 1.4 + 0.9 * Math.sin(t * 0.41) * Math.sin(t * 0.23 + 1.3);   // ambient breeze
    if (k) {
      const wt = w.t || t;
      const gust = k.gust ? k.gust * Math.max(0, Math.sin(wt * 0.33) * Math.sin(wt * 0.33 + 0.7)) : 0;
      wx += (k.wind || 0) + gust + Math.sin(wt * 0.7) * (k.sway || 0);
    }
    return wx;   // the weather blows along world +x
  }
  function bannerPhys(eng, s, dt, t) {
    const g = (GameConfig && GameConfig.GRAVITY) || 115;
    const wx = worldWind(eng, t);
    // gate frame: its forward (+z local) in world is (sin yaw, cos yaw)
    const un0 = wx * Math.sin(s.yaw), ue0 = wx * Math.cos(s.yaw);
    const n = Math.min(12, Math.ceil(dt / HSTEP));
    const h = dt / Math.max(1, n);
    s.banners.forEach(b => {
      if (b.th === undefined) { b.th = 0; b.om = 0; b.ps = 0; b.os = 0; }
      for (let i = 0; i < n; i++) {
        const tt = t - dt + (i + 1) * h;
        const eddy = 0.8 * Math.sin(tt * 2.3 + b.ph) + 0.5 * Math.sin(tt * 3.7 + b.ph * 1.7);
        const un = un0 + eddy + s.burst * 16;            // portal air pulse blows out of the arch (+z)
        // swing out of the arch plane (positive = hem toward +z)
        const rel = un * Math.cos(b.th) - b.om * BL / 2;
        const a = (1.5 / BL) * (-g * Math.sin(b.th) + BETA * Math.abs(rel) * rel) - DAMP * b.om;
        b.om += a * h; b.th += b.om * h;
        // sideways in the arch plane: wind meets the cloth edge-on
        const rs = (ue0 + eddy * 0.5) - b.os * BL / 2;
        const as = (1.5 / BL) * (-g * Math.sin(b.ps) + 0.1 * BETA * Math.abs(rs) * rs) - DAMP * b.os;
        b.os += as * h; b.ps += b.os * h;
      }
      b.th = Math.max(-1.2, Math.min(1.2, b.th));
      b.p.rotation.x = -b.th;      // rotation.x > 0 swings the hem toward -z
      b.p.rotation.z = b.ps;
    });
  }

  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    const w = this.worldMap;
    if (w && w.spawnGate && (!this.sgGate || this.sgGate.src !== w.spawnGate)) {
      if (this.sgGate && this.sgGate.g.parent) this.sgGate.g.parent.remove(this.sgGate.g);
      this.sgGate = buildGate(w, w.spawnGate); this.sgGate.src = w.spawnGate;
      this.sgMore = (w.moreGates || []).map(g => buildGate(w, g));             // kingdoms: one more gate per side
    }
    const s = this.sgGate;
    if (s) {
      shared.t.value += dt || 0;
      const t = shared.t.value;
      s.flames.forEach(f => {
        const k = 1 + 0.18 * Math.sin(t * 13 + f.ph) + 0.1 * Math.sin(t * 7.3 + f.ph * 2);
        f.m.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k));
        f.m.position.y = f.base + (k - 1) * 0.6;
      });
      if (this.sgMore) for (const m of this.sgMore) { m.flames.forEach(f => { const k = 1 + 0.18 * Math.sin(t * 13 + f.ph); f.m.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); }); m.burst = Math.max(0, m.burst - (dt || 0) * 2.5); const k = 1 + m.burst * 0.12; m.portal.scale.set(4.35 * k, 4.6 * k, 1); }
      if (PHYS) bannerPhys(this, s, dt || 0, t);
      else s.banners.forEach(b => { b.p.rotation.x = 0.12 + Math.sin(t * 1.6 + b.ph) * 0.1; b.p.rotation.z = Math.sin(t * 1.1 + b.ph) * 0.05; });
      s.burst = Math.max(0, s.burst - (dt || 0) * 2.5);
      const pk = 1 + s.burst * 0.12 + Math.sin(t * 2) * 0.015;
      s.portal.scale.set(4.35 * pk, 4.6 * pk, 1);
    }
    return r;
  };

  P.__gateMerge = function () { const s = this.sgGate; if (s && s.statics) { mergeStatics(s.g, s.statics, true); s.statics = null; } };   // test hook

  P.spawnEnemy = function (type, dist) {
    const e = origSpawn.apply(this, arguments);
    const s = this.sgGate;
    if (s && e && !(dist > 1) && this.fx && this.state !== 'title') {
      s.burst = 1;
      const fx = s.x + Math.sin(s.yaw) * 1.5, fz = s.z + Math.cos(s.yaw) * 1.5;
      this.fx.ball(fx, s.y + 3.2, fz, 2.4, s.pal.b, 0.3);
      this.fx.ring(fx, s.y + 0.3, fz, 3.2, s.pal.c, 0.5);
    }
    return e;
  };
})();
