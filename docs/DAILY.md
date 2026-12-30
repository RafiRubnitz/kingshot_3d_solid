# DAILY.md: the day, the score, the board, challenges

Added 2026-12-29. Every part has a switch back.

| Part | File | Off |
|---|---|---|
| Which battle a date gets (map + plan + spawn seed), rest days | js/70_day_plan.js | `?days=0` (old 10-day rotation) |
| Score, official run and practice, resume, streak, rank, HUD pill | js/71_score.js | `?score=0` (old stars) |
| Today's board | js/72_board.js, docs/sql/day_scores.sql | `?board=0` |
| End screen, share text and picture, greeting | js/73_end_screen.js | with score |
| Challenge link, ghost data format | js/74_challenge.js | `?challenge=0` |
| Recording and playing the ghost king | js/75_ghost_king.js | `?ghost=0` |
| x2 speed, vibration, arrow to the front, phone HUD | js/76_feel.js | `?speed=0 ?buzz=0 ?front=0 ?slimhud=0` |

## Testing
- `?day=<n>` plays day n unranked (n = days since 1970-01-01). `?map=<id>&plan=<id>` = any pair, free game, no score kept.
- `?map=<id>` alone is exactly the game the balance tools always played.

## The board (Supabase project `kingshot`)
- Schema: docs/sql/day_scores.sql. **Status 2026-12-30: applied to the game's Supabase project** (migration `day_scores`, Rafi's ok). Checked as an anonymous player in a rolled-back transaction: submit, second submit ignored, name, run by code; bad gold, old day, direct select/delete and ks_score refused. If the board is unreachable the game hides it and everything else works.
- The table is closed (row level security, no policy). The game may only call `day_submit`, `day_board`, `day_name`, `day_run`.
- The server recomputes the score with the same formula as js/71 (`ks_score`), takes one result per device per day, checks that the numbers fit together, and only accepts yesterday to tomorrow. It cannot prove a run was really played: replaying a full input log would need a fixed time step in the engine first.
- Stored: a random id made on the device, the result, the ghost path, and a nickname only if typed. To take a row off the board: `update public.day_scores set hidden = true where code = '...'`.
- Under 20 players the screen says "place 3 of 14"; from 20 up, "better than X%". Alone, it says you are first.

## Adding a wave plan
Write it in js/70 (same total enemy HP per wave as `classic`), add its id at the END of `DayPlan.ORDER`, run `node tools/nodesim/calibrate_days.mjs . out.json 3` and copy the numbers into `DAY_HP`. Adding a plan changes the calendar from the next ten-day block on, so do it only between releases.
