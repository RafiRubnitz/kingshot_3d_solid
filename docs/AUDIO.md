# Audio

All sound is CC0 (free, commercial use allowed). Files live in `assets/audio/` as small mono MP3s (music is stereo); total about 740 KB, the music loop is 625 KB of it.

## Sources
- **Kenney** audio packs (kenney.nl, CC0), taken from the CC0 Godot ports by Boyquotes on GitHub:
  `kenney-impact-sounds-for-godot`, `kenney-rpg-audio-for-godot`, `kenney-sci-fi-sounds-for-godot`, `kenney-music-jingles-for-godot`.
- **Superpowers asset packs**, Medieval Fantasy by Pixel-boy (github.com/sparklinlabs/superpowers-asset-packs, CC0): battle music `music/theme-6.ogg`, `sounds/woosh-1.wav`, `sounds/victory-1.wav`.

## Build
`python3 tools/audio/build_audio.py <folder with the Boyquotes clones> <superpowers-asset-packs clone> assets/audio`
The SFX table at the top of the script says which source file becomes which game sound, with trim and gain. All are loudness-normalised (ffmpeg loudnorm).
There is no listening in the cloud container, so picks were made from length, loudness and pitch direction (`tools/audio/analyze_jingles.py`). Swap a line in the table if one sounds wrong in the game.

## Game side (`js/04_audio.js`)
- Files are fetched at load but nothing plays until the first tap or key (`unlock()`), as iOS requires. The music starts right after that tap.
- `play(name)` has per-sound volume, a minimum gap and a cap on overlapping copies (`AUDIO_MIX`), so 40 kills don't clip.
- 🔊 button cycles: everything → effects only (🔉) → silent (🔇). Saved in localStorage `ks_audio`.
- Music ducks under the victory/defeat jingle and comes back on restart. Audio pauses when the tab is hidden.
- If a file is missing the old synth tone plays instead.
- `tools/audio_check.mjs` checks all of the above headless.
