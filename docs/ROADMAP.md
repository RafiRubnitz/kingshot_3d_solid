# Roadmap — from basic to top-tier

Goal (Rafi, 2026-12-19): a game at the level of a polished commercial mobile tower defense. Biggest player-visible impact first.
Size: **S** = one session, **M** = 2–3 sessions, **L** = a week of sessions. Each milestone has a quality bar: it is done only when the bar is met
at the real game camera, on a phone-sized viewport, with `check_today` passing.

## Gap audit (2026-12-19, today's map played headless)

What separates us from a commercial TD today:
1. **Art mismatch.** Characters are now polished KayKit models, but towers, castle and build pads are older code/Blender models; pads are flat green squares with numbers.
2. **Sound.** All sound is synthesized beeps (`js/04_audio.js`); no music, no layered impacts.
3. **Framing.** The camera centres on a big empty stone plateau; the fighting happens on the road at the screen edge.
4. **No reason to come back.** Daily map exists, but no score, stars, streak, or result to share.
5. **Shallow enemies.** Five types differ only in numbers; no abilities, no visual tells, no waves with a story.
6. **UI/feedback.** HUD works but is generic; little feedback when building/upgrading (range preview, upgrade tiers, damage numbers); a text help bar instead of onboarding.
7. **Performance unknown on real phones** with ~40 skinned characters + bloom.

## Milestone 1 — One art style (L)
- **1a Towers in KayKit style (M).** *Done 2026-12-19: bodies, catapult, barracks, level colours + flags, frost, barricade, Kenney weapon heads. Left: magic orb head is still code.* CC0 KayKit Medieval Hexagon pack (github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0) has towers A/B/base, catapult tower, archery range, barracks, castle, in 4 team colours. Map each tower type to a model; 3 visible upgrade tiers (base → +parts → +banner/colour); muzzle/launch animation hooks.
- **1b Castle + build pads (S).** *2026-12-19: KayKit castle + stone hex pads done. 2026-12-20 (unpushed hourly work): tower hologram on empty pads — GameEngine.makePadHologram in js/12_engine.js clones the real level-1 model with translucent cyan-lit copies of its materials, stands it at the back of the pad so the price stays readable, pulses, and grows/brightens as the king pays. Visual only, check_today unchanged. 2026-12-21 (hourly): price sign done — js/28_price_sign.js puts a small wooden sign (two posts, plank board, coin + number, gold frame when affordable) at the front edge of every empty pad, leaning back toward the camera; the floor plate keeps the tower name and shows payment as a gold ring. Castle-upgrade pad unchanged; `?sign=0` brings back the painted number. Visual only, check_today unchanged.* KayKit castle; pads become stone foundations with a hologram of the tower you'd build, price on a small sign.
- **1d Golden-hour look (M).** *2026-12-20 (unpushed hourly work), art direction step 1 (from Rafi's picked Higgsfield concepts, palette in channel notes): WorldMap.themeKind/goldenK (js/07_world.js) score each map 0..1 (green 1, dry 0.6, muted 0.4, snow 0.22, dark 0.12). SceneManager.applyTheme/applyLightTheme (js/09_scene.js) lerp by it: peach zenith #d39a7e, pale-gold horizon, warm haze fog #e8c08a starting nearer, lower warm sun from behind-left of camera, warm fill + warm-brown hemi ground (no blue shadows). Green maps: olive grass (makeGroundTex grass flag), dark-olive foliage, dusty ochre road + ramp, warm-beige cliff. Dark/snow maps barely change. Next art steps: 2 tower roofs + waving pennants, 3 fences + boulders along road, 4 barbarian boss, 5 far castles in the haze.*
- **1e Waving pennants (S).** *2026-12-20 (unpushed hourly work), art direction step 2a: PENNANT in js/06_towers.js wraps every tower buildModel (not barricade/castle_upgrade) to add a pole through the tower with a red or blue triangle pennant (red/blue alternates by tower type) sticking out ~1 unit above the model, front-right corner so it streams past the price label. Wave is in the vertex shader (shared uTime, phase from world position; GameEngine sets PENNANT.uTime each frame), no CPU per flag, no shadow. Not done from step 2: conical red/teal roofs (towers carry weapons on top, so roofs need a design pass, maybe corner turrets). Next art steps: 3 fences + boulders along road, 4 barbarian boss, 5 far castles in the haze.*
- **1f Road edges (S).** *2026-12-20 (unpushed hourly work), art direction step 3: in WorldMap.buildProps (js/07_world.js) wooden rail fences (instanced posts + two rails, runs of 4–9 posts with gaps, 6.1 off the road centre, following the hills) on both road sides, and 1–3 big faceted warm-beige boulders in clusters 7.6–9.8 off the road, mostly on bends. Skips ramp, plateau, pads, spawn. Visual only (raycast off), check_today unchanged. 2026-12-20 16:30 (unpushed hourly work), step 3b: TextureLibrary.makeRoadTex (js/03_materials.js) paints a road strip (ochre patches, two darker wheel ruts with a lighter crown, frayed dark edges, pebbles with lit tops, hoof dents); createRoadRibbon takes tileLen so it tiles ~every 9 units along the road instead of stretching; used on every map (custom maps from theme.roadColor), and custom-map road shoulders are the road color darkened instead of slate gray. Left from step 3: stream + bridge. Next art steps: 4 barbarian boss, 5 far castles in the haze.*
- **1g Drifting cloud shadows (S).** *2026-12-20 17:30 (unpushed hourly work): WorldMap.cloudTex/patchCloudMat/updateClouds (js/07_world.js) give every world material (ground, plateau, road, cliffs, foliage, props, castle; GLB props patched as they load) a shared tileable soft-cloud texture sampled in world XZ, scrolled ~1.4 units/s by the wind and darkened toward warm brown; strength per theme (green 0.26 … dark 0.12). One texture fetch per pixel, no new lights. Towers/enemies/king are not patched. Visual only, check_today unchanged. Why not art step 5 (far castles): the game camera looks down and never shows the horizon.*
- **1c Props (S).** Hexagon pack trees/rocks/fences/banners along the road, theme-tinted.
- *Bar:* a screenshot looks like one game made by one artist; no code-built primitives left in view.

## Milestone 2 — Sound and music (M)
*Done 2026-12-19 (first pass): 15 CC0 sound effects + one battle music loop, 🔊 button cycles all / effects only / silent and is remembered, nothing plays before the first tap. Left: calm prep loop with crossfade, per-enemy death sounds, sliders. See docs/AUDIO.md.*
- CC0 music (calm prep loop + battle loop, crossfade on wave start) and CC0 SFX per tower, hit, death (bone rattle), meteor, freeze, coins, UI.
- Source: Kenney audio packs or OpenGameArt CC0 — **needs a download host Rafi allows** (ask by exact name).
- Mixer: master/music/SFX sliders, ducking on big impacts, max voices so 40 deaths don't clip.
- *Bar:* sound on, eyes closed, you can tell what's happening.

## Milestone 3 — Camera and battlefield (M)
*Rule (Rafi, 2026-12-20): the camera follows only the king, never enemies. The look-ahead from 2026-12-20 was removed.*
*2026-12-20 (step 2, unpushed hourly work): plateau dressed as a courtyard — WorldMap.buildCourtyard in js/07_world.js: cobbled paths from a central square to every plateau pad and the ramp, flickering torch pairs at path ends (instanced, updateCourtyard from the engine loop), KayKit crate/barrel/sack piles in free spots, blue KayKit banners on the back and right walls. Visual only (raycast off, no obstacles), check_today unchanged. Next: shrink the plateau so the road runs close.*
*2026-12-20 (hourly): boss arrival moment instead of a camera move: purple screen edges + lavender haze for ~3 s, deep boom, shake, banner "💀 הבוס הגיע!", and a red skull arrow at the screen edge pointing to the nearest boss while it is off screen. js/16_boss_arrival.js, visual only.*
*2026-12-21: wave-clear moment (js/23_wave_clear.js): fireworks around the king, short fanfare, then a grade banner ("perfect wave" when the castle took no damage, else HP lost). Visual only; ?fireworks=0 turns the rockets off.*
- Camera that frames the road and the fight (follow the king with look-ahead toward the nearest enemies), smooth zoom by wave, short camera moments for boss arrival and wave clear.
- Rework the plateau: smaller, dressed (flags, stalls, torches), road passes close so towers sit next to the action.
- *Bar:* at any moment in a wave, most enemies are on screen and the screen centre is never empty floor.

## Milestone 4 — Daily loop and progression (M)
*2026-12-20 (step 1): end screen shows 0–3 stars from castle HP (80%+ = 3, 40%+ = 2, win = 1), today's best and a win streak kept in localStorage (`kingshot_daily_v1`, js/14_daily_result.js), and a share button (phone share sheet, else copy) with Wordle-style text. Not in endless mode. Left: time, share image, a hint on the battle HUD of today's best.*
- End-of-day result: stars (castle HP), time, gold left; streak; Wordle-style share text/image; best score per day stored locally.
- Optional (later, needs Rafi): daily leaderboard via the existing Supabase project.
- *Bar:* a player who wins today knows their score and has a reason to return tomorrow.

## Milestone 5 — Enemy depth (M)
*2026-12-20 (step 1): boss war stomp — every 10 s the boss winds up 1.1 s (red ring), then towers within 14 units are stunned 1.6 s (wobble + 💫). Freezing the boss pauses it: the player's answer is the king's freeze. Tuning in GameConfig.BOSS_STOMP; kept mild so today's balance didn't move (active WIN castle 250). Next: shield block, mage raise.*
- Use the KayKit clips already in the packs: mage raises fallen skeletons (Spawn_Ground clip), shield warrior blocks frontal arrows (Block clip), runner dodges, boss cheers and stomps (stun towers briefly), armoured/flying variants.
- *2026-12-21: runners dodge (js/22_runner_dodge.js, RUNNER_DODGE): a runner sidesteps one tower bolt (ballista, magic) every 4.5 s, never the king's crossbow, never while slowed or frozen; splash always lands. Banner explains it the first time. Answer to rush waves = frost/splash/freeze. Rush maps recalibrated with the strong bot: twin bridges 2.71→1.87, emerald valley 2.03→1.53, desert unchanged 2.37.*
- *2026-12-21: shields block (js/24_shield_block.js, SHIELD_BLOCK): a shield warrior blocks one ballista/magic bolt that comes from its FRONT every 3 s (silver sparks, "🛡 חסם!", clang); bolts from behind or the side land, splash and the king always land, frost does not drop the guard, a freeze does. Answer to shield walls = towers it already passed, splash, the king. No Block clip in our KayKit exports, so the model does a short bash pulse. Strong bot, 3 games each before → after: classic W250/113/250 → W165/72/177 (about 22 blocks a game), siege maps within noise, today twin bridges active W178 → W194. No recalibration (stays within the noise; Rafi wants harder).*
- *2026-12-21: sappers light the fuse at 70% of the road and sprint 1.45× to the gate (spark + ember trail + first-time banner); frost/freeze/the king near the gate are the answer. `js/25_sapper_dash.js`, numbers in GameConfig.SAPPER_DASH.*
- *2026-12-21: bones rise (js/26_bone_rise.js): a fallen skeleton soldier leaves a glowing bone pile and stands up once after 3.2 s with 40% life and no gold, unless the king walks over it or a meteor lands on it; the last enemy of a wave never rises. Answer: an active king. Strong bot, 3 games: twin bridges 242/122/226 -> 149/190/90, classic 148/148/230 -> 36/152/199, all wins (bots never walk to piles). ?bones=0 turns it off.*
- *2026-12-21 (hourly): all ten maps now calibrated with the four tricks together (siege + classic maps rerun: classic 3.22, volcano 3.89, harbor 3.22, autumn 3.55, citadel 2.37). See BALANCE.md.*
- Wave designs with a theme and a telegraph (banner + sound) before special waves. Recalibrate per map after (BALANCE.md).
- *Bar:* each enemy type asks for a different answer from the player.

## Milestone 6 — UI, feedback and onboarding (M)
*2026-12-20 (unpushed hourly work): range preview — GameEngine.updateRangeRing in js/12_engine.js: when the king stands within 4.2 of a tower pad, a cyan ring + faint fill shows the range the next purchase gives, a white ring the current range; drawn at ground height along the ring (lines up with the road), depthTest off so hills never hide it, fades in/out. Visual only, check_today unchanged. Left: DPS preview, tier pips, damage numbers, cooldown clarity, onboarding.*
- *2026-12-20 23:00: floating damage numbers live in js/18_damage_numbers.js (hits summed per enemy for 0.3 s, orange = big hit, red = boss, max 14 per flush, "123" button next to 🔊 turns them off, remembered). Visual only.*
- *Done 2026-12-21: upgrade tier pips: 3 gems on the front edge of every built pad, gold per level, all glowing and pulsing at max level (js/19_tier_pips.js).*
- Range ring + DPS preview when standing on a pad; upgrade tier pips; floating damage numbers (optional toggle); clearer meteor/freeze cooldowns.
- First-day onboarding in 3 short prompts instead of the help bar. Hebrew-first typography, consistent icon set.
- *Bar:* a new player wins day 1 without reading anything.

## Milestone 7 — Performance and phones (S–M)
*2026-12-21: auto quality ladder (js/27_perf.js): measures real wall-clock fps (09's check used capped dt, so very slow phones never stepped down) and steps bloom → post pass → pixel ratio 1.5 → 1 + 1024 shadows → no shadows after two slow 4 s windows; remembers the step per device (`?q=auto` resets, `?perf=N` forces, `?fps=1` meter). Left: measure on a real mid phone.*
- Measure fps on a mid phone profile; instancing or shared skeleton updates for crowds, LOD (skip animation far away), texture atlas sizes, `?q=low` defaults on weak GPUs.
- *Bar:* 50+ fps on a mid-range phone in the heaviest wave.

## Later
Tower specialisations at max level, more maps per theme, weather per map, hero skins, achievements, publishing (needs Rafi's yes per post/account).

*Milestone 6 onboarding, first pass (2026-12-20 hourly run): `js/15_onboarding.js`, shown once per device. A gold arrow over the nearest empty pad + "walk the king there"; then the meteor button pulses until fired; then "guard the castle" + freeze tip. The keyboard help bar hides while it runs. `?onboard=1` forces it. Self-contained (patches GameEngine.prototype.update), no game numbers touched.*
*2026-12-20 22:10 (hourly): next-wave card (Milestone 5 telegraph). Between waves a card under the banner shows the next wave name, each enemy portrait with its count and a countdown; a wave with a giant turns the card red and pulsing with a line to save the freeze for it. js/17_next_wave.js only (patches GameEngine.update), no game numbers.*
*2026-12-21 hourly: meteor aim + ability ready (Milestone 6 "clearer meteor/freeze cooldowns") — js/20_meteor_aim.js: with a mouse, a red target circle of the real blast radius follows the pointer while aiming and counts enemies inside (×N, ring turns gold at 5+); a banner grades every meteor (miss / N hits, N killed / great hit at 5+); ability buttons pop with a gold ring when their cooldown ends. Visual only, patches AbilitySystem after load.*
*Weather per map started 2026-12-21 (js/21_weather.js, visual only, `?weather=0` off, `?weather=snow|sand|embers|pollen|sparkle|ash|rain|leaves` to preview): snow on frost, blowing sand on desert, rising embers on lava, pollen on green maps, sparkles in the crystal canyon, drizzle in the harbor, tumbling leaves in autumn, ash on the shadow citadel. Left: snow is faint on white ground.*
Tower specialisations at max level, more maps per theme, hero skins, achievements, publishing (needs Rafi's yes per post/account).
