#!/usr/bin/env python3
"""Builds one player's app as a self-contained folder: dist/<player>/ with index.html (all JS inlined,
for hosts that block ES modules such as Claude artifacts), css, fonts, icons and manifest.json.
Usage (from anywhere): python3 tools/build.py yanchi|mariam [OUT.html]
The player is chosen here, at build time: the core (js/app.js, engine, storage, icons, css) is shared,
and only the config, the portrait and the manifest/icons differ. The unbuilt repo root is YANCHI's PWA."""
import base64, re, shutil, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLAYERS = {
    'yanchi': {'config': 'js/config.js', 'sprite': 'js/sprite.js', 'manifest': 'manifest.json', 'icons': 'icons'},
    'mariam': {'config': 'players/mariam/config.js', 'sprite': 'players/mariam/sprite.js',
               'manifest': 'players/mariam/manifest.json', 'icons': 'players/mariam/icons'},
}
CORE = ['js/engine.js', 'js/songs.js', 'js/storage.js', 'js/icons.js', 'js/sync.js', 'js/sky.js', 'js/tracker.js', 'js/app.js']


def config_value(src, key):
    m = re.search(rf"^  {key}: (['\"])(.*?)\1,$", src, re.M)
    return m.group(2) if m else None


def inline_html(player):
    p = PLAYERS[player]
    order = ['shared/band.js', p['config'], *CORE[:3], p['sprite'], *CORE[3:]]
    parts = []
    for path in order:
        src = (ROOT / path).read_text()
        src = re.sub(r"^import\s[\s\S]*?from\s+'[^']+';\n", '', src, flags=re.M)
        src = re.sub(r'^export\s+(default\s+)?', '', src, flags=re.M)
        parts.append(f'// ---- {Path(path).name} ----\n{src}')
    js = '(() => {\n' + '\n'.join(parts) + '\n})();'
    html = (ROOT / 'index.html').read_text()
    cfg = (ROOT / p['config']).read_text()
    name, desc = config_value(cfg, 'APP_NAME'), config_value(cfg, 'DESCRIPTION')
    html = html.replace('<title>GAMIFIER</title>', f'<title>{name}</title>')
    html = html.replace('content="GAMIFIER"', f'content="{name}"')
    html = html.replace('''content="YANCHI's real-life RPG habit logger"''', f'content="{desc}"')
    winter = bool(re.search(r"^  THEME: 'winter',$", cfg, re.M))
    if not winter:
        html = html.replace(' winter">', '">').replace('<link rel="stylesheet" href="css/winter.css">\n', '')
        html = html.replace('#4f9fe0', '#7a7a7a').replace('#070b22', '#101014')
    if not re.search(r'^  AUTO_DARK: true,$', cfg, re.M):
        html = html.replace('class="auto-dark winter"', 'class="winter"').replace(' class="auto-dark"', '')
        html = re.sub(r'<meta name="theme-color"[^>]*dark\)">\n', '', html)
        html = html.replace(' media="(prefers-color-scheme: light)"', '')
    # The stylesheet and fonts go inside the page too: some viewers (Claude artifacts on older iOS) load the
    # page but not the files next to it, which left the app unstyled.
    css = (ROOT / 'css' / 'style.css').read_text()
    for font in ('press-start-2p', 'pixelify-sans', 'press-start-2p-cyrillic', 'pixelify-sans-cyrillic'):
        data = base64.b64encode((ROOT / 'fonts' / f'{font}.woff2').read_bytes()).decode()
        css = css.replace(f"url('../fonts/{font}.woff2')", f"url(data:font/woff2;base64,{data})")
    assert '../fonts/' not in css
    html = re.sub(r'<link rel="preload" href="fonts/[^"]+" as="font"[^>]*>\n', '', html)
    html = html.replace('<link rel="stylesheet" href="css/style.css">', '<style>\n' + css + '</style>')
    if winter:
        extra = (ROOT / 'css' / 'winter.css').read_text()
        for path, mime in (('fonts/silkscreen.woff2', 'font/woff2'), ('img/winter-day.png', 'image/png'), ('img/winter-dusk.png', 'image/png'), ('img/winter-night.png', 'image/png')):
            data = base64.b64encode((ROOT / path).read_bytes()).decode()
            extra = extra.replace(f"url('../{path}')", f'url(data:{mime};base64,{data})')
        assert "url('../" not in extra
        html = html.replace('<link rel="stylesheet" href="css/winter.css">', '<style>\n' + extra + '</style>')
    songs = (ROOT / 'css' / 'songs.css').read_text()
    html = html.replace('<link rel="stylesheet" href="css/songs.css">', '<style>\n' + songs + '</style>')
    for path in sorted(ROOT.glob('img/skill-*.png')):
        data = base64.b64encode(path.read_bytes()).decode()
        js = js.replace(f"'img/{path.name}'", f"'data:image/png;base64,{data}'")
    if 'img/portrait.png' in js:
        data = base64.b64encode((ROOT / 'img' / 'portrait.png').read_bytes()).decode()
        js = js.replace('src="img/portrait.png"', f'src="data:image/png;base64,{data}"')
    return html.replace('<script type="module" src="js/app.js"></script>',
                        '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>')


def build(player, out=None):
    if out:
        Path(out).write_text(inline_html(player))
        return Path(out)
    p = PLAYERS[player]
    dist = ROOT / 'dist' / player
    shutil.rmtree(dist, ignore_errors=True)
    (dist / 'css').mkdir(parents=True)
    (dist / 'index.html').write_text(inline_html(player))
    shutil.copy(ROOT / 'css' / 'style.css', dist / 'css' / 'style.css')
    shutil.copytree(ROOT / 'fonts', dist / 'fonts')
    shutil.copytree(ROOT / p['icons'], dist / 'icons')
    shutil.copy(ROOT / p['manifest'], dist / 'manifest.json')
    return dist


if __name__ == '__main__':
    if len(sys.argv) < 2 or sys.argv[1] not in PLAYERS:
        sys.exit(f'usage: build.py {"|".join(PLAYERS)} [OUT.html]')
    print(build(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None))
