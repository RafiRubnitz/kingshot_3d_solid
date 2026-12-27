#!/bin/sh
# Rebuild the minified vendor scripts in js/vendor/ from the readable copies in tools/vendor_src/.
# Same code, no behaviour change: terser mangle + whitespace only (no compress, so no math or constant rewriting: a compressed postfx.js shifted bloom pixels), class/function names kept, license comments kept.
# Edit tools/vendor_src/*.js, then run: sh tools/minify_vendor.sh   (needs npm; installs terser into /tmp)
set -e
cd "$(dirname "$0")/.."
[ -x /tmp/terser/node_modules/.bin/terser ] || (mkdir -p /tmp/terser && cd /tmp/terser && npm init -y >/dev/null && npm i terser@5 --silent)
for f in GLTFLoader SkeletonUtils postfx; do
  /tmp/terser/node_modules/.bin/terser tools/vendor_src/$f.js -m --keep-classnames --keep-fnames --comments '/MIT|license|Copyright/i' -o js/vendor/$f.js
done
