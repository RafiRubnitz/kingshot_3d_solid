// Calibrates the enemy HP multiplier of map+plan pairs (DAY_HP in js/70_day_plan.js) without a browser.
// Same player and same targets as tools/calibrate.mjs: the 'strong' bot should end with the share of castle its map's
// difficulty label asks for. usage: node calibrate_days.mjs <repo> <outFile> [jobs=3] [fromDay] [days]
import { spawn } from 'child_process'; import fs from 'fs'; import path from 'path';
import { boot } from './boot.mjs';
const [repo, out, jobs = 3, from = 0, count = 80] = process.argv.slice(2);
const here = path.dirname(new URL(import.meta.url).pathname);
const TARGET = { 'קל': 0.6, 'רגיל': 0.5, 'בינוני': 0.42, 'קשה': 0.32, 'אפי': 0.2 };
console.warn = () => {};
const g = await boot(repo), DP = g.x('DayPlan'), own = g.x('MAP_WAVE_PLAN'), reg = g.x('MapRegistry');
const start = +from || DP.today(), done = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {}, now = g.x('DAY_HP');
const list = []; for (let d = start; d < start + +count; d++) { const p = DP.forDay(d); if (!done[p.mapId + '|' + p.planId]) list.push(p); }
const game = (p, hp, seed) => new Promise(r => { const c = spawn('node', [path.join(here, 'game.mjs'), repo, `?map=${p.mapId}&plan=${p.planId}&onboard=0`, 'strong', seed, hp], { stdio: ['ignore', 'pipe', 'ignore'] }); let s = ''; c.stdout.on('data', x => s += x); c.on('close', () => { try { r(JSON.parse(s.trim().split('\n').pop())); } catch (e) { r(null); } }); });
// one number per game: castle share left, or minus the waves missing
const score = r => r.state === 'victory' ? r.castle / 250 : -(9 - r.wave + 1) / 9;
// Starts from the pair's present number and steps towards the target; every value is judged on the same four games.
// The answer is the point where a line through the two nearest tries on both sides of the target crosses it.
async function one(p) {
  const target = TARGET[p.difficulty.split(' ')[0]] ?? 0.4, seen = [];
  let hp = +(((now[p.mapId] || {})[p.planId] || reg.get(p.mapId).hpMult) * (+process.env.START || 1.12)).toFixed(2);
  for (let k = 0; k < 6; k++) {
    if (seen.some(s => s.hp === hp)) break;
    const a = []; for (const seed of [1, 2, 3, 4]) { const r = await game(p, hp, seed); if (r) a.push(score(r)); if (a.length === 2 && Math.abs((a[0] + a[1]) / 2 - target) > 0.6) break; }
    const avg = a.reduce((x, y) => x + y, 0) / a.length; seen.push({ hp, avg: +avg.toFixed(2) });
    if (Math.abs(avg - target) < 0.07) break;
    const lo = seen.filter(s => s.avg > target).sort((x, y) => y.hp - x.hp)[0], hi = seen.filter(s => s.avg <= target).sort((x, y) => x.hp - y.hp)[0];
    if (lo && hi && lo.hp < hi.hp) { const t = Math.max(0.2, Math.min(0.8, (lo.avg - target) / (lo.avg - hi.avg))); hp = +(lo.hp + (hi.hp - lo.hp) * t).toFixed(2); }
    else hp = +(hp * (avg > target ? 1.18 : 0.88)).toFixed(2);
  }
  const best = seen.slice().sort((x, y) => Math.abs(x.avg - target) - Math.abs(y.avg - target))[0];
  done[p.mapId + '|' + p.planId] = { ...best, target, seen }; fs.writeFileSync(out, JSON.stringify(done, null, 1)); console.log(p.day, p.mapId, p.planId, JSON.stringify(best), 'target', target);
}
await Promise.all(Array.from({ length: +jobs }, async () => { while (list.length) await one(list.shift()); }));
process.exit(0);
