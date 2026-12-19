// usage: node tools/anim_strip.mjs <repoDir> </path/in/repo.glb> <out.png> [cols] [Clip,Clip]
import chromium from '@sparticuz/chromium'; import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, glb, out, cols='6', clips, side] = process.argv;
const here = path.dirname(new URL(import.meta.url).pathname);
const types={'.html':'text/html','.js':'text/javascript','.glb':'model/gltf-binary'};
const srv=http.createServer((req,res)=>{ const p=decodeURIComponent(req.url.split('?')[0]);
  const f = p.startsWith('/studio/')? path.join(here,p) : path.join(repo,p);
  if(!fs.existsSync(f)){res.writeHead(404);return res.end();} res.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'}); fs.createReadStream(f).pipe(res);}).listen(0);
const browser=await puppeteer.launch({executablePath:await chromium.executablePath(),args:chromium.args,headless:'shell'});
const page=await browser.newPage(); await page.setViewport({width:1600,height:1000});
const errs=[]; page.on('pageerror',e=>errs.push(e.message)); page.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await page.goto(`http://localhost:${srv.address().port}/studio/anim.html`,{waitUntil:'load'});
const info=await page.evaluate((u,c,cl,s)=>window.strip(u,+c,200,cl?cl.split(','):null,s==='side'),glb,cols,clips,side).catch(e=>({error:String(e)}));
const canvas=await page.$('canvas'); if(canvas) await canvas.screenshot({path:out});
console.log(JSON.stringify({info,errs})); await browser.close(); srv.close();
