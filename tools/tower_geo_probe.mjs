// Tower parts: shared geometries vs old (?towergeo=0). usage: [SAME=1] node tools/tower_geo_probe.mjs <repoDir> [outDir]
// Builds every pad of map 0 at every level, restarts 3 times, then compares GPU geometry count, draw calls and the frame.
import { openSim } from './simcore.mjs';
import fs from 'fs';
const [,, repo = '.', outDir = '/root/work'] = process.argv;
const sim = await openSim(repo);
const T = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8');
const run = async (qs) => {
  const ctx = await sim.browser.createBrowserContext(); const page = await ctx.newPage();
  await page.setRequestInterception(true);
  page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: T }) : r.continue());
  await page.evaluateOnNewDocument(() => { let x = 12345; Math.random = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
  const mapId = await page.evaluate(() => MapRegistry.all()[0].id);
  await page.goto(`http://localhost:${sim.port}/?map=${mapId}${qs}`, { waitUntil: 'load' });
  await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000, polling: 200 }).catch(() => {});
  const out = await page.evaluate(() => { const e = window.__engine; e.loop = () => {}; const sm = e.sceneMgr;
    for (let r = 0; r < 4; r++) { e.restartActive(); for (const p of e.pads) for (let l = 1; l <= p.maxLevel; l++) { p.level = l; e.rebuildPadMesh(p); } sm.render(0); }
    const geos = new Set(); e.pads.forEach(p => p.structMesh && p.structMesh.traverse(o => o.geometry && geos.add(o.geometry.uuid)));
    sm.render(0); const img = sm.renderer.domElement.toDataURL('image/png');
    return { img, geos: geos.size, mem: sm.renderer.info.memory.geometries, calls: sm.renderer.info.render.calls, tris: sm.renderer.info.render.triangles, pads: e.pads.length }; });
  await ctx.close(); return { ...out, errs };
};
const a = await run('&towergeo=0'), b = await run(process.env.SAME ? '&towergeo=0' : '');
fs.writeFileSync(outDir + '/tg_old.png', Buffer.from(a.img.split(',')[1], 'base64')); fs.writeFileSync(outDir + '/tg_new.png', Buffer.from(b.img.split(',')[1], 'base64'));
console.log(JSON.stringify({ towerGeos: [a.geos, b.geos], gpuGeometries: [a.mem, b.mem], calls: [a.calls, b.calls], tris: [a.tris, b.tris], pads: a.pads, errs: [...a.errs, ...b.errs] }));
await sim.close?.(); process.exit(0);
