# PATHS.md: two paths for every tower (js/78_tower_paths.js, `?paths=0` = off)

A tower at its top level offers two paths. The king stands next to it, two buttons open, one tap buys one. A path is
final for that battle. It costs 1.5 x the tower's last upgrade. Same rules on every map and every day.

Why: by wave 8 a strong player had every tower full and about 1,000 gold with nothing to buy, so the last waves had no
decisions left. A path spends that gold on a choice, and the right choice depends on the day's enemies.

| Tower | Path 1 | Path 2 |
|---|---|---|
| ballista | pierce: one arrow hits everyone in a line | sniper: far, slow, huge, picks the toughest, can't be blocked |
| cannon | cluster: small blasts around the hit | ram: throws enemies back down the road |
| mortar | fire: the ground keeps burning | thunder: stuns |
| catapult | volley: 3 rocks along the column | roller: the rock rolls on up the road |
| magic | storm: lightning jumps to 4 more | curse: the target takes more damage from everyone |
| frost | deep: every 4th shot freezes solid | shatter: a slowed enemy that dies hurts its neighbours |
| barracks | knights: strong and slowing | legion: many more soldiers |

Numbers are in `PATHS` at the top of js/78. Changing one:
1. `node tools/nodesim/compare_paths.mjs .` plays the same games with each path (env ONLY, DAYS). No path should be far
   ahead of its twin on every day; on a single day it should be.
2. `node tools/nodesim/calibrate_days.mjs . out.json 4` for all 80 days (about 1.5 hours) and copy into `DAY_HP` (js/70).

Kept true: with `?paths=0` the game is identical to before (same trace hash). The path is saved with the run and comes back
after closing the tab. js/79_coach.js (`?coach=0`) adds one line to the end screen: which enemy did most of the damage to
the castle and what answers it.
