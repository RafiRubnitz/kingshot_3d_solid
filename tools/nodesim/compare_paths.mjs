// What is each tower path worth? Plays the strong bot with one path only (or none) on several days with tougher enemies and
// prints the average end (castle share left, or minus the waves missing). usage: node compare_paths.mjs <repo> [hpScale=1.25] [jobs=4]
import { spawn } from 'child_process'; import path from 'path'; import { boot } from './boot.mjs';
const [repo, scale = 1.25, jobs = 4] = process.argv.slice(2), here = path.dirname(new URL(import.meta.url).pathname); console.warn = () => {};
const g = await boot(repo), HP = g.x('DAY_HP'), PT = g.x('PATHS');
const days = (process.env.DAYS || 'classic_kingdom|giants,map_03_volcano_ridge|sabotage,map_05_crystal_canyon|tides,map_09_shadow_citadel|rush,map_02_desert_dunes|converge,map_06_iron_harbor|swarm').split(',').map(s => s.split('|'));
const cfg = [['none', null]]; for (const t in PT) if (t !== 'barracks') PT[t].forEach((p, i) => cfg.push([t + ':' + p.id, { only: t, i }]));
if (process.env.ONLY) cfg.splice(0, cfg.length, ...cfg.filter(c => process.env.ONLY.split(',').some(o => c[0].endsWith(o))));
const list = [], out = {}; for (const [n, c] of cfg) { out[n] = []; for (const [m, p] of days) for (const s of [1, 2]) list.push([n, c, m, p, s]); }
const one = ([n, c, m, p, s]) => new Promise(r => { const env = { ...process.env }; if (!c) env.NOWAYS = '1'; else env.WAYS = JSON.stringify({ [c.only]: c.i, only: c.only });
  const k = spawn('node', [path.join(here, 'game.mjs'), repo, `?map=${m}&plan=${p}&onboard=0`, 'strong', s, (HP[m][p] * scale).toFixed(2)], { env, stdio: ['ignore', 'pipe', 'ignore'] }); let o = ''; k.stdout.on('data', x => o += x); k.on('close', () => { try { const q = JSON.parse(o.trim().split('\n').pop()); out[n].push(q.state === 'victory' ? q.castle / 250 : -(10 - q.wave) / 9); } catch (e) { out[n].push(NaN); } r(); }); });
await Promise.all(Array.from({ length: +jobs }, async () => { while (list.length) await one(list.shift()); }));
const avg = a => a.reduce((x, y) => x + y, 0) / a.length; for (const n in out) console.log(n.padEnd(18), avg(out[n]).toFixed(3)); process.exit(0);
