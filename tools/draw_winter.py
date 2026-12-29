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
    'day': dict(sky=['#a9bcc8', '#bccbd4', '#cfdae0', '#e1e8eb', '#f1f4f5'],
                far='#9c9c9c', far_snow='#f7f7f7', mid='#4a4a4a', mid_snow='#ffffff', shade='#c9c9c9',
                ground='#f1f1f1', drift='#d8d8d8', fir='#1c1c1c', fir2='#333333', tip='#ffffff', trunk='#161616'),
    'dusk': dict(sky=['#57474f', '#9c6c6b', '#dd9c83', '#fbcda2', '#fde3c4'],
                 far='#8d7b7c', far_snow='#ffe4d6', mid='#3f383b', mid_snow='#fbe6de', shade='#c2a7a2',
                 ground='#e9e2df', drift='#cfc3bf', fir='#1b181a', fir2='#322c2f', tip='#fff1ea', trunk='#141213'),
    'night': dict(sky=['#050505', '#0c0c0c', '#141414', '#1d1d1d', '#292929'],
                  far='#2a2a2a', far_snow='#9a9a9a', mid='#181818', mid_snow='#dcdcdc', shade='#5a5a5a',
                  ground='#101010', drift='#242424', fir='#050505', fir2='#0c0c0c', tip='#8c8c8c', trunk='#000000'),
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
            px[x, y] = rng.choice([(255, 255, 255), (190, 190, 190), (130, 130, 130)])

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
    for mode in PAL:
        draw(mode).save(ROOT / 'img' / f'winter-{mode}.png', optimize=True)
