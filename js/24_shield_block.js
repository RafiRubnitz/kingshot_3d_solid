// =========================================================================
// 24. SHIELD BLOCK (Milestone 5: each enemy asks for a different answer).
// A shield warrior raises its shield against a single-shot tower bolt (ballista,
// magic orb) that comes at it from the FRONT, once every few seconds. Bolts from
// behind or the side land, splash (cannon, mortar, catapult, frost, meteor) always
// lands, and the king's own crossbow is never blocked. Frost doesn't help (unlike
// runners); only a freeze or a boss-free moment drops the guard. So the answer to a
// shield wall is building towers it has already walked past, splash, and the king.
// Patches GameEngine after load; numbers in SHIELD_BLOCK.
// =========================================================================
const SHIELD_BLOCK = { cd: 3.0, front: 0.35, kinds: ['bolt', 'arcane'] };

(function () {
  if (typeof GameEngine === 'undefined') return;
  const P = GameEngine.prototype;
  const baseUpdate = P.update;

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
        t.blockFlash = 0.35;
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
    if (this.state !== 'playing') return;
    for (const e of this.enemies) {
      if (e.dead || e.type !== 'shield') continue;
      if (e.blockCd > 0) e.blockCd -= dt;
      // Shield bash: a quick lean-in pulse on the model when it blocks
      if (e.blockFlash > 0 && e.mesh) {
        e.blockFlash -= dt;
        const k = Math.max(0, e.blockFlash) / 0.35;
        if (e._bs == null) e._bs = e.mesh.scale.x;
        e.mesh.scale.setScalar(e._bs * (1 + 0.12 * Math.sin(k * Math.PI)));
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
  if (baseReset) P.resetGame = function () { this._blockTold = false; return baseReset.apply(this, arguments); };
})();
