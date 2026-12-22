// Seed-grid calibration for one map (2026-12-22): plays the strong bot at a few hpMult values on the same seeds,
// prints each game, the average score per value, and the hpMult where a straight line between the two values
// around the map's target crosses it. More reliable than calibrate.mjs's 5-step search on 3 seeds, because the
// game is chaotic near the win/lose edge (a small hpMult change flips single seeds).
// usage: [SEEDS=6] node tools/grid.mjs <repoDir> <mapIdx> <hp1,hp2[,hp3]>
// One sim only: parallel sims time out. About 2.5 min a game.
import { openSim, runGame } from './simcore.mjs';
const TARGET = { 'קל': 0.6, 'רגיל': 0.5, 'בינוני': 0.42, 'קשה': 0.32, 'אפי': 0.2 };
const [repo, mapArg, hpArg] = process.argv.slice(2);
const SEEDS = +(process.env.SEEDS || 6), mapIdx = +mapArg, hps = hpArg.split(',').map(Number);
const score = r => r.state === 'victory' ? r.castle / 250 : -(9 - r.wave + 1) / 9;
const sim = await openSim(repo);
const pts = []; let label = '';
for (const hp of hps) {
  let tot = 0, wins = 0; const games = [];
  for (let s = 1; s <= SEEDS; s++) {
    const r = await runGame(sim, { mapIdx, strategy: 'strong', hpMult: hp, seed: s });
    label = r.map.split(' / ')[1].split(' ')[0];
    tot += score(r); if (r.state === 'victory') wins++;
    games.push(r.state === 'victory' ? `W${r.castle}` : `Lw${r.wave}`);
  }
  pts.push([hp, tot / SEEDS]);
  console.log(`hp ${hp}: wins ${wins}/${SEEDS} avg ${(tot / SEEDS).toFixed(3)} | ${games.join(' ')}`);
}
const target = TARGET[label] ?? 0.4; pts.sort((a, b) => a[0] - b[0]);
let pick = null;
for (let i = 0; i + 1 < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
  if ((y0 - target) * (y1 - target) <= 0 && y0 !== y1) pick = x0 + (target - y0) * (x1 - x0) / (y1 - y0); }
console.log(`target ${target} [${label}] -> ${pick === null ? 'not bracketed' : 'hpMult ≈ ' + pick.toFixed(2)}`);
await sim.close();
