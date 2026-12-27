// Before/after strip of one action inside the real game (js/61, 62, 63: Rafi's animation beats).
// usage: node tools/beat_strip.mjs <repoDir> <outDir> <scene[,scene]> [query]   e.g. ... cannon,magic beats=0
// scenes: ballista cannon mortar catapult magic frost | gate_<enemy> stomp | meteor bossdeath
// env N=<frames> (30 per second), EVERY=<n> keep every n-th frame, W/H picture size
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, outDir, scenes, query = ''] = process.argv; fs.mkdirSync(outDir, { recursive: true });
const N = +(process.env.N || 45), EVERY = +(process.env.EVERY || 3), W = +(process.env.W || 400), H = +(process.env.H || 300);
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary' };
const srv = http.createServer((q, res) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html'; const f = path.join(repo, p);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  if (p === '/js/12_engine.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(fs.readFileSync(f, 'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();')); }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res); }).listen(0);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: 'shell', protocolTimeout: 300000 });
await Promise.all(scenes.split(',').map(async sc => {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: W, height: H });
  await page.setRequestInterception(true);
  page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto(`http://localhost:${srv.address().port}/?${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000 }).catch(() => {}); await new Promise(r => setTimeout(r, 1200));
  const fr = await page.evaluate((sc, N, EVERY) => {
    const E = window.__engine; E.loop = () => {}; E.restartActive(); E.state = 'playing';
    E.spawnQueue = []; E.waveState = 'prep'; E.prepTimer = 999; E.castleHp = E.castleMaxHp = 9999; E.king.shootCd = 1e9; E.coins = 0;
    const L = E.worldMap.totalLen, sm = E.sceneMgr, cam = sm.camera, V = (x, y, z) => new THREE.Vector3(x, y, z), out = [], acts = {};
    const big = e => { e.hp = e.maxHp = 1e9; return e; }; let look, eye, follow = null;
    if (E.worldMap && TOWER_STATS[sc]) {
      const roadD = p => { let m = 1e9; for (let d = 0; d < L * .95; d += 2) { const c = E.worldMap.sampleCurve(d, 0); m = Math.min(m, Math.hypot(c.x - p.x, c.z - p.z)); } return m; };
      const pad = E.pads.filter(p => TOWER_STATS[p.type]).sort((a, b) => roadD(a) - roadD(b))[0]; pad.type = sc; pad.level = 1; pad.cooldown = 0; pad.angle = 0; E.rebuildPadMesh(pad);
      let best = 0, bd = 1e9; for (let d = 0; d < L * .95; d++) { const p = E.worldMap.sampleCurve(d, 0), q = Math.hypot(p.x - pad.x, p.z - pad.z); if (q < bd) { bd = q; best = d; } }
      for (let i = 0; i < 40; i++) E.update(1 / 30);
      const e = big(E.spawnEnemy('soldier', best, 0)); e.speed = 0.5; pad.cooldown = towerStat(sc, 'rate', 1) * 0.75;
      look = V(pad.x, pad.y + 4, pad.z); eye = V(pad.x - 4.5, pad.y + 7.8, pad.z + 6.5);
    } else if (sc.startsWith('gate_')) {
      const a = big(E.spawnEnemy(sc.slice(5), 0, 0)); a.dist = L * 0.99 - a.speed * 0.9; E.update(.001);
      const g = E.worldMap.sampleCurve(L * 0.99, 0); look = V(g.x, g.y + 1.2, g.z); eye = V(g.x + 5, g.y + 4.5, g.z + 7);
    } else if (sc === 'stomp') {
      const a = big(E.spawnEnemy('boss', L * .42, 0)); E.update(.001); a.stompT = .15; look = V(a.x, a.y + 2.2, a.z); { const y = a.mesh.rotation.y + 0.75; eye = V(a.x + Math.sin(y) * 11, a.y + 4, a.z + Math.cos(y) * 11); }
    } else if (sc === 'meteor' || sc === 'bossdeath') {
      const es = [0, 2, 4].map(d => E.spawnEnemy(sc === 'meteor' ? 'soldier' : d ? 'soldier' : 'boss', L * .42 + d, 0)); E.update(.001); const a = es[sc === 'meteor' ? 1 : 0];
      acts[2] = () => { if (sc === 'meteor') { E.abilities.cd.meteor = 0; E.abilities.castMeteorAt(a.x, a.z); } else { a.hp = 1; E.damageEnemy(a, 99); } };
      E.king.x = a.x + 6; E.king.z = a.z + 9; look = V(a.x, a.y + 2, a.z); eye = V(a.x + 8, a.y + 6, a.z + 12);
    }
    document.querySelectorAll('body > *:not(canvas)').forEach(e => { if (!e.querySelector('canvas')) e.style.visibility = 'hidden'; });
    for (let f = 0; f < N; f++) {
      if (acts[f]) acts[f]();
      if (E.stepFrame) E.stepFrame(1 / 30); else E.update(1 / 30);
      const kx = sm.camera.position.clone().sub(sm.camPos).add(E.bigHitOffset || V(0, 0, 0)); // keep the game's own shake/kick
      cam.position.copy(eye).add(kx); cam.lookAt(look);
      if (f % EVERY === 0) { sm.renderer.render(sm.scene, cam); out.push(sm.renderer.domElement.toDataURL('image/jpeg', .85)); }
    }
    return out;
  }, sc, N, EVERY).catch(e => { errs.push(String(e).slice(0, 400)); return []; });
  fr.forEach((d, i) => fs.writeFileSync(path.join(outDir, `${sc}_${String(i).padStart(2, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
  console.log(sc, fr.length, JSON.stringify(errs.slice(0, 3)));
}));
await browser.close(); srv.close();
