// Runs the REAL game in plain Node, no browser: jsdom for the page, headless-gl (WebGL 1) for the 3D picture.
// Made 2026-12-29 because a session may not install Chromium. One game per process (globals are the page's globals).
// Needs (outside the repo, KSTOOLS=/root/kstools): npm i jsdom gl @napi-rs/canvas ; three.min.js r128 (THREE_JS=path).
// For pictures also Xvfb: `Xvfb :99 -screen 0 1280x1024x24 +extension GLX &` and DISPLAY=:99.
import fs from 'fs'; import path from 'path'; import vm from 'vm'; import { createRequire } from 'module';
const KST = process.env.KSTOOLS || (fs.existsSync('/root/kstools/node_modules') ? '/root/kstools' : '/root/simkit');
const req = createRequire(path.join(KST, 'x.js'));
let JSDOM = null, HWin = null; try { ({ JSDOM } = req('jsdom')); } catch (_) { ({ Window: HWin } = req('happy-dom')); }      // either page library works
let nc; try { nc = req('@napi-rs/canvas'); } catch (_) { nc = createRequire('/opt/node-tools/x.js')('@napi-rs/canvas'); }
const { createCanvas, loadImage } = nc;
const THREE_JS = process.env.THREE_JS || '/mnt/project-files/kingshot/tools/studio/three.min.js';

export async function boot(repo, { query = '', render = false, width = 390, height = 844, seed = 1, now = null, storage = {}, models = true, touch = true } = {}) {
  repo = path.resolve(repo);
  const html = fs.readFileSync(path.join(repo, 'index.html'), 'utf8');
  const page = html.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '');
  const mk = () => { const w = new HWin({ url: 'http://localhost/' + query, settings: { disableJavaScriptEvaluation: true, disableCSSFileLoading: true, disableJavaScriptFileLoading: true } }); w.document.write(page.replace(/<link[^>]*>/g, '')); return { window: w }; };
  const dom = JSDOM ? new JSDOM(page, { url: 'http://localhost/' + query, pretendToBeVisual: false }) : mk();
  const W = dom.window, G = globalThis;
  const put = (k, v) => Object.defineProperty(G, k, { value: v, writable: true, configurable: true });
  const errs = []; 
  put('window', G); put('self', G); put('document', W.document); put('location', W.location);
  put('navigator', { userAgent: 'nodesim', webdriver: true, maxTouchPoints: touch ? 5 : 0, language: 'he' });
  put('localStorage', W.localStorage); put('sessionStorage', W.sessionStorage); put('history', W.history);
  for (const [k, v] of Object.entries(storage)) W.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  for (const k of ['Event', 'CustomEvent', 'MouseEvent', 'KeyboardEvent', 'HTMLElement', 'HTMLCanvasElement', 'HTMLImageElement', 'Node', 'Element', 'DOMParser', 'getComputedStyle', 'NodeFilter']) put(k, W[k]);
  put('PointerEvent', W.PointerEvent || W.MouseEvent);
  put('addEventListener', W.addEventListener.bind(W)); put('removeEventListener', W.removeEventListener.bind(W)); put('dispatchEvent', W.dispatchEvent.bind(W));
  put('innerWidth', width); put('innerHeight', height); put('devicePixelRatio', 1);
  put('matchMedia', q => ({ matches: /max-width:\s*(\d+)/.test(q) ? width <= +/max-width:\s*(\d+)/.exec(q)[1] : /coarse/.test(q) && touch, media: q, addEventListener() {}, addListener() {}, removeEventListener() {} }));
  put('requestAnimationFrame', () => 0); put('cancelAnimationFrame', () => {});
  put('alert', () => {}); put('AudioContext', undefined); put('webkitAudioContext', undefined);
  put('__errs', errs);
  // sizes: jsdom has no layout
  for (const [p, v] of [['clientWidth', width], ['clientHeight', height], ['offsetWidth', width], ['offsetHeight', height]]) Object.defineProperty(W.HTMLElement.prototype, p, { get() { return v; }, configurable: true });
  W.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, width, height, right: width, bottom: height, x: 0, y: 0 });
  // canvases: 2d through @napi-rs/canvas, webgl through headless-gl
  const back = new WeakMap();
  const c2d = c => { let b = back.get(c); if (!b) { b = createCanvas(c.width || 300, c.height || 150); back.set(c, b); } if (b.width !== c.width || b.height !== c.height) { b.width = c.width; b.height = c.height; } return b; };
  const srcOf = o => (o && o.__img) || (o && back.has(o) ? c2d(o) : null) || (o && o.tagName === 'CANVAS' ? c2d(o) : null);
  let glCtx = null;
  put('__px', o => { const i = srcOf(o) || o; if (!i || !i.width) return null; const c = createCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); return { width: i.width, height: i.height, data: x.getImageData(0, 0, i.width, i.height).data }; });   // for raster.mjs
  W.HTMLCanvasElement.prototype.getContext = function (t) {
    if (t === '2d') { const x = c2d(this).getContext('2d'); if (!x.__p) { x.__p = 1; const d = x.drawImage.bind(x); x.drawImage = (im, ...a) => { const s = srcOf(im) || im; try { return d(s, ...a); } catch (e) { return undefined; } }; const cp = x.createPattern.bind(x); x.createPattern = (im, r) => { const s = srcOf(im) || im; return cp(s, r); }; } return x; }
    if (/webgl2/.test(t)) return null;
    if (/webgl/.test(t)) { if (!render) return null; if (!glCtx) glCtx = makeGL(width, height, srcOf); this.__gl = glCtx; glCtx.canvas = this; return glCtx; }
    return null;
  };
  W.HTMLCanvasElement.prototype.toDataURL = function () { return 'data:image/png;base64,' + c2d(this).toBuffer('image/png').toString('base64'); };
  W.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new Blob([c2d(this).toBuffer('image/png')], { type: 'image/png' })); };
  // images: decoded with @napi-rs/canvas
  class Img { constructor() { this.complete = false; this.width = 0; this.height = 0; this.naturalWidth = 0; this.naturalHeight = 0; this._l = {}; }
    addEventListener(t, f) { (this._l[t] = this._l[t] || []).push(f); } removeEventListener(t, f) { this._l[t] = (this._l[t] || []).filter(x => x !== f); }
    _f(t) { const e = { type: t, target: this }; if (this['on' + t]) this['on' + t].call(this, e); (this._l[t] || []).slice().forEach(f => f.call(this, e)); }
    set src(u) { this._s = u; pend++; readUrl(u).then(b => loadImage(b)).then(i => { this.__img = i; this.width = this.naturalWidth = i.width; this.height = this.naturalHeight = i.height; this.complete = true; this._f('load'); }).catch(() => this._f('error')).finally(() => pend--); } get src() { return this._s; } }
  put('Image', Img); put('HTMLImageElement', Img);
  const ce = W.document.createElement.bind(W.document), ceNS = W.document.createElementNS.bind(W.document);
  let parsing = 0;                                          // happy-dom builds its own <img> tags through this call too
  if (!JSDOM) { const d = Object.getOwnPropertyDescriptor(W.Element.prototype, 'innerHTML'); Object.defineProperty(W.Element.prototype, 'innerHTML', { ...d, set(v) { parsing++; try { d.set.call(this, v); } finally { parsing--; } } }); }
  W.document.createElementNS = (ns, t, ...a) => t === 'img' && !parsing ? new Img() : ceNS(ns, t, ...a);
  let pend = 0; const blobs = new Map(); let bn = 0;
  put('__pending', () => pend);
  const URL0 = G.URL; URL0.createObjectURL = b => { const k = 'blob:ns/' + (++bn); blobs.set(k, b); return k; }; URL0.revokeObjectURL = () => {};
  const readUrl = async u => { if (blobs.has(u)) return Buffer.from(await blobs.get(u).arrayBuffer()); if (u.startsWith('data:')) return Buffer.from(u.split(',')[1], 'base64'); return fs.promises.readFile(path.join(repo, decodeURIComponent(u.replace(/^https?:\/\/localhost\//, '').split('?')[0]))); };
  put('XMLHttpRequest', class { open(m, u) { this.u = u; } setRequestHeader() {} overrideMimeType() {} addEventListener(t, f) { this['_' + t] = f; } abort() {}
    send() { pend++; (models ? readUrl(this.u) : Promise.reject(new Error('off'))).then(b => { this.status = 200; this.response = this.responseType === 'arraybuffer' ? b.buffer.slice(b.byteOffset, b.byteOffset + b.length) : b.toString('utf8'); this._load && this._load.call(this, { target: this }); }, e => this._error && this._error.call(this, e)).catch(e => errs.push('xhr ' + e.stack)).finally(() => pend--); } });
  put('fetch', async u => { throw new Error('network off: ' + u); });
  if (now !== null) { const D0 = Date; const off = now - D0.now(); class D extends D0 { constructor(...a) { if (a.length) super(...a); else super(D0.now() + off); } static now() { return D0.now() + off; } } put('Date', D); }
  const rnd = sd => { let a = (sd >>> 0) || 1; Math.random = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  put('__seed', rnd); rnd(seed);
  const run = (code, name) => vm.runInThisContext(code, { filename: name });
  run('{const module=undefined,exports=undefined,define=undefined;' + '}', 'x');
  let three = fs.readFileSync(THREE_JS, 'utf8');
  const UO = 'function ct(){const t=4294967295*Math.random()|0,e=4294967295*Math.random()|0,n=4294967295*Math.random()|0,i=4294967295*Math.random()|0;';
  const UN = 'let __uidN=0;const __uidR=()=>Math.imul(++__uidN,2654435761)>>>0;function ct(){const t=__uidR()|0,e=__uidR()|0,n=__uidR()|0,i=__uidR()|0;';
  if (three.includes(UO)) three = three.replace(UO, UN);
  run(three, 'three.min.js');
  if (!render) stubRenderer(G.THREE);
  for (const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    const src = /src="([^"]+)"/.exec(m[1]);
    if (src && /^https?:/.test(src[1])) continue;
    const f = src ? src[1].split('?')[0] : 'inline';
    let code = src ? fs.readFileSync(path.join(repo, f), 'utf8') : m[2];
    if (f.endsWith('12_engine.js')) code = code.replace(/\n\s*new GameEngine\(\);/, '\nwindow.__engine = new GameEngine();');
    try { run(code, f); } catch (e) { errs.push(f + ': ' + e.stack.split('\n').slice(0, 3).join(' ')); }
  }
  run('window.__x = n => eval(n);', 'x');
  const engine = G.__engine;
  if (engine) engine.loop = () => {};
  const settle = async (ms = 20000) => { const t0 = Date.now(); let quiet = 0; while (Date.now() - t0 < ms) { await new Promise(r => setTimeout(r, 20)); if (pend === 0) { if (++quiet > 6) break; } else quiet = 0; } };
  await settle();
  const shot = file => { const px = glCtx, w = px.drawingBufferWidth, h = px.drawingBufferHeight; const b = new Uint8Array(w * h * 4); px.bindFramebuffer(px.FRAMEBUFFER, null); px.readPixels(0, 0, w, h, px.RGBA, px.UNSIGNED_BYTE, b);
    const c = createCanvas(w, h), x = c.getContext('2d'), im = x.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(b.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); for (let i = 3; i < im.data.length; i += 4) im.data[i] = 255; x.putImageData(im, 0, 0); if (file) fs.writeFileSync(file, c.toBuffer('image/jpeg', 90)); return c; };
  return { dom, engine, errs, settle, shot, x: G.__x, createCanvas };
}

function makeGL(w, h, srcOf) {
  const gl = req('gl')(w, h, { preserveDrawingBuffer: true, antialias: true, stencil: true });
  if (!gl) throw new Error('no WebGL: start Xvfb and set DISPLAY');
  let flip = false, prem = false; const ps = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (p, v) => { if (p === gl.UNPACK_FLIP_Y_WEBGL) { flip = !!v; return; } if (p === gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) { prem = !!v; return; } if (p === 0x9243) return; ps(p, v); };
  const px = o => { const s = srcOf(o) || o, c = createCanvas(s.width, s.height), x = c.getContext('2d'); x.drawImage(s, 0, 0); const d = x.getImageData(0, 0, s.width, s.height).data; if (!flip) return [s.width, s.height, new Uint8Array(d.buffer, d.byteOffset, d.length)];
    const r = new Uint8Array(d.length), row = s.width * 4; for (let y = 0; y < s.height; y++) r.set(d.subarray(y * row, (y + 1) * row), (s.height - 1 - y) * row); return [s.width, s.height, r]; };
  const t2 = gl.texImage2D.bind(gl), ts = gl.texSubImage2D.bind(gl);
  gl.texImage2D = (...a) => { if (a.length === 6) { const [ww, hh, d] = px(a[5]); if (a[2] === gl.RGB) { const q = new Uint8Array(ww * hh * 3); for (let i = 0, j = 0; i < d.length; i += 4) { q[j++] = d[i]; q[j++] = d[i + 1]; q[j++] = d[i + 2]; } ps(gl.UNPACK_ALIGNMENT, 1); return t2(a[0], a[1], a[2], ww, hh, 0, a[3], a[4], q); } return t2(a[0], a[1], a[2], ww, hh, 0, a[3], a[4], d); } return t2(...a); };
  gl.texSubImage2D = (...a) => { if (a.length === 7) { const [ww, hh, d] = px(a[6]); return ts(a[0], a[1], a[2], a[3], ww, hh, a[4], a[5], d); } return ts(...a); };
  const ge = gl.getExtension.bind(gl); gl.getExtension = n => ge(n);
  const gca = gl.getContextAttributes.bind(gl); gl.getContextAttributes = () => gca() || {};
  return gl;
}

function stubRenderer(THREE) {
  THREE.WebGLRenderer = class { constructor(o = {}) { this.domElement = o.canvas || document.createElement('canvas'); this.shadowMap = {}; this.info = { render: {}, memory: {}, programs: [], autoReset: true, reset() {} }; this.capabilities = { isWebGL2: false, maxTextures: 16, getMaxAnisotropy: () => 1, precision: 'highp' }; this.extensions = { get: () => null, has: () => false }; this.properties = { get: () => ({}) }; this.pr = 1; }
    setSize() {} setPixelRatio(v) { this.pr = v; } getPixelRatio() { return this.pr; } render() {} dispose() {} setClearColor() {} setRenderTarget() {} getRenderTarget() { return null; } clear() {} compile() {} getSize(v) { return v.set(390, 844); } getDrawingBufferSize(v) { return v.set(390, 844); } getContext() { return { getExtension: () => null, getParameter: () => 16 }; } initTexture() {} };
}
