// =========================================================================
// 52. GUN RECOIL (2026-12-23, Rafi's "real physics" ask) — cannon and mortar now recoil
// the way a real gun does. Momentum is conserved at the shot: the gun (mass M) gets
// V0 = -(m / M) * v, where v is the shot's true launch velocity (the cannon ball's line to
// its target, the mortar shell's 3D launch vector from aimBallistic) and m / M is the
// shot-to-gun mass ratio. So the cannon kicks straight back along its line of fire (it used
// to slide along the same fixed axis whatever way it aimed) and the mortar drives down and
// back along its barrel into the bed (it used to squash like rubber; iron doesn't).
// A recoil buffer then pulls the gun back to battery: a damped spring per axis,
// x'' = -w^2 x - 2 z w x', just under critical damping (z 0.6-0.7), so it returns with a
// small settle and no wobble. Two quick shots add their impulses. Visual only: never touches
// damage, timing or aim, no randomness. ?recoil=0 = the old canned kick.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined' || typeof THREE === 'undefined') return;
  if (/[?&]recoil=0\b/.test(location.search)) return;
  const P = GameEngine.prototype;
  // ratio = m / M (shot mass over gun + carriage); w = buffer stiffness (rad/s); z = damping ratio
  const GUN = {
    cannonball: { ratio: 0.1, w: 9, z: 0.6 },   // 32 u/s ball -> 3.2 u/s kick, ~0.18 units back
    bomb:       { ratio: 0.06, w: 10, z: 0.7 }  // ~45-50 u/s shell -> ~2.9 u/s kick, ~0.13 units along the barrel
  };
  GameConfig.GUN_RECOIL = GUN;
  const q = new THREE.Quaternion(), d = new THREE.Vector3();

  function padAt(eng, x, z) {
    for (const p of eng.pads) if (p.level > 0 && Math.abs(p.x - x) < 0.6 && Math.abs(p.z - z) < 0.6) return p;
    return null;
  }

  const origSpawn = P.spawnProjectile;
  P.spawnProjectile = function (spec) {
    const r = origSpawn.apply(this, arguments);
    const G = spec && GUN[spec.kind];
    if (G) {
      const x0 = spec.x ?? spec.startX, y0 = spec.y ?? spec.startY, z0 = spec.z ?? spec.startZ;
      const pad = padAt(this, x0, z0);
      if (pad) {
        let vx, vy, vz;
        if (spec.kind === 'bomb') {
          // the aimed launch velocity lives on the pushed projectile (a wrapper may pass aimBallistic a copy)
          let pr = null;
          for (let i = this.projectiles.length - 1; i >= 0 && !pr; i--) { const q2 = this.projectiles[i]; if (q2.kind === 'bomb' && q2.startX === x0 && q2.startZ === z0) pr = q2; }
          const src = pr && pr.vx != null ? pr : spec;
          vx = src.vx || 0; vy = src.vy || 0; vz = src.vz || 0;
        }
        else {
          const t = spec.target || {}, dx = (t.x ?? x0) - x0, dy = (t.y ?? y0) - y0, dz = (t.z ?? z0) - z0;
          const L = Math.hypot(dx, dy, dz) || 1, s = spec.speed || 0;
          vx = dx / L * s; vy = dy / L * s; vz = dz / L * s;
        }
        const g = pad._gun || (pad._gun = { k: spec.kind, x: [0, 0, 0], v: [0, 0, 0] });
        g.k = spec.kind;
        g.v[0] -= G.ratio * vx; g.v[1] -= G.ratio * vy; g.v[2] -= G.ratio * vz; // momentum: M V = -m v
      }
    }
    return r;
  };

  function step(g, dt) {
    const G = GUN[g.k], w = G.w, c = 2 * G.z * w;
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;   // small steps: stable at any frame rate
    for (let s = 0; s < n; s++) for (let i = 0; i < 3; i++) {
      g.v[i] += (-w * w * g.x[i] - c * g.v[i]) * h;           // semi-implicit Euler
      g.x[i] += g.v[i] * h;
    }
    if (Math.abs(g.x[0]) + Math.abs(g.x[1]) + Math.abs(g.x[2]) < 1e-4 &&
        Math.abs(g.v[0]) + Math.abs(g.v[1]) + Math.abs(g.v[2]) < 1e-3) { g.x.fill(0); g.v.fill(0); }
  }

  // world displacement -> the node's parent frame
  function toLocal(node, x) {
    d.set(x[0], x[1], x[2]);
    if (node.parent) { node.parent.getWorldQuaternion(q); q.invert(); d.applyQuaternion(q); }
    return d;
  }

  const origUpdate = P.update;
  P.update = function (dt) {
    const r = origUpdate.apply(this, arguments);
    const pads = this.pads || [];
    for (const pad of pads) {
      const g = pad._gun, ud = pad.structMesh && pad.structMesh.userData;
      if (!g || !ud) continue;
      if (dt > 0) step(g, Math.min(dt, 0.1));
      if (pad.type === 'cannon' && ud.turret) {
        const t = ud.turret, l = toLocal(t, g.x);
        t.position.x = l.x; t.position.z = l.z;           // replaces the fixed-axis kick
      } else if (pad.type === 'mortar' && ud.barrel) {
        const b = ud.barrel, l = toLocal(b, g.x);
        if (pad.recoil > 0) b.scale.y /= (1 - pad.recoil * 0.18); // undo the rubber squash
        b.position.y = (b.userData.baseY != null ? b.userData.baseY : 2.45) + l.y;
        b.position.x = l.x; b.position.z = l.z;
      }
    }
    return r;
  };
})();
