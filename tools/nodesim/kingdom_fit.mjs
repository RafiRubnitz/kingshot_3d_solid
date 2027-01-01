// How a strong bot does in kingdoms, next to what the quick estimate promised. usage: node kingdom_fit.mjs <repo> [hpScale] sentences...
// One child process per game, 4 at a time. Prints: castle left in % (negative = lost at that wave), the estimate's HP.
import { spawn } from 'child_process'; import { fileURLToPath } from 'url'; import fs from 'fs'; import vm from 'vm';
const [repo, scale, ...S] = process.argv.slice(2), dir = fileURLToPath(new URL('.', import.meta.url));
const box = vm.createContext({ console }); vm.runInContext(fs.readFileSync(repo + '/js/80_kingdom_words.js', 'utf8') + ';globalThis.KW=KW;', box); const enc = s => Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jobs = []; for (const t of S) for (const seed of (process.env.SEEDS || '1').split(',')) jobs.push({ t, seed, r: box.KW.make(t).recipe }); const out = [];
const run = j => new Promise(ok => { const c = spawn(process.execPath, [dir + 'kingdom_game.mjs', repo, j.r, j.seed, scale]); let o = ''; c.stdout.on('data', d => o += d); c.stderr.on('data', d => o += d); c.on('close', () => { try { Object.assign(j, JSON.parse(o.trim().split('\n').pop())); } catch (_) { j.err = o.slice(-300); } out.push(j); ok(); }); });
const q = jobs.slice(); await Promise.all([0, 1, 2, 3].map(async () => { while (q.length) await run(q.shift()); }));
for (const j of jobs) console.log(j.err ? 'ERR ' + j.t + ' ' + j.err : `${String(j.pct).padStart(5)}%  hp ${String(j.hp).padEnd(5)} w${j.wave} t${j.t}s lost ${j.lost} saved ${j.saved} ${j.errs.length ? 'ERRS ' + j.errs[0] : ''} | ${j.t0 || j.r} | ${S.length > 1 ? jobs.indexOf(j) : ''}`);
