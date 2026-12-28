#!/usr/bin/env bash
# Scans -> web/img/*.webp, web/shapes.js, web/rocks.js. Needs gcc, node, and python3 with numpy, opencv-python-headless and pillow.
set -euo pipefail
cd "$(dirname "$0")"
gcc -O3 -ffast-math -shared -fPIC rast.c -o rast.so -lm
python3 cards.py       # leaf cards, drawn from the scanned trees and plants
python3 export_raw.py  # meshes to simplify
node simp.mjs          # about 1,000 triangles each
python3 pack.py        # textures, sky, shapes, rock height maps
