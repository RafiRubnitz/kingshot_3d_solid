// Proof that a visual change left the game alone: plays the same seeded game in two copies of the repo
// and compares the full state trace (gold, castle, every enemy's life and place) second by second.
// usage: node tools/same_game.mjs <oldRepo> <newRepo> <mapIndex[,mapIndex]>   env STRAT=strong SEED=1
import { openSim, runGame } from './simcore.mjs';
const [oldR, newR, maps = '0'] = process.argv.slice(2), strategy = process.env.STRAT || 'strong', seed = +(process.env.SEED || 1);
const play = async (repo, m) => { const sim = await openSim(repo); try { return await runGame(sim, { mapIdx: +m, strategy, seed, trace: true }); } finally { await sim.close(); } };
const state = l => l.split('#')[0]; let bad = 0;
for (const m of maps.split(',')) {
  const [a, b] = await Promise.all([play(oldR, m), play(newR, m)]);
  const i = a.trace.findIndex((l, j) => j > 0 && state(l) !== state(b.trace[j] || '')), same = i < 0 && a.trace.length === b.trace.length; if (!same) bad++;
  console.log(`map ${m} | ${same ? 'SAME' : 'DIFFERENT at line ' + i} | ${a.state} w${a.wave} castle ${a.castle} vs ${b.state} w${b.wave} castle ${b.castle} | ${a.trace.length} lines | errs ${JSON.stringify(b.errs.slice(0, 2))}`);
  if (!same && i >= 0) console.log(' old ' + state(a.trace[i]).slice(0, 300) + '\n new ' + state(b.trace[i] || '').slice(0, 300));
}
process.exit(bad ? 1 : 0);
