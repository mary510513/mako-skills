#!/usr/bin/env python3
"""Build a clickable wireframe page from a screens file.

    python wireframe.py <screens.js> <out/index.html> [--title TEXT]

screens.js holds the screens, written with the helpers in assets/wireframe-template.html
(S, H, A, B, F, C, T, D, chip, act, filter). Optional globals: APP (the admin shell's name,
menu and user) and SIZES (device sizes). Open the result in a browser: the list on the left picks
a screen, buttons with a target go to it, and the bar switches device size.
Exit codes: 0 written; 2 usage.
"""
import io
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))


def main(argv):
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding='utf-8')
    title = 'Wireframe'
    if '--title' in argv:
        i = argv.index('--title')
        if i + 1 >= len(argv):
            print(__doc__.strip(), file=sys.stderr)
            return 2
        title = argv[i + 1]
        argv = argv[:i] + argv[i + 2:]
    if len(argv) != 2 or not os.path.isfile(argv[0]):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    t = io.open(os.path.join(HERE, '..', 'assets', 'wireframe-template.html'), encoding='utf-8').read()
    screens = io.open(argv[0], encoding='utf-8').read()
    out = t.replace('/*TITLE*/', title.replace('<', '&lt;'), 1).replace('/*SCREENS*/', screens.replace('</script', '<\\/script'), 1)
    os.makedirs(os.path.dirname(os.path.abspath(argv[1])), exist_ok=True)
    io.open(argv[1], 'w', encoding='utf-8', newline='\n').write(out)
    print(argv[1])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
