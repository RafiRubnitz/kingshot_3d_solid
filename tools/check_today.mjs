// Cheap check after every update: plays TODAY's map with the real game code (headless, fast)
// with three bots and prints one line each. Run: node tools/check_today.mjs .
// Pass: nothing loses wave 1, single loses early, active wins with part of the castle left.
// Seeded since 2026-12-22: the same code gives the same line every run, so a changed line means the change did it.
// SEED=n plays another fixed game; SEEDS=3 plays the active bot on seeds 1..3 (slower, shows the spread).
import { openSim, runGame } from './simcore.mjs';
const sim = await openSim(process.argv[2] || '.');
const idx = await (async () => {
  const d = new Date(); const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const n = 10; return ((day % n) + n) % n;   // same rule as GameEngine.dailyMapIndex (10 maps)
})();
const seed = +(process.env.SEED || 1), extra = Math.max(0, +(process.env.SEEDS || 1) - 1);
const plays = [['nothing', seed], ['single', seed], ['active', seed], ...Array.from({ length: extra }, (_, k) => ['active', seed + k + 1])];
for (const [strategy, sd] of plays) {
  const r = await runGame(sim, { mapIdx: idx, strategy, seed: sd });
  console.log(`${r.map} | ${strategy.padEnd(7)} s${sd} | ${r.state === 'victory' ? 'WIN ' : 'LOSE'} wave ${r.wave}/9 | castle ${r.castle}${r.errs.length ? ' | ERR ' + r.errs[0] : ''}`);
}
await sim.close();
