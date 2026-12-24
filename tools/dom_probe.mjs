// DOM writes per frame on the same seeded mid-battle as tools/perf.mjs (innerHTML sets, inline style left/top/display sets).
// usage: node tools/dom_probe.mjs <repoDir>   env as tools/perf.mjs. Prints one JSON line.
// Based on tools/perf.mjs.
// usage: node tools/perf.mjs <repoDir> [outPrefix]   env: MAP=<idx> (default today's), WAVE=<n> (default 4), FRAMES=<n> (default 180)
// Prints one JSON line: draw calls, triangles, scene counts, JS ms per frame (update / render submit), allocations.
// With outPrefix it also saves 3 screenshots of the same seeded frames, for tools/pixdiff.mjs before/after.
// Headless Chrome renders on the CPU (SwiftShader), so "render ms" is CPU cost of the draw calls, not GPU time.
import { openSim } from './simcore.mjs';
const [,, repo = '.', out] = process.argv;
const d = new Date(); const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
const mapIdx = process.env.MAP !== undefined ? +process.env.MAP : ((day % 10) + 10) % 10;
const WAVE = +(process.env.WAVE || 4), FRAMES = +(process.env.FRAMES || 180);
const sim = await openSim(repo);
const ctx = await sim.browser.createBrowserContext();
const page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 720 });
await page.evaluateOnNewDocument(() => { window.__seed = sd => { let a = (sd >>> 0) || 1; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }; window.__seed(1);
  // fixed clock: visuals that read performance.now / Date.now repeat frame for frame
  const rn = performance.now.bind(performance); window.__rt = rn; let clock = 0; const q = []; window.requestAnimationFrame = cb => { q.push(cb); return q.length; }; window.cancelAnimationFrame = () => {};
  window.__tick = ms => { clock += ms; const run = q.splice(0); run.forEach(cb => { try { cb(clock); } catch (e) {} }); }; performance.now = () => clock; Date.now = () => 1766500000000 + clock; });
if (process.env.DOMLEVEL) await page.evaluateOnNewDocument(() => { window.__domLevel1 = true; });
await page.setRequestInterception(true);
// object ids from a counter (like simcore.mjs), so creating objects never shifts the seeded Math.random stream that visual FX use
const UUID_OLD = 'function ct(){const t=4294967295*Math.random()|0,e=4294967295*Math.random()|0,n=4294967295*Math.random()|0,i=4294967295*Math.random()|0;';
const UUID_NEW = 'let __uidN=0;const __uidR=()=>Math.imul(++__uidN,2654435761)>>>0;function ct(){const t=__uidR()|0,e=__uidR()|0,n=__uidR()|0,i=__uidR()|0;';
const THREE_JS = (await import('fs')).readFileSync(new URL('./node_modules/three/build/three.min.js', import.meta.url), 'utf8').replace(UUID_OLD, UUID_NEW);
page.on('request', r => r.url().includes('three.min.js') && !r.url().includes('localhost') ? r.respond({ status: 200, contentType: 'text/javascript', body: THREE_JS }) : r.continue());
const errs = []; page.on('pageerror', e => errs.push(e.message));
const net = {}; page.on('response', async r => { try { const u = new URL(r.url()); if (u.hostname === 'localhost') net[u.pathname] = (await r.buffer()).length; } catch (_) {} });
await page.goto(`http://localhost:${sim.port}/`, { waitUntil: 'load' });
const mapId = await page.evaluate(i => MapRegistry.all()[+i].id, mapIdx);
await page.goto(`http://localhost:${sim.port}/?map=${mapId}&q=high${process.env.QS || ""}`, { waitUntil: 'load' });
await page.evaluate(() => { window.__engine.loop = () => {}; });
await page.evaluate(() => { const b = document.getElementById('start-btn'); if (b && b.offsetParent) b.click(); });
await page.waitForFunction(() => ModelLibrary.progress() >= 1, { timeout: 60000, polling: 200 }).catch(() => {});
await new Promise(r => setTimeout(r, 1500));
await page.evaluate(() => { const ls = document.getElementById('loading-screen'); if (ls) ls.remove(); });
await page.evaluate(() => { const e = window.__engine; e.loop = () => {}; e.restartActive();
  e.globalTime = 0; e.payTickTimer = 0; e.bhTick = 0; e.lastFrame = 0; e.holoT = 0; window.__seed(7920); GameRng.seed(7920); });
// play (greedy buys, 30 fps updates, a render every 20th frame so lazy visuals build) up to the middle of wave WAVE
const reached = await page.evaluate(async (WAVE) => {
  const e = window.__engine, sm = e.sceneMgr, dt = 1 / 30;
  const road = e.worldMap.roadSamples;
  const power = (pad, L) => padPower(pad.type, L, pad.x, pad.z, road, e.worldMap.totalLen);
  let t = 0, fr = 0; e.coins += 3000; // a built-up mid game, not a balance test
  while (t < 900 && e.state === 'playing') {
    const acts = e.pads.filter(p => TOWER_STATS[p.type] && p.level < p.maxLevel).map(p => ({ p, cost: p.costs[p.level], v: (power(p, p.level + 1) - power(p, p.level)) / p.costs[p.level] })).sort((a, b) => b.v - a.v);
    if (acts[0] && e.coins >= acts[0].cost) { e.coins -= acts[0].cost; acts[0].p.level++; e.rebuildPadMesh(acts[0].p); }
    window.__tick(dt * 1000); e.update(dt); if ((++fr % 40) === 0) sm.render(dt); t += dt;
    if (e.waveIndex + 1 >= WAVE && e.enemies.filter(x => !x.dead).length >= 12) break;
  }
  return { t: +t.toFixed(1), wave: e.waveIndex + 1, alive: e.enemies.filter(x => !x.dead).length, state: e.state };
}, WAVE);
// warm up: 200 drawn frames, as a player sees them (lazy visuals and the static batches settle)
await page.evaluate(() => { const e = window.__engine; for (let i = 0; i < 200; i++) { window.__tick(1000 / 60); e.update(1 / 60); e.sceneMgr.render(1 / 60); } });
// the 3D frame only (the HTML HUD animates on the real clock), read right after a render
const shot = async (k) => { const url = await page.evaluate(() => { const sm = window.__engine.sceneMgr; sm.render(0); return sm.renderer.domElement.toDataURL('image/png'); });
  (await import('fs')).writeFileSync(`${out}_${k}.png`, Buffer.from(url.split(',')[1], 'base64')); };
if (out) await shot('a');
const res = await page.evaluate(async (FRAMES) => {
  const e = window.__engine, sm = e.sceneMgr, r = sm.renderer, dt = 1 / 60;
  // count game-code allocations of common THREE classes
  const alloc = {}; const names = ['Vector3', 'Vector2', 'Color', 'Quaternion', 'Matrix4', 'Euler', 'Mesh', 'Group', 'Sprite', 'Points', 'Line', 'BufferGeometry', 'MeshBasicMaterial', 'MeshStandardMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial', 'SpriteMaterial', 'PointsMaterial', 'LineBasicMaterial', 'SphereGeometry', 'BoxGeometry', 'CylinderGeometry', 'ConeGeometry', 'PlaneGeometry', 'RingGeometry', 'TorusGeometry', 'IcosahedronGeometry', 'OctahedronGeometry', 'DodecahedronGeometry', 'CircleGeometry', 'PointLight', 'CanvasTexture'];
  const orig = {}; names.forEach(n => { if (!THREE[n]) return; orig[n] = THREE[n]; THREE[n] = new Proxy(orig[n], { construct(T, a, nt) { alloc[n] = (alloc[n] || 0) + 1; return Reflect.construct(T, a, nt); } }); });
  r.info.autoReset = false;
  const dom = { innerHTML: 0, left: 0, top: 0, display: 0 }; const undo = [];
  const wrap = (proto, k) => { const d = Object.getOwnPropertyDescriptor(proto, k); if (!d || !d.set) return false; Object.defineProperty(proto, k, { ...d, set(v) { dom[k]++; return d.set.call(this, v); } }); undo.push(() => Object.defineProperty(proto, k, d)); return true; };
  if (window.__domLevel1) e.pads.forEach(p => { if (p.level > 1) { p.level = 1; p.paid = 0; try { e.rebuildPadMesh(p); } catch (_) {} } }); // DOMLEVEL=1: towers at level 1, so their upgrade badges show
  wrap(Element.prototype, 'innerHTML');
  ['left', 'top', 'display'].forEach(k => { let p = Object.getPrototypeOf(document.body.style); while (p && !Object.getOwnPropertyDescriptor(p, k)) p = Object.getPrototypeOf(p); if (p) wrap(p, k); });
  let calls = 0, tris = 0, upd = 0, ren = 0, maxF = 0, added = 0, removed = 0;
  const S = THREE.Object3D.prototype; const oa = S.add, orm = S.remove;
  S.add = function (...o) { added += o.length; return oa.apply(this, o); }; S.remove = function (...o) { removed += o.length; return orm.apply(this, o); };
  const h0 = performance.memory ? performance.memory.usedJSHeapSize : 0; const geo0 = r.info.memory.geometries, tex0 = r.info.memory.textures;
  for (let i = 0; i < FRAMES; i++) {
    r.info.reset();
    const t0 = window.__rt(); window.__tick(dt * 1000); e.update(dt); const t1 = window.__rt(); sm.render(dt); const t2 = window.__rt();
    upd += t1 - t0; ren += t2 - t1; maxF = Math.max(maxF, t2 - t0);
    calls += r.info.render.calls; tris += r.info.render.triangles;
  }
  names.forEach(n => { if (orig[n]) THREE[n] = orig[n]; }); S.add = oa; S.remove = orm; undo.forEach(f => f());
  window.__dom = Object.fromEntries(Object.entries(dom).map(([k, v]) => [k, +(v / FRAMES).toFixed(1)]));
  const sc = { objects: 0, meshes: 0, visibleMeshes: 0, skinned: 0, castShadow: 0, sprites: 0, points: 0, lines: 0, lights: 0, shadowLights: 0, instanced: 0 };
  const mats = new Set(), geos = new Set();
  sm.scene.traverse(o => { sc.objects++;
    if (o.isLight) { sc.lights++; if (o.castShadow) sc.shadowLights++; }
    if (o.isSprite) sc.sprites++; if (o.isPoints) sc.points++; if (o.isLine) sc.lines++;
    if (o.isMesh) { sc.meshes++; let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) sc.visibleMeshes++; if (o.isSkinnedMesh) sc.skinned++; if (o.isInstancedMesh) sc.instanced++; if (o.castShadow && v) sc.castShadow++; }
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => mats.add(m)); if (o.geometry) geos.add(o.geometry); });
  const skels = new Set(); let boneTex = 0; const texs = new Set(); const byName = {};
  sm.scene.traverse(o => { if (o.skeleton) { if (!skels.has(o.skeleton)) { skels.add(o.skeleton); if (o.skeleton.boneTexture) boneTex++; } }
    if (o.isMesh || o.isSprite) { const k = (o.name || o.parent && o.parent.name || '?').slice(0, 24); byName[k] = (byName[k] || 0) + 1; }
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'alphaMap'].forEach(k => m[k] && texs.add(m[k]))); });
  sc.skeletons = skels.size; sc.boneTextures = boneTex; sc.materialTextures = texs.size;
  sc.topNames = Object.entries(byName).sort((a, b) => b[1] - a[1]).slice(0, 25);
  const shadow = sm.sun ? sm.sun.shadow.mapSize.x : 0;
  return { domPerFrame: window.__dom, frames: FRAMES, drawCalls: Math.round(calls / FRAMES), triangles: Math.round(tris / FRAMES), updateMs: +(upd / FRAMES).toFixed(2), renderMs: +(ren / FRAMES).toFixed(2), worstFrameMs: +maxF.toFixed(1),
    scene: sc, materials: mats.size, geometries: geos.size, gpuGeometries: r.info.memory.geometries, gpuTextures: r.info.memory.textures, programs: (r.info.programs || []).length,
    newGeometriesDuring: r.info.memory.geometries - geo0, newTexturesDuring: r.info.memory.textures - tex0,
    allocPerFrame: Object.fromEntries(Object.entries(alloc).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / FRAMES).toFixed(1)])),
    addsPerFrame: +(added / FRAMES).toFixed(1), removesPerFrame: +(removed / FRAMES).toFixed(1),
    heapMB: +((performance.memory ? performance.memory.usedJSHeapSize : 0) / 1048576).toFixed(1), heapGrowMB: +(((performance.memory ? performance.memory.usedJSHeapSize : 0) - h0) / 1048576).toFixed(1),
    shadowMap: shadow, pixelRatio: r.getPixelRatio(), composer: !!sm.composer };
}, FRAMES).catch(err => ({ err: String(err) }));
if (out) { // two more seeded frames
  for (const k of ['b', 'c']) { await page.evaluate(() => { const e = window.__engine; for (let i = 0; i < 30; i++) { window.__tick(1000 / 60); e.update(1 / 60); e.sceneMgr.render(1 / 60); } }); await shot(k); }
}
const bytes = Object.values(net).reduce((a, b) => a + b, 0);
const top = Object.entries(net).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + Math.round(v / 1024)).slice(0, +(process.env.TOP || 0));
console.log(JSON.stringify({ map: mapId, top, reached, ...res, downloadKB: Math.round(bytes / 1024), files: Object.keys(net).length, errs }));
await page.close(); await ctx.close(); await sim.close();
