// Shared headless game runner for the balance tools (see docs/BALANCE.md).
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const here = path.dirname(new URL(import.meta.url).pathname);
// three.js object ids (generateUUID) draw 4 Math.random numbers per new mesh/material. How many objects get made
// varies run to run (visual pools, async model clones), which shifted the seeded gameplay stream (2026-12-22),
// so in the tools ids come from a counter and gameplay keeps Math.random to itself.
const UUID_OLD = 'function ct(){const t=4294967295*Math.random()|0,e=4294967295*Math.random()|0,n=4294967295*Math.random()|0,i=4294967295*Math.random()|0;';
const UUID_NEW = 'let __uidN=0;const __uidR=()=>Math.imul(++__uidN,2654435761)>>>0;function ct(){const t=__uidR()|0,e=__uidR()|0,n=__uidR()|0,i=__uidR()|0;';
const THREE_SRC = fs.readFileSync(path.join(here, 'node_modules/three/build/three.min.js'), 'utf8');
if (!THREE_SRC.includes(UUID_OLD)) throw new Error('three.min.js: generateUUID not found, update simcore.mjs');
const THREE_JS = THREE_SRC.replace(UUID_OLD, UUID_NEW);
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'};

export async function openSim(repo) {
  const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
    const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
    if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
    res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: 'shell', protocolTimeout: 900000 });
  return { browser, srv, port: srv.address().port, close: async () => { await browser.close(); srv.close(); } };
}

// strategy: 'nothing' | 'single' | 'greedy' | 'active' (greedy + uses the king's abilities). hpMult: overrides the map's hpMult when given.
export async function runGame(sim, { mapIdx = 0, plan = null, strategy = 'greedy', hpMult = null, wantTable = false, mineLevel = 0, seed = null, trace = false }) {
  // Each game in its own fresh browser context (2026-12-22): localStorage (onboarding, daily best, streak, perf step)
  // used to carry over from earlier games in the same sim, so the same seed played a different game later in a run.
  const ctx = seed !== null ? await sim.browser.createBrowserContext() : null;
  const page = await (ctx || sim.browser).newPage();
  // seed: same number = same game (lanes, speeds, meteor misses), so runs can be compared without noise (2026-12-22).
  if (seed !== null) await page.evaluateOnNewDocument(sd => { window.__seed = sd => { let a = (sd >>> 0) || 1; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; window.__seed(sd); }, seed);
  await page.setRequestInterception(true);
  page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${sim.port}/`, {waitUntil:'load'});
  const mapId = await page.evaluate(i => MapRegistry.all()[+i].id, mapIdx);
  await page.goto(`http://localhost:${sim.port}/?map=${mapId}${plan ? '&plan=' + plan : ''}`, {waitUntil:'load'});
  // Seeded: stop the real frame loop at once. Before this the game ran for however long the page took (load wait, 800 ms),
  // and state that resetGame does not clear depended on that wall-clock time, so seed 1 could play two different games.
  if (seed !== null) await page.evaluate(() => { window.__engine.loop = () => {}; });
  await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); }); await new Promise(r => setTimeout(r, 800));
  if (seed !== null) { // same start every time: all models in (rigged vs fallback enemies differ), then a fresh battle
    await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => { const e = window.__engine; e.loop = () => {}; e.restartActive();
      // clocks that resetGame keeps: they held the few real frames before the loop stopped, a different amount every run
      e.globalTime = 0; e.payTickTimer = 0; e.bhTick = 0; e.lastFrame = 0; e.holoT = 0; });
  }
  const res = await page.evaluate((strategy, wantTable, hpMult, mineLevel, seed, trace) => {
    if (seed !== null) { window.__seed(seed * 7919 + 1); GameRng.seed(seed * 7919 + 1); } // restart both streams here: the real frames before this point vary run to run
    if (hpMult !== null) { MapRegistry.get(window.__engine.selectedMapId).hpMult = hpMult; if (WorldLayout.hpMult) WorldLayout.hpMult = hpMult; }

    const e = window.__engine; e.loop = () => {};
    const road = e.worldMap.roadSamples;
    const power = (pad, L) => padPower(pad.type, L, pad.x, pad.z, road, e.worldMap.totalLen);
    const table = wantTable ? e.pads.filter(p => TOWER_STATS[p.type]).map(p => ({
      pad: p.id, type: p.type, start: p.level,
      levels: [1, 2, 3].map(L => ({ L, cost: p.costs[L - 1], power: Math.round(power(p, L)) }))
    })) : null;
    const actions = () => e.pads.filter(p => TOWER_STATS[p.type] && p.level < p.maxLevel)
      .map(p => ({ p, cost: p.costs[p.level], gain: power(p, p.level + 1) - power(p, p.level) }))
      .map(a => ({ ...a, value: a.gain / a.cost }));
    let singlePad = null;
    if (strategy === 'single') {
      let best = -1;
      for (const p of e.pads.filter(p => TOWER_STATS[p.type])) {
        const total = p.costs.slice(p.level).reduce((a, b) => a + b, 0) || 1;
        const v = (power(p, p.maxLevel) - power(p, p.level)) / total;
        if (v > best) { best = v; singlePad = p; }
      }
    }
    const [mineTo, mineFrom] = String(mineLevel || (strategy === 'strong' ? '1@2' : 0)).split('@').map(Number), mine = e.pads.find(p => p.type === 'goldmine');
    const buy = () => {
      if (strategy === 'nothing') return;
      let a;
      if (mine && mine.level < mineTo && e.waveIndex + 1 >= (mineFrom || 1) && e.coins >= mine.costs[mine.level]) { e.coins -= mine.costs[mine.level]; mine.level += 1; e.rebuildPadMesh(mine); log.push(`w${e.waveIndex + 1}:mine->L${mine.level}`); }
      if (mine && mine.level < mineTo && e.waveIndex + 1 >= (mineFrom || 1)) return; // greedy player saves for the mine first
      if (strategy === 'single') a = singlePad.level < singlePad.maxLevel ? { p: singlePad, cost: singlePad.costs[singlePad.level] } : null;
      else a = actions().sort((x, y) => y.value - x.value)[0];
      if (a && e.coins >= a.cost) { e.coins -= a.cost; a.p.level += 1; e.rebuildPadMesh(a.p); log.push(`w${e.waveIndex + 1}:${a.p.id}->L${a.p.level}`); }
    };
    // A reasonable active player (dt below is the loop's step): aims the meteor at the biggest cluster (6+ enemies, or any boss);
    // freezes when 8+ enemies are on the last third of the road or a boss is close.
    const MR = GameConfig.ABILITIES.meteor.radius, L = e.worldMap.totalLen;
    const useAbilities = () => {
      const alive = e.enemies.filter(x => !x.dead);
      if (!alive.length) return;
      // human-ish: waits ~1.5 s after the meteor is ready, and misses the aim point by up to 2.5 units
      if (e.abilities.ready('meteor')) meteorReadyFor += dt; else meteorReadyFor = 0;
      const strong = strategy === 'strong'; // strong human: casts at once, aims true, uses it on smaller groups too, takes the gold mine in wave 2
      if (e.abilities.ready('meteor') && (strong || meteorReadyFor >= 1.5)) {
        let best = null, bestN = 0;
        for (const a of alive) { const n = alive.filter(b => Math.hypot(a.x - b.x, a.z - b.z) <= MR * 0.7).length + (a.def.isBoss ? 5 : 0); if (n > bestN) { bestN = n; best = a; } }
        if (best && bestN >= (strong ? 4 : 6)) { const a = GameRng.random() * Math.PI * 2, r = strong ? 0 : GameRng.random() * 2.5; e.abilities.castMeteorAt(best.x + Math.cos(a) * r, best.z + Math.sin(a) * r); stats.meteor++; }
      }
      if (e.abilities.ready('freeze')) {
        const near = alive.filter(x => x.dist > L * 0.65).length, boss = alive.some(x => x.def.isBoss && x.dist > L * 0.6);
        if (near >= 8 || boss) { e.abilities.castFreeze(); stats.freeze++; }
      }
    };
    const stats = { meteor: 0, freeze: 0 }; let meteorReadyFor = 0;
    // The king stays at his start spot and his crossbow fires, like a player who doesn't walk around.
    const log = []; const hpAtWave = []; const goldAtWave = [];
    const dt = 0.05; let t = 0; let lastWave = 0;
    // trace: one line of game state per sim second, to find where two same-seed games part (tools/diff_seed.mjs)
    const tr = []; const snap = () => [t.toFixed(2), e.waveIndex, Math.round(e.coins), +e.castleHp.toFixed(2), e.enemies.filter(x => !x.dead).map(x => `${x.def.id || x.type}:${x.hp.toFixed(1)}@${x.dist.toFixed(2)}`).join(',')].join('|');
    let rc = 0; const sites = {};
    if (trace) { const r0 = GameRng.random.bind(GameRng); GameRng.random = () => { rc++; const st = (new Error().stack || '').split('\n')[2] || ''; const k = st.replace(/.*\/js\//, '').replace(/\)$/, ''); sites[k] = (sites[k] || 0) + 1; return r0(); }; }
    const snapR = () => { const x = rc + ':' + Object.entries(sites).sort().map(([k, v]) => k + '=' + v).join(';'); rc = 0; for (const k in sites) delete sites[k]; return x; };
    if (trace) tr.push('start|' + snap() + '|' + JSON.stringify(Object.keys(e).filter(k => typeof e[k] === 'number').map(k => k + '=' + e[k])));
    while (t < 2000 && e.state === 'playing') {
      buy();
      if (strategy === 'active' || strategy === 'strong') useAbilities();
      e.update(dt); t += dt;
      if (trace && Math.round(t / dt) % 20 === 0) tr.push(snap() + '#' + snapR());
      if (e.waveIndex > lastWave) { hpAtWave.push(Math.round(e.castleHp)); goldAtWave.push(e.totalGold); lastWave = e.waveIndex; }
    }
    const m = MapRegistry.get(e.selectedMapId);
    const maxPower = Math.round(e.pads.filter(p => TOWER_STATS[p.type]).reduce((s, p) => s + power(p, p.maxLevel), 0));
    return { map: `${m.name} / ${m.difficulty} hpMult ${MapRegistry.get(e.selectedMapId).hpMult}`, state: e.state, wave: e.state === 'victory' ? WAVES.length : e.waveIndex + 1,
      castle: Math.round(e.castleHp), hpAtWave, goldAtWave, log, table, maxPower,
      abilityUses: stats, trace: trace ? tr : undefined, finalPower: Math.round(e.pads.reduce((s, p) => s + power(p, p.level), 0)) };
  }, strategy, wantTable, hpMult, mineLevel, seed, trace);
  await page.close(); if (ctx) await ctx.close();
  res.errs = errs;
  return res;
}
