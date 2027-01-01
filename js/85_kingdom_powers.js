// =========================================================================
// 85. WHAT THE CREATURES DO (2027-01-01): flying, stealing towers, splitting, digging, teleporting, vanishing, healing,
// raising the dead, exploding, armour, fire, frost, webs, eggs, eating, growing, hopping, dodging... Each power in the
// sentence changes the battle, and js/82 battle() carries the same rules as numbers, so the hardness stays fair.
// Everything random goes through GameRng. Runs only inside a kingdom (Kingdom.on); the daily battle returns at the first line.
// =========================================================================
(function () {
  const P = GameEngine.prototype, on = () => Kingdom.on && WorldLayout.activeMapId === 'kingdom', R = () => GameRng.random();
  const has = (e, p) => e.def.clay && e.def.clay.pw.includes(p), v3 = { x: 0, y: 0, z: 0 };
  const TAG = { fire: '🔥', chill: '🧊', web: '🕸️', ink: '🖤', boom: '💥', stomp: '💫' };

  // ---- coming in: one gate after the other, fliers by air ----
  const spawn0 = P.spawnEnemyNow;
  P.spawnEnemyNow = function (type, dist, lane) {
    const e = spawn0.apply(this, arguments); if (!on() || !e.def.clay) return e; const t = e.def.clay, w = this.worldMap; e.mesh.userData.clay.e = e; e.air = t.air; e.sp0 = e.speed; e.up = has(e, 'undead') ? 1 : 0; e.pt = 0.8 + R() * 3; e.born = this.globalTime; e.hid = false;
    if (!dist) { const n = e.air ? w.airWays.length : 1 + w.more.length, g = (this._kGate = (this._kGate || 0) + 1) % n; e.gate = g; e.road = e.air ? -(g + 1) : g; e.dist = w.roadFrom(e.road); const G = g ? (this.sgMore || [])[g - 1] : null; if (G) G.burst = 1; }
    if (e.air) e.lane *= 1.2; const p = w.sampleCurve(e.dist, e.lane, e.road); e.x = p.x; e.y = p.y; e.z = p.z; e.mesh.position.set(p.x, p.y, p.z); e.mesh.rotation.y = p.yaw; return e;
  };
  // children, hatchlings and the risen: same creature, smaller
  function kid(eng, e, k, back, o = {}) { const t = o.type || e.type, d = Math.max(eng.worldMap.roadFrom(e.road) + 0.1, e.dist - back), c = eng.spawnEnemyNow(t, d || 0.1, e.lane + (R() - 0.5) * 4); c.road = e.road; c.gate = e.gate; c.dist = d; c.kid = true; c.up = 0; c.air = e.air || c.def.clay.air; c.maxHp = c.hp = Math.max(1, Math.round((o.hp || e.maxHp) * k)); c.reward = 0; c.dmg = Math.max(1, Math.round((o.dmg || e.dmg) * 0.4)); c.mesh.scale.multiplyScalar(o.size || 0.62); c.sp0 = Math.min(7.5, (e.sp0 || e.speed) * 1.15); c.sz = o.size || 0.62; return c; }

  // ---- who can be hit ----
  const low = ['mortar', 'catapult']; for (const t of low) { const d = TowerRegistry.get(t), u = d.updateBehavior; d.updateBehavior = function (pad, dt, ctx) { const E = on() && window.__kEngine; if (!E) return u.apply(this, arguments); E._low = true; try { return u.apply(this, arguments); } finally { E._low = false; } }; }
  const only = (eng, f, run) => { const all = eng.enemies; eng.enemies = all.filter(f); try { return run(); } finally { eng.enemies = all; } };
  const find0 = P.findNearestEnemy; P.findNearestEnemy = function () { if (!on()) return find0.apply(this, arguments); const l = this._low; return only(this, e => !e.hid && !(l && e.air), () => find0.apply(this, arguments)); };
  const splash0 = P.splashDamage; P.splashDamage = function () { if (!on()) return splash0.apply(this, arguments); const k = this.curShot && this.curShot.kind, l = k === 'bomb' || k === 'boulder'; return only(this, e => !e.hid && !(l && e.air), () => splash0.apply(this, arguments)); };

  const hurt0 = P.damageEnemy;
  P.damageEnemy = function (e, dmg, slow) {
    if (!on() || !e || !e.def.clay) return hurt0.apply(this, arguments); if (e.dead || e.hid || e.riseT > 0) return; const pw = e.def.clay.pw, magic = this.curShot && this.curShot.kind === 'arcane';
    if (pw.includes('weave') && this.curShot && R() < 0.12) { if (this.floats.length < 16) this.spawnFloat(e.x, e.y + 2, e.z, 'התחמק!', '#a5f3fc', 12); return; }
    if (pw.includes('armor') && !magic) { const a = 2.25 * this.enemyHpScale(); dmg = Math.max(dmg * 0.45, dmg - a); } if (pw.includes('shell') && e.hp < e.maxHp * 0.5) dmg *= 0.6;
    if (e.hp - dmg <= 0 && e.up) { e.up = 0; e.hp = Math.max(1, e.maxHp * 0.35); e.riseT = 1.1; this.spawnParticles(e.x, e.y + 0.6, e.z, '#d8e0c8', 8, 5); if (this.floats.length < 20) this.spawnFloat(e.x, e.y + 2.4, e.z, 'קם שוב!', '#c8f0a0', 13); return; }
    const r = hurt0.call(this, e, dmg, slow); if (e.dead) died(this, e); return r;
  };
  const coins0 = P.dropCoins; P.dropCoins = function (x, y, z, n) { if (on() && !(n > 0)) return; return coins0.apply(this, arguments); };

  function died(eng, e) {
    const t = e.def.clay, later = eng._kLater || (eng._kLater = []); if (has(e, 'split') && !e.kid) later.push(() => { const n = t.boss ? 6 : 2; for (let i = 0; i < n; i++) kid(eng, e, t.boss ? 0.06 : 0.28, i * 1.2); eng.spawnParticles(e.x, e.y + 1, e.z, '#ffffff', 8, 7); });
    if (has(e, 'boom') || e.boomed) { eng.spawnParticles(e.x, e.y + 1, e.z, '#ff8a2a', 16, 11); if (eng.fx) eng.fx.ring(e.x, e.y + 0.3, e.z, 5, '#ff8a2a', 0.45); for (const p of eng.pads) if (p.level > 0 && TOWER_STATS[p.type] && Math.hypot(p.x - e.x, p.z - e.z) < 9) stun(eng, p, 1, 'boom'); }
    if (e.loot) drop(eng, e, true);
    // the body: thrown up, turning, then gone; a flier comes down
    eng.entityLayer.add(e.mesh); (eng._kBodies || (eng._kBodies = [])).push({ e, t: 0, y: e.mesh.position.y, vy: e.air ? 2 : 6.5, spin: (Math.random() - 0.5) * 9, s: e.mesh.scale.x, g: eng.worldMap.getHeightAt(e.x, e.z), vx: (Math.random() - 0.5) * 4, vz: (Math.random() - 0.5) * 4 });
  }

  function stun(eng, p, sec, kind) {
    if (!(p.level > 0) || p.stunT > 0.4 || p.taken) return false; p.stunT = sec; if (!p.stunEl) { p.stunEl = document.createElement('div'); p.stunEl.className = 'stun-tag'; eng.labelsLayer.appendChild(p.stunEl); } p.stunEl.textContent = TAG[kind]; p.stunEl.style.display = 'block'; return true;
  }
  // a glowing ball from the creature to the tower
  function spit(eng, e, p, kind, sec) {
    const col = { fire: '#ff7a1a', chill: '#8fe4ff', web: '#f4f4f4', ink: '#2a2038' }[kind], m = new THREE.Mesh(eng.lib.geo.bomb, KMAT[kind] || (KMAT[kind] = new THREE.MeshBasicMaterial({ color: col }))); m.scale.setScalar(1.5); m.position.set(e.x, e.y + (e.def.clay.tall || 2) * 0.7, e.z); eng.entityLayer.add(m); e.spitT = 0.5;
    (eng._kSpit || (eng._kSpit = [])).push({ m, p, kind, sec, col, t: 0, x: m.position.x, y: m.position.y, z: m.position.z });
  }
  const KMAT = {};

  // ---- stealing a tower ----
  const WORD = ['גונב', 'חטף לך מגדל! להרוג אותו לפני השער'];
  function take(eng, e, p) {
    const def = TowerRegistry.get(p.type), m = def.buildModel(p.level, eng.lib); if (!m) return; p.taken = e; p.max0 = p.maxLevel; p.maxLevel = p.level; p.stunT = 9999; if (p.stunEl) p.stunEl.style.display = 'none'; if (p.structMesh) { p.group.remove(p.structMesh); p.structMesh = null; }
    const g = new THREE.Group(); g.add(m); g.scale.setScalar(0.72); eng.entityLayer.add(g); e.loot = { p, g, sway: 0 }; eng.spawnParticles(p.x, p.y + 1, p.z, '#d6c29a', 14, 8); if (eng.audio) eng.audio.boom(); eng.sceneMgr.shake = Math.max(eng.sceneMgr.shake || 0, 0.8); eng.showBanner(`${KW.C[e.def.clay.f.id].em} ${KW.one(e.def.clay.f.id)} ${WORD[1]}`, 2.6);
  }
  function drop(eng, e, back) {                              // back: the tower returns whole; otherwise it loses a level
    const { p, g } = e.loot; e.loot = null; eng.entityLayer.remove(g); p.taken = null; p.maxLevel = p.max0; p.stunT = 0.01; if (!back) p.level = Math.max(0, p.level - 1); eng.rebuildPadMesh(p); eng.spawnParticles(p.x, p.y + 1, p.z, back ? '#fde047' : '#9aa0a8', 14, 8);
    if (back) { eng._kSaved = (eng._kSaved || 0) + 1; eng.showBanner('המגדל חזר הביתה!', 1.8); } else { eng._kLost = (eng._kLost || 0) + 1; eng.showBanner('המגדל נלקח, ונשאר ברמה אחת פחות', 2.2); }
  }

  // ---- every moment ----
  const upd0 = P.update;
  P.update = function (dt) {
    if (!on()) return upd0.apply(this, arguments); window.__kEngine = this; if (this.state !== 'playing') return upd0.apply(this, arguments);
    const w = this.worldMap, E = this.enemies, L = w.totalLen; let thieves = 0; for (const e of E) if (e.loot) thieves++;
    for (const e of E) {
      if (e.dead || !e.def.clay) continue; const t = e.def.clay, pw = t.pw, boss = t.boss; let v = 1; if (e.riseT > 0) { e.riseT -= dt; v = 0; } if (e.freezeTimer > 0) { e.speed = e.sp0; continue; } e.pt -= dt; const c = this.globalTime - e.born + e.mesh.userData.clay.ph;
      if (pw.includes('burrow')) { const h = c % 6 > 3.6 && e.dist > w.roadFrom(e.road) + 6 && e.dist < L * 0.93; if (h !== e.hid) { e.hid = h; this.spawnParticles(e.x, e.y + 0.3, e.z, '#8a6a44', 7, 5); } if (h && Math.random() < dt * 9) this.spawnParticles(e.x, e.y + 0.2, e.z, '#8a6a44', 1, 3); }
      if (pw.includes('phase')) e.hid = c % 5 > 3.4 && e.dist < L * 0.93;
      if (pw.includes('charge') && e.hp < e.maxHp * 0.5) { if (!e.mad) { e.mad = true; if (this.floats.length < 20) this.spawnFloat(e.x, e.y + 2.4, e.z, '💢', '#ff8080', 18); } v *= 1.6; }
      if (pw.includes('pack')) { let n = 0; for (const o of E) if (o !== e && !o.dead && Math.abs(o.x - e.x) < 5 && Math.abs(o.z - e.z) < 5 && ++n >= 3) break; if (n >= 3) v *= 1.12; } if (e.cheer > 0) { e.cheer -= dt; v *= 1.3; }
      if (pw.includes('hop')) { const q = (c * 1.1) % 1; e.hopY = q < 0.55 ? Math.sin(q / 0.55 * Math.PI) * 2.1 * Math.min(1.4, t.scale) : 0; v *= q < 0.55 ? 1.5 : 0.45; }
      if (pw.includes('weave')) e.lane = Math.max(-3, Math.min(3, e.lane + Math.cos(c * 2.1) * dt * 4.2));
      if (pw.includes('grow') && !e.kid) { const k = Math.max(0, Math.min(1, e.dist / L)), s = 1 + k * 0.75, was = e.gk || 1; if (s - was > 0.03) { e.gk = s; const q = s / was; e.maxHp *= q; e.hp *= q; e.mesh.scale.multiplyScalar(q); } }
      if (e.loot) v = -0.8; e.speed = e.sp0 * v;
      if (e.pt > 0 || e.riseT > 0) continue; e.pt = boss ? 3.2 : 2;
      if (pw.includes('blink') && !e.loot && e.dist > w.roadFrom(e.road) + 4 && e.dist < L * 0.88 && R() < 0.6) { this.spawnParticles(e.x, e.y + 1, e.z, '#c79bff', 7, 5); e.dist += 6; e.popT = 0.25; }
      if (pw.includes('heal')) { let n = 0; for (const o of E) if (o !== e && !o.dead && o.hp < o.maxHp && Math.hypot(o.x - e.x, o.z - e.z) < 8) { o.hp = Math.min(o.maxHp, o.hp + o.maxHp * 0.06); n++; if (n < 6) this.spawnParticles(o.x, o.y + 1.4, o.z, '#6bff8a', 2, 2); } if (n && this.fx) this.fx.ring(e.x, e.y + 0.2, e.z, 8, '#5aff88', 0.5); }
      if (pw.includes('roar') && R() < 0.35) { for (const o of E) if (!o.dead && Math.hypot(o.x - e.x, o.z - e.z) < 11) o.cheer = 2; if (this.fx) this.fx.ring(e.x, e.y + 0.3, e.z, 11, '#ffd24a', 0.6); }
      const limit = this._kKids || 0; if (pw.includes('raise') && !e.kid && R() < (boss ? 0.75 : 0.28) && E.length < 70 && limit < 60) { const u = this.kUnits()[0]; this._kKids = limit + 1; (this._kLater || (this._kLater = [])).push(() => { const k = kid(this, e, 0.5, -2, { type: u.key, hp: u.hp * this.enemyHpScale(), dmg: u.dmg, size: 0.8 }); this.spawnParticles(k.x, k.y + 0.4, k.z, '#9aff9a', 8, 4); }); }
      if (pw.includes('lay') && !e.kid && !e.loot && R() < (boss ? 0.7 : 0.3) && E.length < 70 && limit < 60) { this._kKids = limit + 1; (this._kLater || (this._kLater = [])).push(() => { const u = boss ? this.kUnits()[0] : null, k = kid(this, e, boss ? 0.45 : 0.3, 2.5, boss ? { type: u.key, hp: u.hp * this.enemyHpScale(), dmg: u.dmg, size: 0.6 } : {}); k.hatch = 0.6; this.spawnParticles(k.x, k.y + 0.5, k.z, '#fff6dc', 9, 5); }); }
      if (pw.includes('eat') && !e.loot && (e.ate || 0) < 4) { const o = E.find(o => o !== e && !o.dead && !o.def.isBoss && !o.loot && o.maxHp < e.maxHp * 0.95 && Math.hypot(o.x - e.x, o.z - e.z) < 3.4); if (o && R() < 0.6) { e.ate = (e.ate || 0) + 1; o.dead = true; this.entityLayer.remove(o.mesh); if (o.bar) o.bar.remove(); const g = Math.min(o.hp, e.maxHp * 0.5); e.hp += g; e.maxHp += g; e.mesh.scale.multiplyScalar(1.1); e.popT = 0.25; this.spawnParticles(e.x, e.y + 1.5, e.z, '#ff6a8a', 8, 5); if (this.floats.length < 20) this.spawnFloat(e.x, e.y + 2.6, e.z, 'ניאם!', '#ffb0c0', 15); } }
      for (const k of ['fire', 'chill', 'web', 'ink']) if (pw.includes(k) && R() < (boss ? 0.8 : 0.07)) { let b = null, bd = 13; for (const p of this.pads) if (p.level > 0 && TOWER_STATS[p.type] && !(p.stunT > 0)) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; b = p; } } if (b) { spit(this, e, b, k, boss ? 2.6 : 2); break; } }
      if (pw.includes('steal') && !e.loot && !e.kid && thieves < 2 && e.dist > w.roadFrom(e.road) + 8 && (e.stole || 0) < (boss ? 3 : 1)) { let b = null, bd = e.air ? 9.5 : 11.5; for (const p of this.pads) if (p.level > 0 && !p.taken && TOWER_STATS[p.type]) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d < bd) { bd = d; b = p; } } if (b && R() < (boss ? 1 : 0.35)) { e.stole = (e.stole || 0) + 1; thieves++; take(this, e, b); } }
    }
    if (this._kSpit) for (let i = this._kSpit.length - 1; i >= 0; i--) { const s = this._kSpit[i]; s.t += dt / 0.55; const u = Math.min(1, s.t), ty = (s.p.y || 0) + 3; s.m.position.set(s.x + (s.p.x - s.x) * u, s.y + (ty - s.y) * u + Math.sin(u * Math.PI) * 3, s.z + (s.p.z - s.z) * u); if (u >= 1) { this.entityLayer.remove(s.m); this.spawnParticles(s.p.x, ty, s.p.z, s.col, 10, 7); stun(this, s.p, s.sec, s.kind); this._kSpit.splice(i, 1); } }
    const r = upd0.apply(this, arguments); if (this._kLater && this._kLater.length) { const q = this._kLater.splice(0); if (this.state === 'playing') q.forEach(f => f()); }
    for (const e of this.enemies) {
      if (e.dead || !e.def.clay) continue; const b = e.mesh.userData.clay, y0 = e.def.clay.fig.hover * 0;
      if (e.loot) { const l = e.loot, from = w.roadFrom(e.road); e.mesh.rotation.y += Math.PI; l.g.position.set(e.x, e.y + (e.air ? -3.4 : e.def.clay.tall * 0.95), e.z); l.g.rotation.set(Math.sin(this.globalTime * 5) * 0.1, e.mesh.rotation.y, Math.sin(this.globalTime * 4.1) * 0.12); if (e.dist <= from + 2.5) { drop(this, e, false); if (e.def.isBoss) e.pt = 6; else { e.dead = true; this.entityLayer.remove(e.mesh); if (e.bar) e.bar.remove(); } } }
      let sq = 1, dy = 0; if (e.hopY) { dy += e.hopY; sq = 1.08; } if (e.hid && has(e, 'burrow')) { e.sink = Math.min(1, (e.sink || 0) + dt * 4); } else if (e.sink > 0) e.sink = Math.max(0, e.sink - dt * 4); if (e.sink) dy -= e.sink * e.def.clay.tall * 1.05;
      if (e.riseT > 0) { const k = Math.min(1, e.riseT / 1.1); e.mesh.rotation.z = Math.sin(k * Math.PI) * 1.35; } else if (!e._wob) e.mesh.rotation.z = 0; if (e.popT > 0) { e.popT -= dt; sq *= 1 + Math.sin(e.popT / 0.25 * Math.PI) * 0.3; } if (e.hatch > 0) { e.hatch -= dt; sq *= 1 - e.hatch * 0.8; }
      if (e.spitT > 0) { e.spitT -= dt; sq *= 1 + Math.sin(e.spitT / 0.5 * Math.PI) * 0.12; } b.sq = sq; e.mesh.position.y += dy; b.tint = has(e, 'phase') && e.hid ? [0.25, 0.4, 0.8] : e.mad ? [1.5, 0.75, 0.7] : has(e, 'shell') && e.hp < e.maxHp * 0.5 ? [0.7, 0.75, 0.85] : null; e.mesh.visible = !(has(e, 'phase') && e.hid && (this.globalTime * 14 | 0) % 2);
      if (e.bar && e.hid && e.bar.style.display !== 'none') e.bar.style.display = 'none';
    }
    return r;
  };
  P.kUnits = function () { return Kingdom.cur.T.units; };

  // bodies and the painter: once per drawn frame
  const bodies = (eng, dt) => { const Q = eng._kBodies; if (!Q || !Q.length) return; for (const c of Q) { c.t += dt; c.vy -= 24 * dt; c.y += c.vy * dt; const m = c.e.mesh; if (c.y < c.g + 0.1) { c.y = c.g + 0.1; c.vy *= -0.3; c.spin *= 0.4; c.vx *= 0.5; c.vz *= 0.5; } const k = Math.max(0, 1 - Math.max(0, c.t - 0.55) / 0.45); m.position.x += c.vx * dt; m.position.z += c.vz * dt; m.position.y = c.y; m.rotation.z += c.spin * dt; m.rotation.x += c.spin * 0.4 * dt; m.scale.setScalar(Math.max(0.001, c.s * k)); m.visible = true; m.userData.clay.sq = 1; if (c.t > 1) { c.done = true; eng.entityLayer.remove(m); } } eng._kBodies = Q.filter(c => !c.done); };
  const SR = SceneManager.prototype.render;
  SceneManager.prototype.render = function (dt) { const E = window.__kEngine; if (on() && E && E.sceneMgr === this) { if (E.state === 'playing' || E.state === 'victory' || E.state === 'defeat') bodies(E, dt || 0.016); KFoes.draw(E, E.globalTime || 0); } return SR.apply(this, arguments); };

  // ground bosses without a power of their own stomp like the giant of the daily battle
  const stomp0 = P.updateBossStomp; P.updateBossStomp = function (e) { if (on() && e.def.clay) { const own = ['fire', 'chill', 'web', 'ink', 'steal', 'raise', 'heal', 'lay', 'blink', 'burrow', 'phase']; if (!has(e, 'stomp') && (e.air || own.some(p => has(e, p)))) return; if (e.stompT === undefined) e.pw0 = 1; } return stomp0.apply(this, arguments); };
  const reset0 = P.resetGame; P.resetGame = function () { if (Kingdom.on) { KFoes.reset(); this._kLater = []; this._kSpit = []; this._kBodies = []; this._kGate = this._kKids = this._kSaved = this._kLost = 0; if (this.pads) for (const p of this.pads) if (p.taken) { p.taken = null; p.maxLevel = p.max0; } window.__kEngine = this; } return reset0.apply(this, arguments); };
  if (typeof KingshotWeather !== 'undefined') {
    const K = KingshotWeather.KINDS; K.petals = { n: 240, low: true, colors: ['#ffc2dd', '#ff9fc8', '#ffe4f0'], fall: 1.3, sway: 1.6, wind: 1.4, leaf: true }; K.sprinkles = { n: 200, low: true, colors: ['#ff6fa8', '#5ad0ff', '#ffe45a', '#8fe08a', '#ffffff'], fall: 1.5, sway: 0.8, wind: 0.5, leaf: true }; K.stars = { n: 260, color: '#ffffff', size: 0.34, fall: -0.15, sway: 0.3, wind: 0.15, op: 1, add: true, flicker: true }; K.fireflies = { n: 170, color: '#d8ff7a', size: 0.5, fall: -0.12, sway: 1.4, wind: 0.25, op: 1, add: true, flicker: true, low: true };
    Object.defineProperty(KingshotWeather.BY_MAP, 'kingdom', { get: () => (Kingdom.cur && Kingdom.cur.def.theme && Kingdom.cur.def.theme.weather) || 'pollen', enumerable: true });
  }
})();
