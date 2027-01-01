# Kingdoms: a battle from one sentence (2027-01-01)

A player writes one sentence, in Hebrew or English, and plays it: "דרקונים שגונבים מגדלים בארץ הקרח".
No AI service runs while people play: the reader is a word list with endings and typo help, and everything is free.

## How it works
| Step | File | What |
|---|---|---|
| Read | `js/80_kingdom_words.js` | 105 creatures, 16 lands, 24 powers, 6 skies, 5 roads, gates, colours, 3 levels. Output: a short **recipe** string made only of our own ids |
| Bodies | `js/81_kingdom_clay.js` | every creature is built from simple shapes in code, no downloads. Also paints them on a 2D canvas (portraits, writing screen) |
| Battle | `js/82_kingdom_make.js` | roads and gates, tower pads, 6 waves, and the hardness: plays the battle as plain numbers and searches for the HP |
| Land | `js/83_kingdom_land.js` | ground, sky, light, weather, seas, floating islands, props, extra roads |
| Field | `js/84_kingdom_foes.js` | enemy types and drawing (one instanced mesh per body part) |
| Powers | `js/85_kingdom_powers.js` | flying, stealing a tower, splitting, digging, vanishing, eating friends... |
| Screens | `js/86_kingdom_forge.js` | writing screen, card before the battle, score, sending to a friend, "my kingdoms" |

Same recipe = same battle for everyone. Link: `?k=<recipe>&h=<hardness>&w=<sentence>&s=<score>.<name>`.
The daily battle never runs this code: every hook returns at once unless `Kingdom.on`. Proof: same seeded games before and after.

## Choices made (change any of them)
1. Six waves, about 5 to 9 minutes. The daily has nine.
2. Hardness: a strong bot should win with roughly half to three quarters of the castle. "קשה" and "סיוט" in the sentence make it harder, "קל" easier.
3. Score up to 10,000: 500 a wave, 200 for a wave with no hit, 2,000 for the win, up to 3,000 for the castle, up to 800 for gold.
4. The crowned boss is the single creature in the sentence, or the one after "בראשות" / "led by", otherwise the biggest.
5. What the player left out is filled in by the same sentence every time, and shown with a dashed border.
6. Thieves carry a tower back to their gate. Killed on the way: the tower returns whole. Escaped: it loses one level.
7. Mortars and catapults can't hit fliers. Fliers circle the hill once before diving.
8. A dragon takes the colour of its land. In ice it also freezes towers.
9. The sentence stays in the link the player sends. It is never stored anywhere.

## What the reader does not understand
Names of people and brands, animals outside the list (giraffe, squirrel...), stories ("first they sleep, then..."), numbers of
waves, rules ("no towers"). The screen lists every word it did not know.

## Filter
A short list of rude words (Hebrew, English) hides the sentence and keeps only the generated name. It misses new spellings,
letters split by dots, other languages and insults made of clean words. That is why free text only travels in a link a player
sends by hand, and a shared map may show generated names only.

## Tools
- `node tools/nodesim/kingdom_shot.mjs . "<sentence>" out.png [wave sec zoom w h king|boss|foe]` picture with no GPU (`TOP=120` = from above)
- `node tools/nodesim/kingdom_fit.mjs . 1 "<sentence>" ...` the strong bot against the estimate
- `node tools/nodesim/kingdom_pads.mjs . 48` every tower covers at least 25 m of road
