// usage: [Q="?trees=code"] node shot_wide.mjs <repoDir> <outPrefix> [waitMs] [mapIdx] -> <out>_wide0/1.jpg from two fixed wide cameras (look checks of scenery the game camera rarely shows)
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, out, waitMs='6000', mapIdx] = process.argv;
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
  const ext=path.extname(f); res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'}[ext]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--window-size=1280,720'], headless: 'shell' });
const page = await browser.newPage(); await page.setViewport({width:1280,height:720});
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
const errs=[]; page.on('pageerror', e=>errs.push(e.message)); page.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
await page.goto(`http://localhost:${port}/${process.env.Q||""}`, {waitUntil:'load'});
await new Promise(r=>setTimeout(r,2000));
await page.screenshot({path: out+'_menu.png'});
if (mapIdx) { const id = await page.evaluate(i => MapRegistry.all()[+i].id, mapIdx); await page.goto(`http://localhost:${port}/?map=${id}`, {waitUntil:'load'}); await new Promise(r=>setTimeout(r,2000)); }
await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); });
await new Promise(r=>setTimeout(r,+waitMs));
if (process.env.BUILD_TYPE) { const info = await page.evaluate((t)=>{ const e=window.__engine; if(!e) return 'no engine'; const pad=e.pads.find(p=>p.level===0) ; if(!pad) return 'no pad'; pad.type=t; pad.level=+(process_level=2); e.rebuildPadMesh(pad); e.king && e.king.group && e.king.group.position.set(pad.x+5,e.king.group.position.y,pad.z+5); return {x:pad.x,z:pad.z}; }, process.env.BUILD_TYPE).catch(e=>String(e)); console.log('built', JSON.stringify(info)); await new Promise(r=>setTimeout(r,2500)); }
if (process.env.SPAWN) { await page.evaluate((process_env_pos) => { const e = window.__engine; const L = e.worldMap.totalLen; ['shield','soldier','runner','sapper','boss'].forEach((t, i) => e.spawnEnemy(t, L * (+process_env_pos) + i * 2.6, 0)); e.update(0.016); }, process.env.SPAWN); await new Promise(r=>setTimeout(r,1500)); }
const shots = await page.evaluate(()=>{const e=window.__engine,s=e.sceneMgr,c=s.camera.clone();const out=[];for(const [x,y,z,tx,tz] of [[-20,34,70,-20,20],[-75,30,40,-50,-5]]){c.position.set(x,y,z);c.lookAt(tx,0,tz);c.updateMatrixWorld();s.renderer.render(s.scene,c);out.push(s.renderer.domElement.toDataURL('image/jpeg',0.85));}return out;});
shots.forEach((d,i)=>fs.writeFileSync(out+'_wide'+i+'.jpg', Buffer.from(d.split(',')[1],'base64')));
console.log(JSON.stringify({errs}));
await browser.close(); srv.close();
