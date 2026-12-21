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
    this.sfxLive.push(m);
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
      this.sfxEmit(p.x, p.y, p.z, i % 2 ? '#9ca3af' : '#d1d5db', 0.35 + Math.random() * 0.2,
        0.7 + Math.random() * 0.4, false, Math.cos(a) * s, 1.5 + Math.random(), Math.sin(a) * s, 3.2, 0.6);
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
        const every = low ? T.every * 2 : T.every;
        let guard = 0;
        while (pr.sfxAcc >= every && guard++ < 4) {
          pr.sfxAcc -= every;
          const p = pr.mesh.position, j = T.jitter || 0.08;
          this.sfxEmit(p.x + (Math.random() - 0.5) * j, p.y + (Math.random() - 0.5) * j, p.z + (Math.random() - 0.5) * j,
            T.hex, T.size * (0.8 + Math.random() * 0.4), T.life, T.add, 0, T.rise, 0, T.grow || 0.3);
        }
      }
    }
    const live = this.sfxLive;
    for (let i = live.length - 1; i >= 0; i--) {
      const m = live[i], u = m.userData;
      u.t += d;
      const k = u.t / u.life;
      if (k >= 1 || this.state === 'menu') { m.visible = false; live.splice(i, 1); continue; }
      m.position.x += u.vx * d; m.position.y += u.vy * d; m.position.z += u.vz * d;
      u.vx *= 0.92; u.vz *= 0.92;
      m.scale.setScalar(u.size * (1 + (u.grow - 1) * k));
      m.material.opacity = u.a0 * (1 - k) * (1 - k * 0.3);
    }
  };
})();
