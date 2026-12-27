#!/usr/bin/env python3
# Lossless re-encode of the PNG textures inside GLB files (oxipng, all chunks kept).
# Decoded pixels stay identical (checked here per image); only the PNG bytes shrink.
# usage: python3 -I tools/glb_png_shrink.py file.glb [...]   (needs: pip install pyoxipng pillow)
# Works on meshopt-packed GLBs: every byte range after a shrunk image moves back by a multiple of 16.
import sys, json, struct, io, oxipng
from PIL import Image
def rgba(b): return Image.open(io.BytesIO(b)).convert('RGBA').tobytes()
for f in sys.argv[1:]:
    d = open(f, 'rb').read()
    jl = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + jl])
    o = 20 + jl; bl = struct.unpack('<I', d[o:o + 4])[0]; assert d[o + 4:o + 8] == b'BIN\x00'
    bin_ = d[o + 8:o + 8 + bl]; views = j['bufferViews']
    imgs = sorted({i['bufferView'] for i in j.get('images', []) if i.get('mimeType') == 'image/png' and 'bufferView' in i})
    edits = []  # (old start, old end, new bytes padded)
    for vi in imgs:
        v = views[vi]; assert v.get('buffer', 0) == 0
        s = v.get('byteOffset', 0); old = bin_[s:s + v['byteLength']]
        new = oxipng.optimize_from_memory(old, level=6, strip=oxipng.StripChunks.none())
        if len(new) >= len(old) or rgba(new) != rgba(old): continue
        starts = [w.get('byteOffset', 0) for w in views if w.get('buffer', 0) == 0] + [m['byteOffset'] for w in views for m in [w.get('extensions', {}).get('EXT_meshopt_compression')] if m and m.get('buffer', 0) == 0]
        end = min([x for x in starts if x > s] + [len(bin_)]); span = end - s
        cut = (span - len(new)) // 16 * 16
        if cut <= 0: continue
        edits.append((s, end, new + b'\0' * (span - cut - len(new)), vi, len(new)))
    if not edits: print(f, 'no change'); continue
    edits.sort()
    def remap(x):
        sh = 0
        for s, e, nb, _, _ in edits:
            if x >= e: sh += (e - s) - len(nb)
            elif x > s: raise ValueError('offset inside image')
        return x - sh
    for k, v in enumerate(views):
        if any(k == ed[3] for ed in edits): continue
        if v.get('buffer', 0) == 0: v['byteOffset'] = remap(v.get('byteOffset', 0))
        m = v.get('extensions', {}).get('EXT_meshopt_compression')
        if m and m.get('buffer', 0) == 0: m['byteOffset'] = remap(m.get('byteOffset', 0))
    out = bytearray(); pos = 0
    for s, e, nb, vi, n in edits:
        out += bin_[pos:s]; views[vi]['byteOffset'] = len(out); views[vi]['byteLength'] = n; out += nb; pos = e
    out += bin_[pos:]; out += b'\0' * ((-len(out)) % 4)
    j['buffers'][0]['byteLength'] = len(out)
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    glb = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack('<I', len(js)) + b'JSON' + js + struct.pack('<I', len(out)) + b'BIN\x00' + bytes(out)
    # check: every non-image view's bytes unchanged, every image decodes to the same pixels
    j2 = json.loads(glb[20:20 + len(js)]); b2 = bytes(out)
    for k, (v0, v1) in enumerate(zip(json.loads(d[20:20 + jl])['bufferViews'], j2['bufferViews'])):
        a = bin_[v0.get('byteOffset', 0):v0.get('byteOffset', 0) + v0['byteLength']] if v0.get('buffer', 0) == 0 else None
        c = b2[v1.get('byteOffset', 0):v1.get('byteOffset', 0) + v1['byteLength']] if v1.get('buffer', 0) == 0 else None
        if any(k == ed[3] for ed in edits): assert rgba(a) == rgba(c)
        else: assert a == c, (f, k)
        m0 = v0.get('extensions', {}).get('EXT_meshopt_compression'); m1 = v1.get('extensions', {}).get('EXT_meshopt_compression')
        if m0: assert bin_[m0['byteOffset']:m0['byteOffset'] + m0['byteLength']] == b2[m1['byteOffset']:m1['byteOffset'] + m1['byteLength']], (f, k)
    open(f, 'wb').write(glb); print(f, len(d), '->', len(glb))
