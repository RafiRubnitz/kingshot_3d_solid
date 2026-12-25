// =========================================================================
// 56. HIT STAGGER (real momentum on living enemies).
// A shot that does not kill used to leave the body standing still (only a
// white flash). Now every hit hands the enemy an impulse J, and its body
// takes it like a mass on a spring: v = J/m, with m ∝ scale³ (a runner flies
// back, the boss barely moves). The body is pulled back to its place on the
// road by a damped spring (x'' = -ω²x - 2ζωx'), and leans the way it is
// pushed. Blasts (cannon, mortar, catapult, frost, meteor) push radially from
// their centre with a 1/(1+d) falloff and lift light bodies on a gravity arc;
// bolts and orbs push along the shot's flight. Frozen bodies sit in ice and
// barely move.
// Visual only: e.x/e.z, damage and timing are untouched (the offset is added
// to the mesh after the engine places it each frame). `?stagger=0` = off.
// =========================================================================
const HIT_STAGGER = {
  omega: 11, zeta: 0.5,          // spring that returns the body to the road
  jPerDmg: 0.11,                 // impulse per point of damage (bolts / orbs)
  jMin: 0.9, jMax: 9,
  blastMul: 1.8,                 // blasts push harder than a bolt of the same damage
  liftFrac: 0.45,                // part of a blast's impulse that goes up
  maxOff: 0.9, maxLean: 0.42,    // caps (world units / radians)
  leanPerV: 0.07,                // lean per unit of body speed
  frozenMul: 0.25,
  g: 115                         // GameConfig.GRAVITY scale (9.81 m/s² in this world)
};

(function () {
  if (typeof GameEngine === 'undefined') return;
  if (typeof location !== 'undefined' && /[?&]stagger=0\b/.test(location.search)) return;
  const C = HIT_STAGGER;
  const P = GameEngine.prototype;
  const UP = new THREE.Vector3(0, 1, 0);
  const AX = new THREE.Vector3();
  const Q = new THREE.Quaternion();

  // Blasts going off this frame, so damageEnemy can tell where a hit came from
  const baseSplash = P.splashDamage;
  P.splashDamage = function (x, z, radius, dmg, slowDur) {
    const prev = this._stagBlast;
    this._stagBlast = { x, z, r: radius };
    try { return baseSplash.call(this, x, z, radius, dmg, slowDur); }
    finally { this._stagBlast = prev; }
  };
  if (typeof AbilitySystem !== 'undefined') {
    const ST_PEND_OFF = /[?&]abpend=0\b/.test(typeof location !== 'undefined' ? location.search : '');
    const NONE = [];
    const baseAb = AbilitySystem.prototype.update;
    AbilitySystem.prototype.update = function (dt) {
      const eng = this.engine;
      const A = GameConfig.ABILITIES && GameConfig.ABILITIES.meteor;
      // perf: find the first landing meteor in a loop instead of a filter() array per frame (?abpend=0 = old)
      let first = null;
      if (ST_PEND_OFF) { const hits = (this.pending || []).filter(p => p.t - dt <= 0); first = hits.length ? hits[0] : null; }
      else { const pl = this.pending || NONE; for (let i = 0; i < pl.length; i++) if (pl[i].t - dt <= 0) { first = pl[i]; break; } }
      const prev = eng && eng._stagBlast;
      if (eng && first && A) eng._stagBlast = { x: first.x, z: first.z, r: A.radius, meteor: true };
      try { return baseAb.call(this, dt); }
      finally { if (eng) eng._stagBlast = prev; }
    };
  }

  function mass(e) { const s = (e.def && e.def.scale) || 1; return s * s * s; }

  const baseDamage = P.damageEnemy;
  P.damageEnemy = function (e, dmg, slowDur) {
    const wasDead = e.dead;
    const r = baseDamage.call(this, e, dmg, slowDur);
    if (wasDead || e.dead || !e.mesh || !(dmg > 0)) return r;
    let dx = 0, dz = 0, J = Math.min(C.jMax, Math.max(C.jMin, dmg * C.jPerDmg)), lift = 0;
    const b = this._stagBlast;
    if (b) {
      dx = e.x - b.x; dz = e.z - b.z;
      const d = Math.hypot(dx, dz);
      J = Math.min(C.jMax * 1.6, J * C.blastMul * (b.meteor ? 1.6 : 1) / (1 + 0.35 * d));
      if (d < 1e-3) { dx = 0; dz = 0; } else { dx /= d; dz /= d; }
      lift = J * C.liftFrac;
    } else {
      // Direct shot: push along the flight of the projectile that is hitting it now
      let pr = null;
      for (const p of this.projectiles || []) if (p.target === e) { pr = p; break; }
      if (pr) { dx = e.x - pr.x; dz = e.z - pr.z; }
      else if (this.king) { dx = e.x - this.king.x; dz = e.z - this.king.z; }   // king / ally melee
      const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    }
    const m = mass(e) * (e.freezeTimer > 0 ? 1 / C.frozenMul : 1);
    const s = e._stag || (e._stag = { ox: 0, oz: 0, vx: 0, vz: 0, oy: 0, vy: 0, q: new THREE.Quaternion() });
    s.vx += dx * J / m; s.vz += dz * J / m;
    if (lift > 0 && s.oy <= 0.001) s.vy += lift / m;
    return r;
  };

  const baseUpdate = P.update;
  P.update = function (dt) {
    // Take off last frame's lean before the engine (and other files) set this frame's pose
    for (const e of this.enemies || []) {
      const s = e._stag;
      if (s && s.applied) { Q.copy(s.q).invert(); e.mesh.quaternion.premultiply(Q); s.applied = false; }
    }
    const r = baseUpdate.call(this, dt);
    if (this.state !== 'playing') return r;
    const h = Math.min(dt, 0.05), n = Math.max(1, Math.ceil(h * 120)), step = h / n;
    const w = C.omega, k = w * w, c = 2 * C.zeta * w;
    for (const e of this.enemies || []) {
      const s = e._stag;
      if (!s || e.dead) continue;
      {
        for (let i = 0; i < n; i++) {
          // Semi-implicit Euler: spring + damper pull the body back to its spot on the road
          s.vx += (-k * s.ox - c * s.vx) * step; s.vz += (-k * s.oz - c * s.vz) * step;
          s.ox += s.vx * step; s.oz += s.vz * step;
          if (s.oy > 0 || s.vy > 0) {          // free flight under gravity, then land
            s.vy -= C.g * step; s.oy += s.vy * step;
            if (s.oy <= 0) { s.oy = 0; s.vy = 0; }
          }
        }
        const o = Math.hypot(s.ox, s.oz);
        if (o > C.maxOff) { s.ox *= C.maxOff / o; s.oz *= C.maxOff / o; }
      }
      e.mesh.position.x += s.ox; e.mesh.position.z += s.oz; e.mesh.position.y += s.oy;
      // Lean the way the body is moving (top goes with the push, then rights itself)
      const sp = Math.hypot(s.vx, s.vz);
      const lean = Math.min(C.maxLean, sp * C.leanPerV / Math.max(0.6, mass(e)));
      if (lean > 0.002) {
        AX.set(s.vz / sp, 0, -s.vx / sp);
        s.q.setFromAxisAngle(AX, lean);
        e.mesh.quaternion.premultiply(s.q); s.applied = true;
      }
      if (sp < 0.01 && Math.abs(s.ox) + Math.abs(s.oz) < 0.002 && s.oy === 0) e._stag = null;
    }
    return r;
  };
})();
