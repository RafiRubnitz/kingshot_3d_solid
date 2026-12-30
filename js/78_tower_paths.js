// =========================================================================
// 78. TOWER PATHS (2026-12-30): a tower at its top level can take one of two paths, for good.
// Why: by wave 7-8 a strong player had every attack tower at the top and hundreds of coins with nothing to buy. Now
// the late game is a choice: which path answers today's waves, and is it worth the points the gold would have been.
// The king stands at the tower, two buttons open, one press pays and it is done. Nothing is random, nothing is hidden:
// the same path does the same thing every time. Numbers: PATHS below; balance: docs/BALANCE.md, docs/PATHS.md.
// How it works: while a tower with a path runs its own code, `cur` is that tower, so its range, reload, target and
// shots are changed on the way (towerStat, findNearestEnemy, spawnProjectile); a shot carries its path and the hit is
// handled in damageEnemy / splashDamage (the engine keeps the shot that is landing in `curShot`).
// `?paths=0` = off. Loads after the other gameplay parts and before 71's wrappers that save the run use it.
// =========================================================================
const PATHS = {
  ballista: [
    { id: 'pierce', icon: '🏹', name: 'חץ חודר', desc: 'עובר דרך הראשון ופוגע בעוד 5 מאחוריו', color: '#facc15', n: 5, len: 12, wide: 2, dmg: 1.1 },
    { id: 'sniper', icon: '🎯', name: 'צלף', desc: 'רחוק, איטי וחזק. מכוון לאויב הכי קשה, ואי אפשר לחסום', color: '#f87171', mul: { range: 1.35, rate: 2, dmg: 6.5 } }
  ],
  cannon: [
    { id: 'cluster', icon: '💥', name: 'פגז מצרר', desc: 'מתפצל ל־5 פצצות קטנות סביב הפגיעה', color: '#fb923c', n: 5, ring: 3.6, r: 3.6, dmg: 1, delay: 0.28 },
    { id: 'ram', icon: '💨', name: 'פגז הודף', desc: 'זורק אחורה את כל מי שנפגע', color: '#60a5fa', push: 3, boss: 0.8, cd: 2.5 }
  ],
  mortar: [
    { id: 'fire', icon: '🔥', name: 'אש יוונית', desc: 'משאיר על הדרך אש שממשיכה לשרוף', color: '#f97316', secs: 4.5, r: 0.72, dps: 0.09 },
    { id: 'thunder', icon: '💫', name: 'רעם', desc: 'מי שנפגע עומד במקום לרגע', color: '#fde047', stun: 0.55, boss: 0.25, cd: 3 }
  ],
  catapult: [
    { id: 'volley', icon: '☄️', name: 'מטח', desc: '3 סלעים בבת אחת לאורך הטור', color: '#fbbf24', gap: 5, dmg: 0.52 },
    { id: 'roller', icon: '🪨', name: 'סלע מתגלגל', desc: 'הסלע ממשיך להתגלגל במעלה הדרך ודורס', color: '#d6d3d1', run: 16, speed: 13, r: 2.4, dmg: 0.13 }
  ],
  magic: [
    { id: 'storm', icon: '⚡', name: 'סופת ברקים', desc: 'הברק קופץ לעוד 4 אויבים, כמעט בלי להיחלש', color: '#a3e635', chains: 4, chain: 1.38 },
    { id: 'curse', icon: '🔮', name: 'קללה', desc: 'מי שנפגע סופג יותר נזק מכולם', color: '#c084fc', secs: 5, more: 0.55, boss: 0.3 }
  ],
  frost: [
    { id: 'deep', icon: '🧊', name: 'קיפאון עמוק', desc: 'כל ירייה רביעית מקפיאה לגמרי', color: '#67e8f9', every: 4, freeze: 1, boss: 0.35 },
    { id: 'shatter', icon: '❄️', name: 'ניפוץ', desc: 'אויב מואט שמת מתנפץ ופוצע את מי שלידו', color: '#bfdbfe', part: 0.28, r: 3.8 }
  ],
  barracks: [
    { id: 'knights', icon: '⚔️', name: 'אבירים', desc: 'מכה חזקה פי 3 שגם מאטה', color: '#fca5a5', hit: 48, slow: 1.2 },
    { id: 'legion', icon: '🛡️', name: 'גדוד', desc: 'עוד 4 לוחמים, ומחליפים אותם מהר', color: '#93c5fd', cap: 4, every: 2 }
  ]
};
const TowerPaths = {
  ON: !/[?&]paths=0\b/.test(location.search), COST: 1.5,
  of(pad) { return pad && pad.path ? PATHS[pad.type].find(p => p.id === pad.path) || null : null; },
  cost(pad) { return Economy.roundCost(pad.costs[pad.costs.length - 1] * this.COST); },
  open(pad) { return !!(this.ON && PATHS[pad.type] && !pad.path && pad.level > 0 && pad.level >= pad.maxLevel); }
};

(function () {
  if (typeof GameEngine === 'undefined' || !TowerPaths.ON) return;
  const P = GameEngine.prototype;
  let cur = null, inHit = false;                              // the tower running its code now; true while a path's own damage lands
  const find = {}; for (const t in PATHS) for (const p of PATHS[t]) find[p.id] = p;

  // ---- choosing ----
  P.choosePath = function (pad, id) {
    if (!TowerPaths.open(pad) || !PATHS[pad.type].some(p => p.id === id)) return false;
    const cost = TowerPaths.cost(pad); if (this.coins < cost) return false;
    this.coins -= cost; pad.path = id; pad.shots = 0;
    this.rebuildPadMesh(pad);
    const p = find[id];
    this.fx.ring(pad.x, pad.y + 0.3, pad.z, 6, p.color, 0.7); this.fx.pulse(pad.x, pad.y + 2, pad.z, 1, p.color);
    this.spawnParticles(pad.x, pad.y + 2.2, pad.z, p.color, 18, 9);
    this.audio.build(true); this.showBanner(`${pad.label}: ${p.name}`, 1.6);
    return true;
  };

  // ---- the tower's own numbers ----
  const baseStat = window.towerStat || towerStat;
  towerStat = function (id, key, level) {                     // eslint-disable-line no-func-assign
    const v = baseStat(id, key, level);
    if (!cur || cur.type !== id || !cur.path) return v;
    const p = find[cur.path];
    if (key === 'chains' && p.chains) return v + p.chains;
    return p.mul && p.mul[key] ? v * p.mul[key] : v;
  };
  TowerPaths.stat = (pad, key) => { const k = cur; cur = pad; try { return towerStat(pad.type, key, pad.level); } finally { cur = k; } };
  const LEGION = find.legion;
  for (const type in PATHS) {
    const def = TowerRegistry.get(type), base = def.updateBehavior;
    def.updateBehavior = function (pad, dt, ctx) {
      if (!pad.path) return base.apply(this, arguments);
      if (pad.path === 'legion') {                            // more soldiers, faster; the rest is the barracks' own code
        let n = 0; for (const a of ctx.allies) if (a.padId === pad.id) n++;
        if (n < pad.level * 2 + LEGION.cap && pad.cooldown <= 0) { pad.cooldown = LEGION.every; ctx.spawnAlly(pad); }
        return;
      }
      cur = pad; try { return base.apply(this, arguments); } finally { cur = null; }
    };
  }
  const baseFind = P.findNearestEnemy;
  P.findNearestEnemy = function (x, z, range, byProgress) {
    if (!cur || cur.path !== 'sniper') return baseFind.apply(this, arguments);
    let best = null;                                          // the toughest one in range; the furthest along of equals
    for (const e of this.enemies) if (!e.dead && Math.hypot(e.x - x, e.z - z) <= range && (!best || e.hp > best.hp || (e.hp === best.hp && e.dist > best.dist))) best = e;
    return best;
  };
  const baseSpawn = P.spawnProjectile;
  P.spawnProjectile = function (spec) {
    const pad = cur; if (!pad || !pad.path) return baseSpawn.apply(this, arguments);
    const p = find[pad.path]; pad.shots = (pad.shots || 0) + 1;
    if (p.id === 'volley') {                                  // three stones: on the target, before it and behind it
      const t = this.enemies.find(e => !e.dead && e.x === spec.targetX && e.z === spec.targetZ), d0 = t ? t.dist : null;
      for (const k of [0, 1, -1]) {
        const s = { ...spec, path: p.id, dmg: Math.round(spec.dmg * p.dmg) };
        if (k && d0 !== null) { const q = this.worldMap.sampleCurve(Math.max(0, d0 + k * p.gap), 0); s.targetX = q.x; s.targetY = q.y; s.targetZ = q.z; }
        baseSpawn.call(this, s);
      }
      return;
    }
    const s = { ...spec, path: p.id };
    if (p.id === 'sniper') { s.fromKing = true; s.speed = 95; }     // marked like the king's bolt: nobody blocks or dodges it
    if (p.id === 'deep' && pad.shots % p.every === 0) s.deep = true;
    return baseSpawn.call(this, s);
  };
  const baseAlly = P.spawnAlly;
  P.spawnAlly = function (pad) { const r = baseAlly.apply(this, arguments), a = this.allies[this.allies.length - 1]; if (pad.path === 'knights' && a) { a.dmg = find.knights.hit; a.slow = find.knights.slow; a.mesh.scale.setScalar(1.3); } return r; };

  // ---- what a hit does ----
  const live = (eng, x, z, r) => eng.enemies.filter(e => !e.dead && Math.hypot(e.x - x, e.z - z) <= r);
  const own = fn => { const k = inHit; inHit = true; try { return fn(); } finally { inHit = k; } };
  const later = [], fires = [], rollers = [];                 // cluster bombs on their way, burning ground, rolling stones
  P.pathThings = () => ({ later, fires, rollers });

  const baseDamage = P.damageEnemy;
  P.damageEnemy = function (e, dmg, slowDur) {
    if (!e || e.dead) return baseDamage.apply(this, arguments);
    const shot = inHit ? null : this.curShot, path = shot && shot.path;
    if (path === 'storm' && e !== shot.target) { dmg = Math.round(dmg * find.storm.chain); arc(shot.target, e, find.storm.color); }
    if (e.curseT > 0) dmg = Math.round(dmg * (1 + (e.def.isBoss ? find.curse.boss : find.curse.more)));
    const slowed = e.slowTimer > 0 || slowDur > 0;
    const r = baseDamage.call(this, e, dmg, slowDur);
    if (path === 'curse' && !e.dead) { if (!(e.curseT > 0)) this.fx.ring(e.x, e.y + 0.2, e.z, 1.6, find.curse.color, 0.35); e.curseT = find.curse.secs; }
    if (path === 'pierce' && e === shot.target) pierce(this, shot, e);
    if (path === 'sniper' && e === shot.target) beam(this, shot.ox, this.worldMap.getHeightAt(shot.ox, shot.oz) + 5, shot.oz, e.x, e.y + 1, e.z, find.sniper.color, 0.16);
    if (e.dead && slowed && !this._shatterOff && this.pads.some(p => p.path === 'shatter')) shatter(this, e);
    return r;
  };

  function pierce(eng, shot, first) {
    const p = find.pierce, dx = first.x - shot.ox, dz = first.z - shot.oz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, hit = [];
    for (const e of eng.enemies) { if (e.dead || e === first) continue; const rx = e.x - first.x, rz = e.z - first.z, a = rx * ux + rz * uz; if (a > -0.6 && a < p.len && Math.abs(rx * uz - rz * ux) < p.wide) hit.push([a, e]); }
    hit.sort((a, b) => a[0] - b[0]); let end = 2.5;
    own(() => { for (const [a, e] of hit.slice(0, p.n)) { eng.damageEnemy(e, Math.round(shot.dmg * p.dmg)); end = Math.max(end, a + 1); } });
    beam(eng, first.x, first.y + 1, first.z, first.x + ux * end, first.y + 1, first.z + uz * end, p.color, 0.13);
  }
  function shatter(eng, e) {                                  // a shattered enemy can shatter others, one ring outwards at most
    const p = find.shatter, near = live(eng, e.x, e.z, p.r).slice(0, 8), dmg = Math.round(Math.min(e.maxHp, 400) * p.part);
    eng.fx.ring(e.x, e.y + 0.2, e.z, p.r, '#dbeafe', 0.3); eng.spawnParticles(e.x, e.y + 1, e.z, '#e0f2fe', 7, 8);
    const deep = eng._shatterDeep; eng._shatterDeep = true; if (deep) eng._shatterOff = true;
    own(() => near.forEach(o => eng.damageEnemy(o, dmg)));
    if (deep) eng._shatterOff = false; else eng._shatterDeep = false;
  }

  const baseSplash = P.splashDamage;
  P.splashDamage = function (x, z, radius, dmg, slowDur) {
    const shot = inHit ? null : this.curShot, path = shot && shot.path, r = baseSplash.apply(this, arguments);
    if (!path) return r;
    const y = this.worldMap.getHeightAt(x, z), p = find[path];
    if (path === 'cluster') for (let i = 0; i < p.n; i++) { const a = (i + 0.5) / p.n * Math.PI * 2; later.push({ t: p.delay + i * 0.05, x: x + Math.cos(a) * p.ring, z: z + Math.sin(a) * p.ring, r: p.r, dmg: Math.round(dmg * p.dmg) }); }
    else if (path === 'ram') { for (const e of live(this, x, z, radius)) if (!(e.pushCd > 0)) { e.pushCd = p.cd; e.push = e.def.isBoss ? p.boss : p.push; } this.fx.ring(x, y + 0.2, z, radius * 1.15, p.color, 0.35); }
    else if (path === 'fire') { fires.push({ t: p.secs, tick: 0, x, y, z, r: radius * p.r, dps: dmg * p.dps, m: null }); if (fires.length > 14) endFire(fires.shift()); }
    else if (path === 'thunder') { for (const e of live(this, x, z, radius)) if (!(e.stunCd > 0)) { e.stunCd = p.cd; e.freezeTimer = Math.max(e.freezeTimer || 0, e.def.isBoss ? p.boss : p.stun); } this.fx.ring(x, y + 0.2, z, radius * 1.1, p.color, 0.3); this.fx.pulse(x, y, z, 0.8, p.color); }
    else if (path === 'deep' && shot.deep) { for (const e of live(this, x, z, radius)) e.freezeTimer = Math.max(e.freezeTimer || 0, e.def.isBoss ? p.boss : p.freeze); this.fx.ring(x, y + 0.2, z, radius, p.color, 0.45); }
    else if (path === 'roller') { let best = 0, bd = 1e9; const L = this.worldMap.totalLen; for (let d = 0; d <= L; d += 1.5) { const q = this.worldMap.sampleCurve(d, 0), k = Math.hypot(q.x - x, q.z - z); if (k < bd) { bd = k; best = d; } } if (bd < 7) rollers.push({ d: best, left: p.run, dmg: Math.round(dmg * p.dmg), hit: new Set(), m: null }); }
    return r;
  };

  // ---- pictures: thin beams, burning ground, the stone, the mark over a cursed head ----
  const box = new THREE.BoxGeometry(1, 1, 1), beams = [], freeBeams = [], beamMat = {};
  let scene = null, fireTex = null, marks = null;
  const nofx = () => !scene;
  function beam(eng, x1, y1, z1, x2, y2, z2, color, w) {
    if (nofx() || beams.length > 60) return;
    const m = freeBeams.pop() || new THREE.Mesh(box); m.material = beamMat[color] || (beamMat[color] = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    const L = Math.hypot(x2 - x1, y2 - y1, z2 - z1) || 0.01;
    m.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2); m.lookAt(x2, y2, z2); m.scale.set(w, w, L); m.raycast = () => {};
    scene.add(m); beams.push({ m, w, t: 0.16 });
  }
  function arc(a, b, color) {                                 // a lightning jump: two bent pieces
    if (!a || nofx()) return;
    const k = ((a.x * 7 + b.z * 13) % 2) - 1, mx = (a.x + b.x) / 2 + k, my = (a.y + b.y) / 2 + 2.6, mz = (a.z + b.z) / 2 - k;
    beam(null, a.x, a.y + 1, a.z, mx, my, mz, color, 0.14); beam(null, mx, my, mz, b.x, b.y + 1, b.z, color, 0.1);
  }
  function fireMesh() {
    if (!fireTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 3, 32, 32, 31); r.addColorStop(0, 'rgba(255,214,110,1)'); r.addColorStop(0.45, 'rgba(255,120,24,.85)'); r.addColorStop(0.8, 'rgba(190,40,8,.4)'); r.addColorStop(1, 'rgba(120,10,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); fireTex = new THREE.CanvasTexture(c); }
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map: fireTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.rotation.x = -Math.PI / 2; m.raycast = () => {}; return m;
  }
  function endFire(f) { if (f && f.m) { scene.remove(f.m); f.m.geometry.dispose(); f.m.material.dispose(); f.m = null; } }
  function endRoller(o) { if (o.m) { scene.remove(o.m); o.m = null; } }
  function clearAll() { fires.forEach(endFire); rollers.forEach(endRoller); beams.forEach(b => scene && scene.remove(b.m)); later.length = fires.length = rollers.length = beams.length = 0; if (marks) marks.count = 0; }

  function step(eng, dt) {
    for (let i = later.length - 1; i >= 0; i--) { const b = later[i]; if ((b.t -= dt) > 0) continue; later.splice(i, 1); const y = eng.worldMap.getHeightAt(b.x, b.z); own(() => eng.splashDamage(b.x, b.z, b.r, b.dmg)); eng.fx.ball(b.x, y + 0.8, b.z, 1.6, '#ffd08a', 0.22); eng.spawnParticles(b.x, y + 0.5, b.z, '#fb923c', 5, 7); }
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]; f.t -= dt; f.tick -= dt;
      if (f.tick <= 0) { f.tick += 0.5; own(() => live(eng, f.x, f.z, f.r).forEach(e => eng.damageEnemy(e, Math.max(1, Math.round(f.dps * 0.5))))); if (scene) { const a = f.t * 7; eng.spawnParticles(f.x + Math.cos(a) * f.r * 0.5, f.y + 0.4, f.z + Math.sin(a) * f.r * 0.5, '#fdba74', 2, 4); } }
      if (scene) { if (!f.m) { f.m = fireMesh(); f.m.position.set(f.x, f.y + 0.22, f.z); scene.add(f.m); } f.m.material.opacity = Math.min(1, f.t) * (0.72 + 0.2 * Math.sin(eng.globalTime * 17 + f.x)); f.m.scale.setScalar(f.r * (1 + 0.05 * Math.sin(eng.globalTime * 11 + f.z))); }
      if (f.t <= 0) { endFire(f); fires.splice(i, 1); }
    }
    const R = find.roller;
    for (let i = rollers.length - 1; i >= 0; i--) {
      const o = rollers[i], go = Math.min(o.left, R.speed * dt); o.left -= go; o.d = Math.max(0, o.d - go);
      const q = eng.worldMap.sampleCurve(o.d, 0);
      own(() => { for (const e of live(eng, q.x, q.z, R.r)) if (!o.hit.has(e)) { o.hit.add(e); eng.damageEnemy(e, o.dmg); } });
      if (scene) { if (!o.m) { o.m = new THREE.Mesh(eng.lib.geo.boulder, eng.lib.mat.boulder); o.m.scale.setScalar(3.6); o.m.castShadow = true; o.m.raycast = () => {}; scene.add(o.m); } o.m.position.set(q.x, q.y + 1.5, q.z); o.m.rotation.order = 'YXZ'; o.m.rotation.y = q.yaw + Math.PI; o.m.rotation.x += go / 1.6; if (Math.floor(o.left * 2) % 3 === 0) eng.spawnParticles(q.x, q.y + 0.3, q.z, '#c8a878', 1, 3); }
      if (o.left <= 0 || o.d <= 0) { if (scene) eng.spawnParticles(q.x, q.y + 1, q.z, '#a8a29e', 10, 7); endRoller(o); rollers.splice(i, 1); }
    }
    for (let i = beams.length - 1; i >= 0; i--) { const b = beams[i]; b.t -= dt; if (b.t <= 0) { scene.remove(b.m); freeBeams.push(b.m); beams.splice(i, 1); } else { const k = b.w * b.t / 0.16; b.m.scale.x = b.m.scale.y = k; } }
    let n = 0;
    for (const e of eng.enemies) {
      if (e.dead) continue;
      if (e.pushCd > 0) e.pushCd -= dt; if (e.stunCd > 0) e.stunCd -= dt;
      if (e.push > 0) { const k = Math.min(e.push, 15 * dt); e.push -= k; e.dist = Math.max(0, e.dist - k); }
      if (e.curseT > 0) { e.curseT -= dt; if (scene && n < 60) mark(eng, e, n++); }
    }
    if (marks) { if (marks.count !== n) marks.count = n; if (n) marks.instanceMatrix.needsUpdate = true; }
  }
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function mark(eng, e, i) {                                  // a small spinning purple spike over the head
    if (!marks) { const g = new THREE.ConeGeometry(0.28, 0.8, 4); g.rotateX(Math.PI); marks = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: find.curse.color }), 60); marks.frustumCulled = false; marks.raycast = () => {}; marks.count = 0; scene.add(marks); }
    const h = (e.def.isBoss ? 4.8 : 2.4) * (GameConfig.ENEMY_VISUAL_SCALE || 1), k = e.def.isBoss ? 2 : 1;
    M4.compose(V.set(e.x, e.y + h + 0.15 * Math.sin(eng.globalTime * 5 + i), e.z), Q.setFromAxisAngle(UP, eng.globalTime * 3 + i), S.set(k, k, k)); marks.setMatrixAt(i, M4);
  }

  // the tower wears its path: a sign with the path's icon above it, a glowing ring at its foot, gems in its colour
  const signs = {}; let ringGeo = null; const ringMat = {}, gemMat = {};
  function sign(p) {
    if (signs[p.id]) return signs[p.id];
    const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d');
    g.beginPath(); g.arc(48, 48, 42, 0, Math.PI * 2); g.fillStyle = p.color; g.fill(); g.lineWidth = 7; g.strokeStyle = '#1c1410'; g.stroke();
    g.fillStyle = '#1c1410'; g.font = '900 50px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.icon, 48, 52);
    return signs[p.id] = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  }
  const baseRebuild = P.rebuildPadMesh;
  P.rebuildPadMesh = function (pad) {
    const r = baseRebuild.apply(this, arguments);
    if (pad.pathGroup) { pad.group.remove(pad.pathGroup); pad.pathGroup = null; }
    const p = TowerPaths.of(pad); if (!p) return r;
    if (!ringGeo) { ringGeo = new THREE.RingGeometry(2.15, 2.6, 6); ringGeo.rotateX(-Math.PI / 2); ringGeo.rotateY(Math.PI / 6); }
    const g = pad.pathGroup = new THREE.Group(), s = new THREE.Sprite(sign(p)), ring = new THREE.Mesh(ringGeo, ringMat[p.id] || (ringMat[p.id] = new THREE.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.75, depthWrite: false })));
    s.scale.setScalar(1.9); s.position.set(0, 7.4, 0); s.raycast = ring.raycast = () => {}; ring.position.y = 0.33; g.add(s, ring); pad.group.add(g);
    if (pad.pipGroup) { const m = gemMat[p.id] || (gemMat[p.id] = new THREE.MeshStandardMaterial({ color: p.color, emissive: p.color, emissiveIntensity: 0.7, roughness: 0.3, flatShading: true })); pad.pipGroup.children.forEach(c => { c.material = m; }); }
    return r;
  };

  // ---- the two buttons ----
  const st = document.createElement('style');
  st.textContent = `
#path-panel{position:absolute;left:50%;bottom:150px;transform:translateX(-50%);z-index:20;direction:rtl;width:min(94vw,440px);padding:8px 10px 10px;border-radius:16px;
 background:linear-gradient(180deg,rgba(38,27,18,.95),rgba(20,14,10,.97));border:2px solid #f5c542;color:#fff3d6;font:700 14px/1.3 system-ui,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.5);pointer-events:auto}
#path-panel.off{display:none}
body.path-open #power-card{display:none}
#path-panel .pp-t{display:flex;justify-content:space-between;align-items:center;margin:0 2px 7px;font-size:14px}
#path-panel .pp-t b{color:#fde047;font-size:15px}
#path-panel .pp-c{display:flex;gap:8px}
#path-panel button{font:inherit;color:inherit;text-align:right;cursor:pointer;border-radius:12px;padding:8px 9px 9px;border:2px solid var(--c);background:rgba(255,255,255,.06);min-height:92px;flex:1 1 0;min-width:0;white-space:normal;display:block;touch-action:manipulation}
#path-panel button>*{display:block;margin-bottom:3px}
#path-panel button:active{transform:scale(.97)}
#path-panel button i{font-style:normal;font-size:20px;line-height:1}
#path-panel button b{color:var(--c);font-size:15.5px}
#path-panel button small{font-size:12px;font-weight:600;color:#efe6d2;line-height:1.3}
#path-panel.poor button{opacity:.5;cursor:default}
.path-star{position:absolute;z-index:11;transform:translate(-50%,-50%);pointer-events:none;direction:ltr;background:#1c1410;border:2px solid #f5c542;border-radius:999px;color:#fde047;font:900 12px/1 system-ui,sans-serif;padding:4px 8px;white-space:nowrap}
@media (max-width:640px){#path-panel{bottom:124px}}`;
  document.head.appendChild(st);
  const panel = document.createElement('div'); panel.id = 'path-panel'; panel.className = 'off'; (document.getElementById('game-wrap') || document.body).appendChild(panel);
  let shown = null, key = '', engine = null; let knows = false; try { knows = localStorage.getItem('ks_paths_v1') === '1'; } catch (_) {}      // told until the first path ever
  const pick = i => { if (shown && engine && engine.state === 'playing' && engine.choosePath(shown, PATHS[shown.type][i].id)) { knows = true; try { localStorage.setItem('ks_paths_v1', '1'); } catch (_) {} } };
  panel.addEventListener('pointerdown', ev => { ev.stopPropagation(); });
  panel.addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) pick(+b.dataset.i); });
  window.addEventListener('keydown', ev => { if (ev.target && /^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) return; if (ev.code === 'KeyQ') pick(0); if (ev.code === 'KeyE') pick(1); });
  function ui(eng) {
    engine = eng; let near = null, bd = 4;
    if (eng.state === 'playing') for (const p of eng.pads) { if (!TowerPaths.open(p)) continue; const d = Math.hypot(eng.king.x - p.x, eng.king.z - p.z); if (d < bd) { bd = d; near = p; } }
    const cost = near ? TowerPaths.cost(near) : 0, rich = near && eng.coins >= cost, k = near ? `${near.id}|${rich}|${rich ? 0 : Math.ceil(cost - eng.coins)}` : '';
    if (k !== key) {
      key = k; shown = near; panel.classList.toggle('off', !near); document.body.classList.toggle('path-open', !!near);
      if (near) { panel.classList.toggle('poor', !rich);
        panel.innerHTML = `<div class="pp-t"><b>${near.label}: בוחרים דרך</b><span>${rich ? `🪙 ${cost}` : `חסרים ${Math.ceil(cost - eng.coins)} 🪙`}</span></div><div class="pp-c">` + PATHS[near.type].map((p, i) => `<button type="button" data-i="${i}" style="--c:${p.color}"><i>${p.icon}</i><b>${p.name}</b><small>${p.desc}</small></button>`).join('') + '</div>'; }
    }
    for (const p of eng.pads) {                                // a small star over a tower that can take a path right now
      const on = eng.state === 'playing' && p !== near && TowerPaths.open(p) && eng.coins >= TowerPaths.cost(p); let el = p.starEl;
      if (!on) { if (el && el._on) { el.style.display = 'none'; el._on = false; } continue; }
      if (!el) { el = p.starEl = document.createElement('div'); el.className = 'path-star'; el.textContent = `★ ${TowerPaths.cost(p)}`; eng.labelsLayer.appendChild(el); }
      if (!knows && !eng._pathTold) { eng._pathTold = true; eng.showBanner('⭐ מגדל מלא! תעמוד לידו ותבחר לו דרך', 4); }
      const s = eng.projectToScreen(p.x, p.y + 6.2, p.z); if (!s.inFront) { el.style.display = 'none'; el._on = false; continue; }
      if (!el._on) { el.style.display = 'block'; el._on = true; } const l = `${Math.round(s.x)}px`, t = `${Math.round(s.y)}px`; if (el._l !== l) el.style.left = el._l = l; if (el._t !== t) el.style.top = el._t = t;
    }
  }

  // the range ring and the power card of a tower with a path
  const baseRing = P.updateRangeRing;
  P.updateRangeRing = function (dt) {
    const near = this.rangeRing && this.rangeRing.pad; cur = near && near.path ? near : null;
    try { return baseRing.apply(this, arguments); } finally { cur = null; }
  };

  const baseReset = P.resetGame;
  P.resetGame = function () { clearAll(); this.curShot = null; this._pathTold = false; return baseReset.apply(this, arguments); };
  const baseUpdate = P.update;
  P.update = function (dt) {
    if (!scene && this.sceneMgr) scene = this.sceneMgr.scene;
    if (this.state === 'playing') step(this, dt);
    const r = baseUpdate.apply(this, arguments); this.curShot = null;
    ui(this);
    return r;
  };
})();
