// =========================================================================
// 54. REAL PHYSICS FOR HIT SPARKS (Rafi Dec 23: "שהגרביטציה תהיה אמיתית").
// The engine's generic hit / death / build sparks (spawnParticles) used to fall
// under a fake gravity of 14 and pass straight through the ground. Now they
// fall under the one world gravity, GameConfig.GRAVITY (115 = 9.81 m/s² in this
// world's scale). Launch speeds are scaled by sqrt(g / 14) so each spark keeps
// the same peak height and range as before (h = vy²/2g, R = 2·vx·vy/g), it
// just flies on the real clock. On the ground it bounces with restitution 0.3
// and a Coulomb friction impulse (dv ≤ μ(1+e)|vy|, μ 0.5), then slides to a
// stop at a = μg. Visual only: same count, colour and lifetime, no gameplay
// state read or written. `?sparkphys=0` = old fall. Patches GameEngine.
// =========================================================================
const SPARK_PHYS = { oldG: 14, rest: 0.3, mu: 0.5, radius: 0.08, hopMin: 1.5 };

(function () {
  if (typeof GameEngine === 'undefined') return;
  if (/[?&]sparkphys=0/.test(location.search)) return;
  const P = GameEngine.prototype;
  const baseSpawn = P.spawnParticles;
  const baseUpdate = P.update;

  P.spawnParticles = function () {
    const list = this.particles;
    const n0 = list ? list.length : 0;
    const r = baseSpawn.apply(this, arguments);
    if (!list || list.length <= n0) return r;
    const g = GameConfig.GRAVITY || 115;
    const k = Math.sqrt(g / SPARK_PHYS.oldG);
    const mine = this.sparkPhys || (this.sparkPhys = { list: [], owner: list });
    if (mine.owner !== list) { mine.list.forEach(p => this.entityLayer.remove(p.mesh)); mine.list = []; mine.owner = list; }
    const fresh = list.splice(n0, list.length - n0);
    for (const p of fresh) {
      p.vx *= k; p.vy *= k; p.vz *= k;
      mine.list.push(p);
    }
    return r;
  };

  function ground(eng, x, z) {
    const wm = eng.worldMap;
    return (wm && wm.getHeightAt ? wm.getHeightAt(x, z) : 0) + SPARK_PHYS.radius;
  }

  P.update = function (dt) {
    const r = baseUpdate.apply(this, arguments);
    const S = this.sparkPhys;
    if (!S || !S.list.length) return r;
    if (S.owner !== this.particles) {   // game was reset: drop our sparks too
      S.list.forEach(p => this.entityLayer.remove(p.mesh)); S.list = []; S.owner = this.particles; return r;
    }
    if (!(dt > 0)) return r;
    const g = GameConfig.GRAVITY || 115;
    const { rest, mu, hopMin } = SPARK_PHYS;
    for (let i = S.list.length - 1; i >= 0; i--) {
      const p = S.list[i];
      const pos = p.mesh.position;
      p.life -= dt;
      if (p.life <= 0) { this.entityLayer.remove(p.mesh); S.list.splice(i, 1); continue; }
      if (p.rest) {
        // sliding on the ground: kinetic friction a = μg against the motion
        const sp = Math.hypot(p.vx, p.vz);
        if (sp > 0) {
          const ns = Math.max(0, sp - mu * g * dt);
          const ex = (sp + ns) * 0.5 * dt / sp;   // average speed over the step
          pos.x += p.vx * ex; pos.z += p.vz * ex;
          p.vx *= ns / sp; p.vz *= ns / sp;
        }
        pos.y = ground(this, pos.x, pos.z);
      } else {
        // exact constant-gravity step
        pos.x += p.vx * dt; pos.z += p.vz * dt;
        pos.y += p.vy * dt - 0.5 * g * dt * dt;
        p.vy -= g * dt;
        const gy = ground(this, pos.x, pos.z);
        if (pos.y < gy && p.vy < 0) {
          pos.y = gy;
          const vn = -p.vy;
          const sp = Math.hypot(p.vx, p.vz);
          if (sp > 0) {
            const ns = Math.max(0, sp - mu * (1 + rest) * vn);   // friction impulse at impact
            p.vx *= ns / sp; p.vz *= ns / sp;
          }
          p.vy = vn * rest;
          if (p.vy < hopMin) { p.vy = 0; p.rest = true; }
        }
      }
      p.mesh.scale.setScalar(Math.max(0.01, p.life * 1.5));
    }
    return r;
  };
})();
