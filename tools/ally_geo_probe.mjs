// Ally soldiers: shared geometries vs old (?allygeo=0). usage: node tools/ally_geo_probe.mjs <repoDir>
import { openSim } from './simcore.mjs';
const [,, repo = '.'] = process.argv;
const sim = await openSim(repo);
const run = async (qs) => {
  const ctx = await sim.browser.createBrowserContext(); const page = await ctx.newPage();
  await page.setRequestInterception(true);
  const T = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8');
  page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: T }) : r.continue());
  await page.evaluateOnNewDocument(() => { let x = 12345; Math.random = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
  const mapId = await page.evaluate(() => MapRegistry.all().find(m => JSON.stringify(m).includes('barracks')).id);
  await page.goto(`http://localhost:${sim.port}/?map=${mapId}${qs}`, { waitUntil: 'load' });
  await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000, polling: 200 }).catch(() => {});
  const out = await page.evaluate(() => { const e = window.__engine; e.loop = () => {}; e.restartActive(); GameRng.seed(5);
    const bs = e.pads.filter(p => p.type === 'barracks'); bs.forEach((p, i) => { p.level = Math.min(p.maxLevel, 1 + i); e.rebuildPadMesh(p); });
    let rows = [], t0 = performance.now();
    for (let f = 0; f < 900 && e.state === 'playing'; f++) { e.update(1 / 30); if (f % 30 === 0) rows.push(e.allies.length + ':' + e.allies.map(a => a.padId).join(',') + ':' + e.enemies.filter(x => !x.dead).length); }
    const geos = new Set(); e.allies.forEach(a => a.mesh.traverse(o => o.geometry && geos.add(o.geometry.uuid))); const sm = e.sceneMgr; sm.render(0); const img = sm.renderer.domElement.toDataURL("image/png"); return { img, geos: geos.size, mem: sm.renderer.info.memory.geometries, calls: sm.renderer.info.render.calls, tris: sm.renderer.info.render.triangles, n: bs.length, levels: bs.map(p => p.level), rows: rows.join('|'), maxAllies: Math.max(...rows.map(r => +r.split(':')[0])), ms: +(performance.now() - t0).toFixed(0) }; });
  await ctx.close(); return { ...out, errs };
};
const a = await run('&allygeo=0'), b = await run(process.env.SAME ? '&allygeo=0' : '');
(await import('fs')).writeFileSync('/root/work/ally_old.png', Buffer.from(a.img.split(',')[1], 'base64')); (await import('fs')).writeFileSync('/root/work/ally_new.png', Buffer.from(b.img.split(',')[1], 'base64'));
console.log(JSON.stringify({ geos: [a.geos, b.geos], mem: [a.mem, b.mem], calls: [a.calls, b.calls], tris: [a.tris, b.tris], map: 'barracks', pads: a.n, levels: a.levels, maxAllies: [a.maxAllies, b.maxAllies], same: a.rows === b.rows, ms: [a.ms, b.ms], errs: [...a.errs, ...b.errs] }));
await sim.close?.(); process.exit(0);
