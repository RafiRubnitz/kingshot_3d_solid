// usage: node tools/scene_probe.mjs <repoDir> [mapId] [waitMs] — draw calls/tris and the biggest groups of visible meshes
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, map='frost_peaks', ms='9000'] = process.argv;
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
await page.evaluateOnNewDocument(() => { let T; Object.defineProperty(window,'THREE',{configurable:true,get(){return T;},set(v){ T=v;
  for (const n of ['Mesh','InstancedMesh','Points','Sprite','Line']) { let W; Object.defineProperty(v,n,{configurable:true,enumerable:true,get(){return W;},set(B){ W=class extends B{ constructor(...a){ super(...a); const st=new Error().stack.split('\n').slice(2).map(l=>(l.match(/js\/([\w.]+)\?v=\d+:(\d+)/)||[])).filter(m=>m[1]&&!m[1].startsWith('vendor')); this.userData.__site=st.slice(0,2).map(m=>m[1]+':'+m[2]).join('<'); } }; }}); }
}}); });
await page.goto(`http://localhost:${port}/?map=${map}`, {waitUntil:'load'});
await new Promise(r=>setTimeout(r,+ms));
const out = await page.evaluate(() => {
  const e = window.__engine; const sm = e.sceneMgr; 
  const scene = (sm && sm.scene) || e.scene; const r = sm && sm.renderer;
  const groups = {}; let n=0, cast=0;
  scene.traverseVisible(o => { if (!(o.isMesh||o.isPoints||o.isLine||o.isSprite)) return; n++; if(o.castShadow) cast++;
    let p=o, path=[]; while(p && p!==scene && path.length<3){ path.unshift(p.name||p.type); p=p.parent; }
    const k=(o.isInstancedMesh?'I:':'')+(o.geometry&&o.geometry.type)+' | '+(o.userData.__site||path.join('/'));
    const g=groups[k]||(groups[k]={n:0,cast:0}); g.n++; if(o.castShadow)g.cast++; });
  let calls=0,tris=0; const rr=r.render.bind(r); r.render=(a,b)=>{rr(a,b); calls+=r.info.render.calls; tris+=r.info.render.triangles;}; sm.render(0.016); r.render=rr;
  return { frame:{calls,tris}, info: r ? {calls:r.info.render.calls, tris:r.info.render.triangles, geos:r.info.memory.geometries, tex:r.info.memory.textures} : null, n, cast,
    top: Object.entries(groups).sort((a,b)=>b[1].n-a[1].n).slice(0,30) };
});
console.log(JSON.stringify(out.frame),JSON.stringify(out.info), 'visible', out.n, 'cast', out.cast);
out.top.forEach(([k,v])=>console.log(v.n, v.cast, k));
await browser.close(); srv.close();
