// Counts DOM work in the ability buttons' render (runs 10x/s while playing): 200 renders
// while both abilities cool down from full. usage: node tools/ability_probe.mjs <repoDir>  env QS='&abcache=0' = old.
import { openSim } from './simcore.mjs';
const [,, repo = '.'] = process.argv;
const sim = await openSim(repo);
const page = await (await sim.browser.createBrowserContext()).newPage();
await page.setRequestInterception(true);
const THREE_JS = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8');
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
const errs = []; page.on('pageerror', e => errs.push(e.message));
await page.goto(`http://localhost:${sim.port}/?map=classic_kingdom${process.env.QS || ''}`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__engine && window.__engine.abilities, { timeout: 60000 });
const r = await page.evaluate(() => {
  window.__engine.loop = () => {}; window.__engine.update = () => {};
  const ab = window.__engine.abilities, bar = document.getElementById('ability-bar');
  let props = 0; const sp = CSSStyleDeclaration.prototype.setProperty;
  CSSStyleDeclaration.prototype.setProperty = function (...a) { props++; return sp.apply(this, a); };
  let muts = 0; const mo = new MutationObserver(l => { muts += l.length; });
  mo.observe(bar, { subtree: true, attributes: true, characterData: true, childList: true });
  let qsa = 0; const q = Element.prototype.querySelectorAll, q1 = Element.prototype.querySelector;
  Element.prototype.querySelectorAll = function (...a) { qsa++; return q.apply(this, a); };
  Element.prototype.querySelector = function (...a) { qsa++; return q1.apply(this, a); };
  const A = GameConfig.ABILITIES; ab.cd = { meteor: A.meteor.cooldown, freeze: A.freeze.cooldown };
  for (let i = 0; i < 200; i++) { ab.cd.meteor = Math.max(0, ab.cd.meteor - 0.1); ab.cd.freeze = Math.max(0, ab.cd.freeze - 0.1); ab.render(); }
  return new Promise(res => setTimeout(() => { mo.disconnect(); CSSStyleDeclaration.prototype.setProperty = sp; Element.prototype.querySelectorAll = q; Element.prototype.querySelector = q1;
    res({ setPropertyPerRender: props / 200, mutationsPerRender: muts / 200, queriesPerRender: qsa / 200,
      final: Array.from(bar.querySelectorAll('.ability-btn')).map(b => [b.className, b.style.getPropertyValue('--cd'), b.querySelector('.ability-cd').textContent]) }); }, 50));
});
console.log(JSON.stringify({ ...r, errs }));
await sim.close?.(); process.exit(0);
