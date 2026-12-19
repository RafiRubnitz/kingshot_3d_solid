# Rank Kenney Music Jingles by length and pitch direction (no ears here): helps pick wave-start / defeat stingers.
import subprocess, glob, sys, numpy as np
root = sys.argv[1]
for f in sorted(glob.glob(root + '/**/jingles_*.ogg', recursive=True)):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', '22050', '-f', 'f32le', '-'], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 22050
    n = 2048; fr = np.lib.stride_tricks.sliding_window_view(x, n)[::1024]
    sp = np.abs(np.fft.rfft(fr * np.hanning(n), axis=1)); fq = np.fft.rfftfreq(n, 1/sr)
    e = sp.sum(1); keep = e > e.max() * 0.15
    pk = fq[sp[:, 3:400].argmax(1) + 3][keep]
    if len(pk) < 4: continue
    slope = np.polyfit(np.arange(len(pk)), np.log2(pk), 1)[0] * len(pk)
    print(f'{len(x)/sr:5.2f}s pitch-trend {slope:+.2f} oct  {f.split("/")[-1]}')
