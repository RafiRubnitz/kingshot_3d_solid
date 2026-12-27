// =========================================================================
// 63. BIG HITS (2026-12-27, Rafi picked it, beat 3 of 3: "משקל לפגיעות").
// Three moments carry real weight now: the king's meteor, the boss's stomp and the boss's death.
//  - hit stop: the whole battle holds its breath for a few frames at the blow (boss death also ends
//    in a short slow motion). Never on ordinary shots: in a crowd that would only make the game stutter;
//  - camera kick: one push along the blow (down, and away from where it landed) that springs back,
//    instead of most of the random shake. It fades with distance from the king, and the camera
//    still follows only the king.
// The stop lives in the frame loop, outside update(): the battle's own clock just runs a little later,
// so damage, cooldowns and seeded test games are untouched. Nothing is drawn or allocated.
// `?bighits=0` = old; people who ask their device for less motion get no kick.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof SceneManager === 'undefined') return;
  if (/[?&]bighits=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  // stop = seconds held, slow = seconds of slow motion after it, kick = camera push (units)
  const HITS = {
    meteor:    { stop: 0.075, slow: 0,    kick: 1.5, reach: 60 },
    stomp:     { stop: 0.05,  slow: 0,    kick: 1.0, reach: 45 },
    bossDeath: { stop: 0.12,  slow: 0.45, kick: 1.3, reach: 70 }
  };
  GameConfig.BIG_HITS = HITS;
  const SLOW = 0.3, GAP = 0.4, W = 21, Z = 0.33, SHAKE_KEEP = 0.35;
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const st = { stop: 0, slow: 0, gap: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, on: false };

  function hit(eng, kind, x, z) {
    const H = HITS[kind], k = eng.king; if (!k || eng.state !== 'playing') return;
    let dx = k.x - x, dz = k.z - z; const d = Math.hypot(dx, dz) || 1, near = Math.max(0, 1 - d / H.reach);
    if (near <= 0) return;                                           // far from the player: no stop, no kick
    if (st.gap <= 0) { st.stop = Math.max(st.stop, H.stop); st.gap = GAP; }
    else if (kind === 'bossDeath') st.stop = Math.max(st.stop, H.stop);
    st.slow = Math.max(st.slow, H.slow);
    if (calm) return;
    const v = H.kick * (0.35 + 0.65 * near) * W * 1.5;               // speed whose spring peak is about `kick`
    dx /= d; dz /= d;
    st.vx += dx * v * 0.45; st.vz += dz * v * 0.45; st.vy -= v * 0.85; st.on = true;
    if (eng.sceneMgr.shake) eng.sceneMgr.shake *= SHAKE_KEEP;
  }

  // real seconds in -> game seconds out; also moves the camera spring, which keeps going through the stop
  function advance(real) {
    if (st.gap > 0) st.gap -= real;
    if (st.on) {
      const n = Math.max(1, Math.ceil(real / 0.006)), h = real / n;
      for (let i = 0; i < n; i++) for (const a of ['x', 'y', 'z']) { const v = 'v' + a; st[v] += (-W * W * st[a] - 2 * Z * W * st[v]) * h; st[a] += st[v] * h; }
      if (Math.abs(st.x) + Math.abs(st.y) + Math.abs(st.z) < 0.003 && Math.abs(st.vx) + Math.abs(st.vy) + Math.abs(st.vz) < 0.03) { st.x = st.y = st.z = st.vx = st.vy = st.vz = 0; st.on = false; }
    }
    if (st.stop > 0) { st.stop -= real; return 0.001; }
    if (st.slow > 0) { st.slow -= real; return real * (SLOW + (1 - SLOW) * Math.max(0, 1 - st.slow / 0.2)); }
    return real;
  }

  const baseLoop = P.loop;
  P.loop = function (ts) {
    if (this.lastFrame && this.state === 'playing') {
      const real = Math.min(0.05, Math.max(0.001, (ts - (this._bhLast || this.lastFrame)) / 1000));
      if (st.stop > 0 || st.slow > 0 || st.on || st.gap > 0) this.lastFrame = ts - advance(real) * 1000;
    }
    this._bhLast = ts;
    return baseLoop.call(this, ts);
  };
  // same step for the picture tools (they drive frames themselves)
  P.stepFrame = function (real) { this.update(advance(real)); };
  P.bigHitOffset = st;

  const baseRender = SceneManager.prototype.render;
  SceneManager.prototype.render = function () {
    if (!st.on) return baseRender.apply(this, arguments);
    const p = this.camera.position; p.x += st.x; p.y += st.y; p.z += st.z;
    try { return baseRender.apply(this, arguments); } finally { p.x -= st.x; p.y -= st.y; p.z -= st.z; }
  };

  // ---- the three moments ----
  const baseBoom = FX.prototype.explosion;                           // only the meteor uses it
  FX.prototype.explosion = function (x, y, z) { const r = baseBoom.apply(this, arguments); hit(this.e, 'meteor', x, z); return r; };
  const baseStomp = P.updateBossStomp;
  P.updateBossStomp = function (e) { const w = e.windT > 0, r = baseStomp.apply(this, arguments); if (w && !(e.windT > 0)) hit(this, 'stomp', e.x, e.z); return r; };
  const baseDamage = P.damageEnemy;
  P.damageEnemy = function (e) { const was = e.dead, r = baseDamage.apply(this, arguments); if (!was && e.dead && e.def && e.def.isBoss) hit(this, 'bossDeath', e.x, e.z); return r; };
  const baseReset = P.resetGame;
  P.resetGame = function () { for (const k in st) st[k] = k === 'on' ? false : 0; return baseReset.apply(this, arguments); };
})();
