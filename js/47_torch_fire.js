// =========================================================================
// 47. Torch fire (graphics, visual only): the courtyard torches had two tiny solid cones on
//     top, which from the game camera read as black stakes with a yellow tip. Now every torch
//     burns: a camera-facing flame drawn in a shader (licking teardrop with a white-hot core,
//     orange body and red tongues, flicker per torch), a warm pool of light on the ground under
//     it, and sparks rising and drifting off. Everything is a few draw calls for all torches
//     (one geometry each for flames, glow and sparks), animated on the GPU from one time value.
//     No lights, no shadows, no raycast, no gameplay. ?torch=0 = old cones.
//     Sparks fly on real plume physics (buoyant updraft that fades, drag to terminal fall, breeze
//     drift, radiative cooling); ?firephys=0 = the old linear rise.
// =========================================================================
(function () {
  if (typeof WorldMap === 'undefined' || typeof THREE === 'undefined') return;
  if (new URLSearchParams(location.search).get('torch') === '0') return;
  const TF = { uTime: { value: 0 }, uWind: { value: new THREE.Vector2(0.45, 0.2) } };
  const PHYS = new URLSearchParams(location.search).get('firephys') !== '0';
  window.TORCH_FIRE = TF;

  const origUpd = WorldMap.prototype.updateCourtyard;
  WorldMap.prototype.updateCourtyard = function (time) {
    TF.uTime.value = time;
    const air = window.KingshotWeather && KingshotWeather.air;           // shared moving air, if the weather exposes it
    if (air && isFinite(air.x) && isFinite(air.z)) TF.uWind.value.set(air.x * 0.5, air.z * 0.5);
    const tf = this.torchFlames;
    if (tf && this._torchFireFor !== tf) {
      this._torchFireFor = tf;
      try { build.call(this, tf); } catch (e) { console.warn('torch fire', e); }
    }
    return origUpd.call(this, time);
  };

  // N camera-facing quads: per vertex the quad centre, its corner, and a per-quad seed
  function quads(list) {   // list: [{x,y,z,seed}]
    const n = list.length, pos = new Float32Array(n * 12), cor = new Float32Array(n * 8), sd = new Float32Array(n * 4), idx = [];
    const C = [-1, 0, 1, 0, 1, 1, -1, 1];
    list.forEach((q, i) => {
      for (let k = 0; k < 4; k++) {
        pos.set([q.x, q.y, q.z], i * 12 + k * 3);
        cor[i * 8 + k * 2] = C[k * 2]; cor[i * 8 + k * 2 + 1] = C[k * 2 + 1];
        sd[i * 4 + k] = q.seed;
      }
      const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('corner', new THREE.BufferAttribute(cor, 2));
    g.setAttribute('seed', new THREE.BufferAttribute(sd, 1));
    g.setIndex(idx);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);   // positions move in the shader
    return g;
  }
  const add = (mat) => { mat.transparent = true; mat.depthWrite = false; mat.blending = THREE.AdditiveBlending; return mat; };
  const mesh = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 5; m.raycast = () => {}; m.castShadow = m.receiveShadow = false; return m; };

  const NOISE = `
    float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
      return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }`;

  function build(tf) {
    const yard = this.courtyard; if (!yard) return;
    const S = tf.TS, low = (window.sceneManager && sceneManager.quality === 'low') || localStorage.getItem('ks_quality') === 'low';
    const kind = WorldMap.themeKind ? WorldMap.themeKind(WorldLayout.theme) : 'green';
    const dark = kind === 'dark', snow = kind === 'snow';
    tf.flames.visible = false; tf.core.visible = false;           // the old solid cones
    const baseY = tf.Y + 2.08 * S;                                  // rim of the iron basket

    // --- flames: two layered quads per torch (wide outer body + slimmer hot core)
    const fl = [];
    tf.ts.forEach((t, i) => { fl.push({ x: t.x, y: baseY, z: t.z, seed: i * 1.37 + 0.11 }); fl.push({ x: t.x, y: baseY, z: t.z, seed: -(i * 1.37 + 0.11) - 0.5 }); });
    const flameMat = add(new THREE.ShaderMaterial({
      uniforms: { uTime: TF.uTime, uSize: { value: S } },
      vertexShader: `
        attribute vec2 corner; attribute float seed; uniform float uTime, uSize;
        varying vec2 vUv; varying float vSeed, vCore;
        void main(){
          float core = seed < 0.0 ? 1.0 : 0.0; float s = abs(seed);
          float fl = 1.0 + sin(uTime*11.0 + s*7.0)*0.10 + sin(uTime*23.0 + s*3.0)*0.06;
          vec2 sz = core > 0.5 ? vec2(0.20, 0.62) : vec2(0.34, 1.05);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.x += corner.x * sz.x * uSize;
          mv.y += (corner.y * sz.y * fl - 0.08) * uSize;
          mv.z += 0.02;
          vUv = corner; vSeed = s; vCore = core;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: NOISE + `
        uniform float uTime; varying vec2 vUv; varying float vSeed, vCore;
        void main(){
          float y = vUv.y;
          float n = vn(vec2(vUv.x*3.0 + vSeed*5.0, y*4.0 - uTime*6.0 - vSeed));
          float n2 = vn(vec2(vUv.x*6.0 - vSeed, y*7.0 - uTime*9.5));
          float x = vUv.x + (n - 0.5) * 0.45 * y + sin(uTime*7.0 + vSeed*4.0 + y*3.0) * 0.12 * y;
          float w = pow(max(1.0 - y, 0.0), 0.75) * smoothstep(-0.05, 0.22, y) * (0.85 + n2*0.3);
          float a = smoothstep(w, w*0.35, abs(x)) * smoothstep(1.0, 0.55, y + n*0.25);
          if (a < 0.01) discard;
          vec3 col = vCore > 0.5
            ? mix(vec3(1.0, 0.97, 0.80), vec3(1.0, 0.78, 0.35), y)
            : mix(mix(vec3(1.0, 0.72, 0.25), vec3(1.0, 0.36, 0.06), y*1.3), vec3(0.75, 0.12, 0.03), smoothstep(0.55, 1.0, y + n*0.3));
          gl_FragColor = vec4(col * (vCore > 0.5 ? 1.25 : 1.0), a * (vCore > 0.5 ? 0.95 : 0.85));
        }`
    }));
    const flames = mesh(quads(fl), flameMat);

    // --- warm pool of light on the ground (flat quads, so the vertex shader keeps world XZ)
    const glowMat = add(new THREE.ShaderMaterial({
      uniforms: { uTime: TF.uTime, uR: { value: 3.0 * S }, uA: { value: dark ? 0.55 : snow ? 0.38 : 0.3 } },
      vertexShader: `
        attribute vec2 corner; attribute float seed; uniform float uTime, uR;
        varying vec2 vUv; varying float vF;
        void main(){
          vec3 p = position + vec3(corner.x, 0.0, corner.y*2.0 - 1.0) * uR;
          vUv = vec2(corner.x, corner.y*2.0 - 1.0);
          vF = 0.82 + sin(uTime*9.0 + seed*7.0)*0.1 + sin(uTime*21.0 + seed*3.0)*0.08;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        uniform float uA; varying vec2 vUv; varying float vF;
        void main(){
          float d = length(vUv); if (d > 1.0) discard;
          float a = pow(1.0 - d, 2.2) * uA * vF;
          gl_FragColor = vec4(vec3(1.0, 0.62, 0.26) * a, a);
        }`
    }));
    const glow = mesh(quads(tf.ts.map((t, i) => ({ x: t.x, y: tf.Y + 0.06, z: t.z, seed: i * 1.37 }))), glowMat);
    glow.renderOrder = 2;

    // --- sparks: small embers rising off each flame, drifting with a little wind, fading
    const per = low ? 3 : 7, sp = [];
    tf.ts.forEach((t, i) => { for (let k = 0; k < per; k++) sp.push({ x: t.x, y: baseY + 0.4 * S, z: t.z, seed: i * 13.1 + k * 0.618 }); });
    const sparkMat = add(new THREE.ShaderMaterial({
      uniforms: { uTime: TF.uTime, uSize: { value: S }, uWind: TF.uWind, uG: { value: (window.GameConfig && GameConfig.GRAVITY) || 115 } },
      defines: PHYS ? { PHYS: 1 } : {},
      vertexShader: `
        attribute vec2 corner; attribute float seed; uniform float uTime, uSize, uG; uniform vec2 uWind;
        varying vec2 vUv; varying float vA;
        float hh(float x){ return fract(sin(x*91.7)*4375.85); }
        void main(){
          vec3 p = position;
          float t, s;
#ifdef PHYS
          // Real plume physics (closed form). Air over the basket rises at w(t) = w0*e^(-t/Tp) as the hot
          // gas mixes and cools; an ember is held by drag at its terminal fall speed vt (tau = vt/g), so
          // vy' = (w(t) - vt - vy)/tau, solved exactly: it climbs, tops out where w = vt, then sinks.
          float life = 1.6 + hh(seed)*1.2;
          t = mod(uTime + hh(seed+3.1)*life, life);
          float w0 = (3.6 + hh(seed+1.7)*1.4) * uSize, Tp = 0.8, vt = 0.55 * uSize, tau = vt / uG;
          float B = w0 / (1.0 - tau/Tp), C = w0 + vt - B;
          float rise = -vt*t + B*Tp*(1.0 - exp(-t/Tp)) + C*tau*(1.0 - exp(-t/tau));
          // sideways: the ember relaxes to the breeze (response ~0.35 s with the entrained air) and
          // spreads outward with the plume cone, ~0.12 per unit of rise
          float th = 0.35;
          vec2 drift = uWind * (t - th*(1.0 - exp(-t/th)));
          float ang = hh(seed+5.0)*6.2832, spread = 0.12*max(rise, 0.0) + 0.04*uSize;
          p += vec3(drift.x + cos(ang)*spread, rise, drift.y + sin(ang)*spread);
          float cool = exp(-t/0.9);                                  // radiative cooling: dims and shrinks
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          s = (0.05 + hh(seed+7.3)*0.04) * uSize * (0.45 + 0.55*cool);
          mv.xy += (corner - vec2(0.0, 0.5)) * vec2(s*2.0, s*4.0);
          vA = smoothstep(0.0, 0.08, t) * smoothstep(life, life*0.8, t) * (0.25 + 0.75*cool) * (0.6 + 0.4*sin(uTime*30.0 + seed*9.0));
#else
          float sp = 0.35 + hh(seed)*0.35;
          t = fract(uTime*sp + hh(seed+3.1));
          p.y += t * (2.2 + hh(seed+1.7)*1.6) * uSize;
          p.x += (sin(t*6.0 + seed*5.0)*0.22 + t*0.9) * uSize * (hh(seed+5.0)-0.3);
          p.z += (cos(t*5.0 + seed*3.0)*0.22) * uSize;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          s = (0.05 + hh(seed+7.3)*0.04) * uSize * (1.0 - t*0.6);
          mv.xy += (corner - vec2(0.0, 0.5)) * vec2(s*2.0, s*4.0);
          vA = sin(t*3.14159) * (0.6 + 0.4*sin(uTime*30.0 + seed*9.0));
#endif
          vUv = vec2(corner.x, corner.y*2.0 - 1.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec2 vUv; varying float vA;
        void main(){
          float d = length(vUv); if (d > 1.0) discard;
          float a = (1.0 - d) * vA;
          gl_FragColor = vec4(vec3(1.0, 0.68, 0.28) * a * 1.4, a);
        }`
    }));
    const sparks = mesh(quads(sp), sparkMat);

    yard.add(glow, flames, sparks);
  }
})();
