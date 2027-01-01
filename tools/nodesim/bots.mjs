// The bot players of tools/simcore.mjs, for the browserless runner (same rules, same seeds, same numbers).
export async function prepare(g, seed) {
  const e = g.engine; e.loop = () => {}; await g.settle();
  e.restartActive(); e.globalTime = 0; e.payTickTimer = 0; e.bhTick = 0; e.lastFrame = 0; e.holoT = 0;
  __seed(seed * 7919 + 1); g.x('GameRng').seed(seed * 7919 + 1);
}
export function play(g, opt = {}) {
  const { strategy = 'strong', hpMult = null, trace = false, onStep = null, until = null, maxT = 2000 } = opt;
  const e = g.engine, X = g.x, GC = X('GameConfig'), TS = X('TOWER_STATS'), WL = X('WorldLayout'), WV = X('WAVES'), Rng = X('GameRng'), padPower = X('padPower');
  if (hpMult !== null) { X('MapRegistry').get(e.selectedMapId).hpMult = hpMult; if (WL.hpMult) WL.hpMult = hpMult; }
  const road = e.worldMap.roadSamples, KG = X('typeof Kingdom !== "undefined" && Kingdom.on ? Kingdom : null'), power = (p, L) => KG ? KG.power(p.type, L, p.x, p.z, KG.cur.W) : padPower(p.type, L, p.x, p.z, road, e.worldMap.totalLen);
  // tower paths (js/78): a path is worth about 20% of the tower per coin: a good player tops up every tower first (buying paths early loses) WAYS says which one the bot takes per tower type
  const TP = X('typeof TowerPaths === "undefined" ? null : TowerPaths'), WAYS = { ballista: 0, cannon: 1, mortar: 0, catapult: 0, magic: 0, frost: 0, ...(opt.ways || {}) };
  const ways = () => !TP || !TP.ON || opt.noWays ? [] : e.pads.filter(p => TS[p.type] && TP.open(p) && (!WAYS.only || WAYS.only === p.type)).map(p => { const cost = TP.cost(p); return { p, cost, way: X('PATHS')[p.type][WAYS[p.type]].id, value: power(p, p.level) * (WAYS.k || 0.2) / cost }; });
  const actions = () => e.pads.filter(p => TS[p.type] && p.level < p.maxLevel).map(p => ({ p, cost: p.costs[p.level], gain: power(p, p.level + 1) - power(p, p.level) })).map(a => ({ ...a, value: a.gain / a.cost })).concat(ways());
  let singlePad = null;
  if (strategy === 'single') { let best = -1; for (const p of e.pads.filter(p => TS[p.type])) { const total = p.costs.slice(p.level).reduce((a, b) => a + b, 0) || 1, v = (power(p, p.maxLevel) - power(p, p.level)) / total; if (v > best) { best = v; singlePad = p; } } }
  const mine = e.pads.find(p => p.type === 'goldmine'), mineTo = strategy === 'strong' ? 1 : 0, mineFrom = 2;
  const buy = () => { if (strategy === 'nothing') return; let a;
    if (mine && mine.level < mineTo && e.waveIndex + 1 >= mineFrom && e.coins >= mine.costs[mine.level]) { e.coins -= mine.costs[mine.level]; mine.level++; e.rebuildPadMesh(mine); }
    if (mine && mine.level < mineTo && e.waveIndex + 1 >= mineFrom) return;
    if (strategy === 'single') a = singlePad.level < singlePad.maxLevel ? { p: singlePad, cost: singlePad.costs[singlePad.level] } : null; else a = actions().sort((x, y) => y.value - x.value)[0];
    if (a && a.way) { if (e.coins >= a.cost) e.choosePath(a.p, a.way); return; }
    if (a && e.coins >= a.cost) { e.coins -= a.cost; a.p.level++; e.rebuildPadMesh(a.p); } };
  const MR = GC.ABILITIES.meteor.radius, L = e.worldMap.totalLen, dt = 0.05; let ready = 0, t = 0;
  const abil = () => { const alive = e.enemies.filter(x => !x.dead); if (!alive.length) return; const A = e.abilities, strong = strategy === 'strong';
    if (A.ready('meteor')) ready += dt; else ready = 0;
    if (A.ready('meteor') && (strong || ready >= 1.5)) { let best = null, bn = 0; for (const a of alive) { const n = alive.filter(b => Math.hypot(a.x - b.x, a.z - b.z) <= MR * 0.7).length + (a.def.isBoss ? 5 : 0); if (n > bn) { bn = n; best = a; } }
      if (best && bn >= (strong ? 4 : 6)) { const a = Rng.random() * Math.PI * 2, r = strong ? 0 : Rng.random() * 2.5; A.castMeteorAt(best.x + Math.cos(a) * r, best.z + Math.sin(a) * r); } }
    if (A.ready('freeze')) { const near = alive.filter(x => x.dist > L * 0.65).length, boss = alive.some(x => x.def.isBoss && x.dist > L * 0.6); if (near >= 8 || boss) A.castFreeze(); } };
  const tr = []; const snap = () => [t.toFixed(2), e.waveIndex, Math.round(e.coins), +e.castleHp.toFixed(2), e.enemies.filter(x => !x.dead).map(x => `${x.type}:${x.hp.toFixed(1)}@${x.dist.toFixed(2)}`).join(',')].join('|');
  while (t < maxT && e.state === 'playing') { buy(); if (strategy === 'active' || strategy === 'strong') abil(); e.update(dt); t += dt; if (trace && Math.round(t / dt) % 20 === 0) tr.push(snap()); if (onStep) onStep(t); if (until && until(e, t)) break; }
  return { state: e.state, wave: e.state === 'victory' ? WV.length : e.waveIndex + 1, castle: Math.round(e.castleHp), t: Math.round(t), gold: e.totalGold, coins: e.coins, trace: tr };
}
// Skips drawing-only work (bones, minimap, labels, sparks). Same game: the state trace hash must not change (checked 2026-12-29).
export function fast(g) {
  const e = g.engine, P = Object.getPrototypeOf(e), T = g.x('THREE');
  T.AnimationMixer.prototype.update = function () { return this; };
  e.minimap.render = () => {}; e.input.drawJoystick = () => {}; e.updateHud = () => {}; e.sceneMgr.updateCamera = () => {}; e.updateRangeRing = () => {}; e.updateCorpses = () => { e.corpses.length && e.corpses.forEach(c => e.entityLayer.remove(c.e.mesh)); e.corpses = []; };
  const o = { x: 0, y: 0, inFront: false }; e.projectToScreen = () => o;
  P.spawnFloat = () => {}; P.spawnParticles = () => {}; e.showBanner = () => {}; e.abilities.render = () => {};
  const M = T.Object3D.prototype; M.updateMatrixWorld = function () {}; e.fx.update = () => {};
}
