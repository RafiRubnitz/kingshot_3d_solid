// Calibrates each map's enemy HP multiplier (hpMult in js/01b_maps.js).
// usage: [RUNS=3] [SEED_BASE=0] node tools/calibrate.mjs <repoDir> [mapIndex ...]
// For each map, searches the hpMult at which the active player (greedy builds + abilities) wins with the castle
// HP share set for the map's difficulty label (TARGET below), averaging RUNS games per step.
// Since 2026-12-20 the calibration player is 'strong' (Rafi: the game was easy for a real player): it aims the meteor
// true and at once, and takes the gold mine in wave 2. Its target is about 2 stars, so 3 stars needs better than it.
import { openSim, runGame } from './simcore.mjs';
const TARGET = { 'קל': 0.6, 'רגיל': 0.5, 'בינוני': 0.42, 'קשה': 0.32, 'אפי': 0.2 };
const RUNS = +(process.env.RUNS || 3), STEPS = +(process.env.STEPS || 5);
// BRACKET="0.5,1.2" searches between those multiples of each map's current hpMult instead of 0.6..6.0
// (fewer steps for the same precision when the change is small; Dec 24).
import fs from 'fs';
const BR = process.env.BRACKET ? process.env.BRACKET.split(',').map(Number) : null;
const curHp = (() => { const r = (process.argv[2] || '.'); const a = fs.readFileSync(r + '/js/01_config.js', 'utf8'), b = fs.readFileSync(r + '/js/01b_maps.js', 'utf8');
  return [+(/hpMult: ([\d.]+)/.exec(b) || [0, 1])[1], ...[...b.matchAll(/"hpMult": ([\d.]+)/g)].map(m => +m[1])]; })();
// Seeded (2026-12-22): every step plays the same RUNS games (seeds 1..RUNS), so two hpMult values are compared on
// the same lanes and speeds and the search moves one way only. SEED_BASE=10 picks another set of games.
const SEED_BASE = +(process.env.SEED_BASE || 0);
const [repo, ...maps] = process.argv.slice(2);
const sim = await openSim(repo);
const idxs = maps.length ? maps.map(Number) : [0,1,2,3,4,5,6,7,8,9];
const score = r => r.state === 'victory' ? r.castle / 250 : -(9 - r.wave + 1) / 9; // <0 means lost
for (const mapIdx of idxs) {
  let lo = BR ? curHp[mapIdx] * BR[0] : 0.6, hi = BR ? curHp[mapIdx] * BR[1] : 6.0, label = '', name = '';
  for (let s = 0; s < STEPS; s++) {
    const mid = (lo + hi) / 2; let tot = 0;
    for (let k = 0; k < RUNS; k++) { const r = await runGame(sim, { mapIdx, strategy: 'strong', hpMult: mid, seed: SEED_BASE + k + 1 }); tot += score(r); [name, label] = r.map.split(' / '); }
    const avg = tot / RUNS; const target = TARGET[label.split(' ')[0]] ?? 0.4;
    if (avg > target) lo = mid; else hi = mid;
  }
  const mult = +((lo + hi) / 2).toFixed(2);
  const g = await runGame(sim, { mapIdx, strategy: 'strong', hpMult: mult, seed: SEED_BASE + 1 });
  const a = await runGame(sim, { mapIdx, strategy: 'active', hpMult: mult, seed: SEED_BASE + 1 });
  const n = await runGame(sim, { mapIdx, strategy: 'nothing', hpMult: mult, seed: SEED_BASE + 1 });
  const o = await runGame(sim, { mapIdx, strategy: 'single', hpMult: mult, seed: SEED_BASE + 1 });
  const fmt = r => r.state === 'victory' ? `win ${r.castle}/250` : `lose w${r.wave}`;
  console.log(`${mapIdx} ${name} [${label.split(' ')[0]}] hpMult=${mult}  strong ${fmt(g)} | active ${fmt(a)} | single ${fmt(o)} | nothing ${fmt(n)}`);
}
await sim.close();
