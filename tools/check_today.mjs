// Cheap check after every update: plays TODAY's map with the real game code (headless, fast)
// with three bots and prints one line each. Run: node tools/check_today.mjs .
// Pass: nothing loses wave 1, single loses early, active wins with part of the castle left.
import { openSim, runGame } from './simcore.mjs';
const sim = await openSim(process.argv[2] || '.');
const idx = await (async () => {
  const d = new Date(); const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const n = 10; return ((day % n) + n) % n;   // same rule as GameEngine.dailyMapIndex (10 maps)
})();
for (const strategy of ['nothing', 'single', 'active']) {
  const r = await runGame(sim, { mapIdx: idx, strategy });
  console.log(`${r.map} | ${strategy.padEnd(7)} | ${r.state === 'victory' ? 'WIN ' : 'LOSE'} wave ${r.wave}/9 | castle ${r.castle}${r.errs.length ? ' | ERR ' + r.errs[0] : ''}`);
}
await sim.close();
