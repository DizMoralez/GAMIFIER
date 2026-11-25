"""MARIAM reward-card renderer (locked Nov 14, 2026).
Shared frame: 112x104 px, black bg #111111, item/stat boxes #000000, gold double border,
gold title, green stat line, white material line. Locked state: grey silhouette + gold padlock,
lines "LOCKED" / unlock condition. Output: <key>_1x.png (use with image-rendering: pixelated) and 8x <key>.png.
New reward = one item-layer function + title + two text lines in `items`.
"""
from PIL import Image

W, H = 112, 104
SCALE = 8

FONT = {
 'A':[".###.","#...#","#...#","#####","#...#","#...#","#...#"],
 'B':["####.","#...#","#...#","####.","#...#","#...#","####."],
 'C':[".###.","#...#","#....","#....","#....","#...#",".###."],
 'D':["####.","#...#","#...#","#...#","#...#","#...#","####."],
 'E':["#####","#....","#....","####.","#....","#....","#####"],
 'G':[".###.","#...#","#....","#.###","#...#","#...#",".####"],
 'H':["#...#","#...#","#...#","#####","#...#","#...#","#...#"],
 'I':[".###.","..#..","..#..","..#..","..#..","..#..",".###."],
 'K':["#...#","#..#.","#.#..","##...","#.#..","#..#.","#...#"],
 'L':["#....","#....","#....","#....","#....","#....","#####"],
 'M':["#...#","##.##","#.#.#","#.#.#","#...#","#...#","#...#"],
 'N':["#...#","##..#","#.#.#","#..##","#...#","#...#","#...#"],
 'O':[".###.","#...#","#...#","#...#","#...#","#...#",".###."],
 'P':["####.","#...#","#...#","####.","#....","#....","#...."],
 'R':["####.","#...#","#...#","####.","#.#..","#..#.","#...#"],
 'S':[".####","#....","#....",".###.","....#","....#","####."],
 'T':["#####","..#..","..#..","..#..","..#..","..#..","..#.."],
 'U':["#...#","#...#","#...#","#...#","#...#","#...#",".###."],
 'V':["#...#","#...#","#...#","#...#","#...#",".#.#.","..#.."],
 'W':["#...#","#...#","#...#","#.#.#","#.#.#","#.#.#",".#.#."],
 '0':[".###.","#...#","#..##","#.#.#","##..#","#...#",".###."],
 '1':["..#..",".##..","..#..","..#..","..#..","..#..",".###."],
 '2':[".###.","#...#","....#","...#.","..#..",".#...","#####"],
 '7':["#####","....#","...#.","..#..",".#...",".#...",".#..."],
 '+':[".....","..#..","..#..","#####","..#..","..#..","....."],
 ' ':["....."]*7,
}

def hexc(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16) for i in (0,2,4))+(255,)

C = {k: hexc(v) for k, v in dict(
    out='#000000', gold='#e0b040', goldhi='#f6d77a', goldlo='#8a5a1a', dim='#9a7a2c',
    bg='#111111', panel='#000000', title='#f2c94c', stat='#7ee081', mat='#e8e8f0',
    spark='#fff4a8', grey='#8a8a8a', greyd='#3c3c3c', lockt='#c8c8c8').items()}

def text_w(s): return len(s)*6-1

def draw_text(px, s, x, y, col):
    for i, ch in enumerate(s):
        for r, row in enumerate(FONT[ch]):
            for c, v in enumerate(row):
                if v == '#': px[x+i*6+c, y+r] = col

def rect(px, x0, y0, x1, y1, col):
    for x in range(x0, x1+1):
        for y in range(y0, y1+1): px[x, y] = col

def box(px, x0, y0, x1, y1, border, fill):
    rect(px, x0, y0, x1, y1, border); rect(px, x0+1, y0+1, x1-1, y1-1, fill)

def line(pts_set, x0, y0, x1, y1):
    dx, dy = abs(x1-x0), -abs(y1-y0); sx = 1 if x0<x1 else -1; sy = 1 if y0<y1 else -1
    err = dx+dy
    while True:
        pts_set.append((x0, y0))
        if x0==x1 and y0==y1: break
        e2 = 2*err
        if e2 >= dy: err += dy; x0 += sx
        if e2 <= dx: err += dx; y0 += sy

def frame(title, line1, line2, locked=False):
    img = Image.new('RGBA', (W, H), C['out']); px = img.load()
    # gold double border with bevel
    rect(px, 1, 1, W-2, H-2, C['gold'])
    for i in range(1, W-1): px[i, 1] = C['goldhi']; px[i, H-2] = C['goldlo']
    for i in range(1, H-1): px[1, i] = C['goldhi']; px[W-2, i] = C['goldlo']
    rect(px, 3, 3, W-4, H-4, C['out'])
    rect(px, 4, 4, W-5, H-5, C['bg'])
    draw_text(px, title, (W-text_w(title))//2, 7, C['greyd'] if locked else C['title'] if not locked else None)
    if locked: draw_text(px, title, (W-text_w(title))//2, 7, C['lockt'])
    for x in range(7, W-7): px[x, 17] = C['dim']
    box(px, 8, 20, W-9, 69, C['dim'], C['panel'])        # item tile
    box(px, 8, 74, W-9, 98, C['dim'], C['panel'])        # stats box
    draw_text(px, line1, (W-text_w(line1))//2, 78, C['lockt'] if locked else C['stat'])
    draw_text(px, line2, (W-text_w(line2))//2, 88, C['grey'] if locked else C['mat'])
    return img

def outline_and_paste(card, layer, ox=0, oy=0, silhouette=None):
    lp = layer.load(); cp = card.load(); w, h = layer.size
    solid = {(x, y) for x in range(w) for y in range(h) if lp[x, y][3]}
    for (x, y) in solid:
        for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
            n = (x+dx, y+dy)
            if n not in solid and 0 <= n[0] < w and 0 <= n[1] < h: cp[n[0]+ox, n[1]+oy] = C['out']
    for (x, y) in solid: cp[x+ox, y+oy] = silhouette or lp[x, y]

def sparkle(layer, x, y):
    p = layer.load(); col = C['spark']
    for d in (-1, 0, 1): p[x+d, y] = col; p[x, y+d] = col

def bow_layer():
    L = Image.new('RGBA', (W, H), (0,0,0,0)); p = L.load()
    stick, hair = [], []
    line(stick, 18, 61, 88, 27); line(hair, 24, 65, 87, 33)
    for x, y in stick: p[x, y] = hexc('#8b4a2b'); p[x, y+1] = hexc('#5e2f1a'); p[x, y-1] = hexc('#c0703a')
    for x, y in hair: p[x, y] = hexc('#efe6c8')
    # tip (head)
    for y in range(25, 34): p[88, y] = hexc('#e8e2cf'); p[89, y] = hexc('#e8e2cf')
    # button
    for x, y in [(14, 63), (15, 63), (16, 62), (15, 62), (14, 64), (16, 63)]: p[x, y] = hexc('#c8ccd6')
    # frog: fill between stick and hair
    ys = {x: y for x, y in stick}; yh = {x: y for x, y in hair}
    for x in range(19, 29):
        top = ys.get(x, 60) + 1; bot = yh.get(x, 65) if x >= 24 else top + 4
        for y in range(top, bot+1): p[x, y] = hexc('#2e2e38') if y>top else hexc('#5a5a68')
    p[23, ys[23]+3] = hexc('#ffffff')                     # pearl eye
    for y in range(ys[29]+1, yh[29]+1): p[29, y] = hexc('#c8ccd6')  # ferrule
    sparkle(L, 70, 52); sparkle(L, 40, 32)
    return L

def rosin_layer():
    L = Image.new('RGBA', (W, H), (0,0,0,0)); p = L.load()
    x0, x1, y0, y1 = 25, 76, 33, 62
    for i in range(4):                                      # top face
        for x in range(x0+4-i, x1+5-i): p[x, y0-4+i] = hexc('#eef0f5')
    for j in range(4):                                      # right face
        for y in range(y0-3+(3-j)-3+3, y1+1-j): p[x1+1+j, y] = hexc('#9a9eaa')
    rect(p, x0, y0, x1, y1, hexc('#d9dbe2'))
    for y in range(y0, y1+1): p[x0, y] = hexc('#b8bbc6')
    rect(p, x0, y0+2, x1, y0+10, hexc('#15151c'))           # top band
    draw_text(p, 'ROSIN', x0+(x1-x0+1-text_w('ROSIN'))//2, y0+3, hexc('#ffffff'))
    draw_text(p, 'ROWELL', x0+(x1-x0+1-text_w('ROWELL'))//2, y0+14, hexc('#15151c'))
    rect(p, x0, y1-7, x1, y1-2, hexc('#15151c'))            # bottom band
    sparkle(L, 84, 26); sparkle(L, 18, 56)
    return L

def padlock(card):
    p = card.load(); cx = W//2
    body = (cx-8, 43, cx+7, 56)
    for x in range(cx-5, cx+5):                              # shackle
        for y in (35,): p[x, y] = C['lockt']
    for y in range(35, 43): p[cx-6, y] = C['lockt']; p[cx+5, y] = C['lockt']
    rect(p, body[0]-1, body[1]-1, body[2]+1, body[3]+1, C['out'])
    rect(p, *body, C['gold'])
    rect(p, cx-1, 47, cx, 52, C['out'])

items = {'bow': (bow_layer, 'BOW LV2', 'RESONANCE +10', 'WOOD + HAIR'),
         'rosin': (rosin_layer, 'ROSIN LV2', 'SMOOTHNESS +10', 'PINE RESIN')}
out = []
for key, (fn, title, l1, l2) in items.items():
    card = frame(title, l1, l2); outline_and_paste(card, fn(), ox=4)
    lock = frame(title, 'LOCKED', 'MUSIC STREAK 7', locked=True)
    outline_and_paste(lock, fn(), ox=4, silhouette=C['greyd']); padlock(lock)
    for name, im in ((key, card), (key+'_locked', lock)):
        im.save(f'{name}_1x.png'); im.resize((W*SCALE, H*SCALE), Image.NEAREST).save(f'{name}.png')
        out.append(im)
sheet = Image.new('RGBA', (W*4+12, H), C['out'])
for i, im in enumerate(out): sheet.paste(im, (i*(W+4), 0))
sheet.resize((sheet.width*5, H*5), Image.NEAREST).save('preview_sheet.png')
print('ok')
