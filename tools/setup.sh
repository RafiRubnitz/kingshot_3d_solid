#!/bin/sh
# One-time setup for the asset tools (Linux, no GPU needed).
set -e
cd "$(dirname "$0")"
npm install
cp node_modules/three/build/three.min.js node_modules/three/examples/js/loaders/GLTFLoader.js node_modules/three/examples/js/exporters/GLTFExporter.js studio/
python3 -m pip install bpy   # Blender as a Python module
