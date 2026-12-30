#!/usr/bin/env python3
"""Builds preview/: the working copy as an unlisted page beside the live game, so an update can be tried on a real
phone before it goes live. usage: python3 tools/make_preview.py <gitRefOfLiveGame> <outDir>   (run in the branch's copy)
Only files that differ from the live game are copied; everything else is shared with it. A preview keeps its own saves
(keys start with pv_) and never sends a score to the board."""
import os, re, shutil, subprocess, sys
ref, out = sys.argv[1], sys.argv[2]
git = lambda *a: subprocess.run(['git', *a], capture_output=True, text=True, check=True).stdout.split('\n')
changed = {f for f in git('diff', '--name-only', ref, '--', 'js', 'css', 'assets') + git('ls-files', '-o', '--exclude-standard', 'js', 'css', 'assets') if f and os.path.exists(f)}
if os.path.isdir(out): shutil.rmtree(out)
os.makedirs(out)
for f in changed:
    os.makedirs(os.path.dirname(f'{out}/{f}'), exist_ok=True); shutil.copy(f, f'{out}/{f}')
    if f.endswith('.css'):
        c = open(f'{out}/{f}', encoding='utf-8').read().replace("'../assets/", "'../../assets/"); open(f'{out}/{f}', 'w', encoding='utf-8').write(c)
h = open('index.html', encoding='utf-8').read()
h = re.sub(r'(src|href)="((?:js|css|assets)/[^"?]+)', lambda m: f'{m[1]}="preview/{m[2]}' if m[2] in changed else m[0], h)
boot = '''<base href="../"><meta name="robots" content="noindex">
  <script>(function(){var P=Storage.prototype,g=P.getItem,s=P.setItem,r=P.removeItem;P.getItem=function(k){return g.call(this,'pv_'+k)};P.setItem=function(k,v){return s.call(this,'pv_'+k,v)};P.removeItem=function(k){return r.call(this,'pv_'+k)};window.KS_PREVIEW=true;})();</script>'''
h = h.replace('<head>', '<head>\n  ' + boot, 1)
open(f'{out}/index.html', 'w', encoding='utf-8').write(h)
print(len(changed), 'files:', ' '.join(sorted(changed)))
