#!/usr/bin/env python3
"""Draws the app icons. Run from anywhere:
python3 tools/make_icons.py            YANCHI, the lotus in tools/icon-lotus.js, into icons/
python3 tools/make_icons.py mariam     MARIAM, from players/mariam/portrait.svg (read, never changed), into players/mariam/icons/"""
import re
import sys
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKGROUND = (0x7a, 0x7a, 0x7a)
# Pixel scale per icon size for a 32-pixel portrait (a 64-pixel one gets half). The sprite stays inside the central area that
# iOS and maskable icon masks never crop.
SIZES = {180: 4, 192: 4, 512: 12}
LOTUS_SIZES = {180: 5, 192: 5, 512: 13}   # 32-pixel lotus; 512 doubles as the maskable icon, so it stays in the safe circle


def hex_rgb(value):
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))


def render(rows, colors, size, scale, background=BACKGROUND):
    width, height = len(rows[0]), len(rows)
    left, top = (size - width * scale) // 2, (size - height * scale) // 2
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            cx, cy = (x - left) // scale, (y - top) // scale
            cell = rows[cy][cx] if 0 <= cx < width and 0 <= cy < height else '.'
            raw.extend(hex_rgb(colors[cell]) if cell in colors else background)
    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


def svg_grid(path):
    """Rows and palette from a pixel SVG made of 1-pixel-high <rect>s."""
    src = path.read_text()
    w, h = map(int, re.search(r'viewBox="0 0 (\d+) (\d+)"', src).groups())
    grid = [['.'] * w for _ in range(h)]
    colors, keys = {}, {}
    for x, y, rw, rh, fill in re.findall(r'<rect x="(\d+)" y="(\d+)" width="(\d+)" height="(\d+)" fill="#([0-9a-fA-F]{6})"/>', src):
        key = keys.setdefault(fill.lower(), chr(0x100 + len(keys)))
        colors[key] = fill.lower()
        for yy in range(int(y), int(y) + int(rh)):
            for xx in range(int(x), int(x) + int(rw)):
                grid[yy][xx] = key
    return [''.join(r) for r in grid], colors


def main():
    if sys.argv[1:] == ['mariam']:
        rows, colors = svg_grid(ROOT / 'players' / 'mariam' / 'portrait.svg')
        out = ROOT / 'players' / 'mariam' / 'icons'
        out.mkdir(exist_ok=True)
        for size, scale in SIZES.items():
            (out / f'icon-{size}.png').write_bytes(render(rows, colors, size, scale))
        return
    source = (ROOT / 'tools' / 'icon-lotus.js').read_text()
    rows = re.findall(r"^  '([.a-zA-Z]+)',$", source, re.M)
    colors = dict(re.findall(r"^  (\w): '#([0-9a-f]{6})',", source, re.M))
    assert rows and len({len(r) for r in rows}) == 1, 'sprite rows must be the same length'
    background = hex_rgb(re.search(r"BACKGROUND = '#([0-9a-f]{6})'", source).group(1))
    (ROOT / 'icons').mkdir(exist_ok=True)
    for size, scale in LOTUS_SIZES.items():
        (ROOT / 'icons' / f'icon-{size}.png').write_bytes(render(rows, colors, size, scale, background))


if __name__ == '__main__':
    main()
