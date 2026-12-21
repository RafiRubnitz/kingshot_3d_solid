// Convert KayKit Medieval Hexagon (CC0) building/prop .gltf files to single GLBs for the game.
// usage: node tools/kaykit/buildings.mjs <hexPackRoot> assets/models [kenneyTDModelsDir]
// Kenney Tower Defense Kit (CC0, kenney.nl) weapons come from a folder holding weapon-*.glb + Textures/colormap.png.
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, unpartition } from '@gltf-transform/functions';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import fs from 'fs'; import path from 'path';
const [,, root, outDir, kenneyDir] = process.argv;
const B = 'addons/kaykit_medieval_hexagon_pack/Assets/gltf';
const jobs = [];
for (const c of ['blue', 'red', 'yellow']) {
  jobs.push([`${B}/buildings/${c}/building_tower_base_${c}.gltf`, `kk_tower_base_${c}.glb`]);
  jobs.push([`${B}/buildings/${c}/building_tower_catapult_${c}.gltf`, `kk_tower_catapult_${c}.glb`]);
  jobs.push([`${B}/buildings/${c}/building_barracks_${c}.gltf`, `kk_barracks_${c}.glb`]);
  jobs.push([`${B}/decoration/props/flag_${c}.gltf`, `kk_flag_${c}.glb`]);
}
jobs.push([`${B}/buildings/blue/building_castle_blue.gltf`, 'kk_castle_blue.glb']);
for (const [t, o] of [['tree_single_A', 'kk_tree_A'], ['tree_single_B', 'kk_tree_B']]) jobs.push([`${B}/decoration/nature/${t}.gltf`, `${o}.glb`]);
for (const p of ['crate_long_A', 'crate_A_big', 'barrel', 'sack']) jobs.push([`${B}/decoration/props/${p}.gltf`, `kk_prop_${p}.glb`]);
if (kenneyDir) {
  for (const w of ['ballista', 'cannon']) jobs.push([path.relative(root, path.join(kenneyDir, `weapon-${w}.glb`)), `kn_weapon_${w}.glb`]);
  jobs.push([path.relative(root, path.join(kenneyDir, 'detail-crystal-large.glb')), 'kn_crystal_large.glb']);
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
for (const [src, out] of jobs) {
  const p = path.join(root, src);
  if (!fs.existsSync(p)) { console.log('missing', src); continue; }
  const doc = await io.read(p);
  // trees ship without the atlas texture: the game borrows it from the castle (keeps the files ~5 KB)
  if (out.startsWith('kk_tree_')) doc.getRoot().listTextures().forEach(t => t.dispose());
  await doc.transform(dedup(), prune({ keepAttributes: true }), unpartition());
  await io.write(path.join(outDir, out), doc);
  console.log(out, Math.round(fs.statSync(path.join(outDir, out)).size / 1024) + 'KB');
}
