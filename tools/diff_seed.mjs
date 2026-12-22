// Plays the same seeded game N times in one sim and prints where the runs first differ.
// usage: [N=3] [HP=3.22] [STRAT=strong] [SEED=1] node tools/diff_seed.mjs <repoDir> <mapIndex>
import { openSim, runGame } from './simcore.mjs';
const [repo, mapIdx] = process.argv.slice(2);
const N = +(process.env.N || 3), hpMult = process.env.HP ? +process.env.HP : null, strategy = process.env.STRAT || 'strong', seed = +(process.env.SEED || 1);
const sim = await openSim(repo || '.');
const runs = [];
for (let k = 0; k < N; k++) { const r = await runGame(sim, { mapIdx: +mapIdx, strategy, hpMult, seed, trace: true }); runs.push(r); console.log(`run ${k}: ${r.state} w${r.wave} castle ${r.castle} lines ${r.trace.length}${r.errs.length ? ' ERR ' + r.errs[0] : ''}`); }
for (let k = 1; k < N; k++) {
  const a = runs[0].trace, b = runs[k].trace; const i = a.findIndex((l, j) => j > 0 && l !== b[j]);
  if (i < 0) { console.log(`run ${k} = run 0`); continue; }
  console.log(`run ${k} differs from run 0 at line ${i}:\n  0: ${a[i].split('#')[0].slice(0, 400)}\n  ${k}: ${(b[i] || '').split('#')[0].slice(0, 400)}`);
  const sites = l => Object.fromEntries((l.split('#')[1] || '').split(':').slice(1).join(':').split(';').filter(Boolean).map(x => { const j = x.lastIndexOf('='); return [x.slice(0, j), +x.slice(j + 1)]; }));
  const sa = sites(a[i]), sb = sites(b[i] || '');
  for (const k of new Set([...Object.keys(sa), ...Object.keys(sb)])) if (sa[k] !== sb[k]) console.log(`  GameRng.random at ${k}: ${sa[k] || 0} vs ${sb[k] || 0}`);
}
await sim.close();
