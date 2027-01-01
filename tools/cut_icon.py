#!/usr/bin/env python3
"""Cuts a picture out of its plain background and shrinks it to a small square icon.
Usage: python3 tools/cut_icon.py picture.jpg img/skill-guitar.png [size]. Needs Pillow."""
import sys
from PIL import Image, ImageChops, ImageDraw, ImageFilter

SIZE = 96        # three screen pixels for each of the 32 it takes on the page
TOLERANCE = 28   # how far a pixel may be from the corner colour and still count as background


def cut(source, size=SIZE):
    image = Image.open(source).convert('RGB')
    back = Image.new('RGB', image.size, image.getpixel((4, 4)))
    r, g, b = ImageChops.difference(image, back).split()
    far = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: 255 if v > TOLERANCE else 0)
    # Only background reached from the edge goes, so light details inside the picture stay.
    framed = Image.new('L', (image.width + 2, image.height + 2), 0)
    framed.paste(far, (1, 1))
    ImageDraw.floodfill(framed, (0, 0), 128)
    alpha = framed.crop((1, 1, image.width + 1, image.height + 1)).point(lambda v: 0 if v == 128 else 255)
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))   # drop stray specks
    out = image.convert('RGBA')
    out.putalpha(alpha)
    out = out.crop(alpha.getbbox())
    side = max(out.size)
    square = Image.new('RGBA', (side, side))
    square.paste(out, ((side - out.width) // 2, (side - out.height) // 2))
    return square.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    cut(sys.argv[1], int(sys.argv[3]) if len(sys.argv) > 3 else SIZE).save(sys.argv[2], optimize=True)
