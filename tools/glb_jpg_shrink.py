#!/usr/bin/env python3
"""Lossless shrink of JPEG images: standalone .jpg files and JPEGs inside GLBs.

Uses mozjpeg's lossless optimization (same DCT coefficients, better Huffman
coding / progressive scan). Keeps every JPEG marker (ICC, EXIF). For each
image it checks that the decoded pixels are identical and the markers before
the first frame are the same, else the image is left as it was. In a GLB only
the image bytes change; every other byte range of the binary chunk is moved
by a multiple of 16 bytes (alignment kept) and checked to be byte-identical.

  pip install mozjpeg-lossless-optimization pillow numpy
  python3 -I tools/glb_jpg_shrink.py assets/models/*.glb assets/*.jpg assets/art/*.jpg
"""
import io, json, struct, sys
import numpy as np
from PIL import Image
import mozjpeg_lossless_optimization as mz


def markers(b):
    """APPn/COM segments before SOF/SOS, as a list of bytes."""
    out, i = [], 2
    while i + 4 <= len(b) and b[i] == 0xFF:
        m = b[i + 1]
        if m in (0xDA,) or 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
            break
        n = struct.unpack('>H', b[i + 2:i + 4])[0]
        if 0xE0 <= m <= 0xEF or m == 0xFE:
            out.append(bytes(b[i:i + 2 + n]))
        i += 2 + n
    return out


def shrink(b):
    try:
        o = mz.optimize(b)
    except Exception:
        return b
    if len(o) >= len(b) or markers(o) != markers(b):
        return b
    a1 = Image.open(io.BytesIO(b)); a2 = Image.open(io.BytesIO(o))
    if a1.mode != a2.mode or a1.size != a2.size:
        return b
    if not np.array_equal(np.asarray(a1), np.asarray(a2)):
        return b
    return o


def do_glb(path):
    b = open(path, 'rb').read()
    magic, ver, total = struct.unpack('<III', b[:12])
    jl, jt = struct.unpack('<II', b[12:20]); assert jt == 0x4E4F534A
    j = json.loads(b[20:20 + jl])
    p = 20 + jl
    bl, bt = struct.unpack('<II', b[p:p + 8]); assert bt == 0x004E4942
    binc = bytearray(b[p + 8:p + 8 + bl]); tail = b[p + 8 + bl:]
    # every range of buffer 0: (dict, offset key, length key)
    refs = []
    for bv in j.get('bufferViews', []):
        if bv.get('buffer', 0) == 0 and not (bv.get('extensions', {}).get('EXT_meshopt_compression') and j['buffers'][bv['buffer']].get('extensions', {}).get('EXT_meshopt_compression', {}).get('fallback')):
            refs.append(bv)
        ext = bv.get('extensions', {}).get('EXT_meshopt_compression')
        if ext and ext.get('buffer', 0) == 0:
            refs.append(ext)
    jpgs = [j['bufferViews'][im['bufferView']] for im in j.get('images', [])
            if im.get('mimeType') == 'image/jpeg' and 'bufferView' in im]
    if not jpgs:
        return 0
    orig = {id(r): bytes(binc[r.get('byteOffset', 0):r.get('byteOffset', 0) + r['byteLength']]) for r in refs}
    saved = 0
    for bv in sorted(jpgs, key=lambda v: -v.get('byteOffset', 0)):
        off, ln = bv.get('byteOffset', 0), bv['byteLength']
        new = shrink(bytes(binc[off:off + ln]))
        shift = (ln - len(new)) // 16 * 16
        if shift <= 0:
            continue
        end = off + ln
        for r in refs:
            ro = r.get('byteOffset', 0)
            if r is not bv and ro < end and ro + r['byteLength'] > off:
                raise SystemExit(f'{path}: range overlaps an image, skipped')
        pad = (ln - shift) - len(new)
        binc[off:end] = new + b'\0' * pad
        bv['byteLength'] = len(new)
        for r in refs:
            if r is not bv and r.get('byteOffset', 0) >= end:
                r['byteOffset'] = r['byteOffset'] - shift
        saved += shift
    if not saved:
        return 0
    for r in refs:
        if any(r is v for v in jpgs):
            continue
        o = r.get('byteOffset', 0)
        assert bytes(binc[o:o + r['byteLength']]) == orig[id(r)], path
    j['buffers'][0]['byteLength'] = len(binc)
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    binc += b'\0' * (-len(binc) % 4)
    body = struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(binc), 0x004E4942) + bytes(binc) + tail
    out = struct.pack('<III', magic, ver, 12 + len(body)) + body
    open(path, 'wb').write(out)
    return len(b) - len(out)


def main():
    tot = 0
    for f in sys.argv[1:]:
        if f.endswith('.glb'):
            d = do_glb(f)
        else:
            b = open(f, 'rb').read(); n = shrink(b); d = len(b) - len(n)
            if d > 0:
                open(f, 'wb').write(n)
        if d > 0:
            print(f'{f}: -{d} bytes'); tot += d
    print(f'total -{tot} bytes')


if __name__ == '__main__':
    main()
