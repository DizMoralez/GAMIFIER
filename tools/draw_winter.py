#!/usr/bin/env python3
"""Draws the winter backgrounds (original pixel art): img/winter-day.png, winter-dusk.png and winter-night.png.
Snowy peaks and firs. The sun, moon, clouds and weather are not in here: css/winter.css moves them on top.
240x430 art pixels, shown at twice the size. The left and right edges meet, so a wide screen can repeat it.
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
                page='#f1f1f1', page_drift='#d8d8d8', ground='#e8f1fc', drift='#c9dbf2', fir='#2f5d66', fir2='#3f747a', tip='#ffffff', trunk='#5a4038'),
    'dusk': dict(sky=['#3d4a8f', '#6f62a8', '#b57bb0', '#ee9f9c', '#ffd0a0'],
                 far='#7a74b0', far_snow='#ffd9cf', mid='#544f8c', mid_snow='#f7c3c6', shade='#a78fc0',
                 page='#e8e6eb', page_drift='#cdcad2', ground='#cfc6e6', drift='#b3a8d6', fir='#2d3560', fir2='#3b4470', tip='#f3d5e0', trunk='#33294a'),
    'night': dict(sky=['#070b22', '#0b1233', '#111b45', '#192657', '#243468'],
                  far='#1f2d60', far_snow='#7187c6', mid='#172249', mid_snow='#5a70b0', shade='#34477d',
                  page='#101010', page_drift='#242424', ground='#131b3b', drift='#1b254c', fir='#070c1c', fir2='#0c1328', tip='#2b3a66', trunk='#070a14'),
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

    far = ridge(rng, [(0, 66), (24, 48), (52, 68), (82, 45), (108, 66), (136, 40), (158, 56), (186, 34), (214, 58), (239, 66)], 9)
    mountains(px, rng, far, p['far'], p['far_snow'], p['shade'] if not night else p['mid_snow'], 140, 7)
    mid = ridge(rng, [(0, 78), (30, 92), (64, 76), (96, 98), (124, 84), (148, 66), (172, 82), (200, 72), (239, 78)], 7)
    mountains(px, rng, mid, p['mid'], p['mid_snow'], p['shade'], 140, 5)

    d = ImageDraw.Draw(img)
    # the valley floor
    floor = ridge(rng, [(0, 112), (40, 118), (90, 108), (130, 116), (170, 106), (210, 108), (239, 112)], 4)
    for x in range(W):
        for y in range(floor[x], H):
            px[x, y] = p['drift'] if y == floor[x] or (y < floor[x] + 6 and BAYER[y % 4][x % 4] < 5) else p['ground']

    # firs along the valley
    for x, y, h in sorted([(rng.randrange(0, W), rng.randrange(105, 135), rng.randrange(5, 12)) for _ in range(120)], key=lambda t: t[1]):
        fir(px, rng, x, max(y, floor[x] + 3), h, p)

    # near firs, then plain snow: the page below the header stays free of trees
    for x, y, h in [(27, 133, 11), (4, 136, 24), (16, 137, 17), (210, 133, 9), (222, 136, 18), (232, 137, 26)]:
        fir(px, rng, x, y, h, p)
    # under the header the snow fades to the plain page, so the menus stay black and white
    for y in range(128, H):
        for x in range(W):
            if px[x, y] in (p['ground'], p['drift']) and (y - 128) * 16 / 12 > BAYER[y % 4][x % 4]:
                px[x, y] = p['page']
    for _ in range(230):
        x, y = rng.randrange(1, W - 3), rng.randrange(142, H - 24)
        d.line((x, y, x + rng.randrange(1, 3), y), fill=p['page_drift'])
    return img


if __name__ == '__main__':
    (ROOT / 'img').mkdir(exist_ok=True)
    for mode in PAL:
        draw(mode).save(ROOT / 'img' / f'winter-{mode}.png', optimize=True)
