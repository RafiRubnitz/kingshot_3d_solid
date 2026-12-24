// Lossless GLB shrink (perf, 2026-12-24): every vertex, index and animation bufferView is packed with
// EXT_meshopt_compression. The meshopt codecs are exact (no quantization, no reordering, no resampling), the glTF
// structure (nodes, names, materials, skins, clips) is untouched, and images are left as they are, so the decoded
// file holds the very same bytes. The game decodes it with js/vendor/meshopt_decoder.js (set in js/03b_models.js).
// usage: node tools/glb_meshopt.mjs in.glb out.glb [--verify]
//   --verify decodes the result and checks every bufferView byte for byte against the input.
import fs from 'fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
const [,, inPath, outPath, flag] = process.argv;
await MeshoptEncoder.ready; await MeshoptDecoder.ready;

function readGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546C67) throw new Error('not a glb');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4), data = buf.subarray(off + 8, off + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(data.toString('utf8')); else if (type === 0x004E4942) bin = data;
    off += 8 + len;
  }
  return { json, bin };
}
function writeGlb(json, bin) {
  const pad = (b, c) => { const n = (4 - (b.length % 4)) % 4; return n ? Buffer.concat([b, Buffer.alloc(n, c)]) : b; };
  const j = pad(Buffer.from(JSON.stringify(json)), 0x20), b = pad(bin, 0);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
  const ch = (len, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(len, 0); h.writeUInt32LE(type, 4); return h; };
  return Buffer.concat([head, ch(j.length, 0x4E4F534A), j, ch(b.length, 0x004E4942), b]);
}
const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };

const src = fs.readFileSync(inPath);
const { json, bin } = readGlb(src);
if ((json.extensionsUsed || []).includes('EXT_meshopt_compression')) { fs.copyFileSync(inPath, outPath); console.log('already packed'); process.exit(0); }
if (json.buffers.length !== 1 || json.buffers[0].uri) throw new Error('expects one embedded buffer');

// what each bufferView holds: element size from its accessors, and whether it is a triangle index list
const views = json.bufferViews.map(() => ({ sizes: new Set(), index: false, tris: true, offsets: new Set() }));
const triIdx = new Set();
for (const m of json.meshes || []) for (const p of m.primitives) if (p.indices != null && (p.mode == null || p.mode === 4)) triIdx.add(p.indices);
const otherIdx = new Set();
for (const m of json.meshes || []) for (const p of m.primitives) if (p.indices != null && !(p.mode == null || p.mode === 4)) otherIdx.add(p.indices);
(json.accessors || []).forEach((a, i) => {
  if (a.bufferView == null || a.sparse) { if (a.bufferView != null) views[a.bufferView].bad = true; return; }
  const v = views[a.bufferView], el = COMP[a.componentType] * NUM[a.type];
  v.sizes.add(json.bufferViews[a.bufferView].byteStride || el);
  v.offsets.add(a.byteOffset || 0);
  if (triIdx.has(i)) v.index = true; else if (otherIdx.has(i)) { v.index = true; v.tris = false; } else v.attr = true;
  if (v.index) v.indexSize = COMP[a.componentType];
});
for (const img of json.images || []) if (img.bufferView != null) views[img.bufferView].bad = true;

const chunks = []; let outLen = 0; const packed = [];
const add = b => { const at = outLen; chunks.push(b); outLen += b.length; const n = (4 - (b.length % 4)) % 4; if (n) { chunks.push(Buffer.alloc(n)); outLen += n; } return at; };
const fallback = []; let fbLen = 0;
json.bufferViews.forEach((bv, i) => {
  const data = new Uint8Array(bin.buffer, bin.byteOffset + (bv.byteOffset || 0), bv.byteLength);
  const v = views[i];
  let mode = null, size = 0;
  if (!v.bad && v.sizes.size === 1 && !(v.index && v.attr)) {
    size = [...v.sizes][0];
    if (v.index) { if (size === 2 || size === 4) mode = 'INDICES'; }  // TRIANGLES may rotate a triangle's corners: INDICES keeps every byte
    else if (size % 4 === 0 && size <= 256 && bv.byteLength % size === 0) mode = 'ATTRIBUTES';
  }
  if (!mode) { bv.byteOffset = add(Buffer.from(data)); bv.buffer = 0; return; }
  const count = bv.byteLength / size;
  const enc = Buffer.from(MeshoptEncoder.encodeGltfBuffer(data, count, size, mode));
  if (enc.length >= bv.byteLength) { bv.byteOffset = add(Buffer.from(data)); bv.buffer = 0; return; }
  const at = add(enc);
  // the view keeps its place in a fallback buffer with no data (extension is required, so nothing reads it)
  const fbOff = fbLen; fbLen += bv.byteLength; fbLen += (4 - (fbLen % 4)) % 4;
  bv.extensions = { ...(bv.extensions || {}), EXT_meshopt_compression: { buffer: 0, byteOffset: at, byteLength: enc.length, byteStride: size, mode, count } };
  bv.buffer = 1; bv.byteOffset = fbOff;
  packed.push({ i, size, count, mode, orig: Buffer.from(data) });
});
json.buffers = [{ byteLength: outLen }, { byteLength: fbLen, extensions: { EXT_meshopt_compression: { fallback: true } } }];
json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'EXT_meshopt_compression'])];
json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'EXT_meshopt_compression'])];
const out = writeGlb(json, Buffer.concat(chunks));

if (flag === '--verify') {
  const r = readGlb(out);
  for (const p of packed) {
    const ext = r.json.bufferViews[p.i].extensions.EXT_meshopt_compression;
    const target = new Uint8Array(p.count * p.size);
    MeshoptDecoder.decodeGltfBuffer(target, p.count, p.size, new Uint8Array(r.bin.buffer, r.bin.byteOffset + ext.byteOffset, ext.byteLength), p.mode);
    if (Buffer.compare(Buffer.from(target), p.orig) !== 0) throw new Error(`bufferView ${p.i} differs after decode`);
  }
  for (let i = 0; i < json.bufferViews.length; i++) if (!packed.find(p => p.i === i)) {
    const a = new Uint8Array(bin.buffer, bin.byteOffset + (readGlb(src).json.bufferViews[i].byteOffset || 0), json.bufferViews[i].byteLength);
    const bv = r.json.bufferViews[i], b = new Uint8Array(r.bin.buffer, r.bin.byteOffset + bv.byteOffset, bv.byteLength);
    if (Buffer.compare(Buffer.from(a), Buffer.from(b)) !== 0) throw new Error(`plain bufferView ${i} moved wrong`);
  }
}
fs.writeFileSync(outPath, out);
console.log(`${inPath.split('/').pop()}: ${(src.length / 1024).toFixed(0)}K -> ${(out.length / 1024).toFixed(0)}K, ${packed.length}/${json.bufferViews.length} views packed${flag === '--verify' ? ', verified exact' : ''}`);
