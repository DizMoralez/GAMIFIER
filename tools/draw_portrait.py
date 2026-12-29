#!/usr/bin/env python3
"""Draws YANCHI's pixel portrait (64x64: backwards cap with a pin, brown curls, leopard cardigan over a white
ribbed tank top) and writes tools/icon-portrait.js,
which only the app icons use now. The portrait in the app is img/portrait.png (tools/fit_portrait.py).
Run from anywhere: python3 tools/draw_portrait.py [preview.png]
Then run tools/make_icons.py to redraw the app icons from it.
The older 96x96 anime bust lives in tools/draw_portrait_anime.py."""
import struct, sys, zlib
from pathlib import Path

N = W = H = 64
G = [[None] * N for _ in range(N)]
def px(x, y, c):
    if 0 <= x < N and 0 <= y < N: G[y][x] = c
def hl(a, b, y, c):
    for x in range(a, b + 1): px(x, y, c)
def stamp(x0, y0, rows, pal):
    for dy, r in enumerate(rows):
        for dx, ch in enumerate(r):
            if ch in pal: px(x0 + dx, y0 + dy, pal[ch])

K = '#14121a'
HAIR, HAIR_HI, HAIR_MD, HAIR_DK = '#4a2c25', '#8a5a45', '#64402f', '#2c1819'
SKIN, SKIN_HI, SKIN_SH = '#f2cfb8', '#fbe2d0', '#dfa988'
WHITE, IRIS, IRIS_HI, PUPIL = '#ffffff', '#7a4526', '#a8683a', '#24151a'
STACHE, LIP = '#54352a', '#b4605a'
TANK, TANK_SH, TANK_DK = '#fbfaf6', '#dedad2', '#b9b4ab'
SAND, SAND_HI, SAND_SH, SAND_DK = '#c9ab84', '#dcc29f', '#ab8c66', '#8a6d4d'
SPOT, SPOT_IN = '#231f20', '#916652'
CAP, CAP_HI, CAP_MD, CAP_DK = '#35313e', '#5b5568', '#454051', '#211e28'
STRAP, STRAP_HI, METAL, METAL_HI, METAL_DK = '#4d4759', '#6d667b', '#a9a5b4', '#e2dfe9', '#6f6b7a'
PURPLE, PINK = '#6a4bc4', '#d63a93'

# ---------- cardigan ----------
def shoulder(y): return int(min(27, 12 + (y - 43) * 2.1) if y < 50 else min(29, 26 + (y - 50) * .3))
for y in range(44, 64):
    h = shoulder(y); hl(32 - h, 31 + h, y, SAND)
SPOTS = {'s': SPOT, 'b': SPOT_IN}
A = ['.sss..', 'sssss.', 'ssbbss', 'ssb.ss', '.ss.s.', '.sss..']
B = ['..ss..', 'ss.sss', 'ssbbss', '.sbbs.', '.ssss.', '..ss..']
C = ['.ssss.', 'ssbbs.', 'ssbb..', '.b.sss', 'sssss.', '.sss..']
D = ['.ss.', 'sbbs', 'sbs.', '.ss.']
E = ['.ss', 'ss.']
for x, y, m in [(13,48,A),(6,53,C),(13,57,B),(3,61,D),(20,60,D),
                (44,48,B),(52,52,A),(45,56,C),(56,60,D),(51,60,D),
                (10,50,E),(19,55,E),(10,60,E),(51,49,E),(42,54,E),(58,57,E),(43,62,E),(18,47,E),(2,57,E)]:
    stamp(x, y, m, SPOTS)
for y in range(44, 64):                                        # keep the spots on the sleeves
    for x in range(N):
        if not 32 - shoulder(y) <= x <= 31 + shoulder(y): G[y][x] = None

# ---------- chest, neck and white ribbed tank top ----------
def opening(y): return min(12, 7 + (y - 43) * .8)
for y in range(43, 64):
    o = int(opening(y)); hl(32 - o, 31 + o, y, SKIN)
for y in range(39, 44): hl(26, 37, y, SKIN)
for y in range(42, 45): hl(26, 37, y, SKIN_SH)
hl(23, 28, 47, SKIN_SH); hl(35, 40, 47, SKIN_SH)              # collarbones
for y in range(46, 64):
    o = int(opening(y))
    for x in range(32 - o, 32 + o):
        d = abs(x - 31.5)
        scoop = 7.5 * max(0, 1 - ((y - 46) / 9) ** 2.4) ** .5 if y < 55 else 0
        if d > scoop and d < 11:
            px(x, y, TANK if (x % 2 if x < 32 else (x + 1) % 2) else TANK_SH)
            if d <= scoop + 1.2: px(x, y, TANK)               # smooth trim
hl(28, 35, 55, TANK); hl(29, 34, 56, TANK_DK); hl(27, 28, 55, TANK_DK); hl(35, 36, 55, TANK_DK)
hl(28, 35, 55, TANK)
# ribbed edge of the cardigan
for y in range(43, 64):
    o = int(opening(y))
    for i, x in enumerate((32 - o - 3, 32 - o - 2, 32 - o - 1)):
        c = (SAND_HI, SAND_SH, SAND_DK)[i] if y % 2 else (SAND, SAND_SH, SAND_DK)[i]
        px(x, y, c); px(63 - x, y, c)

# ---------- face ----------
for y in range(8, 43):
    in_ = {34: 0, 35: 1, 36: 1, 37: 2, 38: 3, 39: 4, 40: 5, 41: 7, 42: 9}.get(y, 0)
    hl(18 + in_, 45 - in_, y, SKIN)
hl(18, 45, 20, SKIN_SH)
hl(26, 37, 43, SKIN_SH)
# brows
hl(22, 27, 23, HAIR_DK); hl(21, 23, 24, HAIR_DK)
hl(36, 41, 23, HAIR_DK); hl(40, 42, 24, HAIR_DK)
# eyes
pal = {'K': PUPIL, 'W': WHITE, 'P': PUPIL, 'I': IRIS, 'H': IRIS_HI}
stamp(21, 26, ['.KKKKK.', 'KWIPPIW', '.WIWPIW', '.WIPPIW', '..HIIH.'], pal)
stamp(36, 26, ['.KKKKK.', 'WIPPIWK', 'WIWPIW.', 'WIPPIW.', '.HIIH..'], pal)
# nose
for y in range(28, 32): px(31, y, SKIN_HI)
px(33, 30, SKIN_SH); px(33, 31, SKIN_SH); px(34, 32, SKIN_SH); hl(30, 33, 33, SKIN_SH)
# mustache, smirk with one raised corner, chin patch
hl(28, 35, 35, STACHE); hl(26, 37, 36, STACHE)
hl(28, 35, 37, LIP); hl(36, 37, 37, LIP); px(38, 36, LIP)
hl(31, 32, 40, STACHE); hl(31, 32, 41, STACHE)

# ---------- curls: start under the cap, end at the jaw ----------
CURL = ['.mhhm.', 'mhmmaa', 'hmaaam', 'maadma', 'aadmad', '.addd.']
def curl(x, y, flip=False):
    stamp(x, y, [r[::-1] for r in CURL] if flip else CURL, {'h': HAIR_HI, 'm': HAIR_MD, 'a': HAIR, 'd': HAIR_DK})
for y in range(17, 39): hl(14, 18, y, HAIR_DK); hl(45, 49, y, HAIR_DK)
for x, y in [(15,34),(12,32),(15,29),(11,27),(14,24),(12,22),(14,19),(13,18)]:
    curl(x, y); curl(58 - x, y, True)

# ---------- cap, worn backwards ----------
BOT = 19
def dome(y): return 17.6 * max(0, 1 - ((BOT - y) / 17.5) ** 2.8) ** (1 / 2.8)
for y in range(2, BOT + 1):
    for x in range(N):
        d = x - 31.5
        if abs(d) <= dome(y):
            t = d / 17.6 + (y - 10) / 40
            px(x, y, CAP_MD if t < -.45 else CAP_DK if t > .66 else CAP)
for y, a, b in [(5,21,25),(6,19,23),(7,18,21),(8,17,19),(9,17,18)]: hl(a, b, y, CAP_HI)
hl(29, 34, 1, CAP_MD); hl(30, 32, 1, CAP_HI); hl(28, 35, 2, CAP_DK)
for y in range(3, 9):
    px(31, y, CAP_DK); px(int(29 - 6 * ((y - 3) / 6) ** .7), y, CAP_DK)
px(26, 7, K); px(27, 7, CAP_HI)
# gap packed with curls
GAP = {}
for y in range(8, 17):
    r = 6.6 ** 2 - (15.5 - y) ** 2 * .8
    if r <= 0: continue
    for x in range(N):
        d = abs(x - 31.5)
        if d <= r ** .5: GAP[x, y] = 1; px(x, y, HAIR)
        elif d <= r ** .5 + 1.1: px(x, y, K)
hl(29, 34, 8, K)
PH = {'h': HAIR_HI, 'm': HAIR_MD, 'a': HAIR, 'd': HAIR_DK}
for x0, y0, flip in [(29, 8, False), (24, 11, False), (34, 11, True), (29, 12, True)]:
    for dy, row in enumerate(CURL):
        for dx, c in enumerate(row[::-1] if flip else row):
            if c != '.' and (x0 + dx, y0 + dy) in GAP and y0 + dy > 8: px(x0 + dx, y0 + dy, PH[c])
# strap, snap holes, regulator
hl(14, 49, BOT + 1, K)
hl(22, 40, 15, K); hl(22, 40, 16, STRAP_HI); hl(22, 40, 17, STRAP); hl(22, 40, 18, STRAP)
hl(22, 40, 19, K); px(21, 16, K); px(21, 17, K); px(21, 18, K)
for x in (24, 27, 30): px(x, 17, K)
for y in range(15, 20): hl(34, 39, y, METAL); px(33, y, K); px(40, y, K)
hl(34, 39, 15, METAL_HI); hl(34, 39, 19, METAL_DK)
for y in (16, 17, 18): hl(36, 37, y, METAL_DK)
# pin: Master Ball
stamp(40, 6, ['.KKKKK.', 'KKPPPKK', 'KMPPPMK', 'KKKWKKK', 'KWWWWWK', 'KKWWWKK', '.KKKKK.'],
      {'K': K, 'W': WHITE, 'P': PURPLE, 'M': PINK})

# ---------- outline ----------
edge = [(x, y) for y in range(N) for x in range(N) if G[y][x] is None and any(
    0 <= x + a < N and 0 <= y + b < N and G[y + b][x + a] not in (None, K) for a, b in ((1,0),(-1,0),(0,1),(0,-1)))]
for x, y in edge: px(x, y, K)

# ---------- export ----------
ROOT = Path(__file__).resolve().parent.parent
LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
colours = sorted({c for row in G for c in row if c})
key = {c: LETTERS[i] for i, c in enumerate(colours)}
rows = [''.join(key[c] if c else '.' for c in row) for row in G]
body = '\n'.join(f"  '{r}'," for r in rows)
pal = '\n'.join(f"  {key[c]}: '{c}'," for c in colours)
js = f"""// YANCHI, 64x64 pixel portrait. Generated by tools/draw_portrait.py, so edit that, not this.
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
  return `<svg viewBox="0 0 ${{SPRITE[0].length}} ${{SPRITE.length}}" shape-rendering="crispEdges" role="img" aria-label="Pixel portrait of YANCHI">${{rects}}</svg>`;
}}
"""
(ROOT / 'tools' / 'icon-portrait.js').write_text(js)
print(f'tools/icon-portrait.js: {W}x{H}, {len(colours)} colours')

def png(path, scale, bg=(0xf6, 0xf6, 0xf4)):
    raw = bytearray()
    for y in range(H * scale):
        raw.append(0)
        for x in range(W * scale):
            c = G[y // scale][x // scale]
            raw.extend(bytes.fromhex(c[1:]) if c else bytes(bg))
    hdr = struct.pack('>IIBBBBB', W * scale, H * scale, 8, 2, 0, 0, 0)
    ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d))
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', hdr) + ch(b'IDAT', zlib.compress(bytes(raw))) + ch(b'IEND', b''))

if len(sys.argv) > 1:
    png(sys.argv[1], 12)
