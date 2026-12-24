// usage: node tools/alloc_probe.mjs <repoDir> [ms]  — counts game-code THREE allocations per second of play, by call site
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, ms='4000'] = process.argv;
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  const ext=path.extname(f); res.writeHead(200,{'content-type':{'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'}[ext]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--window-size=1280,720'], headless: 'shell' });
const page = await browser.newPage(); await page.setViewport({width:1280,height:720});
await page.setRequestInterception(true);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue());
await page.goto(`http://localhost:${port}/?map=frost_peaks`, {waitUntil:'load'});
await new Promise(r=>setTimeout(r,5000));
await page.evaluate(() => {
  window.__alloc = {};
  for (const n of ['Vector3','Vector2','Color','Quaternion','Matrix4','Euler']) {
    const B = THREE[n];
    THREE[n] = class extends B { constructor(...a){ super(...a); const s=(new Error().stack.split('\n')[2]||'').replace(/.*\/js\//,'').replace(/\)$/,''); const k=n+' '+s; __alloc[k]=(__alloc[k]||0)+1; } };
  }
});
await new Promise(r=>setTimeout(r,+ms));
const a = await page.evaluate(() => __alloc);
const tot = Object.values(a).reduce((x,y)=>x+y,0);
console.log('total', tot, 'per s', (tot/(+ms/1000)).toFixed(0));
Object.entries(a).sort((x,y)=>y[1]-x[1]).slice(0,25).forEach(([k,v])=>console.log(v, k));
await browser.close(); srv.close();
