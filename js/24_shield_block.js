// =========================================================================
// 24. SHIELD BLOCK (Milestone 5: each enemy asks for a different answer).
// A shield warrior raises its shield against a single-shot tower bolt (ballista,
// magic orb) that comes at it from the FRONT, once every few seconds. Bolts from
// behind or the side land, splash (cannon, mortar, catapult, frost, meteor) always
// lands, and the king's own crossbow is never blocked. Frost doesn't help (unlike
// runners); only a freeze or a boss-free moment drops the guard. So the answer to a
// shield wall is building towers it has already walked past, splash, and the king.
// Patches GameEngine after load; numbers in SHIELD_BLOCK.
// Ricochet physics (visual only, ?ricochet=0 = old puff): a blocked bolt really
// bounces off the shield. The kite shield is a plane tilted back 15 deg; the bolt's
// velocity splits into the part along the shield normal, which reverses with
// restitution e (v_n' = -e v_n), and the part along the face, which friction trims
// (v_t' = (1-mu) v_t). Then it flies under the world's gravity (9.81 m/s^2 = 115 u/s^2),
// tumbles with the spin the glancing hit gave it, bounces on the ground (e 0.3) and
// slides to rest under Coulomb friction (a = mu g). Magic orbs have no mass to fall:
// they glance off along the same reflection and fizzle out under drag. The shield
// bearer's bash is a damped spring (5 Hz, zeta 0.25) kicked by the bolt's momentum.
// =========================================================================
const SHIELD_BLOCK = { cd: 3.0, front: 0.35, kinds: ['bolt', 'arcane'] };

(function () {
  if (typeof GameEngine === 'undefined') return;
  const P = GameEngine.prototype;
  const baseUpdate = P.update;
  const PHYS = !/[?&]ricochet=0\b/.test(location.search);
  const RIC = { tilt: 15 * Math.PI / 180, e: 0.42, mu: 0.3, eGround: 0.3, muGround: 0.55, life: 2.4, max: 12, sub: 1 / 120 };
  const ricochets = [];
  const _ax = new THREE.Vector3();

  function addRicochet(eng, pr, t, fx, fz) {
    if (!pr.mesh || ricochets.length >= RIC.max) return;
    // incoming velocity: the bolt flies straight at the target's chest
    let vx = t.x - pr.x, vy = t.y + 1.0 - pr.y, vz = t.z - pr.z;
    const L = Math.hypot(vx, vy, vz) || 1, sp = pr.speed || 30;
    vx *= sp / L; vy *= sp / L; vz *= sp / L;
    // shield normal: walking direction, tilted back so it faces a little up
    const c = Math.cos(RIC.tilt), sn = Math.sin(RIC.tilt);
    const nx = fx * c, ny = sn, nz = fz * c;
    const vn = vx * nx + vy * ny + vz * nz;            // < 0 when it comes from the front
    const tx = vx - vn * nx, ty = vy - vn * ny, tz = vz - vn * nz;
    const k = 1 - RIC.mu;
    const ox = tx * k - RIC.e * vn * nx, oy = ty * k - RIC.e * vn * ny, oz = tz * k - RIC.e * vn * nz;
    const m = new THREE.Mesh(pr.mesh.geometry, pr.mesh.material);   // shared, never disposed here
    m.position.set(pr.x, pr.y, pr.z); m.quaternion.copy(pr.mesh.quaternion); m.scale.copy(pr.mesh.scale);
    eng.entityLayer.add(m);
    // spin from the glancing hit: torque axis = normal x incoming direction
    _ax.set(ny * vz - nz * vy, nz * vx - nx * vz, nx * vy - ny * vx);
    const al = _ax.length();
    if (al > 1e-4) _ax.multiplyScalar(1 / al); else _ax.set(-fz, 0, fx);
    const orb = pr.kind === 'arcane';
    ricochets.push({ m, x: pr.x, y: pr.y, z: pr.z, vx: ox, vy: oy, vz: oz, ax: _ax.x, ay: _ax.y, az: _ax.z,
      w: orb ? 0 : Math.min(40, Math.abs(vn) * 0.9 + 8), orb, age: 0, rest: false, s0: m.scale.x });
  }

  function stepRicochets(eng, dt) {
    if (!ricochets.length) return;
    const G = (GameConfig.GRAVITY || 115);
    for (let i = ricochets.length - 1; i >= 0; i--) {
      const r = ricochets[i];
      let left = Math.min(dt, 0.1);
      while (left > 1e-6) {
        const h = Math.min(RIC.sub, left); left -= h; r.age += h;
        if (r.orb) {                 // massless glow: exact drag relaxation v(t) = v0 e^{-kt}
          const d = Math.exp(-6 * h);
          r.x += r.vx * (1 - d) / 6; r.y += r.vy * (1 - d) / 6; r.z += r.vz * (1 - d) / 6;
          r.vx *= d; r.vy *= d; r.vz *= d;
          continue;
        }
        if (r.rest) continue;
        const gy = eng.worldMap.getHeightAt(r.x, r.z) + 0.06;
        const onGround = r.y <= gy + 1e-3 && Math.abs(r.vy) < 1e-3;
        if (onGround) {              // sliding: Coulomb friction, a = mu g against motion
          const v = Math.hypot(r.vx, r.vz), dv = RIC.muGround * G * h;
          if (v <= dv) { r.vx = r.vz = 0; r.rest = true; }
          else { r.vx *= (v - dv) / v; r.vz *= (v - dv) / v; }
          r.x += r.vx * h; r.z += r.vz * h; r.y = eng.worldMap.getHeightAt(r.x, r.z) + 0.06;
          r.w *= Math.exp(-8 * h);
        } else {                     // free flight: exact step under constant gravity
          r.x += r.vx * h; r.z += r.vz * h;
          r.y += r.vy * h - 0.5 * G * h * h; r.vy -= G * h;
          if (r.y <= gy) {           // ground hit: bounce with restitution, friction on the impulse
            r.y = gy;
            const jn = -r.vy;
            r.vy = jn * RIC.eGround;
            const v = Math.hypot(r.vx, r.vz), dv = RIC.muGround * (1 + RIC.eGround) * jn;
            const f = v > dv ? (v - dv) / v : 0; r.vx *= f; r.vz *= f;
            r.w *= 0.6;
            if (r.vy < 2.5) r.vy = 0;  // too slow to leave the ground again: now it slides
          }
        }
        if (r.w > 0.01) { _ax.set(r.ax, r.ay, r.az); r.m.rotateOnWorldAxis(_ax, r.w * h); }
      }
      r.m.position.set(r.x, r.y, r.z);
      const life = r.orb ? 0.4 : RIC.life;
      const fade = Math.min(1, (life - r.age) / 0.35);
      if (fade < 1) r.m.scale.setScalar(Math.max(0.01, r.s0 * fade));
      if (r.age >= life) { eng.entityLayer.remove(r.m); ricochets.splice(i, 1); }
    }
  }

  P.update = function (dt) {
    const C = SHIELD_BLOCK;
    if (this.state === 'playing' && this.projectiles && this.projectiles.length) {
      for (const pr of this.projectiles) {
        const t = pr.target;
        if (!t || t.dead || t.type !== 'shield' || pr.fromKing || C.kinds.indexOf(pr.kind) < 0) continue;
        if (t.freezeTimer > 0 || (t.blockCd || 0) > 0) continue;
        const d = Math.hypot(t.x - pr.x, t.y + 1.0 - pr.y, t.z - pr.z);
        if (d >= pr.speed * dt + 0.9 + t.speed * dt + 0.3) continue;
        // Where does the bolt come from, relative to where the shield is walking?
        const a = this.worldMap.sampleCurve(t.dist, t.lane), b = this.worldMap.sampleCurve(t.dist + 1.5, t.lane);
        let fx = b.x - a.x, fz = b.z - a.z; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
        let sx = (pr.ox != null ? pr.ox : pr.x) - t.x, sz = (pr.oz != null ? pr.oz : pr.z) - t.z;
        const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
        if (fx * sx + fz * sz < C.front) continue;   // from behind or the side: it lands
        t.blockCd = C.cd; this.blockCount = (this.blockCount || 0) + 1;
        t.blockFlash = PHYS ? 0.6 : 0.35;
        if (PHYS) addRicochet(this, pr, t, fx, fz);
        pr.target = null;   // the projectile loop drops it with no damage
        this.spawnParticles(t.x + sx * 0.6, t.y + 1.1, t.z + sz * 0.6, '#e5e7eb', 6, 4);
        this.spawnParticles(t.x + sx * 0.6, t.y + 1.1, t.z + sz * 0.6, '#fde68a', 3, 3);
        if (this.floats.length < 24) this.spawnFloat(t.x, t.y + 2.0, t.z, '🛡 חסם!', '#cbd5e1', 13);
        if (this.audio && this.audio.playTone) { this.audio.playTone(1500, 950, 0.07, 'square', 0.025); this.audio.playTone(2300, 1900, 0.12, 'triangle', 0.02, 0.01); }
        if (!this._blockTold) {
          this._blockTold = true;
          this.showBanner('המגינים חוסמים חיצים מלפנים! פגע בהם מהגב, בפיצוץ או עם המלך', 2.8);
        }
      }
    }
    baseUpdate.call(this, dt);
    if (PHYS) stepRicochets(this, dt);
    if (this.state !== 'playing') return;
    for (const e of this.enemies) {
      if (e.dead || e.type !== 'shield') continue;
      if (e.blockCd > 0) e.blockCd -= dt;
      // Shield bash: a quick lean-in pulse on the model when it blocks
      if (e.blockFlash > 0 && e.mesh) {
        e.blockFlash -= dt;
        if (e._bs == null) e._bs = e.mesh.scale.x;
        if (PHYS) {
          // damped spring kicked by the bolt: s = 1 + A e^{-zeta w t} sin(w_d t)
          const tt = 0.6 - Math.max(0, e.blockFlash), w = 2 * Math.PI * 5, z = 0.25;
          const amp = e.blockFlash > 0 ? 0.14 * Math.exp(-z * w * tt) * Math.sin(w * Math.sqrt(1 - z * z) * tt) : 0;
          e.mesh.scale.setScalar(e._bs * (1 + amp));
        } else {
          const k = Math.max(0, e.blockFlash) / 0.35;
          e.mesh.scale.setScalar(e._bs * (1 + 0.12 * Math.sin(k * Math.PI)));
        }
      }
    }
  };

  // Remember where each tower bolt started, so "from the front" means the tower's side, not the bolt's last step
  const baseSpawn = P.spawnProjectile;
  P.spawnProjectile = function (spec) {
    if (spec && spec.ox == null) spec = { ...spec, ox: spec.x, oz: spec.z };
    return baseSpawn.call(this, spec);
  };

  const baseReset = P.resetGame;
  if (baseReset) P.resetGame = function () {
    this._blockTold = false;
    for (const r of ricochets) this.entityLayer.remove(r.m);
    ricochets.length = 0;
    return baseReset.apply(this, arguments);
  };
  window.__ricochets = ricochets;
})();
