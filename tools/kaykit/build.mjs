// Build a lean game GLB from a KayKit (CC0) character: keep only the clips the game uses (renamed),
// drop unused prop meshes, attach weapon models to the hand slots, prune + resample.
// usage: node tools/kaykit/build.mjs <recipe.json> <kaykitRoot> <outDir>
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample, mergeDocuments, unpartition } from '@gltf-transform/functions';
import fs from 'fs'; import path from 'path';
const [,, recipePath, root, outDir] = process.argv;
const recipes = JSON.parse(fs.readFileSync(recipePath, 'utf8'));
const io = new NodeIO();
for (const r of recipes) {
  const doc = await io.read(path.join(root, r.src));
  const keep = r.clips;                                   // { GameName: SourceClipName }
  const want = new Map(Object.entries(keep).map(([g, s]) => [s, g]));
  for (const a of doc.getRoot().listAnimations()) {
    if (!want.has(a.getName())) { a.listChannels().forEach(c => c.dispose()); a.listSamplers().forEach(s => s.dispose()); a.dispose(); continue; }
    a.setName(want.get(a.getName()));
  }
  for (const n of doc.getRoot().listNodes()) {
    if (n.getMesh() && (r.drop || []).includes(n.getName())) { n.getMesh().dispose(); n.dispose(); }
  }
  for (const w of r.weapons || []) {
    const wdoc = await io.read(path.join(root, w.src));
    const before = new Set(doc.getRoot().listNodes());
    mergeDocuments(doc, wdoc);
    const slot = doc.getRoot().listNodes().find(n => n.getName() === w.slot);
    const scenes = doc.getRoot().listScenes();
    const added = scenes.slice(1);
    for (const sc of added) {
      for (const child of sc.listChildren()) { sc.removeChild(child); if (w.rot) child.setRotation(w.rot); if (w.pos) child.setTranslation(w.pos); slot.addChild(child); }
      sc.dispose();
    }
  }
  await doc.transform(resample(), dedup(), prune(), unpartition());
  const out = path.join(outDir, r.out);
  await io.write(out, doc);
  console.log(r.out, Math.round(fs.statSync(out).size / 1024) + 'KB', doc.getRoot().listAnimations().map(a => a.getName() + ':' + a.listChannels().length).join(' '));
}
