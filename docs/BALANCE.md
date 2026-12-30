# BALANCE.md — how difficulty works in Kingshot 3D

Read this before changing any number that touches difficulty, so you don't have to relearn it.
All numbers live in `js/01_config.js` (`GameConfig.ECONOMY`, `GameConfig.DIFFICULTY`, `TOWER_STATS`, `WAVES`) and each map's `hpMult` in `js/01b_maps.js`.

## Design goals (set by Rafi, Dec 19 2026)

1. **Doing nothing loses in wave 1.** The towers a map starts with are not enough; the starting gold has to be spent.
2. **One tower is not enough.** Pouring everything into one tower loses in the early-middle waves.
3. **An efficient player wins, but narrowly.** Mixing new towers and upgrades, in good spots, wins with part of the castle left.
4. **Upgrading is worth it.** An upgrade gives about as much power per gold as a new tower, and more at level 3. Range is part of the level (no separate range upgrade).
5. Map difficulty labels (קל / רגיל / בינוני / קשה / אפי) are real: they set how much castle HP an efficient player has left at the end.

## The player's levers

- **Build** a new tower on an empty pad: costs `pad.costs[0] * BUILD_COST_MULT`.
- **Upgrade** a tower one level (damage, fire rate and range all grow): `pad.costs[level] * UPGRADE_COST_MULT`.
- **Where:** each pad's position decides how much of the road its range covers. Some pads cover nothing until a higher level (range grows per level).
- **King abilities (Dec 19, Rafi):** ☄️ meteor, aimed by the player (button or key 1, then tap the map): lands after 0.7 s, radius 6, centre damage = 1x a shield's HP for this wave, 50% at the edge, every 20 s. ❄️ freeze (button or key 2): every enemy stops for 1 s, every 30 s. Numbers in `GameConfig.ABILITIES`. There is no heal (Rafi said no).
- Calibration assumes a player who uses the abilities (the `active` strategy). A player who never uses them loses on every map.
- The king's own crossbow, barracks, barricade and castle upgrade also help; the simulator ignores them, so real play is a little easier. 

## Tower power model

`padPower()` in `js/01_config.js`:

```
power = dmg / rate  x  targets  x  (metres of road inside range / 100)
targets: single-target 1 | splash min(SPLASH_MAX_TARGETS, 1 + 0.5 * splash radius) | magic 1 + 0.65 * chains | frost x1.3 (slow)
```

Per-level stats are `base + perLevel * level` from `TOWER_STATS` (rate is seconds between shots, with a floor).
Splash damage is full at the centre and falls to `SPLASH_EDGE_DMG` at the edge, and one blast hits at most `SPLASH_MAX_TARGETS` enemies (nearest first). Before Dec 19 a blast hit everyone in range at full damage, which is why one catapult could clear a wave.

### Classic map: cost and power per level (`node tools/sim_balance.mjs . 0 --table`)

| Pad | Tower | Starts at | L1 | L2 | L3 |
|---|---|---|---|---|---|
| pad_valley_mor | mortar | 0 | 70g → 95 | 95g → 202 | 140g → 386 |
| pad_valley_can | cannon | 1 | — | 90g → 195 | 130g → 386 |
| pad_east_cat | catapult | 1 | — | 110g → 169 | 160g → 269 |
| pad_valley_ice | frost | 0 | 60g → 32 | 85g → 70 | 125g → 137 |
| pad_valley_bal | ballista | 0 | 40g → 33 | 55g → 65 | 95g → 130 |
| pad_mortar_mid | mortar | 0 | 60g → 21 | 85g → 56 | 125g → 97 |
| pad_north_mag | magic | 1 | — | 100g → 18 | 150g → 128 |
| pad_cliff_bal | ballista | 0 | 35g → 0 | 50g → 0 | 90g → 59 |
| pad_east_bal | ballista | 1 | — | 45g → 0 | 85g → 34 |
| pad_ice_ridge | frost | 0 | 50g → 0 | 70g → 0 | 115g → 0 |

Every pad at max: **1,626 power**. The towers the map starts with: 203.
Power per gold: building the best new tower ≈ 1.36, upgrading the cannon to L3 ≈ 1.47, so upgrades pay.
Known map problem: `pad_ice_ridge` never reaches the road, and the two plateau ballistas only reach it at L3.

## Cannon vs arrow tower (Rafi's rule, Dec 24 2026)
Rafi: the cannon's damage spread over everyone in its blast should be worth about the arrow tower's damage to one
enemy. If the blast does X to each enemy it hits and at most Nmax fit inside, it does X..X*Nmax, on average
X*(1+Nmax)/2. So, per level: **cannon per-target DPS x (1+Nmax)/2 = arrow tower single-target DPS**.
- Nmax = 4: the game's cap on enemies one blast can hit (`SPLASH_MAX_TARGETS`). Measured with the strong bot
  (seed 1, classic/frost/iron harbor, 1008 cannon shots): 45% of blasts hit 4, 26% hit 1, avg 2.8 enemies a blast.
- Per-target = centre damage; enemies at the blast edge take less (`SPLASH_EDGE_DMG` 0.35), avg ~0.8 of centre.
- Arrow tower and the cannon's fire rate, range and blast radius unchanged; only cannon damage moved.

| level | arrow DPS | cannon dmg old -> new | cannon rate | cannon per-target DPS old -> new | x2.5 |
|---|---|---|---|---|---|
| 1 | 54 | 69 -> 31 | 1.38 s | 50 -> 22 | 56 |
| 2 | 96 | 93 -> 46 | 1.16 s | 80 -> 40 | 99 |
| 3 | 170 | 117 -> 61 | 0.94 s | 125 -> 65 | 162 |

Check after any change to arrow or cannon numbers: the last column should stay within ~10% of arrow DPS.

## Economy

Start with `INITIAL_COINS` (150). Gold comes from kills (`KILL_REWARD_MULT`) and the wave-clear bonus.
On the classic map an efficient player has earned in total (start included): about 280 by the end of wave 1, 415, 590, 780, 1,000, 1,240, 1,510, and 1,930 by the end of wave 8.
That is just enough to reach full power around the last wave, so a player who wastes gold on dead pads falls behind.

## Enemy curve

```
enemy HP = base HP x BASE_HP_MULT x HP_GROWTH ^ (wave - 1) x map hpMult
castle damage = base dmg x DMG_MULT
```

Current values: `BASE_HP_MULT 4.5`, `HP_GROWTH 1.10`, `DMG_MULT 1.6`, wave 1 has 22 shield + 22 soldiers. Castle HP 250.

## Map + wave plan pairs (DAY_HP, 2026-12-29)
Each day is a map with one of 8 wave plans; the 70 pairs that aren't a map's own plan have their own multiplier in `DAY_HP` (js/70_day_plan.js).
Same bot ('strong') and targets as the maps, seeds 1-3, a second pass with seeds 1-4 for those over 0.12 off (tools/nodesim/calibrate_days.mjs).
One battle swings a lot between seeds (a lost wave 8 and a win with 230 castle at the same number), so +-0.15 is normal. Still off by more than 0.2:
easier than the label: emerald valley siege, volcano sabotage, iron harbor tides, shadow citadel swarm; harder: classic kingdom swarm, crystal canyon siege.

## Per-map hpMult (calibrated)

*2026-12-21: rush and swarm maps recalibrated with all four enemy tricks loaded together (runner dodge, shield block, sapper dash, bone rise), strong bot, RUNS=3: frost peaks 1.53, desert dunes 2.03, emerald valley 1.53, crystal canyon 1.87, twin bridges 2.2. Frost and crystal dropped because the tricks made the same HP harder. Siege and classic maps were not rerun.*

*2026-12-21 (hourly): the other five maps recalibrated the same way (strong bot, all four tricks, RUNS=3): classic 3.38 → 3.22, volcano ridge 3.89 (unchanged), iron harbor 3.89 → 3.22, autumn highlands 3.22 → 3.55, shadow citadel 3.89 → 2.37 (shields + rising bones made the same HP much harder there). Verification games after: classic strong win 66, volcano 129, harbor 185, autumn 55, citadel 82 (single game each, noisy). All ten maps now share one calibration with the tricks on.*

*2026-12-23 (hourly): twin bridges (map 8, 'קשה' 0.32) seed grid, strong bot seeds 1–6: 2.0 won 6/6 (avg 0.75), 2.45 won 6/6 (avg 0.45, castle 28–194). Target not bracketed; the old 2.2 was too easy, so set to the measured 2.45 for now (a straight line through both points would put it near 2.64). Next: grid 2.6,2.9 to finish it.*

*2026-12-22 (hourly): shadow citadel 2.37 → 2.5 with the seeded tools. At 2.37 the active bot won with a full castle (250/250), too easy for an epic map. Seeded calibrate (RUNS=2) answered 2.88, but strong games checked by hand lost wave 9 at 2.79 (seeds 1, 2) and split at 2.6 (lose w9 / win 108), so 2.5 sits just under the 20% target. check_today after: nothing w1, single w1, active win 215. Open issue: calibrate's answer did not repeat in fresh games, so a seed may not fully reset state between games inside one sim; check before trusting a full 10-map rerun.* *Later the same day: found and fixed (see the seeded-tools note below). With the fixed tools check_today at 2.5 reads nothing w1, single w2, active LOSE w9 (castle 0), so the 2.5 above was chosen on leaked games; rerun calibrate on the citadel before trusting it.*

*2026-12-22 17:40 (hourly): classic kingdom 3.22 → 3.47 with the new seed grid (`tools/grid.mjs`, strong bot, seeds 1–6): 3.0 won 6/6 (avg score 0.86), 3.45 won 6/6 (avg 0.53, castle 77–220), 3.7 won 4/6 (avg 0.13). The line crosses the 'רגיל' 0.5 target at ≈3.47. Check at 3.47 seed 1: nothing and single lose w1, the plain active bot loses w7 (it is weaker than the strong calibration bot). Classic is tomorrow's (Dec 23) daily map.*

*2026-12-23 (hourly, seed grid): autumn highlands 3.55 → 3.3. Strong bot seeds 1–6 at 3.3 won 6/6 (castle 71–230, avg score 0.60), right on the 'קל' 0.6 target, so 3.55 was too hard. Autumn games are slow (~5 min each), so `tools/simcore.mjs` now launches puppeteer with `protocolTimeout: 900000` (the default 180 s crashed the grid).*

*2026-12-24: all 10 maps recalibrated after three changes landed together: real gravity for shells (night stack), towers moved beside the road (`tools/place_pads.mjs`), cannon damage by Rafi's rule. Strong bot, RUNS=3, `BRACKET=0.45,1.15 STEPS=4` (new calibrate option: search around the current value); classic and citadel hit the top of that bracket and were rerun with `BRACKET=1.1,1.9`. Old → new: classic 3.47 → 4.25, frost 1.53 → 1.59, desert 1.97 → 2.14, volcano 3.89 → 3.71, emerald 1.62 → 1.76, crystal 1.87 → 2.03, iron harbor 3.35 → 3.34, autumn 3.3 → 2.86, twin bridges 2.5 → 2.49, shadow citadel 2.55 → 3.0. Seed-1 check games: nothing loses w1 on every map; one tower loses w1 everywhere except citadel (w4). A full calibration now takes ~30 min a map (the physics FX made each update slower), so run maps in 2 parallel processes at most.*

**Standard from now on (Rafi, Dec 19 2026): difficulty is set per map.** Every new or changed map gets its own `hpMult` from `tools/calibrate.mjs` before it ships.

Maps differ a lot (road length, where the pads are, which towers start built), so one formula can't make them fair.
Each map has its own `hpMult`, found by `tools/calibrate.mjs`: it searches the value at which the active player (efficient builds + abilities) ends with this share of castle HP:

| Label | Castle HP left for the efficient player |
|---|---|
| קל | 70% |
| רגיל | 45% |
| בינוני | 35% |
| קשה | 25% |
| אפי | 12% |

Calibrated Dec 19 2026 with abilities (one verification game each; nothing = no builds, single = one tower only). See git history for the earlier table without abilities:

| # | Map | Label | hpMult | Active player | One tower | Nothing |
|---|---|---|---|---|---|---|
| 0 | הממלכה הקלאסית | רגיל | 2.14 | win 171/250 | lose w1 | lose w1 |
| 1 | פסגות הכפור | בינוני | 2.14 | win 97/250 | lose w1 | lose w1 |
| 2 | דיונות המדבר | בינוני | 3.38 | win 46/250 | lose w1 | lose w1 |
| 3 | רכס הלבה | קשה | 3.61 | win 148/250 | lose w1 | lose w1 |
| 4 | עמק הברקת | קל | 3.16 | win 122/250 | lose w1 | lose w1 |
| 5 | קניון הגבישים | בינוני | 2.9 | lose w9 at 3.16, lowered by hand | lose w1 | lose w1 |
| 6 | נמל הברזל | קשה | 3.38 | win 148/250 | lose w1 | lose w1 |
| 7 | רמות השלכת | קל | 1.69 | win 250/250 | lose w5 | lose w1 |
| 8 | הגשרים התאומים | קשה | 3.16 | win 41/250 | lose w1 | lose w1 |
| 9 | מצודת הצללים | אפי | 1.81 | win 46/250 | lose w2 | lose w1 |

The active player's meteor waits 1.5 s after it is ready and misses its aim point by up to 2.5 units, to act like a person.

Open issues: results still swing a lot between runs (one game per value), so labels are approximate; a few maps' end result is far from their label's target.

*2026-12-22: the tools are now seeded.* `runGame(..., { seed })` replaces `Math.random` with a fixed stream, waits for every model, restarts the battle and starts the stream again, so the same seed plays the same game (checked: identical castle HP every wave and identical buys). `check_today` plays seed 1 (`SEED=n` for another game, `SEEDS=3` adds active games on seeds 2..3): its lines no longer move between runs, so a changed line means the change did it. `calibrate` plays seeds 1..RUNS (default 3) at every bisection step, so each hpMult is judged on the same games and the search no longer flips on luck (`SEED_BASE=10` for a fresh set). Unseeded calls work as before. *Fix 2026-12-22 (hourly): seed 1 still played a different game later in the same sim (map 9 at 2.79: lose w8, then lose w9 with 96 castle). Cause: the real frame loop ran for a wall-clock time (model load wait, 800 ms) before the battle restart, and state that resetGame doesn't clear depended on it. Now a seeded game stops the loop right after page load, and each game runs in its own fresh browser context (no localStorage carried over). Checked: map 9 at 2.79, seeds 1, 2, 1 → seed 1 lost wave 8 both times.*

*Fix 2 2026-12-22 (hourly): gameplay has its own dice.* Even with the loop stopped, seed 1 still won 215 / lost w9 / won 215 in one sim. `tools/diff_seed.mjs` (plays one seed N times with `trace`, prints the first sim second where they part and which random calls differ) found it: the visual effects (freeze shards, impact debris, three.js object ids) also drew from `Math.random`, a different number of times per run, and shifted the lanes, speeds and coin bounces after them. Now enemy lanes, speeds, wobble, sapper lanes, runner dodges and coin bounces draw from `GameRng` (js/01_config.js, random start for players, `GameRng.seed(n)` in the tools), three.js ids come from a counter in the tools, and clocks resetGame keeps (globalTime etc.) are zeroed. Checked: map 9 at 3.22 strong seed 1 three times in one sim, identical every sim second; check_today twice gives the same lines. All seeded numbers before this are on leaky games: recalibrate. New gameplay randomness must use `GameRng.random()`, never `Math.random()`.

*Finding 2026-12-22 14:59 (hourly): the seeded tools now truly repeat, and the leftover noise is the game itself.* Map 9 strong at 3.3 played in one sim as seeds 1, 2, 1, 3, 1: seed 1 won with castle 70 every time, identical every sim second (game order does not matter), and a fresh sim without trace gave seed 1 the same win 70. But seed 1 at 3.1 (weaker enemies) lost wave 9. A small hpMult change moves every kill time, which moves every later lane, speed and meteor target, so near the edge one seed flips win/lose in no order. That is why calibrate with 3 seeds answered 3.22/3.38 while hand checks lost lower: 3 seeds cannot show a 20% win rate. Next: calibrate with RUNS=8 or more on fewer bisection steps (or a fixed grid like 2.6/2.9/3.2 × 8 seeds, take the rate curve), and judge a map by its win rate over many seeds, never by one seed.

The simulator has randomness (lanes and speeds), so one run can land ±20% away. Re-run calibration after changing any tower, wave, economy or pad position.

## Tools

**After every update (Rafi, Dec 19 2026):** run `node tools/check_today.mjs .` only. It plays today's map with the real game code and prints one line per bot (nothing / single / active). Keep it cheap: no screenshots, no logs. Run the full calibration only when balance changes on purpose.

The bots play the real game code (`GameEngine.update`) headless and fast, with the king standing at his start spot and firing. Until Dec 19 2026 the bots switched the king's crossbow off, and the crossbow alone could hold waves (22 dmg every 0.42 s). That's why Rafi saw a map that the bots said was hard. The crossbow is now `KING_DMG` 10 (+4 per castle level) every `KING_FIRE_RATE` 0.6 s. The per-map table above was calibrated before this change, so it is approximate.

- `node tools/sim_balance.mjs . <mapIndex> [--table]` plays a map with four players: does nothing, one tower only, efficient (greedy by power per gold), and active (efficient + abilities). Prints castle HP per wave, gold per wave and what was bought.
- `node tools/calibrate.mjs . [mapIndex ...]` finds `hpMult` per map (about 2 minutes per map).
- Map indexes follow the map list order: 0 classic, 1 frost peaks, 2 desert dunes, 3 volcano ridge, 4 emerald valley, 5 crystal canyon, 6 iron harbor, 7 autumn highlands, 8 twin bridges, 9 shadow citadel.

*2026-12-22 16:45 (hourly): shadow citadel 2.5 → 2.55 from a seed grid (strong bot, one sim, seeds 1–6 each): 2.4 won 5/6 (castle 194, 250, 250, 148, 250; one lose w9, score avg 0.71); 2.6 won 2/6 (104, 96; four lose w9, avg 0.06); 2.9 seed 1 lost w8. Straight line between the two hits the 0.2 epic target at ~2.56. So the old 2.5 was close; the earlier 2.88/3.22/3.38 answers came from too few seeds. Method for the next maps: grid two values × 6 seeds in ONE sim (≈2.5 min a game; three sims in parallel time out in puppeteer), then interpolate the average score.*

*2026-12-22 19:30 (hourly): frost peaks checked with the grid (1.4 won 6/6 avg 0.75, 1.75 won 1/6 avg −0.13 → ≈1.53, unchanged). Desert dunes 2.03 → 1.97 (strong bot seeds 1–6: 1.85 won 6/6 avg 0.59, castle 66–212; 2.25 won 3/6 avg 0.01). Line crosses the 'בינוני' 0.42 target at ≈1.97. Grid-verified so far: classic, frost, desert, citadel.*

*2026-12-22 20:30 (hourly): the 19:30 desert commit only wrote the note; the hpMult 2.03 → 1.97 in js/01b_maps.js lands now. Volcano ridge checked with the grid (strong bot seeds 1–6: 3.6 won 6/6 avg 0.60, castle 80–250; 4.2 won 3/6 avg 0.06) → 'קשה' 0.32 target at ≈3.91, current 3.89 kept. Grid-verified: classic, frost, desert, volcano, citadel.*

*2026-12-22 21:20 (hourly): emerald valley 1.53 → 1.62 (strong bot seeds 1–6: 1.45 won 6/6 avg 0.87, castle 138–250; 1.9 won 4/6 avg 0.16) → 'קל' 0.6 target at ≈1.62, so a little harder. Grid-verified: classic, frost, desert, volcano, emerald, citadel.*

*2026-12-22 22:20 (hourly): crystal canyon checked with the grid (strong bot seeds 1–6: 1.7 won 6/6 avg 0.81; 2.05 won 2/6 avg 0.03, four lose w8) → 'בינוני' 0.42 target at ≈1.88, current 1.87 kept. Grid-verified: classic, frost, desert, volcano, emerald, crystal, citadel. Left: iron harbor, autumn, twin bridges.*

*2026-12-22 23:20 (hourly): iron harbor 3.22 → 3.35 from the grid (strong bot seeds 1–6: 3.0 won 6/6 avg 0.77, castle 48–250; 3.5 won 4/6 avg 0.13, two lose w9) → 'קשה' 0.32 target at ≈3.35, a little harder. Grid-verified: classic, frost, desert, volcano, emerald, crystal, iron harbor, citadel. Left: autumn, twin bridges.*

## Tower paths and the 80 days (Dec 30 2026)

`DAY_HP` (js/70) was measured again with paths on: 4 seeds per step, strong bot, target = share of castle HP left (easy maps 0.6, hardest 0.2; a loss counts below zero).
75 of 80 pairs landed within 0.15 of the target. Five sat on a cliff (a few percent more HP turns a clean win into a loss) and got a number between
the two sides: crystal canyon tides / siege / swarm, shadow citadel tides / sabotage. Checked again with 4 seeds each: canyon 3, 4 and 4 wins of 4, citadel 2 and 3 of 4.
Before paths the strong bot finished with up to 1,300 gold unspent; now usually under 150 (shadow citadel sabotage: about 500).
