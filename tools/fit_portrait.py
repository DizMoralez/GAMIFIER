#!/usr/bin/env python3
"""Turns YANCHI's portrait (a 1024x1024 picture: 256 art pixels blown up 4 times) into img/portrait.png, one real
pixel per art pixel. Usage (from anywhere): python3 tools/fit_portrait.py PICTURE.png. Needs Pillow and numpy."""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
N, CELL = 256, 4
a = np.asarray(Image.open(sys.argv[1]).convert('RGBA'))
assert a.shape[:2] == (N * CELL, N * CELL), 'the portrait must be 1024x1024'
# the middle of each cell, because the cells' edges are slightly blurred
cells = a.reshape(N, CELL, N, CELL, 4)[:, 1:3, :, 1:3].transpose(0, 2, 1, 3, 4).reshape(N, N, 4, 4)
art = np.median(cells, axis=2).astype('uint8')
shown = art[..., 3] > 127
art[~shown] = 0
flat = Image.fromarray(art[..., :3]).quantize(127, dither=0)
index = np.asarray(flat) + 1
index[~shown] = 0
out = Image.fromarray(index.astype('uint8'), 'P')
out.putpalette([0, 0, 0] + flat.getpalette()[:127 * 3])
out.save(ROOT / 'img' / 'portrait.png', optimize=True, transparency=0)
print('img/portrait.png', out.size)
