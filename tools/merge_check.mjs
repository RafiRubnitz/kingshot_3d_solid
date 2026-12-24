// usage: node tools/merge_check.mjs <repoDir> <mapId> <offParam> <hookName> [target]
// hookName may be a path from the engine, e.g. worldMap.__watchMerge; target: gate (default), tower, fence or sign
// Loads ?<offParam>=0, freezes the loop, renders a frame (main + shadow), calls engine[hookName](),
// renders again and reports draw calls before/after and the pixel diff between the two frames.
import chromium from '@sparticuz/chromium';
import puppeteer from 'puppeteer-core';
import fs from 'fs'; import path from 'path'; import http from 'http';
const [,, repo, map='frost_peaks', off='gatemerge', hook='__gateMerge', target='gate'] = process.argv;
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
const errs=[]; page.on('pageerror', e=>errs.push(e.message));
await page.goto(`http://localhost:${port}/?map=${map}&${off}=0`, {waitUntil:'load'});
await new Promise(r=>setTimeout(r,7000));
const out = await page.evaluate((hook, target) => {
  window.requestAnimationFrame = () => 0;
  return new Promise(res => setTimeout(() => {
    const e = window.__engine, sm = e.sceneMgr, r = sm.renderer, sc = sm.scene, cam = sm.camera;
    // look at the gate so the merged parts are on screen
    let gs = e.sgGate;
    if (target === 'tower') { const w = e.worldMap, t = w.watchtowers && w.watchtowers[0]; gs = t ? { x: t.x, y: t.lo + 4, z: t.z } : null; }
    if (target === 'sign') { const pd = (e.pads || []).find(p => p.sign && p.level === 0); gs = pd ? { x: pd.x, y: 0, z: pd.z } : null; }
    if (target === 'fence') { const hd = WorldLayout.halfD; gs = { x: 0, y: 0, z: -hd + 6 }; }
    if (gs && cam) { cam.position.set(gs.x + 14, gs.y + 12, gs.z + 18); cam.lookAt(gs.x, gs.y + 3, gs.z); cam.updateMatrixWorld(); }
    const W = r.domElement.width, H = r.domElement.height, gl = r.getContext();
    function frame() { r.info.autoReset = false; r.info.reset(); r.setRenderTarget(null); r.render(sc, cam); const calls = r.info.render.calls; r.info.autoReset = true;
      const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { calls, px }; }
    frame(); const A = frame();
    const hp = hook.split('.'); let ho = e; for (let i = 0; i < hp.length - 1; i++) ho = ho[hp[i]]; ho[hp[hp.length - 1]]();
    frame(); const B = frame();
    let diff = 0, maxd = 0; for (let i = 0; i < A.px.length; i += 4) { const d = Math.max(Math.abs(A.px[i]-B.px[i]), Math.abs(A.px[i+1]-B.px[i+1]), Math.abs(A.px[i+2]-B.px[i+2])); if (d > 2) diff++; if (d > maxd) maxd = d; }
    res({ callsBefore: A.calls, callsAfter: B.calls, pixels: W * H, diffPx: diff, maxd });
  }, 300));
}, hook, target);
console.log(JSON.stringify({ ...out, errs }));
await browser.close(); srv.close();
