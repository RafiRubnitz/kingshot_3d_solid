# Rafi's decisions

One line each, newest at the bottom. These come from Rafi's own words; don't undo one without asking him. Add new ones as he makes them.

- 2026-12-19 — Claude owns development and management of the game, and may push to `main`.
- 2026-12-19 — GLTFLoader (and other three.js example loaders) allowed; models may come as GLB files.
- 2026-12-19 — Keep tokens and usage lean.
- 2026-12-19 — One map per day (like Wordle), picked by the player's local date, cycling through all maps. No map list.
- 2026-12-19 — No start screen: the game opens straight into today's battle.
- 2026-12-19 — Difficulty: doing nothing must lose in wave 1; levers are build, upgrade (range is part of the level) and placement; upgrading must be worth it.
- 2026-12-19 — Difficulty is calibrated per map; that is the standard from now on.
- 2026-12-19 — Player activity comes from king abilities only: an aimed meteor and a 1-second freeze (stop only, no slow). No heal. No coin pickup (he found it obsessive).
- 2026-12-19 — Current difficulty is "fine for now": don't make it harder unless he asks.
- 2026-12-19 — Players can send improvement requests from the game (Supabase); none is built unless Rafi picks it.
- 2026-12-19 — Claude is also responsible for publishing the game; public posts and new accounts need his yes. Publishing waits until the game is at a high level.
- 2026-12-19 — Priorities: graphics and a sound difficulty algorithm come first.
- 2026-12-19 — Zero paid services (no paid GPU, no payment methods). Free / CC0 assets and CPU tools only.
- 2026-12-19 — Enemies drawn 25% bigger (looks only). Replace assets gradually.
- 2026-12-19 — Don't tune small details for him; aim for big leaps toward a top-tier game ("משחק ברמה מטורפת"), with the repo as the place where work state lives.
- 2026-12-19 — Characters are CC0 KayKit (skeleton enemies, knight king with crown and purple cape). Open question to him: skeletons or human enemies.
- 2026-12-20: the game stays free (no money, no ads), so non-commercial assets (Higgsfield free tier, Hunyuan3D) are OK in it. (Rafi: "לא, רק חינמי")
- 2026-12-20: the camera follows only the king, never the enemies. (Rafi: "המצלמה חייבת לעקוב רק אחרי המלך")
- 2026-12-20: gold mine pad (Rafi picked it, "simple, in two steps"): one extra pad per map, placed automatically on a free plateau spot; it doesn't shoot, it pays gold at the start of every wave (L1 18, L2 38, L3 60; costs 50/75/120 after the economy multipliers). Claude's design choice, tested with bots: buying it in wave 1 tends to lose, in wave 2 it pays off, L3 is a trap. That is the skill: how much greed you can survive. Early wave call stays as it was.
- 2026-12-20: designed daily waves (Rafi: a rule that changes daily feels random, so same rules, new content). Each map has one fixed wave plan (classic / fast raid / heavy siege / swarm, MAP_WAVE_PLAN in js/01b_maps.js), with the same total enemy HP per wave as classic, so maps differ in what comes and when the giants come. The HUD shows the 9 waves with 💀 on giant waves; tapping it opens the full list (pauses). No start screen.
- 2026-12-20: harder calibration (Rafi: "with the shooting king and the meteor the game is still fairly easy"). Each map's hpMult is now calibrated against a 'strong' bot (meteor at once and on target, gold mine in wave 2) aiming at about 2 stars: castle left 60% on easy maps down to 20% on the hardest label (tools/calibrate.mjs TARGET). 3 stars needs better play than that bot.
- 2026-12-20: every tower pad must reach the road (Rafi: "the towers in the middle don't reach the road at all, so they do nothing"). 33 pads across all 10 maps covered almost no road at level 1. Claude moved them (39 moves) to the nearest spot in the same zone that covers at least 25 m of road at level 1, rather than raising ranges, so where you build still matters and the map's numbers stay as they were. `node tools/check_pads.mjs .` checks this; all maps were recalibrated after.
- 2026-12-24: from now the goal is optimization only (Rafi: same game, same graphics, logic and math, but lighter and faster; "כל פריים מרנדר מיליון דברים"). Rules Claude set for itself: a change ships only if same-seed check_today is identical, shot_game has no errors, check_pads 0 BAD, and the 3D frame pixel-diffs within the noise of the same build against itself (tools/perf.mjs + tools/pixdiff.py). Anything visible goes to Rafi as a question. First pass: fallback GLBs download only when their primary fails (js/03b_models.js), freed bone textures of removed enemies (js/57_gpu_release.js, it was a GPU leak), one skeleton per character and KayKit enemy parts merged per material at load (10 draws → 2 per enemy), static meshes drawn as checked batches (js/58_static_batch.js, `?batch=0` off), GLBs packed losslessly with EXT_meshopt_compression (tools/glb_meshopt.mjs --verify, ASSETS.md).
- 2026-12-24 (hourly, perf): build and upgrade effects (js/34_build_rise.js) reuse their dust puff, gold beam and spark materials from a pool instead of creating and disposing a new material for every puff and spark (same params, color and opacity reset on reuse). tools/bfx_probe.mjs, 4 build+upgrade rounds on 6 pads: 1,900 → 1,432 materials created (effects 624 → 156); seeded mid-effect frame differs 22 px, same as the build against itself (32 px). check_today same-seed identical, diff_seed equal, shot_game no errors, check_pads 0 BAD. `?bfxpool=0` = old.
