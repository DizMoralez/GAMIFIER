#!/usr/bin/env python3
"""Draws the shaded winter icons (original pixel art) and writes them into js/icons.js, between the two marker lines.
Usage (from anywhere): python3 tools/draw_icons.py [preview.png]. Needs Pillow only for the preview."""
import math, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
K = '#1a1420'
LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'


class Art:
    def __init__(self, w, h):
        self.w, self.h, self.px = w, h, {}

    def put(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[x, y] = c

    def shape(self, inside, colour, outline=K):
        """Fills every pixel where inside(x, y) is true, with a dark line around it."""
        body = {(x, y) for x in range(-1, self.w + 1) for y in range(-1, self.h + 1) if inside(x, y)}
        if outline:
            for x, y in body:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if (x + dx, y + dy) not in body:
                        self.put(x + dx, y + dy, outline)
        for x, y in body:
            self.put(x, y, colour(x, y) if callable(colour) else colour)

    def rows(self, x, y, lines, pal):
        for j, line in enumerate(lines):
            for i, c in enumerate(line):
                if c in pal:
                    self.put(x + i, y + j, pal[c])


def ellipse(cx, cy, rx, ry):
    return lambda x, y: ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1


def coin_stack(a, cx, cy, rx, ry, n, thick=3):
    """n coins; (cx, cy) is the middle of the top face."""
    for i in reversed(range(n)):
        y0 = cy + i * thick
        top = ellipse(cx, y0, rx, ry)
        def side(x, y, top=top):
            return any(top(x, y - d) for d in range(thick))
        a.shape(side, lambda x, y: '#8f4458' if x > cx + rx * .35 else '#c9684a' if x > cx - rx * .55 else '#f0a04b')
        def face(x, y, y0=y0):
            r = ((x - cx) / rx) ** 2 + ((y - y0) / ry) ** 2
            if .42 < r < .72:
                return '#dd8636' if x + y * 2 < cx + y0 * 2 else '#ffd27a'
            return '#ffd58a' if r >= .72 and x + y < cx + y0 - rx * .5 else '#ffb545'
        a.shape(top, face, None)


def coins():
    a = Art(34, 33)
    coin_stack(a, 21, 5, 7, 3.6, 6)
    coin_stack(a, 8, 14, 6.6, 3.5, 4)
    coin_stack(a, 27, 23, 5.6, 3.2, 1)
    coin_stack(a, 17, 24, 5.8, 3.2, 1)
    return a


def lotus():
    a = Art(37, 33)
    cx, base = 18, 22
    def petal(angle, length, width, tip, mid, foot, y0=base, x0=cx, bulge=.8):
        t = math.radians(angle)
        ux, uy = math.sin(t), -math.cos(t)
        def uv(x, y):
            dx, dy = x - x0, y - y0
            return (dx * ux + dy * uy) / length, (dx * -uy + dy * ux)
        def inside(x, y):
            u, v = uv(x, y)
            return 0 <= u <= 1 and abs(v) <= width * math.sin(math.pi * min(1, u) ** bulge) + .15
        def colour(x, y):
            u, v = uv(x, y)
            edge = abs(v) / (width * math.sin(math.pi * max(.02, min(.98, u)) ** bulge) + .15)
            k = u + edge * .28
            return tip if k > .98 else mid if k > .74 else foot
        a.shape(inside, colour)
    pink, rose, plum, cream, blush = '#d987a4', '#b9638a', '#8a4570', '#ffe9c9', '#f3b9b7'
    for s in (-1, 1):                                                   # the outer ring, lying low
        petal(s * 80, 18.4, 4.6, rose, pink, blush)
    for s in (-1, 1):
        petal(s * 57, 20.5, 5, rose, pink, cream)
    petal(0, 22, 5.4, rose, pink, cream)
    for s in (-1, 1):
        petal(s * 30, 22, 5.2, rose, pink, cream)
    a.shape(ellipse(cx, 14.4, 6.8, 4.6), lambda x, y: '#ffcf5a' if (x * 3 + y * 5) % 7 else '#d9912f')   # the heart
    for s in (-1, 1):
        petal(s * 46, 14.5, 4.6, rose, blush, cream, 23)
    petal(0, 11.5, 5, rose, pink, cream, 24)
    for s in (-1, 1):                                                   # two petals on the water
        petal(s * 104, 15, 3.2, plum, rose, pink, 22.5, cx + s)
    petal(180, 7, 4, plum, rose, pink, 21.5)
    return a


def chest():
    a = Art(32, 28)
    wood, wood2, dark, steel, steel2, lit = '#8c4650', '#6d3345', '#3a1c33', '#a9aebf', '#6d7288', '#dfe3ee'
    band = lambda x: x in (4, 5, 26, 27)
    a.shape(lambda x, y: 2 <= x <= 29 and 2 + max(0, 5 - x, x - 26) <= y <= 12,                       # the open lid
            lambda x, y: (lit if y < 4 else steel2) if band(x) or y <= 3 or x in (2, 29) else dark if y > 8 else wood2 if y > 6 else wood)
    a.shape(lambda x, y: 3 <= x <= 28 and 9 <= y <= 14, dark)
    for x, y, r in ((8, 12, 4), (23, 12, 4), (13, 10, 4.4), (19, 10.5, 4.2), (16, 13, 4.4)):          # the gold
        a.shape(ellipse(x, y, r, 2.7), lambda i, j, x=x, y=y: '#ffe08f' if i + j < x + y - 3 else '#dd8636' if i + j > x + y + 2 else '#ffb545')
    a.shape(lambda x, y: 2 <= x <= 29 and 15 <= y <= 26,
            lambda x, y: (lit if y < 17 and x < 16 else steel if x < 16 else steel2) if band(x) or y <= 16 or y == 26 or x in (2, 29) else wood2 if y > 22 or x > 22 else wood)
    a.shape(lambda x, y: 13 <= x <= 18 and 15 <= y <= 20, lambda x, y: K if x in (15, 16) and y in (17, 18) else lit if x + y < 31 else steel)
    return a


def gear():
    n = 25
    a = Art(n, n)
    c = (n - 1) / 2
    def inside(x, y):
        r, t = math.hypot(x - c, y - c), math.atan2(y - c, x - c)
        return 4 <= r <= (11.4 if math.cos(8 * t) > .1 else 8.6)
    def colour(x, y):
        s = (x + y) % 14
        r = math.hypot(x - c, y - c)
        if r < 5.6:
            return '#7d7f8e'
        return '#dfe1e8' if s in (0, 1, 2) and r < 9 else '#c3c6d1' if x + y < 24 else '#9497a6'
    a.shape(inside, colour)
    return a


def scroll():
    a = Art(26, 25)
    paper, shade, deep, ink = '#fbe6b4', '#e9c481', '#c08a4d', '#8a5a3a'
    a.shape(lambda x, y: 4 <= x <= 21 and 3 <= y <= 21, lambda x, y: shade if x > 18 else paper)
    for y, x1 in ((8, 17), (11, 15), (14, 17), (17, 11)):
        for x in range(7, x1):
            a.put(x, y, ink)
    for y in (3, 21):
        a.shape(lambda x, j, y=y: 2 <= x <= 23 and y - 1 <= j <= y + 1,
                lambda x, j, y=y: deep if x in (2, 3, 22, 23) else '#fff6da' if j == y - 1 else paper if j == y else shade)
    a.shape(ellipse(17, 17, 3, 3), lambda x, y: '#ff8a80' if x + y < 33 else '#a8263a' if x + y > 35 else '#dd3d45')
    return a


def hourglass():
    a = Art(20, 25)
    wood, light, dark = '#b06a34', '#e09a55', '#74402a'
    half = lambda y: 6 if y <= 6 or y >= 18 else max(1, 6 - (y - 6 if y <= 12 else 18 - y))
    def glass(x, y):
        return 4 <= y <= 20 and abs(x - 9.5) <= half(y)
    def colour(x, y):
        d = abs(x - 9.5)
        if 7 <= y <= 12 and d < half(y) - .6 or 12 < y <= 16 and d < 1 or y >= 17 and d < (y - 15) * 1.25 and d < 6:
            return '#ffcf5a' if x < 10 else '#e79a35'
        return '#ffffff' if x < 7 and y in (5, 6, 18) else '#cfe3ea'
    a.shape(glass, colour)
    for y in (2, 22):
        a.shape(lambda x, j, y=y: 2 <= x <= 17 and y - 1 <= j <= y + 1, lambda x, j, y=y: light if j == y - 1 and x < 13 else dark if j == y + 1 else wood)
    return a


def sword():
    a = Art(25, 25)
    # blade from the hilt (8, 16) to the tip (22, 2)
    def blade(x, y):
        return x - y >= -8 and abs(x + y - 24) <= 2 and x <= 22 - (abs(x + y - 24) > 1) and y >= 2
    a.shape(blade, lambda x, y: '#ffffff' if x + y < 24 else '#dfe3ee' if x + y == 24 else '#9aa0b5')
    a.shape(lambda x, y: abs((x - y) + 9) <= 1 and 15 <= x + y <= 33, lambda x, y: '#ffe08f' if x + y < 21 else '#dd8636' if x + y > 28 else '#ffb545')
    a.shape(lambda x, y: abs(x + y - 24) <= 1 and -17 <= x - y <= -11, lambda x, y: '#8c4650' if (x - y) % 4 < 3 else '#5c2b3f')
    a.shape(ellipse(3, 21, 1.6, 1.6), '#ffb545')
    return a


def notes():
    a = Art(20, 20)
    hi, mid, lo = '#ffd27a', '#f08a3c', '#b9503f'
    tone = lambda x, y: hi if x + y < 12 else lo if x + y > 27 else mid
    a.shape(lambda x, y: (6 <= x <= 7 or 16 <= x <= 17) and 2 + (17 - x) // 5 <= y <= 15 or 6 <= x <= 17 and 0 <= y - 1 - (17 - x) // 5 <= 3, tone)
    for cx, cy in ((4.5, 16), (14.5, 14)):
        a.shape(ellipse(cx, cy, 3.4, 2.5), lambda x, y, cx=cx, cy=cy: hi if x + y < cx + cy - 2 else lo if x + y > cx + cy + 2 else mid)
    return a


def guard():
    a = Art(15, 17)
    def inside(x, y):
        d = abs(x - 7)
        return 1 <= y <= 15 and d <= (6 if y <= 8 else 6 - (y - 8) * .9) and not (y == 1 and d in (3, 4, 5))
    def colour(x, y):
        rim = not all(inside(x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1)))
        if rim:
            return '#f4f5f8' if x < 8 else '#9a9dab'
        return '#c9ccd6' if x < 7 else '#ffffff' if x == 7 else '#83879a'
    a.shape(inside, colour)
    return a


ICONS = {'lotus': lotus, 'coins': coins, 'chest': chest, 'gear': gear, 'scroll': scroll, 'hourglass': hourglass, 'sword': sword, 'notes': notes, 'guard': guard}


def trimmed(a):
    xs, ys = [x for x, _ in a.px], [y for _, y in a.px]
    return [[a.px.get((x, y)) for x in range(min(xs), max(xs) + 1)] for y in range(min(ys), max(ys) + 1)]


def main():
    out, grids = [], {}
    for name, draw in ICONS.items():
        grid = grids[name] = trimmed(draw())
        key = {c: LETTERS[i] for i, c in enumerate(sorted({c for r in grid for c in r if c}))}
        pal = ', '.join(f"{k}: '{c}'" for c, k in key.items())
        rows = '\n'.join("      '" + ''.join(key[c] if c else '.' for c in r) + "'," for r in grid)
        out.append(f"  {name}: {{\n    pal: {{ {pal} }},\n    rows: [\n{rows}\n    ],\n  }},")
    path = ROOT / 'js' / 'icons.js'
    src = path.read_text()
    new, n = re.subn(r'(  // <drawn by tools/draw_icons.py>\n)[\s\S]*?(  // </drawn>)', lambda m: m[1] + '\n'.join(out) + '\n' + m[2], src)
    if n:
        path.write_text(new)
    print({k: f'{len(g[0])}x{len(g)}' for k, g in grids.items()}, 'written' if n else 'NO MARKERS')
    if len(sys.argv) > 1:
        from PIL import Image
        s = 7
        sheet = Image.new('RGB', (sum(len(g[0]) * s + 20 for g in grids.values()), 230 * 3), '#fff')
        for i, bg in enumerate(('#ffffff', '#161616', '#16a094')):
            sheet.paste(bg, (0, i * 230, sheet.width, (i + 1) * 230))
            x = 10
            for g in grids.values():
                for y, r in enumerate(g):
                    for dx, c in enumerate(r):
                        if c:
                            sheet.paste(c, (x + dx * s, i * 230 + 10 + y * s, x + dx * s + s, i * 230 + 10 + y * s + s))
                x += len(g[0]) * s + 20
        sheet.save(sys.argv[1])


if __name__ == '__main__':
    main()
