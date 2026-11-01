#!/usr/bin/env python3
"""Draws the app icons from js/sprite.js. Run from anywhere: python3 tools/make_icons.py"""
import re
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKGROUND = (0x7a, 0x7a, 0x7a)
# Pixel scale per icon size. The sprite stays inside the central area that
# iOS and maskable icon masks never crop.
SIZES = {180: 5, 192: 5, 512: 13}


def hex_rgb(value):
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data))


def render(rows, colors, size, scale):
    width, height = len(rows[0]), len(rows)
    left, top = (size - width * scale) // 2, (size - height * scale) // 2
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            cx, cy = (x - left) // scale, (y - top) // scale
            cell = rows[cy][cx] if 0 <= cx < width and 0 <= cy < height else '.'
            raw.extend(hex_rgb(colors[cell]) if cell in colors else BACKGROUND)
    header = struct.pack('>IIBBBBB', size, size, 8, 2, 0, 0, 0)
    return (b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', header)
            + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


def main():
    source = (ROOT / 'js' / 'sprite.js').read_text()
    rows = re.findall(r"^  '([.a-zA-Z]+)',$", source, re.M)
    colors = dict(re.findall(r"^  (\w): '#([0-9a-f]{6})',$", source, re.M))
    assert rows and len({len(r) for r in rows}) == 1, 'sprite rows must be the same length'
    (ROOT / 'icons').mkdir(exist_ok=True)
    for size, scale in SIZES.items():
        (ROOT / 'icons' / f'icon-{size}.png').write_bytes(render(rows, colors, size, scale))


if __name__ == '__main__':
    main()
