# Kingshot studio — start here

Kingshot 3D is Rafi's tower-defense game (three.js r128, plain script files, served by GitHub Pages from `main`).
Claude develops and runs it. **The repo is the only memory that survives between sessions**: read this file, then the one doc for your job.

## Where things live

| What | File |
|---|---|
| What to build next, in order, with a quality bar per milestone | [ROADMAP.md](ROADMAP.md) |
| Rafi's decisions (never undo one without asking him) | [DECISIONS.md](DECISIONS.md) |
| Code rules, file map, what may be touched | [../CONTRACT.md](../CONTRACT.md) |
| 3D models: KayKit CC0 characters, Blender models, model format, fallbacks | [../ASSETS.md](../ASSETS.md) |
| AI image→3D pipeline (free, CPU) and its licence caveat | [AI_ASSETS.md](AI_ASSETS.md) |
| Look: lighting, sky, post pass, FX, quality knobs | [LOOK.md](LOOK.md) |
| Difficulty model, per-map calibration, bot players | [BALANCE.md](BALANCE.md) |
| Player improvement requests (Supabase) | [REQUESTS.md](REQUESTS.md) |
| Score, the day, today's board, challenge links, ghost king | [DAILY.md](DAILY.md) |

Code: `js/01_config.js` numbers · `01b_maps.js` maps · `05_enemies.js` enemies · `06_towers.js` towers · `07_world.js` terrain ·
`08_king.js` king · `09_scene.js` renderer/post · `11b_abilities.js` meteor/freeze · `11c_fx.js` effects · `12_engine.js` game loop.

## Before every push (in this order)

1. `sh tools/setup.sh` once per fresh container (Chromium + bpy), and `ln -sfn /opt/kstools/node_modules tools/node_modules` if the tools need it. Remove that symlink before committing.
2. `node tools/shot_game.mjs . /tmp/chk 3000` → must print `{"errs":[]}`.
3. If you moved pads or changed ranges: `node tools/check_pads.mjs .` → no `BAD` line (every tower pad covers 25 m+ of road at level 1).
3. If you touched sound: `node tools/audio_check.mjs .` → `errs:[]`, 16 decoded, music true.
4. `node tools/check_today.mjs .` → today's map with 3 bots. Expected: `nothing` and `single` LOSE in wave 1, `active` WIN. The `active` castle number is noisy (seen 8–250): compare ranges, not one run.
4. Commit, then `git fetch origin main && git rebase origin/main` (other threads push too). If `index.html` conflicts, it is only `?v=` stamps: take either side.
5. `sh tools/bump_version.sh` (cache-bust for phones), commit, push. Never `git stash pop` over someone else's `index.html`.
6. Keep pushes small. Show Rafi a before/after picture from the real game camera (`SPAWN=0.3 node tools/shot_game.mjs . out`).

## No Chromium? Run the game in Node

Some sessions may not install or start a browser. `tools/nodesim/` runs the same game files in plain Node (jsdom + headless-gl):
packages go outside the repo (`mkdir -p /root/kstools && cd /root/kstools && npm init -y && npm i jsdom gl @napi-rs/canvas`), three.js r128 is read from
`THREE_JS` (default: the copy in the shared folder). Checked 2026-12-29: strong bot, seed 1, maps 0/5/9 end exactly like the Chromium tools (castle 148, 98, defeat).
- `node tools/nodesim/game.mjs . '?map=classic_kingdom' strong 1` — one bot game in ~10 s, with a hash of the whole game: same hash = same game.
- `node tools/nodesim/calibrate_days.mjs . out.json 3` — HP multipliers for map + plan pairs.
- `Xvfb :99 -screen 0 1280x1024x24 +extension GLX & DISPLAY=:99 node tools/nodesim/screen.mjs . win out.png` — a phone-size picture, 3D and HUD
  (scenes: start hud win loss practice vs pause ghost; needs `pip install weasyprint pypdfium2`). Layout is close, not exact: check a real phone too.

## Seeing what you made (no screen needed)

- `tools/shot_game.mjs` — the real game in headless Chromium, screenshots (`SPAWN`, `BUILD_TYPE`, map index arg).
- `tools/clip_game.mjs` — close-up frames of enemies walking, getting hit, dying, inside the real game.
- `tools/beat_strip.mjs` — frame strips of one action (each tower's shot, enemies at the castle, boss stomp, meteor) for before/after.
- `tools/same_game.mjs` — proves two copies of the repo play the same seeded game, second by second.
- `tools/anim_strip.mjs` — every clip of a GLB as a row of frames (`side` for a side view).
- `tools/studio.mjs` — any tower/enemy/GLB from 4 angles; can export a code model to GLB.

## Working with Rafi

- Hebrew, short, blunt. Say the plan and ask, **one question at a time**. Show assumptions so he can reject them.
- He wants big leaps toward a top-tier game, not fiddling with small details.
- Zero paid services. Free/CC0 assets and CPU-side tools only.
- Push to `main` is allowed. Player requests are built only when Rafi picks them.
- Network hosts this environment allows beyond GitHub/npm/PyPI are listed in [AI_ASSETS.md](AI_ASSETS.md). Ask Rafi for any new host by exact name (wildcards don't work).
