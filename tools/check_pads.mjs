// Every tower pad must reach the road: prints, per map and pad, the level-1 range, the distance to the
// nearest road point and how much road (m) is in range at level 1. Flags pads that cover under MIN metres.
// usage: node tools/check_pads.mjs . [mapIndex ...]
import { openSim } from './simcore.mjs';
const MIN = 25;
const sim = await openSim(process.argv[2] || '.');
import fs from 'fs';
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const page = await sim.browser.newPage();
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
const want = process.argv.slice(3).map(Number);
for (let i = 0; i < 10; i++) {
  if (want.length && !want.includes(i)) continue;
  await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
  const id = await page.evaluate(k => MapRegistry.all()[k].id, i);
  await page.goto(`http://localhost:${sim.port}/?map=${id}`, { waitUntil: 'load' });
  const rows = await page.evaluate(() => {
    const e = window.__engine, road = e.worldMap.roadSamples, step = e.worldMap.totalLen / road.length;
    return e.pads.filter(p => TOWER_STATS[p.type] || p.type === 'barracks').map(p => {
      const r = TOWER_STATS[p.type] ? towerStat(p.type, 'range', 1) : 18; // barracks: allies chase enemies within 18 of where they spawn (pad z + 2.5)
      const pz = p.z + (TOWER_STATS[p.type] ? 0 : 2.5);
      let near = Infinity, inR = 0;
      for (const s of road) { const d = Math.hypot(s.x - p.x, s.z - pz); near = Math.min(near, d); if (d <= r) inR++; }
      return { id: p.id, type: p.type, range: +r.toFixed(1), near: +near.toFixed(1), cover: Math.round(inR * step) };
    });
  });
  for (const r of rows) console.log(`${i} ${id} ${r.id} ${r.type} range ${r.range} nearRoad ${r.near} cover ${r.cover}m${r.cover < MIN ? '  <-- BAD' : ''}`);
}
await sim.close();
