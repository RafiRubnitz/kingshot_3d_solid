// Convert KayKit Medieval Hexagon (CC0) building/prop .gltf files to single GLBs for the game.
// usage: node tools/kaykit/buildings.mjs <hexPackRoot> assets/models
import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, unpartition } from '@gltf-transform/functions';
import fs from 'fs'; import path from 'path';
const [,, root, outDir] = process.argv;
const B = 'addons/kaykit_medieval_hexagon_pack/Assets/gltf';
const jobs = [];
for (const c of ['blue', 'red', 'yellow']) {
  jobs.push([`${B}/buildings/${c}/building_tower_base_${c}.gltf`, `kk_tower_base_${c}.glb`]);
  jobs.push([`${B}/buildings/${c}/building_tower_catapult_${c}.gltf`, `kk_tower_catapult_${c}.glb`]);
  jobs.push([`${B}/buildings/${c}/building_barracks_${c}.gltf`, `kk_barracks_${c}.glb`]);
  jobs.push([`${B}/decoration/props/flag_${c}.gltf`, `kk_flag_${c}.glb`]);
}
jobs.push([`${B}/buildings/blue/building_castle_blue.gltf`, 'kk_castle_blue.glb']);
const io = new NodeIO();
for (const [src, out] of jobs) {
  const p = path.join(root, src);
  if (!fs.existsSync(p)) { console.log('missing', src); continue; }
  const doc = await io.read(p);
  await doc.transform(dedup(), prune(), unpartition());
  await io.write(path.join(outDir, out), doc);
  console.log(out, Math.round(fs.statSync(path.join(outDir, out)).size / 1024) + 'KB');
}
