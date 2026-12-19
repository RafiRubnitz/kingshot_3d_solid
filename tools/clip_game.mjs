// Close-up clip of enemies inside the real game: walk, a hit, a death. Writes JPEG frames.
// usage: node tools/clip_game.mjs <repoDir> <outDir> [type=soldier] [old]   ('old' = skip the rigged model)
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, outDir, type = 'soldier', mode = ''] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const types = { '.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary' };
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
  res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: 'shell' });
const page = await browser.newPage(); await page.setViewport({ width: 640, height: 400 });
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
const errs=[]; page.on('pageerror', e=>errs.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await page.goto(`http://localhost:${srv.address().port}/`, { waitUntil: 'load' });
await new Promise(r => setTimeout(r, 3000));
const frames = await page.evaluate((type, mode) => {
  const E = window.__engine; E.loop = () => {};                       // we drive the frames ourselves
  if (mode) mode.split(',').forEach(n => { const r = ModelLibrary.cache.get(n === 'old' ? 'enemy_soldier_rig' : n); if (r) r.scene = null; });
  const dmg = E.damageEnemy.bind(E); let allow = false;
  E.damageEnemy = (e, d, sd) => { if (allow) dmg(e, d, sd); };   // towers can't touch the actors
  E.enemies.forEach(e => E.entityLayer.remove(e.mesh)); E.enemies = []; E.spawnQueue = []; E.waveState = 'prep'; E.prepTimer = 999;
  const L = E.worldMap.totalLen, at = L * 0.42;
  const es = [-1.6, 0, 1.6].map((lane, i) => E.spawnEnemy(type, at - i * 2.2, lane));
  es.forEach(e => { e.hp = e.maxHp = 1e9; });
  const sm = E.sceneMgr, cam = sm.camera, out = [];
  document.querySelectorAll('#hud, .hud, #ability-bar, #minimap').forEach(el => el.style.display = 'none');
  for (let f = 0; f < 84; f++) {
    allow = true; if (f === 22) E.damageEnemy(es[1], 1);
    if (f === 30) E.damageEnemy(es[0], 2e9); allow = false;
    E.update(1 / 30);
    const t = es[1].mesh;
    const eye = t.localToWorld(new THREE.Vector3(3.2, 2.6, 6.2)); cam.position.copy(eye);
    cam.lookAt(t.position.x, t.position.y + 0.9, t.position.z);
    sm.renderer.render(sm.scene, cam);
    out.push(sm.renderer.domElement.toDataURL('image/jpeg', 0.85));
  }
  return out;
}, type, mode);
frames.forEach((d, i) => fs.writeFileSync(path.join(outDir, `f${String(i).padStart(3, '0')}.jpg`), Buffer.from(d.split(',')[1], 'base64')));
console.log(JSON.stringify({ frames: frames.length, errs }));
await browser.close(); srv.close();
