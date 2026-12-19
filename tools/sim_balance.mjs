// Headless balance check: plays the real game logic fast (no rendering) with simple player strategies.
// usage: node tools/sim_balance.mjs <repoDir> [mapIndex] [--table]
//   --table  also prints every pad's cost and power per level (the numbers in docs/BALANCE.md)
// Strategies (the king never shoots; coins are spent the moment they are enough):
//   nothing   - never builds or upgrades
//   single    - spends everything on the one pad with the best power-per-gold at max level
//   greedy    - always buys the action with the best power gain per gold (an efficient player)
//   active    - greedy + uses the king's meteor, freeze and heal reasonably (the calibrated player)
// Power model: padPower() in js/01_config.js (explained in docs/BALANCE.md)
import { openSim, runGame } from './simcore.mjs';
const args = process.argv.slice(2);
const repo = args[0]; const mapIdx = args[1] && !args[1].startsWith('--') ? +args[1] : 0;
const wantTable = args.includes('--table');
const sim = await openSim(repo);
for (const strategy of ['nothing', 'single', 'greedy', 'active']) {
  const res = await runGame(sim, { mapIdx, strategy, wantTable: wantTable && strategy === 'nothing' });
  if (res.table) {
    console.log(`\n[${res.map}] pad power per level (cost -> power). Max total power with every pad maxed: ${res.maxPower}`);
    for (const r of res.table) console.log(`  ${r.pad.padEnd(16)} ${r.type.padEnd(9)} start L${r.start}: ` + r.levels.map(l => `L${l.L} ${l.cost}g->${l.power}`).join('  '));
  }
  console.log(`[${res.map}] ${strategy.padEnd(8)} ${res.state === 'victory' ? 'WIN ' : 'LOSE'} wave ${res.wave}/9 castle ${res.castle} | castle per wave: ${res.hpAtWave.join(' ')} | gold earned by wave: ${res.goldAtWave.join(' ')} | power at end ${res.finalPower}${res.errs.length ? ' ERR ' + res.errs[0] : ''}`);
  if (strategy === 'active') console.log(`    abilities used: ${JSON.stringify(res.abilityUses)}`);
}
await sim.close();
