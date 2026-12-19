// Calibrates each map's enemy HP multiplier (hpMult in js/01b_maps.js).
// usage: node tools/calibrate.mjs <repoDir> [mapIndex ...]
// For each map, searches the hpMult at which the active player (greedy builds + abilities) wins with the castle
// HP share set for the map's difficulty label (TARGET below), averaging RUNS games per step.
import { openSim, runGame } from './simcore.mjs';
const TARGET = { 'קל': 0.7, 'רגיל': 0.45, 'בינוני': 0.35, 'קשה': 0.25, 'אפי': 0.12 };
const RUNS = 1, STEPS = 5;
const [repo, ...maps] = process.argv.slice(2);
const sim = await openSim(repo);
const idxs = maps.length ? maps.map(Number) : [0,1,2,3,4,5,6,7,8,9];
const score = r => r.state === 'victory' ? r.castle / 250 : -(9 - r.wave + 1) / 9; // <0 means lost
for (const mapIdx of idxs) {
  let lo = 0.4, hi = 4.0, label = '', name = '';
  for (let s = 0; s < STEPS; s++) {
    const mid = (lo + hi) / 2; let tot = 0;
    for (let k = 0; k < RUNS; k++) { const r = await runGame(sim, { mapIdx, strategy: 'active', hpMult: mid }); tot += score(r); [name, label] = r.map.split(' / '); }
    const avg = tot / RUNS; const target = TARGET[label.split(' ')[0]] ?? 0.4;
    if (avg > target) lo = mid; else hi = mid;
  }
  const mult = +((lo + hi) / 2).toFixed(2);
  const g = await runGame(sim, { mapIdx, strategy: 'active', hpMult: mult });
  const n = await runGame(sim, { mapIdx, strategy: 'nothing', hpMult: mult });
  const o = await runGame(sim, { mapIdx, strategy: 'single', hpMult: mult });
  const fmt = r => r.state === 'victory' ? `win ${r.castle}/250` : `lose w${r.wave}`;
  console.log(`${mapIdx} ${name} [${label.split(' ')[0]}] hpMult=${mult}  active ${fmt(g)} | single ${fmt(o)} | nothing ${fmt(n)}`);
}
await sim.close();
