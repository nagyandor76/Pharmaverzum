"""Builds Prototipus/pharmaverzum-demo.html from the template and embedded assets.

Usage:  python Prototipus/src/build.py
"""
import base64, os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'pharmaverzum-demo.html')


def b64(name):
    return base64.b64encode(open(os.path.join(HERE, name), 'rb').read()).decode()


html = open(os.path.join(HERE, 'pharmaverzum-demo.src.html'), encoding='utf-8').read()
repl = {
    '{{FONT_LATIN}}': b64('mont-latin.woff2'),
    '{{FONT_LATINEXT}}': b64('mont-latinext.woff2'),
    '{{LOGO}}': 'data:image/png;base64,' + b64('logo_s.png'),
    '{{MAP}}': open(os.path.join(HERE, 'map.json'), encoding='utf-8').read(),
}
for k, v in repl.items():
    assert k in html, k
    html = html.replace(k, v)
open(OUT, 'w', encoding='utf-8', newline='\n').write(html)
print('ok', os.path.getsize(OUT), 'bytes ->', os.path.normpath(OUT))
