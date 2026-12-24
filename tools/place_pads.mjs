// Moves tower pads out of the central plateau to spots beside the road (Rafi Dec 24: "towers more on the route").
// Keeps the KEEP tower pads nearest the castle where they are, and every non-tower pad (barricade, castle upgrade,
// gold mine). Each moved pad goes to the free spot beside the road (centre 8.5..11 m from the road centre line,
// both sides) that adds the most road coverage at level-1 range, preferring road not yet covered by other pads,
// so towers spread along the whole route. Prints JSON {mapId: {padId: [bx, bz]}} (map units).
// usage: node tools/place_pads.mjs . [mapIndex ...] > /tmp/pads.json
import { openSim } from './simcore.mjs';
import fs from 'fs';
const KEEP = +(process.env.KEEP || 2);
const sim = await openSim(process.argv[2] || '.');
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const page = await sim.browser.newPage();
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
const want = process.argv.slice(3).map(Number), out = {};
for (let i = 0; i < 10; i++) {
  if (want.length && !want.includes(i)) continue;
  await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
  const id = await page.evaluate(k => MapRegistry.all()[k].id, i);
  await page.goto(`http://localhost:${sim.port}/?map=${id}&river=0`, { waitUntil: 'load' });
  out[id] = await page.evaluate((KEEP) => {
    const e = window.__engine, w = e.worldMap, L = WorldLayout, S = SCALE;
    const road = w.roadDense || w.roadSamples, p = L.plateau, rp = L.ramp, c = L.castle;
    const sp = w.curve.getPointAt(0);
    const isTower = t => !!TOWER_STATS[t] || t === 'barracks';
    const pads = L.initialPads.map(pd => ({ ...pd }));
    const towers = pads.filter(pd => isTower(pd.type));
    const cd = pd => Math.hypot(pd.bx * S - c.x, pd.bz * S - c.z);   // WorldLayout is in world units, pads in map units
    const keep = new Set(towers.filter(pd => pd.zone === 'plateau').sort((a, b) => cd(a) - cd(b)).slice(0, KEEP).map(pd => pd.id));
    const fixed = pads.filter(pd => !isTower(pd.type) || keep.has(pd.id)).map(pd => [pd.bx * S, pd.bz * S]);
    const range = t => TOWER_STATS[t] ? towerStat(t, 'range', 1) : 18;
    const cov = new Float32Array(road.length);
    const addCov = (x, z, r) => { for (let k = 0; k < road.length; k++) if (Math.hypot(road[k].x - x, road[k].z - z) <= r) cov[k]++; };
    for (const pd of pads.filter(pd => isTower(pd.type) && keep.has(pd.id))) addCov(pd.bx * S, pd.bz * S, range(pd.type));
    const roadD = (x, z) => { let m = Infinity; for (const r of road) m = Math.min(m, Math.hypot(r.x - x, r.z - z)); return m; };
    const cand = [];
    for (let x = -L.halfW + 5; x <= L.halfW - 5; x += 0.75) for (let z = -L.halfD + 5; z <= L.halfD - 5; z += 0.75) {
      const dx = Math.max(p.minX - x, 0, x - p.maxX), dz = Math.max(p.minZ - z, 0, z - p.maxZ);
      if (Math.hypot(dx, dz) < 4) continue;                                     // off the plateau and its wall
      const rx = Math.max(Math.abs(x - rp.xCenter) - rp.halfWidth, 0), rz = Math.max(rp.zTop - z, 0, z - rp.zBottom);
      if (Math.hypot(rx, rz) < 5) continue;                                     // clear of the ramp
      if (Math.hypot(x - sp.x, z - sp.z) < 14) continue;                        // clear of the enemy gate
      if (w.hasPond && Math.hypot(x + 42, z - 33) < 13) continue;                // clear of the pond
      const rd = roadD(x, z); if (rd < 8.5 || rd > 11) continue;                 // beside the road, never on it
      cand.push([Math.round(x / S * 4) / 4, Math.round(z / S * 4) / 4, x, z]);
    }
    const placed = [...fixed], res = {};
    const moving = towers.filter(pd => !keep.has(pd.id)).sort((a, b) => range(b.type) - range(a.type));
    for (const pd of moving) {
      const r = range(pd.type); let best = null, bs = -1;
      for (const [bx, bz, x, z] of cand) {
        if (placed.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 8.5)) continue;
        let s = 0; for (let k = 0; k < road.length; k++) if (Math.hypot(road[k].x - x, road[k].z - z) <= r) s += 1 / (1 + 2 * cov[k]);
        if (s > bs) { bs = s; best = [bx, bz, x, z]; }
      }
      if (!best) continue;
      placed.push([best[2], best[3]]); addCov(best[2], best[3], r);
      res[pd.id] = [best[0], best[1]];
    }
    return { keep: [...keep], moved: res, total: towers.length };
  }, KEEP);
  console.error(i, id, 'kept', out[id].keep.join(','), 'moved', Object.keys(out[id].moved).length, '/', out[id].total);
}
console.log(JSON.stringify(out));
await sim.close();
