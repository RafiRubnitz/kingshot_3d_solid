// =========================================================================
// 26. BONES RISE (Milestone 5) — a fallen skeleton soldier leaves a glowing bone pile.
// If nothing crushes it within RISE_DELAY seconds, the soldier stands up again once,
// with part of its life and no gold. The answer: walk the king over the pile, or drop
// a meteor on it. The last enemy of a wave never rises (piles crumble when the wave is clear).
// Patches GameEngine after load; no game numbers elsewhere change. ?bones=0 turns it off.
// =========================================================================
(function () {
  if (typeof GameEngine === 'undefined') return;
  if (/[?&]bones=0\b/.test(location.search)) return;
  const R = { RISE_DELAY: 3.2, HP_FRAC: 0.4, KING_CRUSH_R: 2.8, TYPES: { soldier: true } };
  GameConfig.BONE_RISE = R;
  const P = GameEngine.prototype;
  const ringGeo = new THREE.RingGeometry(0.75, 1.05, 28);
  const glowGeo = new THREE.CircleGeometry(0.8, 24);

  function clearPile(eng, pile) {
    eng.entityLayer.remove(pile.ring); eng.entityLayer.remove(pile.glow);
    pile.ring.material.dispose(); pile.glow.material.dispose();
  }

  function crush(eng, pile, how) {
    pile.gone = true;
    clearPile(eng, pile);
    eng.spawnParticles(pile.x, pile.y + 0.3, pile.z, '#e7e5e4', 10, 4.5);
    eng.spawnParticles(pile.x, pile.y + 0.2, pile.z, '#86efac', 4, 2.5);
    if (how === 'king') {
      eng.spawnFloat && eng.spawnFloat(pile.x, pile.y + 1.8, pile.z, 'נמחץ!', '#e7e5e4', 15);
      eng.audio.playTone(180, 70, 0.12, 'square', 0.05);
    }
    eng.boneStats.crushed += 1;
  }

  function rise(eng, pile) {
    pile.gone = true;
    clearPile(eng, pile);
    const c = eng.corpses.find(k => k.e === pile.src);
    if (c) { c.done = true; eng.entityLayer.remove(c.e.mesh); eng.corpses = eng.corpses.filter(k => !k.done); }
    const before = eng.enemies.length;
    eng.spawnEnemy(pile.type, pile.dist, pile.lane);
    const e = eng.enemies[eng.enemies.length - 1];
    if (eng.enemies.length === before || !e) return;
    e.maxHp = Math.max(1, Math.round(pile.maxHp * R.HP_FRAC));
    e.hp = e.maxHp; e.reward = 0; e.risen = true;
    if (e.bar) e.bar.style.display = 'block';
    eng.spawnParticles(pile.x, pile.y + 0.6, pile.z, '#4ade80', 12, 5);
    eng.spawnParticles(pile.x, pile.y + 0.3, pile.z, '#d6c7a1', 8, 3);
    eng.audio.playTone(140, 420, 0.35, 'sawtooth', 0.04);
    eng.boneStats.risen += 1;
  }

  const origDamage = P.damageEnemy;
  P.damageEnemy = function (e, dmg, slowDur) {
    const wasDead = e.dead;
    origDamage.call(this, e, dmg, slowDur);
    if (wasDead || !e.dead || e.risen || !R.TYPES[e.type] || this.state !== 'playing') return;
    this.bonePiles = this.bonePiles || [];
    const y = this.worldMap.getHeightAt(e.x, e.z);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(e.x, y + 0.12, e.z);
    const glow = new THREE.Mesh(glowGeo, new THREE.MeshBasicMaterial({ color: '#22c55e', transparent: true, opacity: 0.25, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.set(e.x, y + 0.1, e.z);
    this.entityLayer.add(ring, glow);
    this.bonePiles.push({ src: e, type: e.type, dist: e.dist, lane: e.lane, x: e.x, y, z: e.z, maxHp: e.maxHp, t: R.RISE_DELAY, ring, glow });
  };

  const origUpdate = P.update;
  P.update = function (dt) {
    this.boneStats = this.boneStats || { crushed: 0, risen: 0 };
    const piles = this.bonePiles;
    if (piles && piles.length && this.state === 'playing') {
      // meteors that landed since last frame (they leave abilities.pending) crush piles in their blast
      const ab = this.abilities, A = GameConfig.ABILITIES.meteor;
      const pend = ab ? ab.pending.slice() : [];
      origUpdate.call(this, dt);
      if (ab) for (const m of pend) {
        if (ab.pending.includes(m)) continue;
        for (const p of piles) if (!p.gone && Math.hypot(p.x - m.x, p.z - m.z) <= A.radius) crush(this, p, 'meteor');
      }
      const k = this.king;
      const waveClear = this.waveState !== 'active' || (this.spawnQueue.length === 0 && this.enemies.every(e => e.dead));
      for (const p of piles) {
        if (p.gone) continue;
        if (k && Math.hypot(k.x - p.x, k.z - p.z) <= R.KING_CRUSH_R) { crush(this, p, 'king'); continue; }
        if (waveClear) { crush(this, p, 'clear'); continue; }
        p.t -= dt;
        const s = 1 + 0.12 * Math.sin(this.globalTime * 9);
        p.ring.scale.set(s, s, s);
        p.ring.material.opacity = 0.35 + 0.5 * (1 - Math.max(0, p.t) / R.RISE_DELAY);
        if (Math.random() < dt * 4) this.spawnParticles(p.x, p.y + 0.2, p.z, '#4ade80', 1, 1.4);
        if (p.t <= 0) {
          rise(this, p);
          if (!this.boneHintShown) {
            this.boneHintShown = true;
            this.showBanner('💀 השלד קם לתחייה! דרוך על העצמות עם המלך או פוצץ אותן במטאור', 3.2);
          }
        }
      }
      this.bonePiles = piles.filter(p => !p.gone);
      return;
    }
    return origUpdate.call(this, dt);
  };

  const origReset = P.resetGame;
  if (origReset) P.resetGame = function (...a) {
    (this.bonePiles || []).forEach(p => { if (!p.gone) clearPile(this, p); });
    this.bonePiles = []; this.boneHintShown = false; this.boneStats = { crushed: 0, risen: 0 };
    return origReset.apply(this, a);
  };
})();
