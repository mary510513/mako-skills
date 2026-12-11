#!/usr/bin/env python3
"""Screenshot an SVG or HTML file to PNG with the Chrome or Edge already installed, to look at it.

    python render.py <in.svg|in.html> <out.png> [--size WIDTHxHEIGHT] [--hash ID]

An SVG is shot at the size in its width and height. An HTML page defaults to 1440x900. --hash opens
in.html#ID, for example one wireframe screen. Standard library only; nothing is downloaded.
Exit codes: 0 written; 1 no browser found or the screenshot failed; 2 usage.
"""
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

CANDIDATES = [
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
]


def browser():
    for c in [os.environ.get('CHROME_PATH', '')] + CANDIDATES:
        if c and os.path.isfile(c):
            return c
    for name in ('google-chrome', 'chromium', 'chromium-browser', 'msedge', 'chrome'):
        found = shutil.which(name)
        if found:
            return found
    return None


def main(argv):
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding='utf-8')
    args = list(argv)
    opt = {}
    for flag in ('--size', '--hash'):
        if flag in args:
            i = args.index(flag)
            if i + 1 >= len(args):
                print(__doc__.strip(), file=sys.stderr)
                return 2
            opt[flag] = args[i + 1]
            del args[i:i + 2]
    if len(args) != 2:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    src, out = Path(args[0]).resolve(), Path(args[1]).resolve()
    if not src.is_file():
        print('not a file: %s' % src, file=sys.stderr)
        return 2
    w, h = 1440, 900
    if src.suffix.lower() == '.svg':
        head = src.read_text(encoding='utf-8')[:200000]
        m = re.search(r'<svg\b[^>]*?\swidth="([\d.]+)"[^>]*?\sheight="([\d.]+)"', head, re.S)
        if m:
            w, h = int(float(m.group(1))) + 1, int(float(m.group(2))) + 1
    if '--size' in opt:
        m = re.fullmatch(r'(\d+)x(\d+)', opt['--size'])
        if not m:
            print('--size is WIDTHxHEIGHT, for example 1024x768', file=sys.stderr)
            return 2
        w, h = int(m.group(1)), int(m.group(2))
    exe = browser()
    if not exe:
        print('No Chrome, Edge or Chromium found. Install one, or set CHROME_PATH to its executable.', file=sys.stderr)
        return 1
    url = src.as_uri() + ('#' + opt['--hash'] if '--hash' in opt else '')
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as profile:
        cmd = [exe, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
               '--user-data-dir=' + profile, '--force-device-scale-factor=1', '--virtual-time-budget=3000',
               '--window-size=%d,%d' % (w, h), '--screenshot=' + str(out), url]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    if not out.is_file():
        print('The browser wrote no screenshot (exit %s): %s' % (r.returncode, (r.stderr or '').strip()[-800:]), file=sys.stderr)
        return 1
    print(out)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
