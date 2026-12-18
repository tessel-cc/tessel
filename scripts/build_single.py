#!/usr/bin/env python3
"""Build dist/tessel.html: the whole site in one self-contained file.

Stylesheets, scripts and fonts are inlined (fonts as base64 data URIs), so the
file opens straight from disk with no server and makes no network requests.

    python3 scripts/build_single.py            # writes dist/tessel.html
    python3 scripts/build_single.py --zip      # also writes dist/tessel-site.zip

The one-file build has no Connect wallet: the Privy bundle in
assets/vendor/privy/ is loaded on demand, so the button shows a short notice
there. The zip carries the whole assets/ folder, wallet included; serve it
over http(s) to use it.
"""
import base64
import pathlib
import re
import sys
import zipfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'


def font_uri(match):
    data = base64.b64encode((ROOT / 'assets/fonts' / match.group(1)).read_bytes()).decode()
    return f'url("data:font/woff2;base64,{data}")'


def inline_css(match):
    text = (ROOT / match.group(1)).read_text()
    text = re.sub(r'url\("\.\./fonts/([^"]+\.woff2)"\)', font_uri, text)
    if '../fonts/' in text:
        raise SystemExit(f'unresolved font in {match.group(1)}')
    return '<style>\n' + text + '\n</style>'


def inline_js(match):
    text = (ROOT / match.group(1)).read_text()
    text = re.sub(r'</script', r'<\\/script', text, flags=re.I)  # keep the tag open
    return '<script>\n' + text + '\n</script>'


def inline_icon(match):
    data = base64.b64encode((ROOT / match.group(2)).read_bytes()).decode()
    return f'{match.group(1)}href="data:image/png;base64,{data}"'


def build():
    html = (ROOT / 'index.html').read_text()
    html = re.sub(r'\s*<link rel="preload"[^>]*as="font"[^>]*>', '', html)  # fonts are embedded
    html = re.sub(r'(<link rel="(?:icon|apple-touch-icon)"[^>]*?)href="(assets/[^"]+\.png)"', inline_icon, html)  # small PNG icons
    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', inline_css, html)
    html = re.sub(r'<script src="([^"]+)"></script>', inline_js, html)
    left = re.findall(r'(?:href|src)="assets/[^"]+"', html)
    if left:
        raise SystemExit(f'not inlined: {left}')
    DIST.mkdir(exist_ok=True)
    out = DIST / 'tessel.html'
    out.write_text(html)
    print(f'wrote {out.relative_to(ROOT)} ({len(html) / 1024:.0f} KB)')


def zip_site():
    out = DIST / 'tessel-site.zip'
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.write(ROOT / 'index.html', 'index.html')
        for f in sorted((ROOT / 'assets').rglob('*')):
            if f.is_file():
                z.write(f, f.relative_to(ROOT).as_posix())
    print(f'wrote {out.relative_to(ROOT)} ({out.stat().st_size / 1024:.0f} KB)')


if __name__ == '__main__':
    build()
    if '--zip' in sys.argv:
        zip_site()
