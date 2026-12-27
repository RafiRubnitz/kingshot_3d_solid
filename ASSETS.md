# ASSETS.md — how to add or improve art in Kingshot 3D

Anyone (a person or an agent) can improve a model or a texture by following this file, without knowing the rest of the code.

## 3D models (GLB)

- **Where:** `assets/models/<name>.glb`. Names: `tower_<id>`, `enemy_<id>`, `prop_<id>` (ids as in `TowerRegistry` / `EnemyRegistry`).
- **Packed (since 2026-12-24):** every GLB in `assets/models` is packed with `node tools/glb_meshopt.mjs in.glb out.glb --verify` (EXT_meshopt_compression, exact bytes, ~30% smaller). Run it on every new or rebuilt model before committing. Blender cannot open a packed file: rebuild from its script. Loaders need `js/vendor/meshopt_decoder.js` + `loader.setMeshoptDecoder(MeshoptDecoder)` (ModelLibrary and tools/studio do this).
- **PNG textures shrunk losslessly (2026-12-27):** after packing, run `pip install pyoxipng pillow && python3 -I tools/glb_png_shrink.py assets/models/*.glb`. It re-encodes the PNG textures inside each GLB with oxipng (all PNG chunks kept), checks that every image decodes to the same pixels and every other byte range (meshopt data included) is unchanged, and moves later ranges back by a multiple of 16 so alignment holds. Safe to run again (already-shrunk files print `no change`). First run: 26 KayKit/kn GLBs, 6,386,624 → 6,285,440 bytes in assets/models (−99 KB; the shared KayKit atlas PNG 15,783 → ~11,900 bytes in every file that carries it). JPEG textures are left alone.
- **Format:** binary glTF 2.0 (`.glb`), Y-up, 1 unit = 1 game metre, origin at the centre of the base on the ground (y = 0).
- **Size:** towers about 4 wide and 4–5.5 tall (a tower pad is about 4×4). Enemies about 1.5–2.2 tall; bosses up to 3.6.
- **Budget:** up to 3,000 triangles and 300 KB per model. No textures inside the GLB for now: flat colors per material.
- **Look:** low-poly cartoon, bevelled edges. Tower palette: sandstone `#efe3c2`, darker courses `#cbbd98`, oak `#7a4a24`, lime banners `#a3e635`, stone base `#8f8a80`. Write colors as these hex values; the loader matches them to the colors used in code.
- **Named parts** (the game animates nodes by name):
  - frost tower: `crystal` (spins and bobs).
  - enemies (planned): `legL`, `legR`, `armL`, `armR`, `head`, `torso`, each with its origin at its joint.
- **Hooking a model up:** in the model's `buildModel`, return `ModelLibrary.instance('<name>', codeFallback, onReady)` and add the name to `ModelLibrary.preload([...])` in `js/03b_models.js`. Always keep the code model as the fallback. See the frost tower in `js/06_towers.js`.

## Textures

- Ground textures are drawn in code at start-up: `TextureLibrary.makeGroundTex(baseHex, repeat)` in `js/03_materials.js`. A map's theme only sets the colors.
- Image textures, if needed later: `assets/textures/<name>.png`, tileable, 256 or 512 px.

## Portraits (2D)

- `assets/<kind>_<id>.jpg`, 224×224, three-quarter view of the model on a plain background, stylized painted look matching the existing ones. Register them in `GameConfig.ASSETS` in `js/01_config.js`.

## Tools (in `tools/`, run once `tools/setup.sh`)

- `python3 tools/blender/frost_tower.py -- assets/models/tower_frost.glb` builds a model with Blender (headless) and writes the GLB. Copy it to start a new model.
- `node tools/studio.mjs . tower:frost:2 out.png` renders any tower (`tower:<id>:<level>`), enemy (`enemy:<id>`) or file (`glb:/assets/models/x.glb`) from 4 angles. Add `--export x.glb` to export a code model to GLB, or `--portrait` for a single 224 px view.
- `node tools/shot_game.mjs . out` starts the game in a headless browser and saves `out_menu.png` and `out_play.png`; it prints any console errors. Run it before every push: the output must show `"errs":[]`.

## Rigged + animated enemies (skinned GLB)

The soldier is the first rigged model: `assets/models/enemy_soldier_rig.glb`, built by `tools/blender/soldier_rigged.py`.

- One skinned mesh on an armature. Each body piece follows one bone (rigid skinning), so the toy look stays clean.
- Clips by name: `Walk` (loop, ~0.8 s at speed 4.1), `Hit` (short), `Death` (falls, ends lying down). Front = glTF +Z.
- The game clones it with `THREE.SkeletonUtils.clone` (js/vendor/SkeletonUtils.js) and gives each enemy its own `AnimationMixer` (`buildRiggedEnemy` in js/05_enemies.js). Walk speed follows the enemy's speed, a freeze stops the clip, a hit blends in `Hit`, a kill plays `Death`, a puff of dust, then the body sinks away (`updateCorpses` in js/12_engine.js).
- If the file is missing, the soldier falls back to `enemy_soldier.glb`, then to the code model.
- Check it: `node tools/anim_strip.mjs . /assets/models/enemy_soldier_rig.glb out.png` (each clip as a row of frames) and `node tools/clip_game.mjs . outDir` (close-up frames inside the real game; add `old` for the previous model).

## CC0 character packs (KayKit) — current enemies

Enemies use KayKit characters by Kay Lousberg (www.kaylousberg.com), **CC0** (public domain, commercial use OK; credit appreciated, not required).
Licences: `assets/models/LICENSE-KayKit-*.txt`. Sources (public GitHub):
- github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 → soldier (Skeleton_Minion + blade), shield (Skeleton_Warrior + large shield + axe), runner (Skeleton_Rogue + blade), sapper (Skeleton_Mage + smoke bomb)
- github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 → boss (Barbarian, 1-handed axe + shield), king (Knight + crossbow; clips Idle/Run/Shoot/Cheer, Shoot is layered on the upper body only, see js/08_king.js)

Build: `node tools/kaykit/build.mjs tools/kaykit/recipes.json <folder with both packs cloned> assets/models` (needs `@gltf-transform/core` + `functions`).
A recipe keeps only the clips the game uses, renamed to `Walk`, `Hit`, `Death`, drops unused prop meshes and attaches weapon models to `handslot.l/.r`.
Each file is ~400–550 KB (the originals carry 76–95 clips and are 3.5–4.7 MB).

In game (`buildRiggedEnemy` in js/05_enemies.js): scaled to 1.75 × the enemy's `scale` (then × `ENEMY_VISUAL_SCALE`),
walk speed follows a stride measured from the clip (`measureStride`, foot travel), so feet don't slide. Fallbacks: the older Blender models, then code.
The packs have ~70 more clips (attacks, cheer, spawn-from-ground, idle) — add them to a recipe when the game needs them.
Attack moves are not inside the enemy files: `node tools/kaykit/moves.mjs <Skeleton_Minion.glb> js/62_enemy_moves_data.js` writes one 10 KB file that plays on every KayKit enemy by bone name (js/62b_enemy_strikes.js).

## CC0 buildings (KayKit Medieval Hexagon) — towers, castle, flags

Source: github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0 (Kay Lousberg, **CC0**, licence in `assets/models/LICENSE-KayKit-MedievalHexagon.txt`).
Convert: `node tools/kaykit/buildings.mjs <pack root> assets/models` → `kk_tower_base_*`, `kk_tower_catapult_*`, `kk_barracks_*`, `kk_flag_*`, `kk_castle_blue` (GLB, ~0.1–0.3 MB), and `kk_tree_A/B` (pines from decoration/nature, shipped without the atlas texture, ~5 KB; js/07_world.js borrows the castle atlas).

- Ballista, cannon, magic, mortar: their weapon heads (the `userData` parts the update code animates) sit on a KayKit stone tower (end of js/06_towers.js).
- Catapult: KayKit catapult tower; its `catapult_arm_*` node is the animated arm. Barracks: KayKit barracks. Castle: KayKit castle (07_world.js), code keep as fallback.
- **Level reads at a glance:** level 1 blue, level 2 red + 1 flag, level 3 gold (yellow) + 2 flags and taller. Ranges, hit boxes and gameplay unchanged.
- Pads: stone hex foundation + hex plate (gold rim when affordable) in 12_engine.js / 03_materials.js.
- Towers built before the files load are rebuilt once when they arrive (`kkTowersReady` in the engine loop).
- Frost tower: KayKit tower body + the game's ice crystal (code mesh, glows). Barricade: KayKit props (crate_long_A, crate_A_big, barrel, sack) across the road.
- Weapon heads (`kn_weapon_ballista`, `kn_weapon_cannon`, the mortar reuses the cannon tilted up): Kenney **Tower Defense Kit**, CC0 (kenney.nl). Copied from the public repo github.com/trandat-us/tower-defense-fortress, whose README credits "Models from Kenney - Tower Defense Kit (CC0 License)". Built with `node tools/kaykit/buildings.mjs <hexDir> assets/models <kenneyDir>`. The ballista's arrow sits in a `bolt` group; the cannon's barrel is the node `barrel`.
- Magic tower: KayKit body + Kenney `detail-crystal-large` (`kn_crystal_large.glb`) recoloured with the game's green glow, plus three small shards circling it.
- Sounds and music: see docs/AUDIO.md.

## Key art (assets/art)
- `keyart.jpg` (1600×900) and `keyart_small.jpg` (800×450, phones): the loading screen while the 3D models load, and the backdrop of the end screen.
- Source: Higgsfield image Rafi picked on 2026-12-20 (key art v1, original in /mnt/project-files/kingshot/refs/higgsfield/keyart_v1.png). Higgsfield free tier output is non-commercial; Rafi keeps the game free (DECISIONS.md, 2026-12-20).
- Check: `node tools/shot_loading.mjs . /tmp/ld` (screenshots the loading and end screens).
