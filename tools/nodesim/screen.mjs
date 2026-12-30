// A phone-size picture of the real game without a browser: the 3D frame from headless-gl, and the page's own HTML and
// CSS (as the game left them) laid out on top by WeasyPrint (pip install weasyprint pypdfium2). Good for checking
// layout, texts and order; not a replacement for a real phone (no box shadows, no animation).
// usage: DISPLAY=:99 node screen.mjs <repo> <scene> <out.png> [query] [WxH]     scenes: start hud win loss practice vs pause ghost path
import { boot } from './boot.mjs'; import { play } from './bots.mjs'; import fs from 'fs'; import path from 'path'; import { execFileSync } from 'child_process';
const [repo, scene, out, query = '', size = '390x844'] = process.argv.slice(2), [W, H] = size.split('x').map(Number);
console.warn = () => {};
const g = await boot(repo, { query, render: process.env.NO3D ? false : true, width: W, height: H, storage: process.env.ONBOARD ? {} : { ks_onboarding_v1: 'done' } });
const e = g.engine, X = g.x, S = X('typeof Score==="undefined"?null:Score'), D = X('typeof DayPlan==="undefined"?null:DayPlan'), C = X('typeof Challenge==="undefined"?null:Challenge');
const today = D && D.today();
if (S) {                                                              // a player with a week of history, and a made-up board
  const s = S.load(); [2, 3, 5, 6, 8].forEach(k => { s.days[today - k] = { off: { score: 6000 + k * 137, won: k % 3 > 0 }, plays: 1, best: 6000 }; });
  s.days[today - 1] = { off: { score: 5400, won: false }, plays: 2, best: 5400 }; s.total = 38000; s.streak = 6; s.lastDay = today - 1; S.save(s);
  const top = [['נועה', 9610], ['הדוד של יוסי', 9120], [null, 8840, 1], [null, 7015], ['בן', 5230], ['ליאור', 1220]].map((r, i) => ({ rank: i + 1, name: r[0], score: r[1], code: 'Abcd111' + i, me: !!r[2], ghost: true }));
  X('Board').rpc = async fn => { if (process.env.NOBOARD) throw new Error('off'); return fn === 'day_run' ? { ghost: null, name: 'נועה' } : { n: 14, me: { rank: 3, score: 8840, code: 'Abcd1112', name: null, below: 11 }, top }; };
}
if ((scene === 'vs' || scene === 'hud') && C) C.link = { code: '', day: today, score: 8400, name: 'נועה' };
const end = (win, wave, lost) => { e.leak = { shield: 120, runner: 60, boss: 32 }; e.waveIndex = wave - 1; e.waveState = 'active'; if (e.run) { e.run.lost = lost; e.run.secs = 640; } e.castleHp = win ? 210 : 0; e._hpSeen = e.castleHp; e.coins = 120; e.showEndOverlay(win); };
if (scene === 'ghost') {                                                // play a minute walking around, then again beside that ghost
  const path = (x, t) => { e.king.x = -4.5 + Math.sin(t / 3) * 7; e.king.z = 2.4 + Math.cos(t / 3) * 5; };
  play(g, { strategy: 'strong', onStep: t => path(0, t), until: (_, t) => t > 40 }); X('Ghost').set(X('Ghost').pack(e.run.rec), 'נועה'); e.run.official = false; e.restartActive(); e.run.official = false;
}
const T = +(process.env.T || (scene === 'start' ? 1.5 : 25));
play(g, { strategy: 'strong', until: (_, t) => t >= T });
if (scene === 'win' || scene === 'vs') end(true, 9, [0, 0, 0, 12, 0, 28, 0, 0, 0]);
if (scene === 'loss') end(false, 7, [0, 0, 4, 0, 9, 0]);
if (scene === 'practice') { end(true, 9, [0, 0, 0, 12]); await g.settle(400); e.restartActive(); e.update(0.05); end(false, 5, [0, 0, 4]); }
if (scene === 'pause') e.togglePause();
if (scene === 'path') { const p = e.pads.find(q => q.type === (process.env.TOWER || 'catapult')); p.level = p.maxLevel; e.rebuildPadMesh(p); const o = e.pads.find(q => q !== p && X('PATHS')[q.type] && q.type !== 'barracks'); o.level = o.maxLevel; e.rebuildPadMesh(o); e.coins = 640; e.choosePath(o, X('PATHS')[o.type][0].id); e.king.x = p.x + 2; e.king.z = p.z + 2.5; for (let i = 0; i < 80; i++) e.update(0.05); }
await g.settle(600);
let bg = null; if (!process.env.NO3D) { for (let i = 0; i < 2; i++) e.sceneMgr.render(0.02); bg = '/tmp/ks3d_' + process.pid + '.jpg'; g.shot(bg); }
const doc = document, root = doc.documentElement;
doc.querySelectorAll('canvas').forEach(c => { if (c.id === 'joystick-canvas') return c.remove(); if (c.__gl || c.closest('#canvas-host')) { const i = doc.createElement('div'); i.setAttribute('style', `position:absolute;left:0;top:0;width:${W}px;height:${H}px;background:url(file://${bg}) 0 0/100% 100%`); return c.replaceWith(i); } const d = doc.createElement('div'); d.id = c.id; d.setAttribute('style', `background:url(${c.toDataURL()}) 0 0/100% 100%;width:100%;height:100%`); c.replaceWith(d); });
const ls = doc.getElementById('loading-screen'); if (ls) ls.remove();
doc.querySelectorAll('input').forEach(i => { const d = doc.createElement('div'); d.textContent = i.value || i.placeholder; d.className = i.className; d.setAttribute('style', 'flex:1;border:2px solid #d6c7a1;border-radius:10px;padding:6px 10px;font-size:14px;text-align:right;color:#8a7a5c'); i.replaceWith(d); });
doc.querySelectorAll('.hidden').forEach(x => x.remove());
doc.querySelectorAll('#path-panel button').forEach(b => { const d = doc.createElement('div'); d.className = 'ppb'; d.setAttribute('style', b.getAttribute('style')); d.innerHTML = b.innerHTML; b.replaceWith(d); });   // WeasyPrint lays text in <button> wrong
if (W <= 640) doc.querySelectorAll('.hud-top > .hud-col').forEach(c => c.replaceWith(...c.childNodes));      // WeasyPrint has no display:contents
const css = fs.readFileSync(path.join(repo, 'css/style.css'), 'utf8') + [...doc.querySelectorAll('style')].map(s => s.textContent).join('\n').replace(/#path-panel button/g, '#path-panel .ppb'); doc.querySelectorAll('style,link,meta').forEach(s => s.remove());
const f = '/tmp/ksdom_' + process.pid; fs.writeFileSync(f + '.html', '<!DOCTYPE html>' + root.outerHTML.replace('<head>', '<head><meta charset="utf-8">')); fs.writeFileSync(f + '.css', css);
execFileSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), 'layout.py'), f + '.html', f + '.css', path.resolve(repo) + '/', out, String(W), String(H), process.env.TALL || '0'], { stdio: 'inherit' });
console.log(JSON.stringify({ scene, errs: g.errs.slice(0, 3) })); process.exit(0);
