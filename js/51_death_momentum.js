// =========================================================================
// 51. DEATH MOMENTUM (2026-12-23, Rafi's "real physics" ask) — the killing blow now carries
// momentum. Each weapon delivers an impulse J (bolt, cannon ball, blast, meteor) and each enemy
// has a mass m that grows with its body volume (m = scale^3, same density for all), so the
// fallen body gets v = J / m: a light runner is thrown, a shield bearer slides a little and the
// boss barely moves. Blasts push outward from their centre (strongest at the centre, like the
// damage) and lift the body; it then flies a true parabola under GameConfig.GRAVITY, lands and
// slides with kinetic friction (deceleration mu * g, so it stops after v^2 / (2 mu g)).
// Bolts push along the shot's line. Visual only: corpses are out of the game, bone piles keep
// the spot where the enemy fell, nothing random, so seeded games are unchanged. ?knock=0 = off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  if (/[?&]knock=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  // J in (unit mass) * units/s. UP = share of a blast's impulse that goes upward.
  const K = { BOLT: 4.5, ARCANE: 3, CANNON: 9, BLAST: 10, FROST: 3, METEOR: 20, UP: 0.75, MU: 0.55, VMAX: 26 };
  GameConfig.DEATH_MOMENTUM = K;
  let ctx = null; // the blast being applied right now (splashDamage / meteor)

  function mass(e) { const s = (e.def && e.def.scale) || 1; return Math.max(0.3, s * s * s); }

  const origSplash = P.splashDamage;
  P.splashDamage = function (x, z, radius, dmg, slowDur) {
    const prev = ctx;
    ctx = { x, z, r: radius, J: slowDur > 0 ? K.FROST : (radius >= 6 ? K.BLAST : K.CANNON) };
    try { return origSplash.call(this, x, z, radius, dmg, slowDur); } finally { ctx = prev; }
  };

  function blastFor(eng, e) {
    if (ctx) return ctx;
    // the meteor applies its damage straight from abilities.update; its pending entry has t <= 0 then
    const ab = eng.abilities, A = GameConfig.ABILITIES && GameConfig.ABILITIES.meteor;
    if (ab && A) for (const p of ab.pending) {
      if (p.t <= 0 && Math.hypot(e.x - p.x, e.z - p.z) <= A.radius + 0.5) return { x: p.x, z: p.z, r: A.radius, J: K.METEOR };
    }
    return null;
  }

  function impulse(eng, e) {
    const b = blastFor(eng, e);
    if (b) {
      let dx = e.x - b.x, dz = e.z - b.z, d = Math.hypot(dx, dz);
      const J = b.J * (1 - 0.6 * Math.min(1, d / Math.max(0.1, b.r)));
      if (d < 0.05) { dx = 0; dz = 0; d = 1; }
      return { jx: J * dx / d, jz: J * dz / d, jy: J * K.UP };
    }
    for (const pr of eng.projectiles) {
      if (pr.target !== e) continue;
      const dx = e.x - pr.x, dz = e.z - pr.z, d = Math.hypot(dx, dz) || 1;
      const J = pr.kind === 'arcane' ? K.ARCANE : pr.kind === 'cannonball' ? K.CANNON : K.BOLT;
      return { jx: J * dx / d, jz: J * dz / d, jy: J * 0.15 };
    }
    return null;
  }

  const origDamage = P.damageEnemy;
  P.damageEnemy = function (e, dmg, slowDur) {
    const was = e.dead;
    let imp = null;
    if (!was) imp = impulse(this, e);
    origDamage.call(this, e, dmg, slowDur);
    if (was || !e.dead || !imp) return;
    const c = this.corpses.find(k => k.e === e);
    if (!c) return;
    const m = mass(e);
    let vx = imp.jx / m, vz = imp.jz / m, vy = imp.jy / m;
    const sp = Math.hypot(vx, vy, vz);
    if (sp > K.VMAX) { const f = K.VMAX / sp; vx *= f; vy *= f; vz *= f; }
    c.mv = { vx, vy, vz, off: c.y0 - this.worldMap.getHeightAt(e.x, e.z), air: vy > 0.5, h: 0 };
  };

  function step(eng, c, dt) {
    const v = c.mv, g = GameConfig.GRAVITY || 115, mesh = c.e.mesh;
    if (v.air) {
      v.h += v.vy * dt - 0.5 * g * dt * dt; v.vy -= g * dt;
      if (v.h <= 0) { v.h = 0; v.vy = 0; v.air = false; }
    } else {
      const sp = Math.hypot(v.vx, v.vz), dv = K.MU * g * dt;
      if (sp <= dv) { c.mv = null; return; }
      v.vx *= (sp - dv) / sp; v.vz *= (sp - dv) / sp;
    }
    c.e.x += v.vx * dt; c.e.z += v.vz * dt;
    const base = eng.worldMap.getHeightAt(c.e.x, c.e.z) + v.off;
    c.y0 = base;
    mesh.position.x = c.e.x; mesh.position.z = c.e.z; mesh.position.y = base + v.h;
  }

  const origCorpses = P.updateCorpses;
  P.updateCorpses = function (dt) {
    for (const c of this.corpses) if (c.mv && !c.done) step(this, c, Math.min(dt, 0.05));
    return origCorpses.call(this, dt);
  };
})();
