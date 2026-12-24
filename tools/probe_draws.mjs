// Which parts of the scene cost draw calls: visible meshes grouped by their top two ancestors (names or the file that built them).
// usage: node tools/probe_draws.mjs <repoDir>   (today's map, start of the battle, all pads built to level 2)
import { openSim } from './simcore.mjs';
const sim = await openSim(process.argv[2] || '.');
const page = await sim.browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const THREE_JS = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000 }).catch(() => {});
await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); });
await new Promise(r => setTimeout(r, 1500));
const out = await page.evaluate((DEPTH) => {
  const e = window.__engine; e.loop = () => {}; e.restartActive();
  e.pads.filter(p => TOWER_STATS[p.type]).forEach(p => { p.level = Math.min(p.maxLevel, 2); e.rebuildPadMesh(p); });
  for (let i = 0; i < 300; i++) e.update(1 / 30);
  const sm = e.sceneMgr; sm.render(1 / 30);
  const r = sm.renderer; r.info.autoReset = false; r.info.reset(); sm.render(1 / 30);
  const total = r.info.render.calls;
  const by = {};
  const names = new Map();
  for (const [obj, pre] of [[e, 'e.'], [e.worldMap, 'wm.'], [sm, 'sm.']]) for (const k of Object.keys(obj)) { const v = obj[k]; if (v && v.isObject3D && !names.has(v)) names.set(v, pre + k); }
  e.pads.forEach(p => { if (p.group) names.set(p.group, 'pad:' + p.type); });
  const label = o => names.get(o) || o.name || o.type;
  sm.scene.traverse(o => {
    if (!(o.isMesh || o.isSprite || o.isPoints || o.isLine)) return;
    for (let p = o; p; p = p.parent) if (!p.visible) return;
    const chain = []; for (let p = o; p && p !== sm.scene; p = p.parent) chain.unshift(p);
    const k = chain.slice(0, DEPTH).map(label).join(' > ') + (o.isInstancedMesh ? ' [inst]' : '');
    by[k] = by[k] || { n: 0, shadow: 0, tris: 0 }; by[k].n++; if (o.castShadow) by[k].shadow++;
    const g = o.geometry; if (g) by[k].tris += ((g.index ? g.index.count : (g.attributes.position ? g.attributes.position.count : 0)) / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return { total, rows: Object.entries(by).sort((a, b) => b[1].n - a[1].n).slice(0, 30).map(([k, v]) => `${v.n}\t${v.shadow}\t${Math.round(v.tris)}\t${k}`) };
}, +(process.env.DEPTH || 3));
console.log('draw calls (main+shadow+post):', out.total); console.log('meshes\tshadow\ttris\twhere'); console.log(out.rows.join('\n'));
await sim.close();
