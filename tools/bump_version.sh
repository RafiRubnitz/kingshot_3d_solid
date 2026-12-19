#!/bin/sh
# Adds/updates ?v=<timestamp> on every local script and stylesheet in index.html, so phones
# load the new files instead of old cached ones. Run before every push (see CONTRACT.md).
cd "$(dirname "$0")/.."
V=$(date -u +%Y%m%d%H%M)
sed -i -E "s#(src=\"js/[^\"?]+\.js)(\?v=[0-9]+)?\"#\1?v=$V\"#g; s#(href=\"css/[^\"?]+\.css)(\?v=[0-9]+)?\"#\1?v=$V\"#g" index.html
echo "index.html assets now ?v=$V"
