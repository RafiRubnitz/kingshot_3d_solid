// How many new pop-up divs (damage numbers, coin rewards) a seeded fight makes. usage: [Q=floatpool=0] [OUT=file: visible pop-ups' HTML at the end] node tools/float_probe.mjs <repoDir>
import { openSim } from './simcore.mjs';
const sim = await openSim(process.argv[2] || '.');
const page = await sim.browser.newPage(); await page.setViewport({ width: 1280, height: 720 });
const THREE_JS = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
await page.evaluateOnNewDocument(() => { let s = 7; Math.random = () => ((s = (s * 16807) % 2147483647) / 2147483647); const c = document.createElement.bind(document); window.__divs = 0; document.createElement = (t, o) => { if (String(t).toLowerCase() === 'div') window.__divs++; return c(t, o); }; });
await page.goto(`http://localhost:${sim.port}/?${process.env.Q || ''}`, { waitUntil: 'load' });
await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000 }).catch(() => {});
await new Promise(r => setTimeout(r, 1500));
const out = await page.evaluate(() => {
  const e = window.__engine; e.loop = () => {}; if (typeof GameRng !== 'undefined' && GameRng.seed) GameRng.seed(1); e.restartActive();
  e.pads.filter(p => TOWER_STATS[p.type]).forEach(p => { p.level = Math.min(p.maxLevel, 2); e.rebuildPadMesh(p); });
  const d0 = window.__divs; let spawned = 0; const sf = e.spawnFloat; e.spawnFloat = function () { spawned++; return sf.apply(this, arguments); };
  for (let i = 0; i < 1800; i++) e.update(1 / 30);
  const shown = [...e.labelsLayer.querySelectorAll('.float-pop')].filter(el => el.style.display !== 'none').map(el => el.outerHTML).join('\n');
  return { pops: spawned, newDivs: window.__divs - d0, labels: e.labelsLayer.children.length, shownPops: shown };
});
if (process.env.OUT) (await import('fs')).writeFileSync(process.env.OUT, out.shownPops); delete out.shownPops; console.log(JSON.stringify(out)); await sim.close();
