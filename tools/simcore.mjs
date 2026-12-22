// Shared headless game runner for the balance tools (see docs/BALANCE.md).
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const here = path.dirname(new URL(import.meta.url).pathname);
const THREE_JS = fs.readFileSync(path.join(here, 'node_modules/three/build/three.min.js'));
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'};

export async function openSim(repo) {
  const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
    const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
    if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
    res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
  const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: 'shell' });
  return { browser, srv, port: srv.address().port, close: async () => { await browser.close(); srv.close(); } };
}

// strategy: 'nothing' | 'single' | 'greedy' | 'active' (greedy + uses the king's abilities). hpMult: overrides the map's hpMult when given.
export async function runGame(sim, { mapIdx = 0, strategy = 'greedy', hpMult = null, wantTable = false, mineLevel = 0, seed = null }) {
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
  await page.goto(`http://localhost:${sim.port}/?map=${mapId}`, {waitUntil:'load'});
  // Seeded: stop the real frame loop at once. Before this the game ran for however long the page took (load wait, 800 ms),
  // and state that resetGame does not clear depended on that wall-clock time, so seed 1 could play two different games.
  if (seed !== null) await page.evaluate(() => { window.__engine.loop = () => {}; });
  await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); }); await new Promise(r => setTimeout(r, 800));
  if (seed !== null) { // same start every time: all models in (rigged vs fallback enemies differ), then a fresh battle
    await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 30000 }).catch(() => {});
    await page.evaluate(() => { const e = window.__engine; e.loop = () => {}; e.restartActive(); });
  }
  const res = await page.evaluate((strategy, wantTable, hpMult, mineLevel, seed) => {
    if (seed !== null) window.__seed(seed * 7919 + 1); // restart the stream here: the real frames before this point vary run to run
    if (hpMult !== null) MapRegistry.get(window.__engine.selectedMapId).hpMult = hpMult;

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
        if (best && bestN >= (strong ? 4 : 6)) { const a = Math.random() * Math.PI * 2, r = strong ? 0 : Math.random() * 2.5; e.abilities.castMeteorAt(best.x + Math.cos(a) * r, best.z + Math.sin(a) * r); stats.meteor++; }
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
    while (t < 2000 && e.state === 'playing') {
      buy();
      if (strategy === 'active' || strategy === 'strong') useAbilities();
      e.update(dt); t += dt;
      if (e.waveIndex > lastWave) { hpAtWave.push(Math.round(e.castleHp)); goldAtWave.push(e.totalGold); lastWave = e.waveIndex; }
    }
    const m = MapRegistry.get(e.selectedMapId);
    const maxPower = Math.round(e.pads.filter(p => TOWER_STATS[p.type]).reduce((s, p) => s + power(p, p.maxLevel), 0));
    return { map: `${m.name} / ${m.difficulty} hpMult ${MapRegistry.get(e.selectedMapId).hpMult}`, state: e.state, wave: e.state === 'victory' ? WAVES.length : e.waveIndex + 1,
      castle: Math.round(e.castleHp), hpAtWave, goldAtWave, log, table, maxPower,
      abilityUses: stats, finalPower: Math.round(e.pads.reduce((s, p) => s + power(p, p.level), 0)) };
  }, strategy, wantTable, hpMult, mineLevel, seed);
  await page.close(); if (ctx) await ctx.close();
  res.errs = errs;
  return res;
}
