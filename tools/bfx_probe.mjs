// Build/upgrade effects (js/34_build_rise.js): materials created over repeated builds + a canvas frame mid-effect.
// usage: node tools/bfx_probe.mjs <repoDir> [out.png]   (today's map; Math.random seeded so frames compare)
import { openSim } from './simcore.mjs';
import fs from 'fs';
const sim = await openSim(process.argv[2] || '.');
const page = await sim.browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
// same fixed clock, seeded Math.random and counter uuids as tools/perf.mjs, so the frame repeats
await page.evaluateOnNewDocument(() => { window.__seed = sd => { let a = (sd >>> 0) || 1; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; window.__seed(1);
  let clock = 0; const q = []; window.requestAnimationFrame = cb => { q.push(cb); return q.length; }; window.cancelAnimationFrame = () => {};
  window.__tick = ms => { clock += ms; q.splice(0).forEach(cb => { try { cb(clock); } catch (e) {} }); }; performance.now = () => clock; Date.now = () => 1766500000000 + clock; });
const UUID_OLD = 'function ct(){const t=4294967295*Math.random()|0,e=4294967295*Math.random()|0,n=4294967295*Math.random()|0,i=4294967295*Math.random()|0;';
const UUID_NEW = 'let __uidN=0;const __uidR=()=>Math.imul(++__uidN,2654435761)>>>0;function ct(){const t=__uidR()|0,e=__uidR()|0,n=__uidR()|0,i=__uidR()|0;';
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8').replace(UUID_OLD, UUID_NEW);
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
await page.evaluate(() => { window.__engine.loop = () => {}; });
await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000 }).catch(() => {});
await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); });
await new Promise(r => setTimeout(r, 1500));
const out = await page.evaluate(() => {
  const ls = document.getElementById('loading-screen'); if (ls) ls.remove();
  const e = window.__engine; e.loop = () => {}; e.restartActive();
  e.globalTime = 0; e.payTickTimer = 0; e.bhTick = 0; e.lastFrame = 0; e.holoT = 0; window.__seed(7920); GameRng.seed(7920);
  const pads = e.pads.filter(p => TOWER_STATS[p.type]);
  const mid = () => new THREE.MeshBasicMaterial().id;
  const step = n => { for (let i = 0; i < n; i++) { window.__tick(1000 / 30); e.update(1 / 30); } };
  const sm = e.sceneMgr, r = sm.renderer;
  const m0 = mid(); let shot = null, prog = 0;
  for (let c = 0; c < 4; c++) {
    pads.forEach(p => { p.level = 0; p.__bfxLevel = 0; e.rebuildPadMesh(p); });
    pads.forEach(p => { p.level = 1; e.rebuildPadMesh(p); });
    step(8);
    if (c === 3) { sm.render(1 / 30); shot = r.domElement.toDataURL('image/png'); }
    step(60);
    pads.forEach(p => { p.level = Math.min(p.maxLevel, 2); e.rebuildPadMesh(p); });
    step(60);
  }
  prog = r.info.programs.length;
  return { mats: mid() - m0 - 1, pads: pads.length, programs: prog, shot };
});
console.log(JSON.stringify({ materialsCreated: out.mats, pads: out.pads, programs: out.programs }));
if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(out.shot.split(',')[1], 'base64'));
await sim.close();
