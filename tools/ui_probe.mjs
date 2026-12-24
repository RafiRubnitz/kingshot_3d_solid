// Counts inline style writes per engine update on the boss pointer (#boss-pointer, .bp-rot) and the
// tower power card while a boss walks off screen and the king stands at an empty pad.
// usage: [Q=?bpcache=0&pccache=0] [FRAMES=120] node tools/ui_probe.mjs <repoDir> [mapIndex]
import fs from 'fs';
import { openSim } from './simcore.mjs';
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const [repo, mapIdx = '0'] = process.argv.slice(2);
const FRAMES = +(process.env.FRAMES || 120), Q = process.env.Q || '';
const sim = await openSim(repo);
const page = await sim.browser.newPage();
await page.setViewport({ width: 1280, height: 720 });
await page.setRequestInterception(true);
// Engine loop off (we drive update() by hand) and fixed randomness, so old and new runs see the same frames.
await page.evaluateOnNewDocument(() => { let s = 12345; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const raf = window.requestAnimationFrame.bind(window); let n = 0; window.requestAnimationFrame = f => (++n < 3 ? raf(f) : 0); });
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
const id = await page.evaluate(i => MapRegistry.all()[+i].id, mapIdx);
await page.goto(`http://localhost:${sim.port}/?map=${id}${Q ? '&' + Q.replace(/^\?/, '') : ''}`, { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 2500));
const out = await page.evaluate(async (FRAMES) => {
  const e = window.__engine;
  const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click();
  if (e.state !== 'playing') e.state = 'playing';
  const pad = e.pads.find(p => p.level === 0 && TOWER_STATS[p.type]) || e.pads.find(p => TOWER_STATS[p.type]);
  if (e.king && e.king.group) e.king.group.position.set(pad.x + 1, e.king.group.position.y, pad.z + 1);
  if (e.king) { e.king.x = pad.x + 1; e.king.z = pad.z + 1; }
  if (e.king && e.king.pos) { e.king.pos.x = pad.x + 1; e.king.pos.z = pad.z + 1; }
  e.spawnEnemy('boss', 0.5, 0);
  for (let i = 0; i < 30; i++) e.update(1 / 60);
  const cnt = { ptr: 0, rot: 0, card: 0, cls: 0 };
  // Chrome keeps each style property as an own data property of the element's style object, so wrap per element.
  const wrap = (el, key) => { if (!el) return; const st = el.style;
    for (const prop of ['transform', 'display', 'left', 'top', 'opacity'])
      Object.defineProperty(st, prop, { configurable: true, get() { return st.getPropertyValue(prop); }, set(v) { cnt[key]++; st.setProperty(prop, v); } });
  };
  const pEl = document.getElementById('boss-pointer');
  wrap(pEl, 'ptr'); wrap(pEl && pEl.querySelector('.bp-rot'), 'rot'); wrap(document.getElementById('power-card'), 'card');
  const ptrEl = document.getElementById('boss-pointer');
  if (ptrEl) { const t = ptrEl.classList.toggle.bind(ptrEl.classList); ptrEl.classList.toggle = (...a) => { cnt.cls++; return t(...a); }; }
  for (let i = 0; i < FRAMES; i++) e.update(1 / 60);
  const card = document.getElementById('power-card');
  return { frames: FRAMES, perFrame: Object.fromEntries(Object.entries(cnt).map(([k, v]) => [k, +(v / FRAMES).toFixed(2)])),
    end: { ptr: ptrEl && ptrEl.getAttribute('style'), rot: ptrEl && ptrEl.querySelector('.bp-rot').getAttribute('style'), pulse: ptrEl && ptrEl.classList.contains('pulse'),
      card: card ? card.getAttribute('style') : null } };
}, FRAMES);
console.log(JSON.stringify(out));
await sim.close();
