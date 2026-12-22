// =========================================================================
// 22. RUNNER DODGE (Milestone 5: each enemy asks for a different answer).
// Runners sidestep a single-shot tower bolt (ballista, magic orb) every few
// seconds (never the king's own crossbow: that stays the player's sure shot). They can't dodge while slowed or frozen, and splash (cannon, mortar, catapult,
// frost, meteor) always lands. So the answer to a runner wave is frost / splash / freeze,
// not a wall of ballistas. Patches GameEngine after load; numbers in RUNNER_DODGE.
// =========================================================================
const RUNNER_DODGE = { cd: 4.5, hop: 1.3, hopTime: 0.22, laneMax: 2.6, kinds: ['bolt', 'arcane'] };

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
    for (const e of this.enemies) {
      if (e.dead || e.type !== 'runner') continue;
      if (e.dodgeCd > 0) e.dodgeCd -= dt;
      const h = e.hop;
      if (h) {
        h.t = Math.min(1, h.t + dt / C.hopTime);
        e.lane = h.from + (h.to - h.from) * (1 - (1 - h.t) * (1 - h.t));
        if (h.t >= 1) e.hop = null;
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
