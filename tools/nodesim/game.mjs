// One seeded bot game. usage: node game.mjs <repo> <query> <strategy> <seed>[ hpMult]   prints one JSON line
import { boot } from './boot.mjs'; import { prepare, play, fast } from './bots.mjs'; import crypto from 'crypto';
const [repo, query, strategy, seed, hp] = process.argv.slice(2);
console.warn = () => {};
const g = await boot(repo, { query }); await prepare(g, +seed);
if (!process.env.SLOW) fast(g);
const r = play(g, { strategy, hpMult: hp ? +hp : null, trace: true, ways: process.env.WAYS ? JSON.parse(process.env.WAYS) : null, noWays: !!process.env.NOWAYS });
const h = crypto.createHash('md5').update(r.trace.join('\n')).digest('hex').slice(0, 8);
if (process.env.TRACE) (await import('fs')).writeFileSync(process.env.TRACE, r.trace.join('\n'));
console.log(JSON.stringify({ map: g.engine.selectedMapId, strategy, seed: +seed, state: r.state, wave: r.wave, castle: r.castle, t: r.t, gold: r.gold, coins: r.coins, hash: h, errs: g.errs.slice(0, 3) }));
process.exit(0);
