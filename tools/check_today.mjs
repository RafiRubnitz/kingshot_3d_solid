// Cheap check after every update: plays TODAY's map with the real game code (headless, fast)
// with three bots and prints one line each. Run: node tools/check_today.mjs .
// Pass: nothing loses wave 1, single loses early, active wins with part of the castle left.
// Seeded since 2026-12-22: the same code gives the same line every run, so a changed line means the change did it.
// SEED=n plays another fixed game; SEEDS=3 plays the active bot on seeds 1..3 (slower, shows the spread).
import { openSim, runGame } from './simcore.mjs';
const sim = await openSim(process.argv[2] || '.');
// today's map and wave plan, by the game's own calendar (js/70_day_plan.js)
const { idx, plan } = await (async () => { const p = await sim.browser.newPage(); await p.setRequestInterception(true); p.on('request', r => /cdnjs/.test(r.url()) ? r.abort() : r.continue());
  await p.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' }); const d = await p.evaluate(() => { const d = DayPlan.forDay(DayPlan.today()); return { idx: MapRegistry.all().findIndex(m => m.id === d.mapId), plan: d.planId }; }); await p.close(); return d; })();
const seed = +(process.env.SEED || 1), extra = Math.max(0, +(process.env.SEEDS || 1) - 1);
const plays = [['nothing', seed], ['single', seed], ['active', seed], ...Array.from({ length: extra }, (_, k) => ['active', seed + k + 1])];
for (const [strategy, sd] of plays) {
  const r = await runGame(sim, { mapIdx: idx, plan, strategy, seed: sd });
  console.log(`${r.map} / ${plan} | ${strategy.padEnd(7)} s${sd} | ${r.state === 'victory' ? 'WIN ' : 'LOSE'} wave ${r.wave}/9 | castle ${r.castle}${r.errs.length ? ' | ERR ' + r.errs[0] : ''}`);
}
await sim.close();
