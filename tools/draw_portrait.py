#!/usr/bin/env python3
"""Draws YANCHI's anime pixel portrait (96x96) and writes it to js/sprite.js.
Run from anywhere: python3 tools/draw_portrait.py [preview.png]
Then run tools/make_icons.py to redraw the app icons from it."""
# Detailed anime pixel bust, 96x96.
import math, struct, zlib
W = H = 96
C = 48
COL = [[None] * W for _ in range(H)]
LAYER = [[None] * W for _ in range(H)]
def inb(x, y): return 0 <= x < W and 0 <= y < H
def px(x, y, c, layer=None):
    if inb(x, y):
        COL[y][x] = c
        if layer: LAYER[y][x] = layer
def get(x, y): return COL[y][x] if inb(x, y) else None
def lay(x, y): return LAYER[y][x] if inb(x, y) else None

HAIR = dict(line='#1c1013', deep='#2a1719', base='#3b2220', mid='#4f2f2a', hi='#86545a', shine='#b07c80')
SKIN = dict(hi='#fbe6d6', base='#f2cfb8', mid='#e6b59c', shade='#cf957e', deep='#a8705f', line='#6e3f38', blush='#efa79d')

def bezn(ps, t):
    ps = list(ps)
    while len(ps) > 1:
        ps = [((1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]) for a, b in zip(ps, ps[1:])]
    return ps[0]
def bez(p0, p1, p2, t): return bezn((p0, p1, p2), t)

def clump(p0, p1, p2, w0, w1=0.5, steps=160):
    return clumpn((p0, p1, p2), w0, w1, steps)
def clumpn(ctrl, w0, w1=0.5, steps=200):
    # tapered strand: pixel -> signed side of the centreline and relative distance
    cells = {}
    pts = [bezn(ctrl, i / steps) for i in range(steps + 1)]
    for i, (cx, cy) in enumerate(pts):
        t = i / steps
        r = w0 * (1 - t) ** 0.9 + w1 * t
        nx, ny = pts[min(i + 1, steps)][0] - pts[max(i - 1, 0)][0], pts[min(i + 1, steps)][1] - pts[max(i - 1, 0)][1]
        for y in range(int(cy - r - 1), int(cy + r + 2)):
            for x in range(int(cx - r - 1), int(cx + r + 2)):
                dx, dy = x + .5 - cx, y + .5 - cy
                d = math.hypot(dx, dy)
                if d <= r:
                    side = 1 if (nx * dy - ny * dx) > 0 else -1
                    rel = d / max(r, .01)
                    if (x, y) not in cells or rel < cells[(x, y)][1]: cells[(x, y)] = (side, rel, t)
    return cells

def paint_hair(cells, lightside=-1):
    for (x, y), (side, rel, t) in cells.items():
        if not inb(x, y): continue
        border = any((x + a, y + b) not in cells for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if border: c = HAIR['line']
        elif side != lightside and rel > .45: c = HAIR['deep']
        elif side != lightside: c = HAIR['base']
        elif rel > .55: c = HAIR['base']
        else: c = HAIR['mid']
        if t > .8 and not border: c = HAIR['deep'] if side != lightside else HAIR['base']
        px(x, y, c, 'hair')

# ---------- back hair ----------
# wide, low mass behind the head
for y in range(H):
    for x in range(W):
        if ((x + .5 - C) / 24) ** 2 + ((y + .5 - 36) / 22) ** 2 <= 1 and y < 60: px(x, y, HAIR['deep'], 'hair')
def mirror(ctrl): return tuple((2 * C - x, y) for x, y in ctrl)
def jitter(ctrl, j): return tuple((x + j[0] * k / 3, y + j[1] * k / 3) for k, (x, y) in enumerate(ctrl))
# wavy side locks fanning outward, each ending in a hooked curl
SIDE_L = [
    (((38, 24), (28, 26), (25, 36), (23, 44)), 6),
    (((36, 28), (27, 38), (29, 50), (25, 56)), 6),
    (((37, 32), (29, 48), (33, 58), (29, 64)), 5),
    (((39, 36), (32, 52), (35, 60), (32, 66)), 4),
]
HOOK_L = [
    (((23, 44), (20, 47), (18, 44), (20, 42)), 1.5),
    (((25, 56), (22, 60), (20, 57), (22, 54)), 1.6),
    (((29, 64), (28, 68), (25, 67), (26, 64)), 1.5),
    (((32, 66), (33, 69), (30, 70), (30, 67)), 1.3),
]
JIT = [(0, -1), (1, 1), (-1, 1), (0, 1)]
# dark under-layer so the locks read as one full mass
for i, (ctrl, w) in enumerate(SIDE_L):
    for c in (ctrl, jitter(mirror(ctrl), JIT[i])):
        for (x, y) in clumpn(c, w + 2, 2):
            if inb(x, y): px(x, y, HAIR['deep'], 'hair')
for i, (ctrl, w) in enumerate(SIDE_L):
    paint_hair(clumpn(ctrl, w + 1, 1), -1)
    paint_hair(clumpn(jitter(mirror(ctrl), JIT[i]), w + 1, 1), 1)
for i, (ctrl, w) in enumerate(HOOK_L):
    paint_hair(clumpn(ctrl, w, .5), -1)
    paint_hair(clumpn(jitter(mirror(ctrl), JIT[(i + 1) % 4]), w, .5), 1)

# ---------- neck, shoulders, clothes ----------
for y in range(64, H):
    h = 9 if y < 76 else 9 + (y - 76) * 2.6
    for x in range(W):
        if abs(x + .5 - C) <= min(h, 46): px(x, y, SKIN['base'], 'skin')
for y in range(64, 78):                                     # jaw shadow on the neck
    for x in range(C - 9, C + 10):
        if y < 74 - abs(x - C) * .3: px(x, y, SKIN['shade'], 'skin')
for x in range(C - 9, C + 10): px(x, 64, SKIN['deep'], 'skin')
for y in range(64, 78):
    for x in (C + 6, C + 7, C + 8): px(x, y, SKIN['shade'] if x > C + 6 else SKIN['mid'], 'skin')
# white tee neckline and leopard cardigan collar
for y in range(80, H):
    for x in range(W):
        d = abs(x + .5 - C)
        if lay(x, y) == 'skin' and d > 11 - (y - 80) * 0.2: px(x, y, '#f4f1ea', 'tee')
for y in range(78, H):
    for x in range(W):
        d = abs(x + .5 - C)
        if 20 + (y - 78) * .6 < d <= 46 and lay(x, y) in ('skin', 'tee'): px(x, y, '#d8963f', 'leo')
for y in range(78, H):
    for x in range(W):
        if lay(x, y) == 'leo' and ((x * 7 + y * 3) % 11 == 0 or (x * 5 + y * 9) % 13 == 0): px(x, y, '#3a2010', 'leo')
        elif lay(x, y) == 'leo' and (x * 3 + y * 5) % 17 == 0: px(x, y, '#f0c27a', 'leo')
# clavicles
for x in range(C - 19, C - 10): px(x, 83 + (C - 10 - x) // 5, SKIN['mid'])
for x in range(C + 11, C + 20): px(x, 83 + (x - C - 11) // 5, SKIN['mid'])

# ---------- face: sharp jaw, strong chin ----------
def face_half(y):
    if y < 50: return 17
    if y < 60: return 17 - (y - 50) * 0.3
    if y < 67: return 14 - (y - 60) * 0.8
    return 8.4 - (y - 67) * 0.9
FACE_TOP, FACE_BOT = 24, 71
for y in range(FACE_TOP, FACE_BOT):
    h = face_half(y)
    for x in range(W):
        if abs(x + .5 - C) <= h: px(x, y, SKIN['base'], 'face')
# soft shading: right side and under the cheekbone
for y in range(FACE_TOP, FACE_BOT):
    h = face_half(y)
    for x in range(W):
        if lay(x, y) != 'face': continue
        dx = x + .5 - C
        if dx > h - 3.2: px(x, y, SKIN['mid'])
        if dx > h - 1.6: px(x, y, SKIN['shade'])
        if dx < -h + 1.6 and y > 50: px(x, y, SKIN['mid'])
        if y > 56 and dx > 3 and dx > h - 6 and (x + y) % 2 == 0: px(x, y, SKIN['mid'])
# jaw line
for y in range(50, FACE_BOT):
    h = face_half(y)
    for x in (int(C - h), int(C + h - .01)):
        if lay(x, y) == 'face': px(x, y, SKIN['line'])
for x in range(C - 6, C + 6): px(x, FACE_BOT - 1, SKIN['line'])
# ears peeking out
for y in range(50, 60):
    px(int(C - 18), y, SKIN['mid'], 'face'); px(int(C + 17.5), y, SKIN['shade'], 'face')

# ---------- crown, fringe and curly top strands ----------
CROWN = (48, 18)
for y in range(H):
    for x in range(W):
        if math.hypot(x + .5 - 48, (y + .5 - 21) * 1.25) <= 14: px(x, y, HAIR['base'], 'hair')
# strands radiating from the crown over the top
RAYS = [
    (((48, 18), (38, 9), (28, 14), (23, 26)), 7, -1),
    (((48, 18), (40, 13), (30, 22), (26, 34)), 7, -1),
    (((48, 18), (58, 9), (68, 14), (73, 26)), 7, 1),
    (((48, 18), (56, 13), (66, 22), (70, 34)), 7, 1),
    (((48, 18), (44, 10), (37, 10), (32, 14)), 5, -1),
    (((48, 18), (52, 10), (59, 10), (64, 14)), 5, 1),
]
for ctrl, w, ls in RAYS: paint_hair(clumpn(ctrl, w, 1.2), ls)
# fringe falling from the crown, with one big swoop across
FRINGE = [
    (((45, 18), (34, 22), (30, 32), (27, 42)), 7, -1),
    (((54, 18), (66, 22), (70, 34), (68, 44)), 7, 1),
    (((52, 18), (60, 24), (64, 32), (62, 42)), 7, 1),
    (((50, 18), (54, 28), (52, 36), (56, 42)), 5, 1),
    (((49, 17), (46, 27), (34, 30), (39, 45)), 8, -1),     # the big swoop
]
for ctrl, w, ls in FRINGE: paint_hair(clumpn(ctrl, w, .4), ls)
for ctrl, w in [(((39, 44), (42, 48), (45, 45), (43, 41)), 1.9),    # swoop tip curls in
]:
    paint_hair(clumpn(ctrl, w, .4), -1)
# curly strands sticking up
for ctrl in [((46, 10), (45, 4), (50, 3), (49, 7)), ((55, 11), (57, 5), (61, 6), (59, 9))]:
    paint_hair(clumpn(ctrl, 1.3, .5), -1)

# ---------- brows (before the bangs, so strands can cross them) ----------
def brow(xs, ys, thick):
    for i, x in enumerate(xs):
        for k in range(thick[i]):
            if lay(x, ys[i] + k) == 'face': px(x, ys[i] + k, HAIR['base'] if k == 0 else HAIR['line'])
brow(list(range(31, 44)), [42, 41, 41, 40, 40, 40, 40, 40, 40, 41, 41, 41, 42], [1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 2, 2])
brow(list(range(53, 66)), [42, 41, 41, 41, 40, 40, 40, 40, 40, 40, 41, 41, 42], [2, 2, 3, 3, 3, 3, 3, 3, 2, 2, 2, 2, 1])

# ---------- highlight band, jagged ----------
for x in range(W):
    yc = 22 + ((x + .5 - C) / 24) ** 2 * 7
    jag = [0, 2, 1, 3, 0, 1, 2][x % 7]
    for y in range(int(yc), int(yc + 3 + jag)):
        if lay(x, y) == 'hair' and get(x, y) in (HAIR['mid'], HAIR['base'], HAIR['deep']):
            px(x, y, HAIR['shine'] if y == int(yc) else HAIR['hi'])

# ---------- eyes: almond, brown, with catchlights ----------
def eye(x0, flip):
    X = (lambda d: x0 + d) if not flip else (lambda d: x0 + 10 - d)
    # whites
    for d in range(1, 10):
        for y in range(50, 54): px(X(d), y, '#f7f0ec')
    for d in (1, 9): px(X(d), 50, SKIN['base']); px(X(d), 53, SKIN['base'])
    # iris
    for y in range(49, 55):
        for d in range(3, 8): px(X(d), y, '#6b3a1f')
    for d in range(3, 8): px(X(d), 49, '#2e170c'); px(X(d), 50, '#3f2010')
    for d in (4, 5, 6): px(X(d), 51, '#24110a'); px(X(d), 52, '#24110a')
    for d in (4, 6): px(X(d), 54, '#a5653a')
    px(X(5), 53, '#c47f4a') 
    px(X(4) if not flip else X(6), 50, '#ffffff'); px(X(4) if not flip else X(6), 51, '#ffffff')    # catchlight, same side
    # upper lash: thick, sweeping outward
    for d in range(0, 11): px(X(d), 48, HAIR['line'])
    for d in range(1, 10): px(X(d), 49, HAIR['line']) if d in (1, 2, 8, 9) else None
    px(X(-1) if not flip else X(11), 49, HAIR['line'])
    px(X(10) if not flip else X(0), 47, HAIR['line'])
    # lower lid
    for d in range(2, 9): px(X(d), 55, SKIN['shade'])
    px(X(1), 54, SKIN['shade']); px(X(9), 54, SKIN['shade'])
    # crease above
    for d in range(2, 9): px(X(d), 46, SKIN['mid'])
eye(32, False); eye(54, True)

# ---------- nose, cheeks ----------
for y in range(52, 58): px(50, y, SKIN['mid'])
px(51, 57, SKIN['shade']); px(50, 58, SKIN['shade']); px(49, 58, SKIN['deep']); px(48, 58, SKIN['mid']); px(47, 57, SKIN['mid'])
px(48, 55, SKIN['hi']); px(48, 56, SKIN['hi'])
for x in (34, 35, 36, 60, 61, 62):
    px(x, 58, SKIN['blush'])
for x in (35, 61): px(x, 59, SKIN['blush'])

# ---------- groomed mustache, smirk, chin triangle ----------
MU, MU2 = HAIR['line'], HAIR['deep']
for x in range(43, 54): px(x, 61, MU)
for x in range(44, 53): px(x, 60, MU2) if x not in (48,) else px(x, 60, SKIN['mid'])
px(42, 62, MU2); px(54, 62, MU2)
for x in range(45, 52): px(x, 63, '#9a5548')
px(52, 62, '#9a5548')                                      # a slight smirk
for x in range(46, 51): px(x, 64, '#e7ab95')
for x in (47, 48, 49): px(x, 66, MU)
for x in (47, 48, 49): px(x, 67, MU)
px(48, 68, MU)
# chin highlight under the triangle
px(46, 69, SKIN['hi']); px(50, 69, SKIN['mid'])

# ---------- outline ----------
for x, y in [(x, y) for y in range(H) for x in range(W) if COL[y][x] is None and any(
        get(x + a, y + b) not in (None, HAIR['line']) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)))]:
    px(x, y, HAIR['line'] if any(lay(x + a, y + b) == 'hair' for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))) else SKIN['line'])

# ---------- export ----------
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
cells = [(x, y) for y in range(H) for x in range(W) if COL[y][x]]
x0, x1 = min(x for x, _ in cells), max(x for x, _ in cells)
y0, y1 = min(y for _, y in cells), max(y for _, y in cells)
colours = sorted({COL[y][x] for x, y in cells})
assert len(colours) <= len(LETTERS), 'too many colours for one letter each'
key = {c: LETTERS[i] for i, c in enumerate(colours)}
rows = [''.join(key[COL[y][x]] if COL[y][x] else '.' for x in range(x0, x1 + 1)) for y in range(y0, y1 + 1)]
body = '\n'.join(f"  '{r}'," for r in rows)
pal = '\n'.join(f"  {key[c]}: '{c}'," for c in colours)
js = f"""// YANCHI, anime pixel portrait. Generated by tools/draw_portrait.py, so edit that, not this.
// tools/make_icons.py reads the rows and palette too, for the app icons.
export const SPRITE = [
{body}
];

export const PALETTE = {{
{pal}
}};

// One rect per run of same-coloured pixels keeps the SVG small.
export function spriteSvg() {{
  const rects = SPRITE.flatMap((row, y) => {{
    const out = [];
    for (let x = 0; x < row.length;) {{
      const c = row[x];
      let n = 1;
      while (row[x + n] === c) n++;
      if (PALETTE[c]) out.push(`<rect x="${{x}}" y="${{y}}" width="${{n}}" height="1" fill="${{PALETTE[c]}}"/>`);
      x += n;
    }}
    return out;
  }}).join('');
  return `<svg viewBox="0 0 ${{SPRITE[0].length}} ${{SPRITE.length}}" shape-rendering="crispEdges" aria-hidden="true">${{rects}}</svg>`;
}}
"""
(ROOT / 'js' / 'sprite.js').write_text(js)
print(f'js/sprite.js: {len(rows[0])}x{len(rows)}, {len(colours)} colours')

def png(path, scale, bg=(0xf3, 0xe9, 0xd6)):
    raw = bytearray()
    for y in range(H * scale):
        raw.append(0)
        for x in range(W * scale):
            c = COL[y // scale][x // scale]
            raw.extend(bytes.fromhex(c[1:]) if c else bytes(bg))
    hdr = struct.pack('>IIBBBBB', W * scale, H * scale, 8, 2, 0, 0, 0)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', hdr) + ch(b'IDAT', zlib.compress(bytes(raw))) + ch(b'IEND', b''))

if len(sys.argv) > 1:
    png(sys.argv[1], 6)
