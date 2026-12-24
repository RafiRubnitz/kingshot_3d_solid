// =========================================================================
// 36. SHOT FX — every shot now looks like a shot. A flash where it leaves
// the tower (plus a smoke puff for cannon, mortar and catapult), and a trail
// while it flies: white streak for bolts, green glitter for magic, icy
// sparkle for frost, grey smoke for shells and boulders.
// Visual only: wraps spawnProjectile + update, never changes damage, speed
// or timing. ?shotfx=0 turns it off; ?q=low halves the particles.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]shotfx=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const origSpawn = P.spawnProjectile;
  const origUpdate = P.update;
  const low = /[?&]q=low/.test(location.search);
  const MAX = low ? 70 : 160; // each particle is one tiny draw call: keep the cap modest for phones
  // Real wake physics (?trailphys=0 = old drift). A trail puff is shed into the
  // wake of a moving body, so it starts with a share of the shot's velocity
  // (WAKE) and relaxes to the surrounding air by drag with time constant TAU:
  // v(t) = air + (v0 - air)·e^(-t/TAU), integrated exactly so it is frame-rate
  // independent (the old ×0.92 per frame slowed faster at 120 fps than at 30).
  // Vertically it relaxes to its own terminal speed instead: hot smoke rises at
  // `rise` while its buoyancy fades e^(-t/TB) as it mixes with cold air, frost
  // glitter is held by drag at a slow fall (tau = vt/g), bolts' sparks fall.
  const PHYS = !/[?&]trailphys=0/.test(location.search);
  const WAKE = 0.22, TAU_SMOKE = 0.3, TAU_GLOW = 0.12, TB = 0.45;
  function gravity() { const g = (typeof GameConfig !== 'undefined' && GameConfig.GRAVITY) || 115; return g; }
  function airAt() {
    const W = (typeof window !== 'undefined') && window.KingshotWeather, a = W && W.air;
    const ax = a ? (isFinite(a.x) ? a.x : (isFinite(a.vx) ? a.vx : 0)) : 0;
    const az = a ? (isFinite(a.z) ? a.z : (isFinite(a.vz) ? a.vz : 0)) : 0;
    return { x: ax * 0.5, z: az * 0.5 }; // trails fly low, in the slower air near the ground
  }

  // per kind: trail colour, emit interval (s), size, life, additive, rise speed
  const TRAIL = {
    bolt:       { hex: '#fff7d6', every: 0.016, size: 0.16, life: 0.22, add: true,  rise: 0 },
    arcane:     { hex: '#b8ff4d', every: 0.02,  size: 0.26, life: 0.4,  add: true,  rise: 0.6, jitter: 0.35 },
    frost:      { hex: '#bfeaff', every: 0.022, size: 0.22, life: 0.38, add: true,  rise: -0.4, jitter: 0.3 },
    cannonball: { hex: '#9ca3af', every: 0.03,  size: 0.34, life: 0.55, add: false, rise: 0.8, grow: 2.2 },
    bomb:       { hex: '#8b8f96', every: 0.04,  size: 0.42, life: 0.8,  add: false, rise: 0.6, grow: 2.4 },
    boulder:    { hex: '#a08a6a', every: 0.045, size: 0.45, life: 0.7,  add: false, rise: 0.4, grow: 2.0 }
  };
  // launch flash per kind
  const FLASH = {
    bolt: { hex: '#ffe9a8', r: 0.7 }, arcane: { hex: '#c6ff5c', r: 1.3 }, frost: { hex: '#9be7ff', r: 1.0 },
    cannonball: { hex: '#ffb347', r: 1.5, smoke: 5 }, bomb: { hex: '#ffa63d', r: 1.6, smoke: 6 },
    boulder: { hex: '#e8c88a', r: 1.0, smoke: 4 }
  };

  let geo = null;
  const pool = [];
  function getMesh(add) {
    for (let i = 0; i < pool.length; i++) {
      const m = pool[i];
      if (!m.visible && m.userData.add === add) return m;
    }
    if (pool.length >= MAX) return null;
    if (!geo) geo = new THREE.IcosahedronGeometry(1, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false,
      blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: true });
    const m = new THREE.Mesh(geo, mat);
    m.userData.add = add; m.visible = false; m.frustumCulled = false; m.renderOrder = 3;
    pool.push(m);
    return m;
  }

  P.sfxEmit = function (x, y, z, hex, size, life, add, vx, vy, vz, grow, alpha) {
    const m = getMesh(add);
    if (!m) return;
    if (!m.parent) this.sceneMgr.scene.add(m);
    m.material.color.set(hex);
    m.material.opacity = alpha == null ? (add ? 0.9 : 0.55) : alpha;
    m.position.set(x, y, z);
    m.scale.setScalar(size);
    m.rotation.set(Math.random() * 6, Math.random() * 6, 0);
    m.visible = true;
    const d = m.userData;
    d.t = 0; d.life = life; d.size = size; d.grow = grow || 0.4; d.a0 = m.material.opacity;
    d.vx = vx || 0; d.vy = vy || 0; d.vz = vz || 0;
    d.tau = add ? TAU_GLOW : TAU_SMOKE; d.wy = 0; d.buoy = false;
    this.sfxLive.push(m);
    return d;
  };

  P.spawnProjectile = function (spec) {
    origSpawn.call(this, spec);
    if (!this.sfxLive) this.sfxLive = [];
    const pr = this.projectiles[this.projectiles.length - 1];
    if (!pr || !pr.mesh) return;
    const k = TRAIL[pr.kind] ? pr.kind : 'bolt';
    pr.sfxAcc = 0;
    const p = pr.mesh.position, f = FLASH[k];
    this.sfxEmit(p.x, p.y, p.z, f.hex, f.r * 0.5, 0.14, true, 0, 0, 0, f.r * 2.2, 1);
    const n = f.smoke ? (low ? Math.ceil(f.smoke / 2) : f.smoke) : 0;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 1.2 + Math.random() * 1.6;
      const sd = this.sfxEmit(p.x, p.y, p.z, i % 2 ? '#9ca3af' : '#d1d5db', 0.35 + Math.random() * 0.2,
        0.7 + Math.random() * 0.4, false, Math.cos(a) * s, 1.5 + Math.random(), Math.sin(a) * s, 3.2, 0.6);
      if (sd && PHYS) {
        // muzzle blast: gas leaves fast (≈3x the old drift) and drag stops it in
        // a fraction of a second; the hot cloud then rises on fading buoyancy
        sd.vx *= 3; sd.vz *= 3; sd.vy *= 0.6; sd.tau = 0.18; sd.wy = 2.5; sd.buoy = true;
      }
    }
  };

  P.update = function (dt) {
    origUpdate.call(this, dt);
    if (!this.sfxLive) this.sfxLive = [];
    const d = Math.min(dt || 0, 0.05);
    if (this.state === 'playing' && this.projectiles) {
      for (const pr of this.projectiles) {
        if (!pr.mesh) continue;
        const T = TRAIL[pr.kind] || TRAIL.bolt;
        pr.sfxAcc = (pr.sfxAcc || 0) + d;
        // the shot's own velocity from its last two drawn positions (works for
        // homing bolts, gravity arcs and straight magic alike)
        const q = pr.mesh.position;
        let pvx = 0, pvy = 0, pvz = 0;
        if (pr.sfxPrev && d > 0) { pvx = (q.x - pr.sfxPrev.x) / d; pvy = (q.y - pr.sfxPrev.y) / d; pvz = (q.z - pr.sfxPrev.z) / d; }
        if (!pr.sfxPrev) pr.sfxPrev = { x: 0, y: 0, z: 0 };
        pr.sfxPrev.x = q.x; pr.sfxPrev.y = q.y; pr.sfxPrev.z = q.z;
        const sp = Math.hypot(pvx, pvy, pvz);
        if (sp > 200) { pvx = pvy = pvz = 0; } // teleport / first frame guard
        const every = low ? T.every * 2 : T.every;
        let guard = 0;
        while (pr.sfxAcc >= every && guard++ < 4) {
          pr.sfxAcc -= every;
          const p = pr.mesh.position, j = T.jitter || 0.08;
          const td = this.sfxEmit(p.x + (Math.random() - 0.5) * j, p.y + (Math.random() - 0.5) * j, p.z + (Math.random() - 0.5) * j,
            T.hex, T.size * (0.8 + Math.random() * 0.4), T.life, T.add, 0, T.rise, 0, T.grow || 0.3);
          if (td && PHYS) {
            td.vx = pvx * WAKE; td.vy = pvy * WAKE; td.vz = pvz * WAKE;
            if (pr.kind === 'bolt') { td.wy = -Math.min(2, TAU_GLOW * gravity() * 0.15); } // hot sparks: drag-limited fall
            else { td.wy = T.rise; td.buoy = T.rise > 0; } // smoke/glitter: own terminal rise or fall
          }
        }
      }
    }
    this._sfxAir = null; // re-read the wind once per frame
    const live = this.sfxLive;
    for (let i = live.length - 1; i >= 0; i--) {
      const m = live[i], u = m.userData;
      u.t += d;
      const k = u.t / u.life;
      if (k >= 1 || this.state === 'menu') { m.visible = false; live.splice(i, 1); continue; }
      if (PHYS && u.tau) {
        // exact drag relaxation toward the target velocity over this step
        const air = this._sfxAir || (this._sfxAir = airAt());
        const ty = u.buoy ? u.wy * Math.exp(-u.t / TB) : u.wy;
        const e = Math.exp(-d / u.tau), w = u.tau * (1 - e);
        m.position.x += air.x * d + (u.vx - air.x) * w;
        m.position.y += ty * d + (u.vy - ty) * w;
        m.position.z += air.z * d + (u.vz - air.z) * w;
        u.vx = air.x + (u.vx - air.x) * e; u.vy = ty + (u.vy - ty) * e; u.vz = air.z + (u.vz - air.z) * e;
      } else {
        m.position.x += u.vx * d; m.position.y += u.vy * d; m.position.z += u.vz * d;
        u.vx *= 0.92; u.vz *= 0.92;
      }
      m.scale.setScalar(u.size * (1 + (u.grow - 1) * k));
      m.material.opacity = u.a0 * (1 - k) * (1 - k * 0.3);
    }
  };
})();
