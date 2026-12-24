// =========================================================================
// 22. RUNNER DODGE (Milestone 5: each enemy asks for a different answer).
// Runners sidestep a single-shot tower bolt (ballista, magic orb) every few
// seconds (never the king's own crossbow: that stays the player's sure shot). They can't dodge while slowed or frozen, and splash (cannon, mortar, catapult,
// frost, meteor) always lands. So the answer to a runner wave is frost / splash / freeze,
// not a wall of ballistas. Patches GameEngine after load; numbers in RUNNER_DODGE.
// =========================================================================
const RUNNER_DODGE = { cd: 4.5, hop: 1.3, hopTime: 0.22, laneMax: 2.6, kinds: ['bolt', 'arcane'] };
// Real jump physics (?dodgephys=0 = old ease-out slide): the sidestep is a ballistic leap.
// Once the feet leave the road nothing pushes sideways, so the lane moves at a constant
// v = hop / T; the body rises on the gravity parabola h(t) = g*t*(T - t)/2 (launch
// vy = g*T/2, peak g*T^2/8 ~ 0.7 units with g = GameConfig.GRAVITY, fallback 115) and
// lands exactly at T. The body banks into the leap and squashes on landing (spring, 0.12 s).
const DODGE_PHYS = !/[?&]dodgephys=0\b/.test(typeof location !== 'undefined' ? location.search : '');

(function () {
  if (typeof GameEngine === 'undefined') return;
  const P = GameEngine.prototype;
  const baseUpdate = P.update;

  P.update = function (dt) {
    const C = RUNNER_DODGE;
    if (this.state === 'playing' && this.projectiles && this.projectiles.length) {
      for (const pr of this.projectiles) {
        const t = pr.target;
        if (!t || t.dead || t.type !== 'runner' || pr.fromKing || C.kinds.indexOf(pr.kind) < 0) continue;
        if (t.slowTimer > 0 || t.freezeTimer > 0 || (t.dodgeCd || 0) > 0) continue;
        // Same "arrives this frame" test the projectile loop uses, plus a margin for the runner's own step
        const d = Math.hypot(t.x - pr.x, t.y + 1.0 - pr.y, t.z - pr.z);
        if (d >= pr.speed * dt + 0.9 + t.speed * dt + 0.3) continue;
        t.dodgeCd = C.cd;
        let dir = GameRng.random() < 0.5 ? -1 : 1;
        if (Math.abs(t.lane + dir * C.hop) > C.laneMax) dir = -dir;
        t.hop = { from: t.lane, to: t.lane + dir * C.hop, t: 0 };
        pr.target = null;   // the projectile loop drops it with no damage
        this.spawnParticles(t.x, t.y + 0.4, t.z, '#d6c29a', 4, 3);
        if (this.floats.length < 24) this.spawnFloat(t.x, t.y + 2.0, t.z, 'התחמק!', '#a5f3fc', 13);
        if (!this._dodgeTold) {
          this._dodgeTold = true;
          this.showBanner('הרצים מתחמקים מחיצים! כפור, פיצוץ או הקפאה תופסים אותם', 2.6);
        }
      }
    }
    baseUpdate.call(this, dt);
    if (this.state !== 'playing') return;
    // killed in mid-air: drop the body back to the road so the corpse doesn't hover
    for (const c of this.corpses || []) {
      const e = c.e;
      if (!e || !e.hopLift || !e.mesh) continue;
      e.mesh.position.y -= e.hopLift; c.y0 -= e.hopLift; e.mesh.rotation.z = 0;
      if (e.baseScaleY) e.mesh.scale.y = e.baseScaleY;
      e.hopLift = 0; e.hop = null; e.hopLand = null;
    }
    for (const e of this.enemies) {
      if (e.dead || e.type !== 'runner') continue;
      if (e.dodgeCd > 0) e.dodgeCd -= dt;
      const h = e.hop;
      if (h) {
        h.t = Math.min(1, h.t + dt / C.hopTime);
        e.lane = h.from + (h.to - h.from) * (DODGE_PHYS ? h.t : 1 - (1 - h.t) * (1 - h.t));
        if (h.t >= 1) { e.hop = null; if (DODGE_PHYS) e.hopLand = { t: 0, dir: Math.sign(h.to - h.from) }; }
      }
      if (!DODGE_PHYS || !e.mesh) continue;
      const g = (GameConfig && GameConfig.GRAVITY) || 115, T = C.hopTime;
      if (e.hop) {
        const ts = e.hop.t * T;                         // seconds in the air
        e.hopLift = g * ts * (T - ts) / 2;              // true parabola, lands at T
        e.mesh.position.y += e.hopLift;
        const vy = g * (T / 2 - ts), vl = C.hop / T;    // velocity now
        e.mesh.rotation.z = Math.sign(e.hop.to - e.hop.from) * -Math.atan2(vl, Math.abs(vy) + vl) * 0.35;
      } else if (e.hopLand) {
        e.hopLift = 0;
        // landing: legs absorb the fall speed g*T/2 like a damped spring, then straighten
        const L = e.hopLand; L.t += dt;
        const k = Math.exp(-L.t / 0.05) * Math.sin(Math.min(Math.PI, L.t / 0.12 * Math.PI));
        e.mesh.scale.y = (e.baseScaleY || (e.baseScaleY = e.mesh.scale.y)) * (1 - 0.18 * k);
        e.mesh.rotation.z *= Math.exp(-dt / 0.05);
        if (L.t >= 0.12) { e.mesh.scale.y = e.baseScaleY; e.mesh.rotation.z = 0; e.hopLand = null; }
      }
    }
  };

  // Mark the king's bolts (spawned at the king's own position) so runners never dodge them
  const baseSpawn = P.spawnProjectile;
  P.spawnProjectile = function (spec) {
    if (spec && this.king && spec.x === this.king.x && spec.z === this.king.z) spec = { ...spec, fromKing: true };
    return baseSpawn.call(this, spec);
  };

  // A new game tells the player again once
  const baseReset = P.resetGame;
  if (baseReset) P.resetGame = function () { this._dodgeTold = false; return baseReset.apply(this, arguments); };
})();
