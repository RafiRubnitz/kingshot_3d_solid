// The daily check without a browser: today's battle (map + plan) with four bots, side by side.
// usage: node tools/nodesim/check_today.mjs [repo] [day]     Expected: nothing and single lose early, strong wins or comes close.
import { spawn } from 'child_process'; import path from 'path';
import { boot } from './boot.mjs';
console.warn = () => {};
const [repo = '.', day] = process.argv.slice(2), here = path.dirname(new URL(import.meta.url).pathname);
const g = await boot(repo), D = g.x('DayPlan'), d = D.forDay(+day || D.today());
console.log(`day ${d.no} (${D.label(d.day)}) ${d.mapId} / ${d.planId} / ${d.difficulty} hpMult ${(g.x('DAY_HP')[d.mapId] || {})[d.planId] || 'map'}`);
await Promise.all(['nothing', 'single', 'active', 'strong'].map(s => new Promise(r => { const c = spawn('node', [path.join(here, 'game.mjs'), repo, `?map=${d.mapId}&plan=${d.planId}&onboard=0`, s, 1], { stdio: ['ignore', 'inherit', 'ignore'] }); c.on('close', r); })));
process.exit(0);
