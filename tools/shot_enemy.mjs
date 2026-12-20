// usage: ENEMY=boss AT=0.3 node tools/shot_enemy.mjs <repoDir> <out.png>
// Spawns one enemy on the road (AT = share of the road), parks the king beside it so the game camera frames it,
// waits a moment and screenshots. Freezes enemies' damage so nothing dies. For in-game before/after of a model.
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, out] = process.argv;
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp3':'audio/mpeg'};
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
  res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--window-size=1280,720'], headless: 'shell' });
const page = await browser.newPage(); await page.setViewport({width:1280,height:720}); const errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
await page.goto(`http://localhost:${srv.address().port}/`, {waitUntil:'load'}); await new Promise(r=>setTimeout(r,3500));
const info = await page.evaluate((type, at) => {
  const e = window.__engine; const L = e.worldMap.totalLen;
  e.spawnEnemy(type, L * at, 0); const en = e.enemies[e.enemies.length - 1];
  en.hp = en.maxHp = 1e9; e.update(0.016);
  e.king.x = en.mesh.position.x + 6; e.king.z = en.mesh.position.z + 6;
  return { x: en.mesh.position.x, z: en.mesh.position.z };
}, process.env.ENEMY || 'boss', +(process.env.AT || 0.3));
await new Promise(r=>setTimeout(r,2500));
await page.screenshot({path: out});
console.log(JSON.stringify({ info, errs })); await browser.close(); srv.close();
