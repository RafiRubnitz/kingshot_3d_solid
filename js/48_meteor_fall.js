// =========================================================================
// 48. METEOR FALL — the king's meteor is now a real burning rock. Until now
// a cast showed only a pulsing red ring for the 0.7 s delay and then a boom.
// Now a dark rock with glowing cracks drops from the sky toward the ring,
// spinning, wrapped in a fire head and leaving a fire-then-smoke trail; the
// ring tightens as it nears. On landing: a white-hot flash, an expanding
// shockwave ring and a short pillar of fire (scorch, debris and damage stay
// with 11b / 33). Visual only: wraps AbilitySystem.castMeteorAt / update,
// never changes damage, radius or timing; visuals use their own random
// stream (never Math.random, so seeded test games stay identical). Pools are fixed size. ?meteorfx=0 turns it off.
// =========================================================================
(function () {
  if (typeof AbilitySystem === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]meteorfx=0/.test(location.search)) return;
  const low = /[?&]q=low/.test(location.search);
  const N_TRAIL = low ? 40 : 90, N_FIRE = low ? 10 : 22;
  const P = AbilitySystem.prototype;
  let seed = 90210; // own stream: drawing from Math.random would shift seeded games
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function radial(stops, size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    g.fillStyle = gr; g.fillRect(0, 0, size, size);
    const t = new THREE.CanvasTexture(c); return t;
  }
  let TEX = null;
  function tex() {
    if (TEX) return TEX;
    TEX = {
      fire: radial([[0, 'rgba(255,255,235,1)'], [0.2, 'rgba(255,220,120,0.95)'], [0.5, 'rgba(255,120,30,0.55)'], [1, 'rgba(200,40,0,0)']], 64),
      smoke: radial([[0, 'rgba(70,58,52,0.75)'], [0.55, 'rgba(60,50,46,0.35)'], [1, 'rgba(60,50,46,0)']], 64),
      ring: (function () {
        const S = 128, c = document.createElement('canvas'); c.width = c.height = S;
        const g = c.getContext('2d');
        const gr = g.createRadialGradient(S / 2, S / 2, S * 0.30, S / 2, S / 2, S / 2);
        gr.addColorStop(0, 'rgba(255,170,60,0)'); gr.addColorStop(0.55, 'rgba(255,200,110,0.95)');
        gr.addColorStop(0.75, 'rgba(255,110,30,0.6)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
        g.fillStyle = gr; g.fillRect(0, 0, S, S);
        return new THREE.CanvasTexture(c);
      })(),
    };
    return TEX;
  }

  // Rock: dented icosahedron, dark basalt with glowing orange cracks (vertex colours)
  let ROCK_GEO = null, ROCK_MAT = null;
  function rockGeo() {
    if (ROCK_GEO) return ROCK_GEO;
    const g = new THREE.IcosahedronGeometry(1.15, 1);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const v = new THREE.Vector3();
    const n3 = (x, y, z) => Math.sin(x * 3.1 + y * 1.7) * Math.cos(z * 2.3 - x * 1.1) + 0.5 * Math.sin(y * 5.3 + z * 4.1);
    // Same corner shares the same noise, so the rock stays closed
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const k = n3(v.x, v.y, v.z);
      v.multiplyScalar(1 + 0.22 * k);
      pos.setXYZ(i, v.x, v.y * 0.92, v.z);
      const hot = Math.max(0, Math.min(1, (0.25 - k) * 1.6)); // dents glow
      col[i * 3] = 0.16 + 0.84 * hot; col[i * 3 + 1] = 0.12 + 0.42 * hot * hot; col[i * 3 + 2] = 0.10 + 0.05 * hot;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    ROCK_GEO = g;
    ROCK_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, flatShading: true,
      emissive: new THREE.Color('#ff4a10'), emissiveIntensity: 0.35 });
    // emissive follows the crack colour so only the cracks glow
    ROCK_MAT.onBeforeCompile = sh => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n totalEmissiveRadiance *= smoothstep(0.25, 0.8, vColor.r) * 2.4;');
    };
    return g;
  }

  function sprite(map, additive) {
    const m = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(m); s.visible = false; s.renderOrder = 6; return s;
  }

  function state(sys) {
    if (sys._mf) return sys._mf;
    const T = tex();
    const st = { falls: [], trail: [], fire: [], ti: 0, fi: 0, layer: null, booms: [] };
    for (let i = 0; i < N_TRAIL; i++) st.trail.push({ s: sprite(i % 3 === 2 ? T.smoke : T.fire, i % 3 !== 2), life: 0, max: 1, smoke: i % 3 === 2, vx: 0, vy: 0, vz: 0, size: 1 });
    for (let i = 0; i < N_FIRE; i++) st.fire.push({ s: sprite(T.fire, true), life: 0, max: 1, vx: 0, vy: 0, vz: 0, size: 1 });
    return (sys._mf = st);
  }
  function attach(st, layer) {
    if (st.layer === layer) return;
    st.layer = layer;
    st.trail.forEach(p => layer.add(p.s));
    st.fire.forEach(p => layer.add(p.s));
  }
  function emit(pool, idxKey, st, x, y, z, vx, vy, vz, life, size) {
    const p = pool[st[idxKey] = (st[idxKey] + 1) % pool.length];
    p.s.position.set(x, y, z); p.vx = vx; p.vy = vy; p.vz = vz;
    p.life = p.max = life; p.size = size; p.s.visible = true;
    return p;
  }

  const origCast = P.castMeteorAt;
  P.castMeteorAt = function (x, z) {
    const n = this.pending.length;
    const ok = origCast.call(this, x, z);
    if (!ok || this.pending.length <= n) return ok;
    try {
      const p = this.pending[this.pending.length - 1], e = this.engine, st = state(this);
      attach(st, e.entityLayer);
      const rock = new THREE.Mesh(rockGeo(), ROCK_MAT);
      rock.castShadow = true; rock.scale.setScalar(1.1);
      const head = sprite(tex().fire, true);
      head.visible = true; head.scale.setScalar(5);
      const g = new THREE.Group(); g.add(rock); g.add(head);
      e.entityLayer.add(g);
      // comes in steep from the far side, slanted right or left, so the whole
      // fall stays inside the camera view (the camera looks down ~49 deg)
      const side = rnd() < 0.5 ? -1 : 1;
      const from = { x: p.x + side * (5 + rnd() * 2), y: p.y + 12 + rnd() * 2, z: p.z - 2 - rnd() * 1.5 };
      // real gravity (GameConfig.GRAVITY): the rock enters with a downward speed vin and then falls
      // freely for the cast delay T, so it must start 0.5 g T^2 + vin T above the impact point
      // (~35 units for T 0.7s); it streaks in from above the screen and accelerates into the ring
      const G = GameConfig.GRAVITY, vin = 8 + rnd() * 4;
      if (G && p.t > 0) from.y = p.y + 0.8 + 0.5 * G * p.t * p.t + vin * p.t;
      st.falls.push({ p, g, rock, head, from, vin, G, T: p.t, spin: new THREE.Vector3(rnd() * 6 - 3, rnd() * 6 - 3, rnd() * 6 - 3) });
    } catch (err) { /* visual only */ }
    return ok;
  };

  const MF_PEND_OFF = /[?&]abpend=0\b/.test(typeof location !== 'undefined' ? location.search : '');
  const NO_LANDING = [];
  function anyLandingMF(list, dt) { for (let i = 0; i < list.length; i++) if (list[i].t - dt <= 0) return true; return false; }
  const origUpdate = P.update;
  P.update = function (dt) {
    const st = this._mf;
    // landings this frame (before the original removes them)
    // perf: skip the filter() array on frames where no meteor lands (?abpend=0 = old)
    let landing = NO_LANDING;
    if (st && (MF_PEND_OFF || st.falls.length && anyLandingMF(this.pending, dt))) landing = st.falls.filter(f => this.pending.includes(f.p) && f.p.t - dt <= 0);
    else if (MF_PEND_OFF) landing = [];
    origUpdate.call(this, dt);
    if (!st) return;
    try {
      const e = this.engine, A = GameConfig.ABILITIES.meteor;
      landing.forEach(f => boom(st, e, f.p.x, f.p.y, f.p.z, A.radius));
      for (let i = st.falls.length - 1; i >= 0; i--) {
        const f = st.falls[i];
        if (!this.pending.includes(f.p)) { // landed or game reset
          e.entityLayer.remove(f.g); f.head.material.dispose();
          st.falls.splice(i, 1); continue;
        }
        const k = Math.max(0, Math.min(1, 1 - f.p.t / f.T));
        let x, y, z, dx, dy, dz;
        if (f.G) { // true ballistic fall: constant sideways speed, vertical speed grows by g every second
          const tau = f.T - Math.max(0, f.p.t), vx = (f.p.x - f.from.x) / f.T, vz = (f.p.z - f.from.z) / f.T;
          x = f.from.x + vx * tau; z = f.from.z + vz * tau;
          y = f.from.y - f.vin * tau - 0.5 * f.G * tau * tau;
          dx = -vx; dy = f.vin + f.G * tau; dz = -vz; // trail points back along the velocity
        } else {
          const kk = Math.pow(k, 1.35);
          x = f.from.x + (f.p.x - f.from.x) * kk; y = f.from.y + (f.p.y + 0.8 - f.from.y) * kk; z = f.from.z + (f.p.z - f.from.z) * kk;
          dx = (f.from.x - f.p.x); dy = (f.from.y - f.p.y); dz = (f.from.z - f.p.z);
        }
        f.g.position.set(x, y, z);
        f.rock.rotation.x += f.spin.x * dt; f.rock.rotation.y += f.spin.y * dt; f.rock.rotation.z += f.spin.z * dt;
        f.head.scale.setScalar(4.2 + 1.2 * Math.sin(performance.now() / 40) + 1.5 * k);
        if (f.p.ring) f.p.ring.scale.setScalar(1.25 - 0.25 * k);
        // trail: fire close behind, smoke further up
        const L = Math.hypot(dx, dy, dz) || 1;
        const steps = low ? 2 : 4;
        for (let s = 0; s < steps; s++) {
          const back = s * 0.6, j = () => (rnd() - 0.5) * 0.8;
          const tp = emit(st.trail, 'ti', st, x + dx / L * back + j(), y + dy / L * back + j(), z + dz / L * back + j(),
            j() * 0.6, 0.6 + rnd(), j() * 0.6, 0.35 + rnd() * 0.35, 2.2 + rnd() * 1.6);
          if (tp.smoke) { tp.max = tp.life = 0.9 + rnd() * 0.5; tp.size *= 1.3; }
        }
      }
      // particles
      const tick = (pool, grow) => pool.forEach(p => {
        if (p.life <= 0) return;
        p.life -= dt;
        if (p.life <= 0) { p.s.visible = false; return; }
        const r = p.life / p.max;
        p.s.position.x += p.vx * dt; p.s.position.y += p.vy * dt; p.s.position.z += p.vz * dt;
        p.s.scale.setScalar(p.size * (1 + grow * (1 - r)));
        p.s.material.opacity = p.smoke ? 0.7 * r : Math.min(1, r * 1.6);
      });
      tick(st.trail, 1.4); tick(st.fire, 0.8);
      for (let i = st.booms.length - 1; i >= 0; i--) {
        const b = st.booms[i]; b.t += dt;
        const r = b.t / 0.55;
        b.ring.scale.setScalar(0.4 + b.R * 2.6 * Math.min(1, r));
        b.ring.material.opacity = Math.max(0, 1 - r);
        b.flash.scale.setScalar(b.R * 3.2 * (1 + r));
        b.flash.material.opacity = Math.max(0, 1 - b.t / 0.22);
        if (r >= 1) {
          e.entityLayer.remove(b.ring); e.entityLayer.remove(b.flash);
          b.ring.material.dispose(); b.ring.geometry.dispose(); b.flash.material.dispose();
          st.booms.splice(i, 1);
        }
      }
    } catch (err) { /* visual only */ }
  };

  function boom(st, e, x, y, z, R) {
    const T = tex();
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: T.ring, transparent: true,
      depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + 0.3, z); ring.renderOrder = 6;
    const flash = sprite(T.fire, true); flash.visible = true; flash.position.set(x, y + 2, z);
    e.entityLayer.add(ring); e.entityLayer.add(flash);
    st.booms.push({ ring, flash, t: 0, R });
    for (let i = 0; i < N_FIRE; i++) { // pillar of fire
      const a = rnd() * 6.283, r = rnd() * R * 0.35;
      emit(st.fire, 'fi', st, x + Math.cos(a) * r, y + 0.5 + rnd(), z + Math.sin(a) * r,
        Math.cos(a) * 1.5, 6 + rnd() * 9, Math.sin(a) * 1.5, 0.4 + rnd() * 0.45, 2.5 + rnd() * 2.5);
    }
  }
})();
