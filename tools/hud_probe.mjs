// HUD DOM writes per frame (docs/ROADMAP.md, Performance). usage: node tools/hud_probe.mjs <repoDir>   env: QS=&hudcache=0 (old), FRAMES=<n> (default 120)
// Starts wave 1 on map 0 with all pads built, calls engine.update(1/30) FRAMES times, and counts DOM mutation records
// (text, child list, attribute) inside the top HUD plus <img> elements created. Prints one JSON line, and the HUD's text + HTML
// at the end so two runs can be compared for the same look.
import { openSim } from './simcore.mjs';
const [,, repo = '.'] = process.argv; const FRAMES = +(process.env.FRAMES || 120);
const sim = await openSim(repo); const page = await sim.browser.newPage();
const UUID_OLD = 'function ct(){const t=4294967295*Math.random()|0,e=4294967295*Math.random()|0,n=4294967295*Math.random()|0,i=4294967295*Math.random()|0;';
const UUID_NEW = 'let __uidN=0;const __uidR=()=>Math.imul(++__uidN,2654435761)>>>0;function ct(){const t=__uidR()|0,e=__uidR()|0,n=__uidR()|0,i=__uidR()|0;';
const THREE_JS = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8').replace(UUID_OLD, UUID_NEW);
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
const mapId = await page.evaluate(() => MapRegistry.all()[0].id);
await page.goto(`http://localhost:${sim.port}/?map=${mapId}${process.env.QS || ''}`, { waitUntil: 'load' });
await page.evaluate(() => { window.__engine.loop = () => {}; });
await new Promise(r => setTimeout(r, 800));
const res = await page.evaluate(async (FRAMES) => {
  const e = window.__engine; GameRng.seed(3); e.restartActive && e.restartActive();
  e.coins = 99999; e.pads.forEach(p => { try { e.buildTower ? e.buildTower(p, 'archer') : 0; } catch (_) {} });
  if (e.startNextWave) e.startNextWave(); else if (e.startWave) e.startWave();
  for (let i = 0; i < 30; i++) e.update(1 / 30);
  const ids = ['coin-count', 'wave-num', 'hp-text', 'enemy-count', 'map-name-badge', 'hp-fill', 'wave-preview', 'plan-strip', 'next-wave-btn'];
  let muts = 0; const mo = new MutationObserver(l => { muts += l.length; });
  ids.forEach(id => { const el = document.getElementById(id); if (el) mo.observe(el, { childList: true, characterData: true, attributes: true, subtree: true }); });
  let imgs = 0; const ce = document.createElement.bind(document);
  const tpl = Element.prototype; const desc = Object.getOwnPropertyDescriptor(tpl, 'innerHTML'); let ih = 0;
  Object.defineProperty(tpl, 'innerHTML', { set(v) { if (ids.includes(this.id)) { ih++; imgs += (String(v).match(/<img/g) || []).length; } desc.set.call(this, v); }, get() { return desc.get.call(this); }, configurable: true });
  for (let i = 0; i < FRAMES; i++) { e.update(1 / 30); await Promise.resolve(); }
  await new Promise(r => setTimeout(r, 0)); mo.disconnect();
  const snap = ids.map(id => { const el = document.getElementById(id); return el ? id + '=' + el.textContent + '|' + el.getAttribute('style') + '|' + el.className + '|' + el.innerHTML.length : id; }).join(' ; ');
  return { frames: FRAMES, mutationsPerFrame: +(muts / FRAMES).toFixed(2), hudInnerHTMLPerFrame: +(ih / FRAMES).toFixed(2), imgsPerFrame: +(imgs / FRAMES).toFixed(2), wave: e.waveIndex + 1, snap };
}, FRAMES);
console.log(JSON.stringify({ ...res, errs }));
await sim.close();
