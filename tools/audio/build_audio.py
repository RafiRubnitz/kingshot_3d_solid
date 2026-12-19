# Build the game's sounds (all CC0) into small mono MP3s under assets/audio/.
# usage: python3 tools/audio/build_audio.py <kenneyRoot> <superpowersRoot> assets/audio
#   kenneyRoot      folder holding the Boyquotes ports of Kenney packs (impact, rpg, sci-fi, music jingles)
#   superpowersRoot clone of github.com/sparklinlabs/superpowers-asset-packs (medieval-fantasy music + sounds)
# Each entry: out name -> (source glob, trim seconds or None, gain dB). Picks were made by ear-free analysis
# (length, loudness, pitch direction) - see tools/audio/analyze_jingles.py and docs/AUDIO.md.
import glob, os, subprocess, sys
K, SP, OUT = sys.argv[1:4]
os.makedirs(OUT, exist_ok=True)
def k(name): return glob.glob(f'{K}/**/{name}', recursive=True)[0]
def sp(name): return f'{SP}/medieval-fantasy/{name}'
SFX = {
  'bow':     (sp('sounds/woosh-1.wav'),                 None, -2),
  'cannon':  (k('low_frequency_explosion_000.ogg'),    0.7,  -3),
  'boom':    (k('explosion_crunch_000.ogg'),           1.0,  -2),
  'frost':   (k('impact_glass_light_002.ogg'),         None, -4),
  'arcane':  (k('force_field_001.ogg'),                0.5,  -6),
  'coin':    (k('handle_coins.ogg'),                   0.6,  -5),
  'tick':    (k('metal_click.ogg'),                    None, -8),
  'build':   (k('impact_plank_medium_001.ogg'),        None, -1),
  'upgrade': (k('impact_metal_heavy_001.ogg'),         None, -4),
  'hit1':    (k('impact_punch_medium_000.ogg'),        None, -9),
  'hit2':    (k('impact_punch_medium_002.ogg'),        None, -9),
  'castle':  (k('impact_wood_heavy_002.ogg'),          None, 0),
  'wave':    (k('jingles_steel_2.ogg'),                None, -3),
  'victory': (sp('sounds/victory-1.wav'),              None, -2),
  'defeat':  (k('jingles_steel_14.ogg'),               None, -2),
}
for name, (src, trim, gain) in SFX.items():
    af = f'loudnorm=I=-16:TP=-1.5,volume={gain}dB' + (f',afade=t=out:st={trim-0.12}:d=0.12' if trim else '')
    cmd = ['ffmpeg', '-v', 'error', '-y', '-i', src] + (['-t', str(trim)] if trim else []) + \
          ['-af', af, '-ac', '1', '-ar', '22050', '-b:a', '48k', f'{OUT}/{name}.mp3']
    subprocess.run(cmd, check=True)
# Battle music: the loudest, busiest of the six Superpowers medieval themes, looped by the game.
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', sp('music/theme-6.ogg'), '-af', 'loudnorm=I=-20:TP=-2',
                '-ac', '2', '-ar', '44100', '-b:a', '80k', f'{OUT}/music_battle.mp3'], check=True)
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(f'{OUT}/{f}') // 1024, 'KB')
