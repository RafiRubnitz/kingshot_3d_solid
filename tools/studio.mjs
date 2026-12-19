// usage: node tools/studio.mjs <repoDir> <target> <out.png> [--export out.glb | --portrait]
// target: tower:<id>:<level> | enemy:<id> | glb:/<path inside repo or /out/...>
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, target, out, flag, glbOut] = process.argv;
const here = path.dirname(new URL(import.meta.url).pathname);
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary'};
const srv=http.createServer((req,res)=>{ const p=decodeURIComponent(req.url.split('?')[0]);
  const f = p.startsWith('/studio/')? path.join(here,p) : p.startsWith('/abs/')? p.slice(4) : path.join(repo,p);
  if(!fs.existsSync(f)){res.writeHead(404);return res.end();} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:'shell'});
const page=await browser.newPage(); await page.setViewport({width:800,height:800});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(`http://localhost:${srv.address().port}/studio/studio.html`,{waitUntil:'load'});
const info=await page.evaluate((t,flag)=>window.studio(t, flag==='--portrait'?224:384, flag==='--portrait'),target,flag).catch(e=>({error:String(e)}));
const canvas=await page.$('canvas'); if(canvas) await canvas.screenshot({path:out});
if(flag==='--export'){ const bytes=await page.evaluate(t=>window.exportGLB(t),target); fs.writeFileSync(glbOut,Buffer.from(bytes)); info.glbBytes=bytes.length; }
console.log(JSON.stringify({target,info,errs}));
await browser.close(); srv.close();
