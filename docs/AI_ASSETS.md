# AI assets: image → textured, rigged 3D model, free, on CPU

How `assets/models/enemy_soldier_ai.glb` was made (Dec 19). Costs nothing: everything runs on the CPU of the cloud container.
No GPU, no paid API. One soldier takes about 10 minutes of machine time.

## Setup

- Network hosts the container needs (Rafi's Claude Code environment settings; wildcards aren't supported):
  `huggingface.co`, `cdn-lfs.hf.co`, `cas-bridge.xethub.hf.co`, `cas-server.xethub.hf.co`, `us.aws.cdn.hf.co` (model downloads).
- `sh tools/ai/setup.sh` → venv `/opt/aienv` + Hunyuan3D-2 code in `/opt/Hunyuan3D-2`.
- Version pins matter: Hunyuan3D-2 needs `transformers==4.46.3` (newer renames the DINOv2 weights) and `diffusers==0.31.0`.
- Paths that did NOT work (don't retry): HF Jobs (402, the account has no payment method; Rafi won't pay), public ZeroGPU Spaces
  (anonymous quota shared by the proxy IP, already used up), HF connector `dynamic_space` invoke (disabled, `gradio=none`).

## Pipeline (scripts in `tools/ai/`, run from a work dir)

1. **Concept image** `gen.py "<prompt>" 7,42 front`: DreamShaper XL Lightning (openrail++), 6 steps, 832×1216, ~1 min each.
   Prompt style: `full body game character, <what it is>, <helmet/armour/colours>, <weapon in which hand>, standing in A-pose
   facing the viewer, arms away from body, symmetrical, whole body from helmet to feet, plain white background, mobile game 3D hero render,
   highly detailed textures, soft studio lighting`. Keep it under 77 CLIP tokens (the end gets cut). Pick the most frontal, symmetric one.
2. **Cut out** `cutout.py front_7.png front_rgba.png`: flood fill from the borders (plain backgrounds only), largest blob, holes filled, square crop.
3. **Back view** `back.py front_7.png`: img2img on the *mirrored* front, strength 0.7, prompt "back view … no face". Same silhouette and colours, so it lines up with the mesh. Cut it out too.
4. **Shape** `shape.py front_rgba.png shape.glb`: Hunyuan3D-2mini turbo (FlashVDM), forced to float32 on CPU, ~2.5 min, ~276k triangles. Keeps the largest part.
5. **Prep** `python3 prep.py -- shape.glb soldier.obj 9000` (Blender): merge, decimate to 9k triangles, feet on z=0, height 1.85, smart UV. Front = -Y (game convention).
6. **Texture** `bake.py soldier.obj front_rgba.png back_rgba.png tex.jpg`: orthographic projection of front + back with a depth test per view,
   weighted by how much each surface faces the view; unseen texels (tops, undersides) take the colour of the nearest seen point in 3D.
   Image↔mesh alignment: height from the alpha bbox, horizontal centre from the chest band (sword/shield don't skew it).
   Then +25% brightness, +20% saturation (the game renders textures without sRGB decode, see ModelLibrary).
7. **Rig + animate** `python3 tools/blender/soldier_ai_rig.py -- soldier.obj tex.jpg assets/models/enemy_soldier_ai.glb`:
   joints from height bands of the mesh (hips 0.50H, knees 0.27H, shoulders 0.79H, hands = outermost points at 0.38–0.62H),
   same bone names and clips (Walk/Hit/Death) as the toy soldier. Blender heat weights fail on AI meshes (not manifold), so
   weights come from distance to the two nearest bones (1/d⁴).
8. **Check**: `node tools/anim_strip.mjs . /assets/models/<name>.glb out.png` (clips), `node tools/clip_game.mjs . outDir soldier enemy_soldier_ai`
   (in-game close-up of the previous model) and `SPAWN=0.3 node tools/shot_game.mjs . out` (real camera distance). Then `check_today.mjs`.

## In the game

`buildRiggedEnemy('enemy_soldier_ai', scale × 1.22)`; all enemies are drawn ×`GameConfig.ENEMY_VISUAL_SCALE` (1.25, looks only) in js/05_enemies.js; falls back to `enemy_soldier_rig.glb`, then `enemy_soldier.glb`, then code.
Realistic proportions read thin from the game camera, hence ×1.22.

## Licence caveat

Hunyuan3D-2 / 2mini weights are under Tencent's licence: **non-commercial**, and not for use in the EU, UK or South Korea.
Fine for Rafi's own game now; if the game is ever monetised, these models must be regenerated with a commercially licensed tool.
DreamShaper XL is openrail++ (commercial use allowed).
Concept used: ![concept](ai_soldier_concept.jpg)

## Boss from a concept image (2026-12-20)
Made `assets/models/enemy_boss_ai.glb` from Rafi's Higgsfield boss image, all free and on CPU, then put it on the KayKit barbarian's rig so it keeps real Walk / Hit / Death clips.

**Free image→3D options checked (2026-12-20):** Hugging Face Spaces (TRELLIS, Hunyuan3D-2/2.1) are free but need ZeroGPU quota: without an account the shared quota from this container is used up ("exceeded your ZeroGPU runs limit"); a free HF account token would give daily quota. Tripo, Meshy and Tencent's Hunyuan3D web app have free credits but need an account. Higgsfield 3D needs credits (0). So the route that works with no account is the local one below.

1. **Cut out** `rembg` with `birefnet-general` (pip `rembg[cpu]`, models download from GitHub releases): clean alpha even on a busy background. Square-pad to 1024 → `boss_in.png`.
2. **Shape** `shape.py boss_in.png shape.glb 8` (Hunyuan3D-2mini turbo, ~5 min). It now keeps every piece bigger than 2% of the largest (a boot came out as its own piece and was dropped before).
3. **Yaw** `fit_yaw.py boss.obj boss_in.png` → the mesh was turned 15° from the image (3/4 view). Pass it to prep: `python3 prep.py -- shape.glb boss.obj 18000 15`.
4. **Back view**: SDXL img2img kept painting a face on the back, so the back is the mirrored front with the face painted over by the helmet's iron (see the snippet in the 2026-12-20 notes; `back.py` also takes a prompt as its 2nd argument now).
5. **Texture** `bake.py boss.obj boss_in.png boss_back_rgba.png tex_raw.jpg`, then +15% contrast and saturation. Glow map: pixels where green > red+50 and > blue+50 → `emis.png` (eyes, axe runes). ModelLibrary sets emissive maps linear and intensity 2.2 so the bloom catches them.
6. **Rig** `python3 tools/blender/boss_ai_rig.py -- boss.obj tex.jpg emis.png joints.json assets/models/enemy_boss_ai.glb`:
   samples the barbarian's clips, makes Walk frame 0 the rest pose, moves the joints onto the AI body (joint points read off the concept image as fractions of its silhouette box, `joints.json`), replays each bone's local motion on the new rest (legs/arms softened to 50–70%), weights by distance to the bones (bone heat fails on these meshes), and holds the axe (polygon + shaft + pommel from `joints.json`) rigid on `hand.l`.
   Debug: `RIG_DEBUG=w.json` dumps each vertex's bone for a 2D plot.
7. **Check** `node tools/anim_strip.mjs .. /assets/models/enemy_boss_ai.glb out.png 6 Walk` and in game `ENEMY=boss AT=0.3 node tools/shot_enemy.mjs . out.png` (spawns it and parks the king beside it).

In game the boss uses `enemy_boss_ai` at 1.3× the barbarian's height and falls back to `enemy_boss_kk`. Balance is unchanged (same hp, speed, radius).
