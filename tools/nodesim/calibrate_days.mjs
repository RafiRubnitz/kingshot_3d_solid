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
const start = +from || DP.today(), done = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : {};
const list = []; for (let d = start; d < start + +count; d++) { const p = DP.forDay(d); if (p.planId !== (own[p.mapId] || 'classic') && !done[p.mapId + '|' + p.planId]) list.push(p); }
const game = (p, hp, seed) => new Promise(r => { const c = spawn('node', [path.join(here, 'game.mjs'), repo, `?map=${p.mapId}&plan=${p.planId}&onboard=0`, 'strong', seed, hp], { stdio: ['ignore', 'pipe', 'ignore'] }); let s = ''; c.stdout.on('data', x => s += x); c.on('close', () => { try { r(JSON.parse(s.trim().split('\n').pop())); } catch (e) { r(null); } }); });
// one number per game: castle share left, or minus the waves missing
const score = r => r.state === 'victory' ? r.castle / 250 : -(9 - r.wave + 1) / 9;
async function one(p) {
  const target = TARGET[p.difficulty.split(' ')[0]] ?? 0.4, base = reg.get(p.mapId).hpMult; let lo = base * 0.45, hi = base * 1.6, best = null;
  for (let s = 0; s < 6; s++) {
    const hp = +((lo + hi) / 2).toFixed(2); let a = [];
    for (const seed of [1, 2]) { const r = await game(p, hp, seed); if (r) a.push(score(r)); if (a.length === 1 && Math.abs(a[0] - target) > 0.45) break; }
    if (Math.abs(a[0] - target) <= 0.45) { const r = await game(p, hp, 3); if (r) a.push(score(r)); }
    const avg = a.reduce((x, y) => x + y, 0) / a.length;
    if (!best || Math.abs(avg - target) < Math.abs(best.avg - target)) best = { hp, avg: +avg.toFixed(2), n: a.length };
    if (Math.abs(avg - target) < 0.07 && a.length === 3) break;
    if (avg > target) lo = hp; else hi = hp;
  }
  done[p.mapId + '|' + p.planId] = { ...best, target }; fs.writeFileSync(out, JSON.stringify(done, null, 1)); console.log(p.day, p.mapId, p.planId, JSON.stringify(best), 'target', target);
}
await Promise.all(Array.from({ length: +jobs }, async () => { while (list.length) await one(list.shift()); }));
process.exit(0);
