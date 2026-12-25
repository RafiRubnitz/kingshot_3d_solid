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
  const LISTCNT = !/[?&]corpsecnt=0\b/.test(location.search); // perf: drop done items only when some are done
  const PENDCOPY = !/[?&]bonepend=0\b/.test(location.search); // perf: copy pending meteors / scan enemies without new arrays+closures
  const NO_PEND = [];
  const R = { RISE_DELAY: 3.2, HP_FRAC: 0.4, KING_CRUSH_R: 2.8, TYPES: { soldier: true } };
  GameConfig.BONE_RISE = R;
  const P = GameEngine.prototype;
  const ringGeo = new THREE.RingGeometry(0.75, 1.05, 28);
  const glowGeo = new THREE.CircleGeometry(0.8, 24);

  // Bone physics (?bonephys=0 = old puff only). Visual only: the pile is a few real bones lying in the ring.
  // When crushed they fly as rigid bodies: the king's stomp kicks them out low (impulse along the ground away
  // from his foot), a meteor blasts them radially with speed falling off as 1/(1+d) from its centre. In flight
  // only gravity acts (GameConfig.GRAVITY, 115 = 9.81 m/s^2 in world scale); each bone tumbles at a fixed spin.
  // On the ground: restitution 0.35 on the normal speed, impulse friction (tangential loss = mu*|dv_n|) that also
  // brakes the spin, then Coulomb sliding friction mu*g until rest. At rest they lie 1.2 s and sink away.
  const BONE_PHYS = !/[?&]bonephys=0\b/.test(location.search);
  const BP = { MU: 0.45, E: 0.35, REST: 1.2, SINK: 0.6, MAX: 70 };
  const boneMat = new THREE.MeshStandardMaterial({ color: '#e7e1cf', roughness: 0.85 });
  const longGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.7, 6);
  const shortGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.4, 6);
  const skullGeo = new THREE.SphereGeometry(0.17, 8, 6);
  function makeBones(eng, x, y, z) {
    const out = [];
    const geos = [skullGeo, longGeo, longGeo, shortGeo, shortGeo];
    for (let i = 0; i < geos.length; i++) {
      const m = new THREE.Mesh(geos[i], boneMat);
      const a = i * 2.4 + Math.random(), r = i ? 0.25 + Math.random() * 0.4 : 0.05;
      m.position.set(x + Math.cos(a) * r, y + (i ? 0.06 : 0.15), z + Math.sin(a) * r);
      if (i) { m.rotation.set(Math.PI / 2, 0, Math.random() * Math.PI); }
      m.castShadow = true;
      eng.entityLayer.add(m);
      out.push({ m, r: i ? 0.06 : 0.15, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, rest: -1, fly: false });
    }
    return out;
  }
  function launchBones(eng, pile, how, src) {
    if (!pile.bones) return;
    eng.flyingBones = eng.flyingBones || [];
    for (const b of pile.bones) {
      const p = b.m.position;
      if (how === 'clear') { b.vx = b.vy = b.vz = 0; b.rest = BP.REST * 0.3; }
      else {
        let dx = p.x - src.x, dz = p.z - src.z, d = Math.hypot(dx, dz);
        if (d < 1e-3) { const a = Math.random() * 6.283; dx = Math.cos(a); dz = Math.sin(a); d = 1; }
        dx /= d; dz /= d;
        // meteor: blast impulse ~ 1/(1+d); king: a boot kick, mostly along the ground
        const sp = how === 'meteor' ? 20 / (1 + 0.35 * d) : 7 + Math.random() * 4;
        const up = how === 'meteor' ? sp * (0.9 + Math.random() * 0.4) : 8 + Math.random() * 6;
        const jit = (Math.random() - 0.5) * 0.6, c = Math.cos(jit), s = Math.sin(jit);
        b.vx = sp * (dx * c - dz * s); b.vz = sp * (dx * s + dz * c); b.vy = up;
        // light bones spin faster (same kick, smaller moment of inertia)
        const w = (b.r < 0.1 ? 14 : 8) * (0.6 + Math.random() * 0.8);
        b.wx = w * dz; b.wz = -w * dx; b.rest = -1;
      }
      b.fly = true;
      eng.flyingBones.push(b);
    }
    pile.bones = null;
    while (eng.flyingBones.length > BP.MAX) { const o = eng.flyingBones.shift(); eng.entityLayer.remove(o.m); }
  }
  function stepBones(eng, dt) {
    const list = eng.flyingBones;
    if (!list || !list.length) return;
    const g = GameConfig.GRAVITY || 115, wm = eng.worldMap;
    const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
    for (const b of list) {
      const p = b.m.position;
      if (b.rest >= 0) {
        b.rest -= dt;
        if (b.rest < 0) { const k = Math.max(0, 1 + b.rest / BP.SINK); b.m.scale.setScalar(k); p.y -= dt * 0.4; if (k <= 0) b.done = true; }
        continue;
      }
      for (let i = 0; i < n; i++) {
        const gy = wm.getHeightAt(p.x, p.z) + b.r;
        const onGround = p.y <= gy + 1e-3 && b.vy <= 0.01;
        if (!onGround) b.vy -= g * h;
        else {
          // Coulomb sliding friction: decelerate by mu*g along the motion, never reverse it
          const v = Math.hypot(b.vx, b.vz), dv = BP.MU * g * h;
          if (v <= dv) { b.vx = b.vz = 0; } else { b.vx *= 1 - dv / v; b.vz *= 1 - dv / v; }
          b.wx *= Math.max(0, 1 - 6 * h); b.wz *= Math.max(0, 1 - 6 * h);
        }
        p.x += b.vx * h; p.y += b.vy * h; p.z += b.vz * h;
        b.m.rotation.x += b.wx * h; b.m.rotation.z += b.wz * h;
        const gy2 = wm.getHeightAt(p.x, p.z) + b.r;
        if (p.y < gy2) {
          p.y = gy2;
          if (b.vy < 0) {
            const vn = -b.vy;
            b.vy = vn > 2.5 ? vn * BP.E : 0;
            // impulse friction: tangential speed loses mu * (1+e) * normal speed
            const v = Math.hypot(b.vx, b.vz), dv = BP.MU * (1 + BP.E) * vn;
            if (v <= dv) { b.vx = b.vz = 0; } else { b.vx *= 1 - dv / v; b.vz *= 1 - dv / v; }
            b.wx *= 0.5; b.wz *= 0.5;
          }
        }
      }
      if (b.vy === 0 && b.vx === 0 && b.vz === 0 && p.y <= wm.getHeightAt(p.x, p.z) + b.r + 1e-3) b.rest = BP.REST;
    }
    let anyDone = !LISTCNT;
    for (const b of list) if (b.done) { eng.entityLayer.remove(b.m); anyDone = true; }
    if (anyDone) eng.flyingBones = list.filter(b => !b.done);
  }

  function clearPile(eng, pile) {
    eng.entityLayer.remove(pile.ring); eng.entityLayer.remove(pile.glow);
    pile.ring.material.dispose(); pile.glow.material.dispose();
    if (pile.bones) { pile.bones.forEach(b => eng.entityLayer.remove(b.m)); pile.bones = null; }
  }

  function crush(eng, pile, how, src) {
    pile.gone = true;
    if (BONE_PHYS) launchBones(eng, pile, how, src || pile);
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
    this.bonePiles.push({ src: e, type: e.type, dist: e.dist, lane: e.lane, x: e.x, y, z: e.z, maxHp: e.maxHp, t: R.RISE_DELAY, ring, glow,
      bones: BONE_PHYS ? makeBones(this, e.x, y, e.z) : null });
  };

  const origUpdate = P.update;
  P.update = function (dt) {
    this.boneStats = this.boneStats || { crushed: 0, risen: 0 };
    const piles = this.bonePiles;
    if (piles && piles.length && this.state === 'playing') {
      // meteors that landed since last frame (they leave abilities.pending) crush piles in their blast
      const ab = this.abilities, A = GameConfig.ABILITIES.meteor;
      const pend = !ab ? NO_PEND : (PENDCOPY && ab.pending.length === 0) ? NO_PEND : ab.pending.slice();
      origUpdate.call(this, dt);
      if (ab) for (const m of pend) {
        if (ab.pending.includes(m)) continue;
        for (const p of piles) if (!p.gone && Math.hypot(p.x - m.x, p.z - m.z) <= A.radius) crush(this, p, 'meteor', m);
      }
      const k = this.king;
      let waveClear = this.waveState !== 'active' || this.spawnQueue.length === 0;
      if (waveClear && this.waveState === 'active') {
        if (PENDCOPY) { const en = this.enemies; for (let i = 0; i < en.length; i++) if (!en[i].dead) { waveClear = false; break; } }
        else waveClear = this.enemies.every(e => e.dead);
      }
      for (const p of piles) {
        if (p.gone) continue;
        if (k && Math.hypot(k.x - p.x, k.z - p.z) <= R.KING_CRUSH_R) { crush(this, p, 'king', k); continue; }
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
      let anyGone = !LISTCNT;
      for (const p of piles) if (p.gone) { anyGone = true; break; }
      if (anyGone) this.bonePiles = piles.filter(p => !p.gone);
      stepBones(this, dt);
      return;
    }
    origUpdate.call(this, dt);
    stepBones(this, dt);
  };

  const origReset = P.resetGame;
  if (origReset) P.resetGame = function (...a) {
    (this.bonePiles || []).forEach(p => { if (!p.gone) clearPile(this, p); });
    (this.flyingBones || []).forEach(b => this.entityLayer.remove(b.m));
    this.flyingBones = [];
    this.bonePiles = []; this.boneHintShown = false; this.boneStats = { crushed: 0, risen: 0 };
    return origReset.apply(this, a);
  };
})();
