// usage: node tools/music_probe.mjs <repoDir> [query]  — when does music_battle.mp3 start downloading vs the last GLB?
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, q=''] = process.argv;
const THREE_JS = fs.readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url));
const srv = http.createServer((req,res)=>{ let p=decodeURIComponent(req.url.split('?')[0]); if(p==='/')p='/index.html';
  const f=path.join(repo,p); if(!fs.existsSync(f)){res.writeHead(404);return res.end();}
  res.writeHead(200); fs.createReadStream(f).pipe(res);}).listen(0);
const port = srv.address().port;
const browser = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: chromium.args, headless: 'shell' });
const page = await browser.newPage();
await page.setRequestInterception(true);
const t0 = Date.now(); const log = [];
page.on('request', r => { const u = r.url(); if (/\.(glb|mp3)/.test(u)) log.push([Date.now()-t0, 'req', u.split('/').pop().split('?')[0]]);
  u.includes('three.min.js') && !u.includes('localhost') ? r.respond({status:200, contentType:'text/javascript', body:THREE_JS}) : r.continue(); });
page.on('requestfinished', r => { const u = r.url(); if (/\.glb/.test(u)) log.push([Date.now()-t0, 'done', u.split('/').pop().split('?')[0]]); });
const errs=[]; page.on('pageerror', e=>errs.push(e.message));
await page.goto(`http://localhost:${port}/${q}`, {waitUntil:'load'});
await new Promise(r=>setTimeout(r,6000));
const glbDone = log.filter(l=>l[1]==='done').map(l=>l[0]); const mus = log.find(l=>l[2]==='music_battle.mp3');
const prog = await page.evaluate(()=>ModelLibrary.progress());
console.log(JSON.stringify({ lastGlbDone: Math.max(...glbDone), glbs: glbDone.length, musicReq: mus ? mus[0] : null, mp3s: log.filter(l=>l[2].endsWith('.mp3')).length, prog, errs }));
await browser.close(); srv.close();
