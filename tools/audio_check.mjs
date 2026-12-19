// usage: node tools/audio_check.mjs <repoDir>  - checks: no sound before a tap, samples + music decode after it, 🔊 button cycles and is remembered.
import fs from 'fs'; import path from 'path'; import http from 'http';
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
const repo = process.argv[2] || '.';
const THREE_JS = fs.readFileSync('/opt/kstools/node_modules/three/build/three.min.js');
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  if (p.includes('three.min.js')) { res.writeHead(200,{'content-type':'text/javascript'}); return res.end(THREE_JS); }
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  if(p==='/js/12_engine.js'){res.writeHead(200,{'content-type':'text/javascript'});return res.end(fs.readFileSync(f,'utf8').replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();'));}
  const ext=path.extname(f); res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.mp3':'audio/mpeg','.glb':'model/gltf-binary'}[ext]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--autoplay-policy=no-user-gesture-required'], headless: 'shell' });
const page = await browser.newPage(); const errs = [];
page.on('pageerror', e => errs.push(e.message));
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('cdnjs') ? r.respond({status:200, contentType:'text/javascript', body: THREE_JS}) : r.continue());
await page.goto(`http://localhost:${port}/`, {waitUntil:'load'}); await new Promise(r=>setTimeout(r,2500));
const before = await page.evaluate(() => ({ ctx: !!__engine.audio.ctx, fetched: Object.keys(__engine.audio.raw).length }));
await page.mouse.click(640, 400); await new Promise(r=>setTimeout(r,2500));
const after = await page.evaluate(() => { const a = __engine.audio; return { state: a.ctx && a.ctx.state, decoded: Object.keys(a.buf).length, music: !!a.music, mode: a.mode, icon: document.getElementById('mute-btn').textContent }; });
await page.evaluate(() => { const b = document.getElementById('mute-btn'); b.click(); b.click(); });
const cyc = await page.evaluate(() => ({ mode: __engine.audio.mode, saved: localStorage.getItem('ks_audio'), icon: document.getElementById('mute-btn').textContent }));
await page.reload({waitUntil:'load'}); await new Promise(r=>setTimeout(r,1500));
const reload = await page.evaluate(() => ({ mode: __engine.audio.mode, icon: document.getElementById('mute-btn').textContent }));
await page.evaluate(() => localStorage.removeItem('ks_audio'));
console.log(JSON.stringify({ before, after, cyc, reload, errs }));
await browser.close(); srv.close();
