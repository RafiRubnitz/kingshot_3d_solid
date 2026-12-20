// usage: node tools/shot_loading.mjs <repoDir> <outPrefix>  - screenshots the key-art loading screen (webdriver flag hidden)
// and reports when it hides, plus the end screen backdrop.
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
page.on('pageerror', e => errs.push(e.message));
await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
await page.goto(`http://localhost:${srv.address().port}/`, {waitUntil:'domcontentloaded'});
await new Promise(r=>setTimeout(r,60)); await page.screenshot({path:`${out}_loading.png`});
const t0 = Date.now(); let hidden = null;
for (let i = 0; i < 60 && hidden == null; i++) { await new Promise(r=>setTimeout(r,250)); if (await page.evaluate(() => !document.getElementById('loading-screen'))) hidden = (Date.now()-t0+500)/1000; }
await page.evaluate(() => __engine.showEndOverlay(true)); await new Promise(r=>setTimeout(r,400));
await page.screenshot({path:`${out}_end.png`});
console.log(JSON.stringify({ hiddenAfterSec: hidden, errs }));
await browser.close(); srv.close();
