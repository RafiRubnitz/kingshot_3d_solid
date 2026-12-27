// Attack moves shared by all enemies (js/62): one small data file instead of extra clips inside every enemy GLB.
// All KayKit characters use the same skeleton, so a clip read from one file plays on all of them by bone name.
// usage: node tools/kaykit/moves.mjs <Skeleton_Minion.glb> js/62_enemy_moves_data.js
// The boss's slam is not here: it is keyed in js/62b on his own bones.
// (packs: github.com/KayKit-Game-Assets, CC0; see ASSETS.md)
import fs from 'fs';
const [,, minion, out] = process.argv;
const UP = /^(spine|chest|head|upperarm|lowerarm|wrist|hand)/;
// name, file, source clip, only the upper body?, keys per second
const MOVES = [
  ['Leap', minion, '1H_Melee_Attack_Jump_Chop', false, 24],     // soldier + runner: jump and chop
  ['Chop', minion, '1H_Melee_Attack_Chop', true, 24],           // shield bearer: axe over the shield, legs keep walking
];
function open(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + n)), bin = b.slice(20 + n + 8);
  const acc = i => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], c = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    if (a.componentType !== 5126) throw new Error('float data expected');
    const o = (v.byteOffset || 0) + (a.byteOffset || 0), st = v.byteStride || c * 4, r = [];
    for (let k = 0; k < a.count; k++) { const e = []; for (let q = 0; q < c; q++) e.push(bin.readFloatLE(o + k * st + q * 4)); r.push(e); } return r; };
  return { j, acc };
}
function at(T, V, t, quat) {
  let i = 0; while (i < T.length - 2 && T[i + 1][0] < t) i++;
  if (T.length < 2) return V[0].slice();
  const u = Math.min(1, Math.max(0, (t - T[i][0]) / (T[i + 1][0] - T[i][0] || 1))), a = V[i], b = V[i + 1];
  let s = 1; if (quat && a.reduce((x, y, k) => x + y * b[k], 0) < 0) s = -1;
  const r = a.map((x, k) => x + (b[k] * s - x) * u); if (quat) { const l = Math.hypot(...r); return r.map(x => x / l); } return r;
}
const cache = {}, res = {};
for (const [name, file, src, up, fps] of MOVES) {
  const g = cache[file] || (cache[file] = open(file)), an = g.j.animations.find(a => a.name === src);
  const D = Math.max(...an.samplers.map(s => g.j.accessors[s.input].max[0])), n = Math.round(D * fps) + 1, q = {}, p = {};
  for (const ch of an.channels) {
    const bone = g.j.nodes[ch.target.node].name, path = ch.target.path; if (path === 'scale') continue;
    if (up && !UP.test(bone)) continue; if (/IK|control|heelIK|slot/i.test(bone)) continue;
    const S = an.samplers[ch.sampler], T = g.acc(S.input), V = g.acc(S.output), quat = path === 'rotation';
    const keys = Array.from({ length: n }, (_, k) => at(T, V, k / (n - 1) * D, quat));
    const moves = keys.some(k => k.some((x, i) => Math.abs(x - keys[0][i]) > 1e-3));
    if (quat) q[bone] = (moves ? keys : [keys[0]]).flat().map(x => Math.round(x * 32767));
    else if (moves && bone === 'hips' && !up) p[bone] = keys.flat().map(x => +x.toFixed(3));
  }
  res[name] = { d: +D.toFixed(3), n, q: Object.fromEntries(Object.entries(q).map(([b, v]) => [b, Buffer.from(new Int16Array(v).buffer).toString('base64')])), p };
  console.log(name, D.toFixed(2) + 's', n + ' keys', Object.keys(q).length + ' bones', 'moves: ' + Object.keys(p).join(','));
}
fs.writeFileSync(out, `// Built by tools/kaykit/moves.mjs from KayKit CC0 clips (Kay Lousberg). Don't edit by hand.\nconst ENEMY_MOVES = ${JSON.stringify(res)};\n`);
console.log(out, fs.statSync(out).size + ' bytes');
