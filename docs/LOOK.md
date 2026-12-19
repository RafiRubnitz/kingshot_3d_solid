# Look: rendering, lighting, FX

Where the picture comes from, and the knobs. Renderer: three.js r128, `js/09_scene.js`.

## Colour convention (important)
The renderer does **not** sRGB-encode its output. Hex colours in code are used as-is, so GLB colours are converted linear→sRGB once per material
and GLB textures are set to `LinearEncoding` (`js/03b_models.js`). A texture then looks on screen exactly like the PNG. Don't "fix" this in one place only.

## Lighting and sky (`js/09_scene.js`)
Sun with shadows that follow the camera, sky dome, theme-tinted bounce light per map theme.

## Post pass (`js/vendor/postfx.js`, set up in `09_scene.js`)
Soft bloom + colour grade (saturation 0.88, contrast 1.12) + vignette 0.32.

**Quality knobs:** URL `?q=low` or `?q=high` (saved in `localStorage` key `ks_quality`); otherwise automatic: under ~45 fps it drops bloom, then the whole pass.
Headless test browsers (`navigator.webdriver`) skip the auto switch, so screenshots are stable.

## Effects (`js/11c_fx.js`, class `FX`)
Shockwave rings, additive flash balls, one reusable pulse light (adding lights at runtime recompiles shaders — don't).
Meteor explosion, kill ring + gold pop. Visual only; nothing there touches gameplay.

## World dressing (`js/07_world.js`)
Seeded hills (zero on the road, pads, plateau, ramp, spawn, pond), instanced rocks/bushes/grass tufts, road-edge stones, plateau stone rim,
foliage tinted per theme. Ground texture: `TextureLibrary.makeGroundTex` in `03_materials.js`.

## Characters
Skinned KayKit models play their own clips through one `AnimationMixer` each (see ASSETS.md). Scale on screen: `GameConfig.ENEMY_VISUAL_SCALE`.

## Checking a look change
`SPAWN=0.3 node tools/shot_game.mjs . out` (real camera), `node tools/clip_game.mjs . dir` (close-up). Always compare before/after at the real camera
distance: detail that only shows up close doesn't count.
