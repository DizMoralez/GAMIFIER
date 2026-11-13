#!/usr/bin/env python3
"""Builds one self-contained HTML file for hosts that block ES modules (Claude artifacts).
Usage: python3 tools/build_artifact.py OUT.html   (run from the v1 folder)"""
import re, sys
order = ['config', 'engine', 'storage', 'sprite', 'icons', 'app']
parts = []
for name in order:
    src = open(f'js/{name}.js').read()
    src = re.sub(r"^import\s[\s\S]*?from\s+'[^']+';\n", '', src, flags=re.M)
    src = re.sub(r'^export\s+(default\s+)?', '', src, flags=re.M)
    parts.append(f'// ---- {name}.js ----\n{src}')
js = '(() => {\n' + '\n'.join(parts) + '\n})();'
html = open('index.html').read()
html = html.replace('<script type="module" src="js/app.js"></script>', '<script>\n' + js.replace('</script', '<\\/script') + '\n</script>')
open(sys.argv[1], 'w').write(html)
