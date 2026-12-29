#!/usr/bin/env python3
"""Draws the winter backgrounds (original pixel art): img/winter-day.png and img/winter-night.png.
The mountains above Almaty: peaks, the Shymbulak slope and gondola, the valley road and the Medeu rink.
At night the slope, road and rink are lit. 240x430 art pixels, shown at twice the size.
Usage (from anywhere): python3 tools/draw_winter.py"""
import random
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
W, H = 240, 430
BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


PAL = {
    'day': dict(sky=['#4f9fe0', '#6cb6ea', '#8ecbf1', '#b9e0f7', '#dff0fb'],
                far='#8aa9d6', far_snow='#e9f3ff', mid='#5f7fb5', mid_snow='#ffffff', shade='#b5cdee',
                ground='#e8f1fc', drift='#c9dbf2', fir='#2f5d66', fir2='#3f747a', tip='#ffffff', trunk='#5a4038'),
    'night': dict(sky=['#070b22', '#0b1233', '#111b45', '#192657', '#243468'],
                  far='#1b2752', far_snow='#46598f', mid='#141d40', mid_snow='#34467a', shade='#27365f',
                  ground='#131b3b', drift='#1b254c', fir='#070c1c', fir2='#0c1328', tip='#2b3a66', trunk='#070a14'),
}


def ridge(rng, anchors, rough):
    """A jagged skyline through the anchor points, as one height per column."""
    pts = list(anchors)
    for _ in range(4):
        out = [pts[0]]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            out += [((x0 + x1) / 2, (y0 + y1) / 2 + rng.uniform(-rough, rough)), (x1, y1)]
        pts, rough = out, rough * .55
    ys, i = [], 0
    for x in range(W):
        while i < len(pts) - 2 and pts[i + 1][0] < x:
            i += 1
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        ys.append(round(y0 + (y1 - y0) * ((x - x0) / max(1e-6, x1 - x0))))
    return ys


def mountains(px, rng, ys, rock, snow, shade, bottom, depth):
    for x in range(W):
        top = ys[x]
        rising = ys[min(W - 1, x + 3)] < ys[max(0, x - 3)]   # the face turned to the left light
        for y in range(top, bottom):
            d = y - top
            gully = ((x + (y // 2 if rising else -(y // 2))) % 11) < 3
            cap = depth + (5 if gully else 0) + ((x * 7 + y * 3) % 5) - 2
            if d < cap:
                c = snow if rising else (shade if (x + y) % 2 or gully else snow)
            elif d < cap + 10 and gully and BAYER[y % 4][x % 4] < 9 - (d - cap):
                c = shade
            else:
                c = rock
            px[x, y] = c


def fir(px, rng, x, y, h, p):
    """A snow dusted fir; (x, y) is the foot of the trunk."""
    def put(i, j, c):
        if 0 <= i < W and 0 <= j < H:
            px[i, j] = c
    put(x, y, p['trunk'])
    for r in range(h):
        half = max(0, round((h - r - 1) * .42 - (1 if r % 3 == 2 else 0)))
        yy = y - 1 - r
        for dx in range(-half, half + 1):
            put(x + dx, yy, p['fir'] if dx > 0 else p['fir2'])
        if r % 3 == 0 and half:
            put(x - half, yy, p['tip'])
            put(x - half + 1, yy, p['tip'])
    put(x, y - h - 1, p['tip'])


def glow(img, x, y, r, color, strength):
    px = img.load()
    for j in range(y - r, y + r + 1):
        for i in range(x - r, x + r + 1):
            if not (0 <= i < W and 0 <= j < H):
                continue
            d = ((i - x) ** 2 + (j - y) ** 2) ** .5 / r
            if d >= 1:
                continue
            a = strength * (1 - d) ** 1.5
            px[i, j] = tuple(round(b + (c - b) * a) for b, c in zip(px[i, j], color))


def path(points):
    """Every pixel along a polyline."""
    out = []
    for (x0, y0), (x1, y1) in zip(points, points[1:]):
        n = max(abs(x1 - x0), abs(y1 - y0), 1)
        out += [(round(x0 + (x1 - x0) * k / n), round(y0 + (y1 - y0) * k / n)) for k in range(n)]
    return out + [points[-1]]


def draw(mode):
    night = mode == 'night'
    p = {k: ([rgb(c) for c in v] if isinstance(v, list) else rgb(v)) for k, v in PAL[mode].items()}
    rng = random.Random(7)
    img = Image.new('RGB', (W, H), p['ground'])
    px = img.load()

    # sky, dithered between bands
    bands = p['sky']
    for y in range(110):
        t = y / 110 * (len(bands) - 1)
        i = min(int(t), len(bands) - 2)
        for x in range(W):
            px[x, y] = bands[i + 1] if (t - i) * 16 > BAYER[y % 4][x % 4] else bands[i]
    if night:
        for _ in range(90):
            x, y = rng.randrange(W), rng.randrange(62)
            px[x, y] = rng.choice([(255, 255, 255), (170, 185, 235), (120, 140, 200)])
        d = ImageDraw.Draw(img)
        d.ellipse((47, 10, 61, 24), fill=(244, 240, 206))
        d.ellipse((52, 7, 66, 21), fill=px[64, 9])
    else:
        d = ImageDraw.Draw(img)
        for x, y, w in [(34, 20, 26), (58, 14, 16), (96, 34, 20), (188, 56, 30), (8, 50, 18)]:
            d.rectangle((x, y, x + w, y + 2), fill=(255, 255, 255))
            d.rectangle((x + 4, y - 3, x + w - 7, y - 1), fill=(255, 255, 255))
            d.rectangle((x + 2, y + 3, x + w - 3, y + 3), fill=(205, 232, 250))

    far = ridge(rng, [(0, 66), (24, 48), (52, 68), (82, 45), (108, 66), (136, 40), (158, 56), (186, 34), (214, 58), (239, 46)], 9)
    mountains(px, rng, far, p['far'], p['far_snow'], p['shade'] if not night else p['mid_snow'], 140, 7)
    mid = ridge(rng, [(0, 78), (30, 92), (64, 76), (96, 98), (124, 84), (148, 66), (172, 82), (200, 72), (239, 94)], 7)
    mountains(px, rng, mid, p['mid'], p['mid_snow'], p['shade'], 140, 5)

    d = ImageDraw.Draw(img)
    # the valley floor
    floor = ridge(rng, [(0, 112), (40, 118), (90, 108), (130, 116), (170, 106), (210, 112), (239, 104)], 4)
    for x in range(W):
        for y in range(floor[x], H):
            px[x, y] = p['drift'] if y == floor[x] or (y < floor[x] + 6 and BAYER[y % 4][x % 4] < 5) else p['ground']

    # the ski run winding down from the peak
    run_mid = [(150, 68), (156, 76), (142, 86), (148, 94), (132, 103), (134, 112)]
    pts = path(run_mid)
    snow_lit, snow_edge = ((226, 250, 255), (132, 196, 228)) if night else ((255, 255, 255), (190, 212, 240))
    if night:
        for x, y in pts[::6]:
            glow(img, x, y, 13, (90, 190, 235), .55)
    for n, (x, y) in enumerate(pts):
        w = 1 + round(n / len(pts) * 5)
        d.line((x - w - 1, y, x + w + 1, y), fill=snow_edge)
        d.line((x - w, y, x + w, y), fill=snow_lit)
    for x, y in pts[4::11]:
        px[x + 1, y] = (90, 120, 170) if night else (225, 80, 70)   # skiers
    # gondola up the left of the run
    cable = path([(112, 112), (146, 66)])
    for x, y in cable:
        px[x, y] = (110, 135, 190) if night else (70, 80, 110)
    for x, y in cable[5::10]:
        d.rectangle((x - 1, y + 1, x + 1, y + 3), fill=(255, 214, 110) if night else (216, 62, 58))

    # road down the valley, towards the rink and out to the right
    road = path([(112, 114), (130, 118), (118, 123), (142, 126), (133, 130), (160, 134), (150, 140), (184, 146), (176, 154), (214, 166), (239, 176)])
    for x, y in road:
        d.line((x - 1, y, x + 1, y), fill=(74, 52, 46) if night else (150, 165, 195))
        px[x, y] = (255, 190, 72) if night else (128, 142, 176)
    if night:
        for x, y in road[::7]:
            glow(img, x, y, 6, (255, 150, 40), .75)
            px[x, y] = (255, 236, 170)

    # firs behind the rink and along the valley
    for x, y, h in sorted([(rng.randrange(0, W), rng.randrange(105, 138), rng.randrange(5, 12)) for _ in range(120)], key=lambda t: t[1]):
        if 124 <= x <= 156 and y < 124:     # keep the run and the foot of the road open
            continue
        if 148 <= x <= 208 and 114 <= y <= 137:
            continue
        fir(px, rng, x, max(y, floor[x] + 3), h, p)

    # Medeu: the oval rink, its stands and floodlights
    if night:
        glow(img, 178, 124, 38, (120, 215, 255), .6)
    d.ellipse((150, 115, 206, 135), fill=(34, 48, 92) if night else (96, 116, 160))
    d.ellipse((153, 117, 203, 133), fill=(120, 196, 232) if night else (132, 190, 232))
    d.ellipse((156, 118, 200, 131), fill=(214, 248, 255) if night else (196, 232, 252))
    d.ellipse((165, 121, 191, 127), fill=(178, 226, 250) if night else (228, 246, 255))
    d.ellipse((165, 121, 191, 127), outline=(150, 205, 240) if night else (170, 214, 244))
    for x, y, c in [(161, 123, (214, 70, 90)), (171, 129, (60, 70, 140)), (189, 120, (240, 150, 40)), (195, 126, (60, 140, 90)), (178, 119, (130, 80, 190))]:
        px[x, y] = c
        px[x, y - 1] = c
    for x, y in [(153, 114), (178, 110), (203, 114), (150, 132), (206, 132)]:
        d.line((x, y, x, y + 7), fill=(150, 170, 215) if night else (70, 80, 110))
        if night:
            glow(img, x, y, 8, (210, 240, 255), .85)
        d.rectangle((x - 1, y - 1, x + 1, y), fill=(255, 255, 255) if night else (250, 214, 90))
    if night:
        for x, y in [(x, y) for x, y in pts[::14]] + [(150, 68)]:
            glow(img, x, y, 4, (255, 255, 255), .9)
            for dx, dy in [(-2, 0), (-1, 0), (0, 0), (1, 0), (2, 0), (0, -1), (0, 1), (0, -2), (0, 2)]:
                px[x + dx, y + dy] = (255, 255, 255) if abs(dx) + abs(dy) < 2 else (170, 220, 255)

    # near firs and snowfield down both sides of the page
    for x, y, h in [(4, 150, 24), (16, 158, 17), (232, 190, 26), (222, 200, 18), (27, 150, 11), (210, 150, 9)]:
        fir(px, rng, x, y, h, p)
    for y in range(185, H - 6, 13):
        for side in (0, 1):
            x = rng.randrange(2, 42) if side == 0 else rng.randrange(W - 42, W - 2)
            fir(px, rng, x, y + rng.randrange(10), rng.randrange(12, 28), p)
    for _ in range(230):
        x, y = rng.randrange(1, W - 3), rng.randrange(150, H)
        if px[x, y] == p['ground']:
            d.line((x, y, x + rng.randrange(1, 3), y), fill=p['drift'])
    # the last rows fade to plain ground, so a taller screen continues without a seam
    for y in range(H - 24, H):
        for x in range(W):
            if (y - (H - 24)) * 16 / 22 > BAYER[y % 4][x % 4]:
                px[x, y] = p['ground']
    return img


if __name__ == '__main__':
    (ROOT / 'img').mkdir(exist_ok=True)
    for mode in ('day', 'night'):
        draw(mode).save(ROOT / 'img' / f'winter-{mode}.png', optimize=True)
