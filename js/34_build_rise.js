// =========================================================================
// 34. BUILD RISE — a tower you pay for now rises out of the ground instead of popping in.
// First build: the model grows up out of a dust cloud with a squash-and-stretch bounce, a gold
// light column, a dust ring and stone/plank chips thrown out. Upgrade: the tower pops 15% and
// a spiral of gold sparks climbs it. Visual only: no game numbers, nothing raycastable.
// Patches GameEngine.rebuildPadMesh/update after load. `?buildfx=0` turns it off.
// Physics (Dec 23): chips are true ballistic ejecta under GameConfig.GRAVITY (launch speed from
// the peak height they reach, v = sqrt(2gh)/sin(elev)), bounce off the ground with restitution
// and a Coulomb friction impulse, then roll (spin = speed / radius) until friction stops them.
// The dust ring is a radial gravity current: its front spreads as r ~ sqrt(t) (constant-volume
// inertial phase) and the dust settles at a slow terminal speed. `?buildphys=0` = old drift.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]buildfx=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  const origRebuild = P.rebuildPadMesh;
  const origUpdate = P.update;
  if (typeof origRebuild !== 'function' || typeof origUpdate !== 'function') return;

  let G = null;
  function shared() {
    if (G) return G;
    const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
    beamGeo.translate(0, 0.5, 0);
    G = {
      puff: new THREE.IcosahedronGeometry(1, 1),
      chip: new THREE.BoxGeometry(0.28, 0.2, 0.34),
      spark: new THREE.OctahedronGeometry(0.24, 0),
      beam: beamGeo,
      dust: ['#b59a72', '#a0845e', '#c8b08a'],
      chipMats: ['#8b8378', '#a39a8c', '#7a5a3a', '#94704a'].map(c =>
        new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true }))
    };
    return G;
  }
  const PHYS = !/[?&]buildphys=0\b/.test(location.search);
  const grav = () => (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115;
  const CHIP_E = 0.3, CHIP_MU = 0.6, CHIP_R = 0.14;     // restitution, friction, rolling radius
  const easeOutBack = (t, s = 2.2) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);

  // Material pool (perf): puffs, sparks and beams each need their own opacity, so each gets its
  // own material, but a finished one goes back to the pool instead of being disposed and rebuilt
  // on the next build. Same params, same color and opacity on reuse, so frames are identical.
  // `?bfxpool=0` = old (new material per effect, disposed at the end).
  const POOL = !/[?&]bfxpool=0/.test((typeof location !== 'undefined' && location.search) || '');
  const pool = {};
  function takeMat(key, make, color, opacity) {
    const q = POOL && pool[key];
    if (q && q.length) { const m = q.pop(); m.color.set(color); m.opacity = opacity; return m; }
    const m = make(); m.__bfxKey = key; return m;
  }
  function add(eng, m) { m.raycast = () => {}; m.castShadow = false; eng.sceneMgr.scene.add(m); return m; }

  function spawn(eng, pad, first) {
    const g = shared();
    const list = eng.__bfx || (eng.__bfx = []);
    const x = pad.x, y = pad.y || 0, z = pad.z, mesh = pad.structMesh;
    const low = ((eng.sceneMgr && eng.sceneMgr.perfStep) || 0) >= 3;
    list.push({ kind: 'grow', pad, mesh, t: 0, dur: first ? 0.8 : 0.5, first,
      sx: mesh.scale.x, sy: mesh.scale.y, sz: mesh.scale.z, py: mesh.position.y });
    if (first) {
      // dust ring at the base
      const n = low ? 6 : 11;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
        const mat = takeMat('puff', () => new THREE.MeshLambertMaterial({ color: g.dust[i % 3], transparent: true, opacity: 0.85, depthWrite: false }), g.dust[i % 3], 0.85);
        const m = add(eng, new THREE.Mesh(g.puff, mat));
        const r0 = 1.1 + Math.random() * 0.5;
        m.position.set(x + Math.cos(a) * r0, y + 0.4, z + Math.sin(a) * r0);
        m.scale.setScalar(0.5);
        list.push({ kind: 'puff', m, t: 0, dur: 0.9 + Math.random() * 0.4, vx: Math.cos(a) * 3.2, vz: Math.sin(a) * 3.2, vy: 1.1 + Math.random(), s0: 0.55 + Math.random() * 0.35,
          cx: x, cz: z, ca: Math.cos(a), sa: Math.sin(a), r0, y0: y + 0.4, lift: 0.5 + Math.random() * 0.5 });
      }
      // stone and plank chips
      const c = low ? 4 : 9;
      for (let i = 0; i < c; i++) {
        const a = Math.random() * Math.PI * 2, sp = 2.5 + Math.random() * 3;
        const m = add(eng, new THREE.Mesh(g.chip, g.chipMats[i % g.chipMats.length]));
        m.position.set(x, y + 0.8, z);
        m.scale.setScalar(0.7 + Math.random() * 0.7);
        if (PHYS) {
          // peak height h (0.6-1.6 units) at elevation 55-80 deg: v0 = sqrt(2gh)/sin(elev)
          const g0 = grav(), h = 0.6 + Math.random() * 1.0, el = (55 + Math.random() * 25) * Math.PI / 180;
          const v0 = Math.sqrt(2 * g0 * h) / Math.sin(el), vh = v0 * Math.cos(el);
          list.push({ kind: 'chip', m, t: 0, dur: 2.2, vx: Math.cos(a) * vh, vz: Math.sin(a) * vh, vy: v0 * Math.sin(el),
            spin: (Math.random() - 0.5) * 18, floor: y + 0.15 * m.scale.x, bounced: false, phys: true, rest: false });
        } else {
        list.push({ kind: 'chip', m, t: 0, dur: 1.4, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp, vy: 6 + Math.random() * 3.5,
          spin: (Math.random() - 0.5) * 14, floor: y + 0.15, bounced: false });
        }
      }
      // gold light column
      const bm = takeMat('beam', () => new THREE.MeshBasicMaterial({ color: '#ffd76a', transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), '#ffd76a', 0.55);
      const beam = add(eng, new THREE.Mesh(g.beam, bm));
      beam.position.set(x, y, z);
      list.push({ kind: 'beam', m: beam, t: 0, dur: 0.7 });
      if (eng.fx) { eng.fx.ring(x, y, z, 3.4, '#e8d3a6', 0.6); eng.fx.pulse(x, y, z, 0.8, '#ffd27a'); }
      if (eng.sceneMgr) eng.sceneMgr.shake = Math.max(eng.sceneMgr.shake || 0, 0.25);
    } else {
      // upgrade: gold sparks spiral up the tower
      const n = low ? 6 : 14;
      for (let i = 0; i < n; i++) {
        const sc = i % 3 ? '#ffd54a' : '#fff4c2';
        const mat = takeMat('spark', () => new THREE.MeshBasicMaterial({ color: sc, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending }), sc, 1);
        const m = add(eng, new THREE.Mesh(g.spark, mat));
        list.push({ kind: 'spark', m, t: -i * 0.035, dur: 0.85, cx: x, cy: y, cz: z, a0: (i / n) * Math.PI * 4, r: 1.5 + (i % 2) * 0.3 });
      }
      if (eng.fx) { eng.fx.ring(x, y, z, 2.8, '#fde047', 0.5); eng.fx.pulse(x, y, z, 0.6, '#ffe08a'); }
    }
  }

  P.rebuildPadMesh = function (pad) {
    const prev = pad.__bfxLevel | 0;
    origRebuild.call(this, pad);
    pad.__bfxLevel = pad.level;
    if (pad.level > prev && pad.structMesh && pad.type !== 'castle_upgrade') {
      try { spawn(this, pad, prev === 0); } catch (e) { /* visual only */ }
    }
  };

  function finish(eng, it) {
    if (it.m) {
      eng.sceneMgr.scene.remove(it.m);
      const mt = it.m.material;
      if (mt && (it.kind === 'puff' || it.kind === 'beam' || it.kind === 'spark')) {
        if (POOL && mt.__bfxKey) (pool[mt.__bfxKey] || (pool[mt.__bfxKey] = [])).push(mt); else mt.dispose();
      }
    }
  }

  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    const list = this.__bfx;
    if (!list || !list.length) return r;
    const d = Math.min(0.05, dt || 0);
    for (let i = list.length - 1; i >= 0; i--) {
      const it = list[i];
      it.t += d;
      const k = Math.max(0, Math.min(1, it.t / it.dur));
      if (it.kind === 'grow') {
        const m = it.mesh;
        if (it.pad.structMesh !== m) { list.splice(i, 1); continue; }
        if (it.first) {
          const up = easeOutBack(k, 2.4);                       // 0 → ~1.1 → 1
          const wide = 1 + 0.22 * (1 - k) * Math.cos(k * Math.PI * 2.5);
          m.scale.set(it.sx * wide, it.sy * Math.max(0.04, up), it.sz * wide);
          m.position.y = it.py - 0.7 * (1 - Math.min(1, k * 1.6));
        } else {
          const pop = 1 + 0.15 * Math.sin(k * Math.PI) * (1 - k * 0.4);
          m.scale.set(it.sx * pop, it.sy * pop, it.sz * pop);
        }
        if (k >= 1) { m.scale.set(it.sx, it.sy, it.sz); m.position.y = it.py; list.splice(i, 1); }
        continue;
      }
      if (it.t < 0) { it.m.visible = false; continue; }
      it.m.visible = true;
      if (it.kind === 'puff' && PHYS) {
        // radial gravity current: front r = r0 + A*sqrt(t); the cloud is lifted by the burst
        // (fading as e^(-t/0.25)) and settles at a terminal speed of 0.6 u/s
        const rr = it.r0 + 2.6 * Math.sqrt(it.t);
        const yy = it.y0 + it.lift * (1 - Math.exp(-it.t / 0.25)) - 0.6 * Math.max(0, it.t - 0.25);
        it.m.position.set(it.cx + it.ca * rr, Math.max(it.y0 - 0.2, yy), it.cz + it.sa * rr);
        it.m.scale.setScalar(it.s0 * (1 + 1.6 * k));
        it.m.material.opacity = 0.8 * (1 - k) * (1 - k * 0.3);
      } else if (it.kind === 'chip' && it.phys) {
        const g0 = grav();
        if (!it.rest) {
          it.vy -= g0 * d;
          it.m.position.x += it.vx * d; it.m.position.y += it.vy * d; it.m.position.z += it.vz * d;
          if (it.m.position.y > it.floor + 1e-3) {
            it.m.rotation.x += it.spin * d; it.m.rotation.z += it.spin * 0.7 * d;   // free tumble
          } else {
            it.m.position.y = it.floor;
            const vn = Math.abs(it.vy), vt = Math.hypot(it.vx, it.vz);
            if (vn > 2.5) {                        // bounce: restitution + Coulomb friction impulse
              it.vy = vn * CHIP_E;
              const dv = Math.min(vt, CHIP_MU * (1 + CHIP_E) * vn), f = vt > 1e-6 ? (vt - dv) / vt : 0;
              it.vx *= f; it.vz *= f; it.spin *= 0.5;
            } else {                               // sliding/rolling: a = mu_roll * g
              it.vy = 0;
              const dv = 0.25 * g0 * d, f = vt > dv ? (vt - dv) / vt : 0;
              it.vx *= f; it.vz *= f;
              const v2 = vt * f;
              if (v2 > 1e-3) { const ang = Math.atan2(it.vx, it.vz); it.m.rotation.y = ang; it.m.rotation.x += (v2 / CHIP_R) * d * 0.3; }
              else it.rest = true;
            }
          }
        }
        if (k > 0.8) it.m.scale.multiplyScalar(0.9);
      } else if (it.kind === 'puff') {
        const drag = Math.exp(-3 * d);
        it.vx *= drag; it.vz *= drag; it.vy *= drag;
        it.m.position.x += it.vx * d; it.m.position.z += it.vz * d; it.m.position.y += it.vy * d;
        it.m.scale.setScalar(it.s0 * (1 + 1.6 * k));
        it.m.material.opacity = 0.8 * (1 - k) * (1 - k * 0.3);
      } else if (it.kind === 'chip') {
        it.vy -= 22 * d;
        it.m.position.x += it.vx * d; it.m.position.y += it.vy * d; it.m.position.z += it.vz * d;
        it.m.rotation.x += it.spin * d; it.m.rotation.z += it.spin * 0.7 * d;
        if (it.m.position.y < it.floor) {
          it.m.position.y = it.floor;
          if (!it.bounced) { it.vy = -it.vy * 0.35; it.vx *= 0.5; it.vz *= 0.5; it.bounced = true; } else { it.vy = 0; it.vx *= 0.8; it.vz *= 0.8; it.spin *= 0.8; }
        }
        if (k > 0.75) it.m.scale.multiplyScalar(0.9);
      } else if (it.kind === 'beam') {
        const w = 1.6 * (1 - k * 0.85);
        it.m.scale.set(w, 6 + 5 * k, w);
        it.m.material.opacity = 0.55 * (1 - k);
      } else if (it.kind === 'spark') {
        const a = it.a0 + k * 6.5, rr = it.r * (1 - 0.55 * k);
        it.m.position.set(it.cx + Math.cos(a) * rr, it.cy + 0.6 + k * 5.2, it.cz + Math.sin(a) * rr);
        it.m.rotation.y = a * 2;
        it.m.material.opacity = k < 0.2 ? k * 5 : 1 - (k - 0.2) / 0.8;
      }
      if (k >= 1) { finish(this, it); list.splice(i, 1); }
    }
    return r;
  };
})();
