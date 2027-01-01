#!/usr/bin/env python3
"""Turns a generated sprite (square, big pixels on a plain background) into img/portrait.png, the everyday
character. Same steps as cutOut() in js/app.js, which does this on the phone for your own sprites.
Usage (from anywhere): python3 tools/fit_portrait.py PICTURE.png. Needs Pillow and numpy."""
import sys
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
N4 = ((1,0),(-1,0),(0,1),(0,-1))
def cut(path, n=128, tol=42):
    a = np.asarray(Image.open(path).resize((1024, 1024), Image.NEAREST).convert('RGB')).astype(float)
    c = 1024 // n
    a = np.median(a.reshape(n, c, n, c, 3)[:, c//4:-(c//4), :, c//4:-(c//4)].transpose(0, 2, 1, 3, 4).reshape(n, n, -1, 3), axis=2)
    bg = np.median(np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]]), axis=0)
    near = np.sqrt(((a - bg) ** 2).sum(axis=2)) < tol
    gone = np.zeros((n, n), bool)
    q = deque([(y, x) for y in range(n) for x in (0, n-1)] + [(y, x) for x in range(n) for y in (0, n-1)])
    while q:
        y, x = q.popleft()
        if 0 <= y < n and 0 <= x < n and not gone[y, x] and near[y, x]:
            gone[y, x] = True
            q.extend((y+dy, x+dx) for dy, dx in N4)
    lum = a.mean(axis=2)
    halo = (a.max(axis=2) - a.min(axis=2) < 30) & (lum > 38) & (lum < 165)
    for _ in range(4):   # the soft grey glow around the outline
        edge = [(y, x) for y in range(n) for x in range(n) if not gone[y, x] and halo[y, x]
                and any(0 <= y+dy < n and 0 <= x+dx < n and gone[y+dy, x+dx] for dy, dx in N4)]
        for y, x in edge: gone[y, x] = True
    seen = gone.copy()
    for y in range(n):
        for x in range(n):
            if seen[y, x]: continue
            part, q = [], [(y, x)]
            seen[y, x] = True
            while q:
                cy, cx = q.pop(); part.append((cy, cx))
                for dy, dx in N4:
                    ny, nx = cy+dy, cx+dx
                    if 0 <= ny < n and 0 <= nx < n and not seen[ny, nx]:
                        seen[ny, nx] = True; q.append((ny, nx))
            if len(part) < 6:
                for p in part: gone[p] = True
    out = np.dstack([a, np.where(gone, 0, 255)]).astype('uint8')
    out[gone] = 0
    return Image.fromarray(out, 'RGBA')

cut(sys.argv[1]).save(ROOT / 'img' / 'portrait.png', optimize=True)
