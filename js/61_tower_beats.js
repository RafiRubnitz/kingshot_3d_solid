// =========================================================================
// 61. TOWER BEATS (2026-12-27, Rafi picked it: "הכל. פשוט כל אחד בפעימה אחרת", beat 1 of 3).
// Every tower shot now has three beats: wind-up, release, settle.
//  - turn: the weapon swings round to its target on a damped spring instead of jumping there,
//    and already turns to an enemy that is about to walk into range;
//  - wind-up: in the last part of the reload the weapon cocks (the ballista drags its bow back, cannon and mortar crouch, the catapult arm winds back and whips forward so it
//    lets go as the boulder leaves, the magic shards close in on the orb, the ice crystal spins up);
//  - release + settle: it snaps through rest and comes back on an underdamped spring; heavy
//    towers shudder down to the base.
// Timing is read from the reload the engine already runs (pad.cooldown), so nothing about when,
// at what or how hard a tower shoots changes. Visual only: no randomness, no new meshes, no
// allocation per frame. `?beats=0` = old. Loads after 52 (its recoil is kept).
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]beats=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  // wind = wind-up seconds (at most 55% of the reload); w/z = release spring; kick = speed at the shot;
  // body = how much the whole tower gives; recoil = barrel/bow slide back
  const B = {
    ballista: { wind: 0.34, w: 34, z: 0.32, kick: 15, body: 0.008 },
    cannon:   { wind: 0.45, w: 24, z: 0.38, kick: 11, body: 0.035 },
    mortar:   { wind: 0.55, w: 22, z: 0.38, kick: 10, body: 0.045 },
    catapult: { wind: 0.95, w: 20, z: 0.30, kick: 8,  body: 0.04 },
    magic:    { wind: 0.40, w: 26, z: 0.30, kick: 16, body: 0 },
    frost:    { wind: 0.45, w: 24, z: 0.30, kick: 14, body: 0 }
  };
  GameConfig.TOWER_BEATS = B;
  const LOOK = 1.3, LOOK_EVERY = 0.15;   // sees enemies a bit beyond its range, checked ~7 times a second
  const ARM_BACK = 0.55, ARM_THROW = 1.0, WHIP = 0.8; // catapult arm (rad); the last 20% of the wind-up is the throw
  const smooth = k => k * k * (3 - 2 * k);
  const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };

  function begin(pad, old) {
    const ud = pad.structMesh.userData, s = {
      mesh: pad.structMesh, type: pad.type, yaw: old ? old.yaw : pad.angle || 0, yv: 0, cd: pad.cooldown,
      p: 0, v: 0, q: 0, qv: 0, since: 9, look: null, lookT: 0, hot: 0, base: null, turn: null, cs: null
    };
    if (pad.type === 'catapult' && ud.arm && ud.arm.parent && /turret/.test(ud.arm.parent.name)) s.turn = ud.arm.parent;
    if (pad.type === 'frost' && ud.crystal) s.cs = ud.crystal.scale.clone();
    if (ud.turret) ud.turret.rotation.order = 'YXZ';
    if (ud.barrel) ud.barrel.rotation.order = 'YXZ';
    return s;
  }

  function spring(s, x, v, to, w, z, dt) {
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;   // small steps: stable at any frame rate
    for (let i = 0; i < n; i++) { s[v] += (-w * w * (s[x] - to) - 2 * z * w * s[v]) * h; s[x] += s[v] * h; }
  }

  function growing(eng, mesh) {
    const l = eng.__bfx; if (!l) return false;
    for (let i = 0; i < l.length; i++) if (l[i].kind === 'grow' && l[i].mesh === mesh) return true;
    return false;
  }

  function beat(eng, pad, dt) {
    const D = B[pad.type];
    let s = pad._beat;
    if (!s || s.mesh !== pad.structMesh) s = pad._beat = begin(pad, s && s.type === pad.type ? s : null);
    if (pad.stunT > 0) { s.cd = pad.cooldown; return; }         // stunned by the boss: frozen mid-pose
    const ud = pad.structMesh.userData;
    const rate = towerStat(pad.type, 'rate', pad.level), range = towerStat(pad.type, 'range', pad.level);
    const fired = pad.cooldown > s.cd + 1e-6; s.cd = pad.cooldown;

    // who is it going to shoot
    s.lookT -= dt;
    if (s.lookT <= 0 || (s.look && s.look.dead)) {
      s.lookT = LOOK_EVERY;
      s.look = eng.findNearestEnemy(pad.x, pad.z, range, true) || eng.findNearestEnemy(pad.x, pad.z, range * LOOK, true);
    }
    const t = s.look;

    // turn
    if (t) {
      const err = wrap(Math.atan2(t.x - pad.x, t.z - pad.z) - s.yaw);
      if (fired) s.hot = 0.12;                                  // a shot must leave along the barrel: finish the turn fast
      s.hot -= dt;
      const w = s.hot > 0 ? 42 : 13, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
      let e = err;
      for (let i = 0; i < n; i++) { s.yv += (w * w * e - 1.5 * w * s.yv) * h; s.yaw += s.yv * h; e -= s.yv * h; }
    } else if (s.yv) { s.yv *= Math.exp(-10 * dt); s.yaw += s.yv * dt; if (Math.abs(s.yv) < 1e-3) s.yv = 0; }

    // wind-up 0..1 from the reload that is already running
    const wind = Math.min(D.wind, rate * 0.55);
    const k = t ? Math.max(0, Math.min(1, 1 - pad.cooldown / wind)) : 0;
    s.since += dt;
    if (fired) { s.since = 0; s.v = D.kick; s.qv = -D.kick; }
    const rel = Math.min(0.4, Math.max(0.06, rate - wind));     // how long the release may ring before the next wind-up
    if (s.since < rel) spring(s, 'p', 'v', 0, D.w, D.z, dt);
    else spring(s, 'p', 'v', -smooth(k), 30, 1, dt);
    spring(s, 'q', 'qv', 0, D.w, D.z + 0.1, dt);
    const p = s.p, c = Math.max(0, -p);                         // p < 0 cocked, > 0 follow-through

    if (pad.type === 'ballista' && ud.turret) {
      const T = ud.turret;
      T.rotation.y = s.yaw; T.rotation.x = -0.05 * c + 0.1 * Math.max(0, p);
      T.position.x = Math.sin(s.yaw) * s.q * 0.55; T.position.z = Math.cos(s.yaw) * s.q * 0.55;
      if (ud.bolt) { ud.bolt.position.z = 0.55 + 0.5 * p; ud.bolt.scale.set(1 + 0.2 * p, 1, 1 - 0.1 * p); } // bow + arrow slide back, then leap
    } else if (pad.type === 'cannon' && ud.turret) {
      const T = ud.turret;                                      // position belongs to 52 (real recoil)
      T.rotation.y = s.yaw; T.rotation.x = 0.07 * c - 0.16 * Math.max(0, p);
      T.scale.set(1 - 0.13 * p, 1 + 0.24 * p, 1 + 0.08 * p);
    } else if (pad.type === 'mortar' && ud.barrel) {
      const T = ud.barrel;                                      // scale.y and position are reset by the tower code each frame
      T.rotation.y = s.yaw;
      T.scale.x = T.scale.z = 1 - 0.14 * p; T.scale.y *= 1 + 0.26 * p; T.position.y += 0.15 * p;
    } else if (pad.type === 'catapult' && ud.arm) {
      if (s.turn) s.turn.rotation.y = s.yaw;
      const inR = t && Math.hypot(t.x - pad.x, t.z - pad.z) <= range;
      let a;
      if (s.since < rel) a = ARM_THROW * Math.exp(-s.since * 5) * Math.cos(s.since * 16); // rings against the stop, falls back
      else if (k > WHIP && inR) { const u = (k - WHIP) / (1 - WHIP); a = -ARM_BACK + (ARM_BACK + ARM_THROW) * u * u; }
      else a = -ARM_BACK * smooth(Math.min(1, k / WHIP));
      s.arm = s.since < rel || k > WHIP ? a : (s.arm || 0) + (a - (s.arm || 0)) * Math.min(1, dt * 14);
      ud.arm.rotation.x = s.arm;
    } else if (pad.type === 'magic' && ud.orb) {
      const o = Math.max(0.55, 1 + 0.3 * p);
      ud.orb.scale.set(o, o, o); if (ud.core) ud.core.scale.set(o, o, o);
      ud.orb.position.y += 0.22 * p; if (ud.core) ud.core.position.y += 0.22 * p;
      if (ud.claws) { const r = Math.max(0.4, 1 + 0.45 * p); ud.claws.scale.set(r, 1, r); ud.claws.rotation.y -= dt * 9 * c; }
    } else if (pad.type === 'frost' && ud.crystal) {
      const y = 1 - 0.28 * p, xz = 1 + 0.2 * p;
      ud.crystal.scale.set(s.cs.x * xz, s.cs.y * y, s.cs.z * xz);
      ud.crystal.position.y += 0.35 * c; ud.crystal.rotation.y += dt * 14 * c;
    }

    // the whole tower gives a little under a heavy gun
    if (D.body && !growing(eng, s.mesh)) {
      if (!s.base) s.base = s.mesh.scale.clone();
      const g = D.body * s.q * 2.2;
      s.mesh.scale.set(s.base.x * (1 - g * 0.5), s.base.y * (1 + g), s.base.z * (1 - g * 0.5));
    }
  }

  const origUpdate = P.update;
  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    if (this.state !== 'playing') return r;
    const pads = this.pads || [], d = Math.min(dt || 0, 0.1);
    if (d > 0) for (let i = 0; i < pads.length; i++) {
      const pad = pads[i];
      if (pad.level > 0 && pad.structMesh && B[pad.type]) beat(this, pad, d);
    }
    return r;
  };
})();
