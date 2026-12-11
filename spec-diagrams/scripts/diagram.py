#!/usr/bin/env python3
"""Draw a swimlane, a site map, or a UI flow from a JSON file, as a .drawio.svg.

    python diagram.py swimlane|sitemap|uiflow <spec.json> <out.drawio.svg> [--html <preview.html>]

The file is an ordinary SVG, so Markdown, GitHub and browsers show it as it is. It also carries
the diagram as draw.io XML in its `content` attribute, so draw.io (app or app.diagrams.net) opens
it as an editable diagram. Standard library only. The JSON formats are in references/formats.md.
Exit codes: 0 written; 1 the spec does not fit the layout (the message says which item); 2 usage.
"""
import io
import json
import os
import sys
from html import escape

FONT = "font-family=\"'Noto Sans TC','PingFang TC','Microsoft JhengHei',sans-serif\""
ARROW = '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#475569"/></marker></defs>'


class SpecError(Exception):
    pass


def need(ok, msg):
    if not ok:
        raise SpecError(msg)


def q(t):
    return escape(t, quote=True)


def mxfile(did, name, W, H, cells):
    return ('<mxfile host="app.diagrams.net"><diagram id="%s" name="%s"><mxGraphModel grid="1" gridSize="10" page="1" pageWidth="%d" pageHeight="%d" math="0" shadow="0">'
            '<root><mxCell id="0"/><mxCell id="1" parent="0"/>%s</root></mxGraphModel></diagram></mxfile>') % (q(did), q(name), W, H, ''.join(cells))


def svg(mx, title, W, H, body, arrow=True):
    return ('<svg content="%s" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d" %s>\n<title>%s</title>\n%s<rect width="%d" height="%d" fill="#fff"/>\n%s\n</svg>\n'
            % (q(mx), W, H, W, H, FONT, escape(title), ARROW + '\n' if arrow else '', W, H, '\n'.join(body)))


def width(t):
    """Text width in full-width characters: a CJK character is 1, a Latin one about 0.56."""
    return sum(1 if ord(c) > 255 else 0.56 for c in t)


# ---- Swimlane: one column per role, top to bottom ------------------------------------------

CW, RH, BW, BH, TOP = 216, 112, 176, 70, 56
DW, DH = 148, 84
KINDS = {'box': 'b', 'decision': 'd', 'end': 'e', 'other': 's'}


def swimlane(spec):
    lanes = spec['lanes']
    need(lanes, 'lanes is empty')
    N = {}
    for k, v in spec['nodes'].items():
        lane = v['lane']
        if isinstance(lane, str):
            need(lane in lanes, 'node %s: lane "%s" is not in lanes' % (k, lane))
            lane = lanes.index(lane)
        need(0 <= lane < len(lanes), 'node %s: lane %s is out of range' % (k, lane))
        kind = v.get('kind', 'box')
        need(kind in KINDS, 'node %s: kind must be one of %s' % (k, ', '.join(KINDS)))
        text = v['text'] if isinstance(v['text'], list) else [v['text']]
        for t in text:
            need(width(t) <= (7.5 if kind == 'decision' else 12.2), 'node %s: line "%s" is too wide; split it into shorter lines' % (k, t))
        N[k] = (lane, int(v['row']), text, KINDS[kind])
    seen = {}
    for k, v in N.items():
        need((v[0], v[1]) not in seen, 'nodes %s and %s share lane %d, row %d' % (seen.get((v[0], v[1])), k, v[0], v[1]))
        seen[(v[0], v[1])] = k
    rows = max(v[1] for v in N.values()) + 1
    W, H = len(lanes) * CW + 2, TOP + rows * RH + 14
    cx = lambda l: 1 + l * CW + CW / 2
    cy = lambda r: TOP + r * RH + RH / 2 + 4
    size = lambda k: (DW, DH) if N[k][3] == 'd' else (BW, BH)
    occ = set(seen)
    o = []
    for i, l in enumerate(lanes):
        x = 1 + i * CW
        o.append('<rect x="%d" y="1" width="%d" height="%d" fill="%s" stroke="#94a3b8"/>' % (x, CW, H - 2, '#f8fafc' if i % 2 else '#ffffff'))
        o.append('<rect x="%d" y="1" width="%d" height="36" fill="#1e3a5f" stroke="#94a3b8"/>' % (x, CW))
        o.append('<text x="%g" y="25" text-anchor="middle" font-size="%d" font-weight="700" fill="#fff">%s</text>' % (x + CW / 2, 16 if len(l) < 10 else 15, escape(l)))
    labels, mxe = [], []
    for e in spec['edges']:
        a, b = e[0], e[1]
        need(a in N and b in N, 'edge %s -> %s: unknown node' % (a, b))
        lab, how = (e[2] if len(e) > 2 else ''), (e[3] if len(e) > 3 else '')
        (la, ra), (lb, rb) = N[a][:2], N[b][:2]
        (wa, ha), (wb, hb) = size(a), size(b)
        xa, ya, xb, yb = cx(la), cy(ra), cx(lb), cy(rb)
        d = 1 if lb > la else -1
        between = [(l, ra) for l in range(min(la, lb) + 1, max(la, lb))]
        where = 'edge %s -> %s' % (a, b)
        if how == 'L':
            x = xa - CW / 2 + 9
            p = [(xa - wa / 2, ya), (x, ya), (x, yb), (xb - wb / 2, yb)]
            lp = (x + 4, (ya + cy(ra + 1)) / 2, 'start')
        elif how == 'R':
            x = xa + CW / 2 - 9
            p = [(xa + wa / 2, ya), (x, ya), (x, yb), (xb + wb / 2, yb)]
            lp = (xa + wa / 2 + 5, ya - 6, 'start')
        elif how == 'RB':
            x, y = xa + CW / 2 - 9, yb - RH / 2 + 2
            p = [(xa + wa / 2, ya), (x, ya), (x, y), (xb, y), (xb, yb - hb / 2)]
            lp = (xa + wa / 2 + 5, ya - 6, 'start')
        elif how == 'UB':
            p = [(xa, ya - ha / 2), (xa, yb), (xb + wb / 2, yb)]
            lp = (xa + 8, yb + 18, 'middle')
        elif how == 'U':
            y = ya - RH / 2 + 2
            p = [(xa, ya - ha / 2), (xa, y), (xb + 40, y), (xb + 40, yb - hb / 2)]
            lp = ((xa + xb + 40) / 2, y - 5, 'middle')
        elif la == lb:
            need(rb > ra, '%s goes up in the same lane: give it route L, R or U' % where)
            need(not [1 for r in range(ra + 1, rb) if (la, r) in occ], '%s passes through another node: give it route L or R' % where)
            p = [(xa, ya + ha / 2), (xb, yb - hb / 2)]
            lp = (xa + 7, ya + ha / 2 + 15, 'start')
        elif ra == rb:
            need(not set(between) & occ, '%s crosses a node in the same row: move one of them to another row' % where)
            p = [(xa + d * wa / 2, ya), (xb - d * wb / 2, yb)]
            lp = (xa + d * (wa / 2 + 5), ya - 6, 'start' if d > 0 else 'end')
        else:
            need(rb > ra, '%s goes up to another lane: give it route U or UB' % where)
            hv = not (set(between) | {(lb, r) for r in range(ra, rb)}) & occ
            if hv and how != 'V':
                p = [(xa + d * wa / 2, ya), (xb, ya), (xb, yb - hb / 2)]
                lp = (xa + d * (wa / 2 + 5), ya - 6, 'start' if d > 0 else 'end')
            else:
                need(not {(la, r) for r in range(ra + 1, rb)} & occ, '%s has no clear path: give it a route (L, R, RB) or move a node' % where)
                y = yb - RH / 2 + 2
                p = [(xa, ya + ha / 2), (xa, y), (xb, y), (xb, yb - hb / 2)]
                lp = (xa + 7, ya + ha / 2 + 14, 'start')
                if lab:
                    lp = ((xa + xb) / 2, y - 5, 'middle')
        o.append('<polyline points="%s" fill="none" stroke="#475569" stroke-width="1.6" marker-end="url(#a)"/>' % ' '.join('%g,%g' % z for z in p))
        mxe.append((a, b, lab, p))
        if lab:
            labels.append('<text x="%g" y="%g" text-anchor="%s" font-size="13" font-weight="600" fill="#b45309" stroke="#fff" stroke-width="4" paint-order="stroke">%s</text>' % (lp[0], lp[1], lp[2], escape(lab)))
    for k, (l, r, t, kind) in N.items():
        x, y = cx(l), cy(r)
        if kind == 'd':
            o.append('<polygon points="%g,%g %g,%g %g,%g %g,%g" fill="#fef3c7" stroke="#d97706" stroke-width="1.5"/>' % (x, y - DH / 2, x + DW / 2, y, x, y + DH / 2, x - DW / 2, y))
        else:
            f, s, ex = {'b': ('#e0ecfa', '#3b6ea8', ''), 's': ('#f1f5f9', '#64748b', ' stroke-dasharray="5 3"'), 'e': ('#dcfce7', '#15803d', '')}[kind]
            o.append('<rect x="%g" y="%g" width="%d" height="%d" rx="%d" fill="%s" stroke="%s" stroke-width="1.5"%s/>' % (x - BW / 2, y - BH / 2, BW, BH, 22 if kind == 'e' else 7, f, s, ex))
        y0 = y - (len(t) - 1) * 9.5 + 5
        for i, line in enumerate(t):
            o.append('<text x="%g" y="%g" text-anchor="middle" font-size="14.5" fill="#0f172a">%s</text>' % (x, y0 + i * 19, escape(line)))
    STY = {'b': 'rounded=1;arcSize=10;fillColor=#e0ecfa;strokeColor=#3b6ea8;', 's': 'rounded=1;arcSize=10;dashed=1;fillColor=#f1f5f9;strokeColor=#64748b;',
           'e': 'rounded=1;arcSize=32;fillColor=#dcfce7;strokeColor=#15803d;', 'd': 'rhombus;fillColor=#fef3c7;strokeColor=#d97706;'}
    m = []
    for i, l in enumerate(lanes):
        m.append('<mxCell id="lane%d" value="%s" style="swimlane;html=1;startSize=36;fontSize=16;fontColor=#FFFFFF;fillColor=#1e3a5f;strokeColor=#94a3b8;swimlaneFillColor=%s;collapsible=0;" vertex="1" parent="1"><mxGeometry x="%d" y="1" width="%d" height="%d" as="geometry"/></mxCell>'
                 % (i, q(l), '#f8fafc' if i % 2 else '#ffffff', 1 + i * CW, CW, H - 2))
    box = {}
    for k, (l, r, t, kind) in N.items():
        w, h = size(k)
        box[k] = (cx(l) - w / 2, cy(r) - h / 2, w, h)
        m.append('<mxCell id="%s" value="%s" style="%shtml=1;whiteSpace=wrap;fontSize=14;fontColor=#0f172a;" vertex="1" parent="lane%d"><mxGeometry x="%g" y="%g" width="%d" height="%d" as="geometry"/></mxCell>'
                 % (q(k), q('<br>'.join(map(escape, t))), STY[kind], l, box[k][0] - 1 - l * CW, box[k][1] - 1, w, h))
    for i, (a, b, lab, p) in enumerate(mxe):
        f = lambda k, pt: ((pt[0] - box[k][0]) / box[k][2], (pt[1] - box[k][1]) / box[k][3])
        (ex, ey), (nx, ny) = f(a, p[0]), f(b, p[-1])
        pts = ''.join('<mxPoint x="%g" y="%g"/>' % z for z in p[1:-1])
        m.append('<mxCell id="e%d" value="%s" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#475569;strokeWidth=1.6;fontSize=13;fontStyle=1;fontColor=#b45309;labelBackgroundColor=#ffffff;exitX=%.4g;exitY=%.4g;entryX=%.4g;entryY=%.4g;" edge="1" parent="1" source="%s" target="%s"><mxGeometry %srelative="1" as="geometry">%s</mxGeometry></mxCell>'
                 % (i, q(lab), ex, ey, nx, ny, q(a), q(b), 'x="-0.6" ' if lab and len(p) > 2 else '', '<Array as="points">%s</Array>' % pts if pts else ''))
    mx = mxfile(spec.get('id', 'swimlane'), spec['title'], W, H, m)
    return svg(mx, spec['title'], W, H, o + labels), mx


# ---- Site map: a root, entries under it, and columns of pages under each entry -------------

SW, SBW, SBH, SRH = 190, 168, 46, 56
SY0, SY1, SY2, SY3 = 14, 96, 178, 252
SST = {'root': ('#1e3a5f', '#1e3a5f', '#fff', 16), 'ent': ('#1e3a5f', '#1e3a5f', '#fff', 16), 'grp': ('#cbd5e1', '#64748b', '#0f172a', 15),
       'page': ('#e0ecfa', '#3b6ea8', '#0f172a', 14), 'sub': ('#f8fafc', '#94a3b8', '#0f172a', 13)}


def sitemap(spec):
    cols = []   # (entry index, group or None, pages)
    for ei, ent in enumerate(spec['entries']):
        need(ent.get('columns'), 'entry "%s" has no columns' % ent['title'])
        for col in ent['columns']:
            pages = [(p['title'], p.get('path', ''), 1 if p.get('child') else 0) for p in col['pages']]
            need(pages and not pages[0][2], 'entry "%s": a column must start with a page that is not a child' % ent['title'])
            for t, _, lv in pages:
                need(width(t) <= (10.5 if lv else 11.5), 'page "%s" is too long for its box' % t)
            cols.append((ei, col.get('group'), pages))
    W = len(cols) * SW + 12
    cx = lambda i: 6 + i * SW + SW / 2
    boxes, lines = [], []
    root = spec['root']
    boxes.append(('root', W / 2 - 110, SY0, 220, 50, root['title'], root.get('note', ''), 'root'))
    ym = (SY0 + 50 + SY1) / 2
    ecx = {}
    for ei, ent in enumerate(spec['entries']):
        mine = [i for i, c in enumerate(cols) if c[0] == ei]
        x = (cx(mine[0]) + cx(mine[-1])) / 2
        ecx[ei] = x
        boxes.append(('ent%d' % ei, x - 88, SY1, 176, 50, ent['title'], ent.get('note', ''), 'ent'))
        lines.append(('root', 'ent%d' % ei, [(W / 2, SY0 + 50), (W / 2, ym), (x, ym), (x, SY1)]))
    ym = (SY1 + 50 + SY2) / 2
    bottom = 0
    for i, (ei, g, pages) in enumerate(cols):
        x0, par, py, y = 6 + i * SW, 'ent%d' % ei, SY1 + 50, SY2
        if g:
            par, py, y = 'g%d' % i, SY2 + 38, SY3
            boxes.append((par, cx(i) - 74, SY2, 148, 38, g, '', 'grp'))
            lines.append(('ent%d' % ei, par, [(ecx[ei], SY1 + 50), (ecx[ei], ym), (cx(i), ym), (cx(i), SY2)]))
        sub = None
        for j, (t, path, lv) in enumerate(pages):
            x = x0 + 18 + (16 if lv else 0)
            w = SW - 24 - (16 if lv else 0)
            b = ('p%d_%d' % (i, j), x, y, w, SBH, t, path, 'sub' if lv else 'page')
            boxes.append(b)
            if lv:
                lines.append((sub[0], b[0], [(sub[1] + 7, sub[2] + SBH), (sub[1] + 7, y + SBH / 2), (x, y + SBH / 2)]))
            else:
                sub = b
                sx = x0 + 9
                lines.append((par, b[0], [(sx, py), (sx, y + SBH / 2), (x, y + SBH / 2)] if not g else
                              [(cx(i), SY2 + 38), (cx(i), SY2 + 38 + 16), (sx, SY2 + 38 + 16), (sx, y + SBH / 2), (x, y + SBH / 2)]))
            y += SRH
        bottom = max(bottom, y)
    H = bottom + 6
    pos = {b[0]: b for b in boxes}
    o, m = [], []
    for a, b, p in lines:
        o.append('<polyline points="%s" fill="none" stroke="#64748b" stroke-width="1.4"/>' % ' '.join('%g,%g' % z for z in p))
        A, Bx = pos[a], pos[b]
        fr = lambda bx, pt: (min(1, max(0, (pt[0] - bx[1]) / bx[3])), min(1, max(0, (pt[1] - bx[2]) / bx[4])))
        (ex, ey), (nx, ny) = fr(A, p[0]), fr(Bx, p[-1])
        m.append('<mxCell id="l_%s" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=none;strokeColor=#64748b;exitX=%.4g;exitY=%.4g;entryX=%.4g;entryY=%.4g;" edge="1" parent="1" source="%s" target="%s"><mxGeometry relative="1" as="geometry"><Array as="points">%s</Array></mxGeometry></mxCell>'
                 % (b, ex, ey, nx, ny, a, b, ''.join('<mxPoint x="%g" y="%g"/>' % z for z in p[1:-1])))
    for k, x, y, w, h, t, s, st in boxes:
        fill, line, ink, fs = SST[st]
        o.append('<rect x="%g" y="%g" width="%g" height="%g" rx="6" fill="%s" stroke="%s" stroke-width="1.3"/>' % (x, y, w, h, fill, line))
        o.append('<text x="%g" y="%g" text-anchor="middle" font-size="%g" %sfill="%s">%s</text>' % (x + w / 2, y + h / 2 + (-2 if s else 5), fs if len(t) < 11 else 12.5, 'font-weight="700" ' if st in ('root', 'ent', 'grp') else '', ink, escape(t)))
        if s:
            o.append('<text x="%g" y="%g" text-anchor="middle" font-size="11" fill="%s">%s</text>' % (x + w / 2, y + h / 2 + 14, '#dbe6f3' if st in ('root', 'ent') else '#475569', escape(s)))
        v = escape(t) + ('<br><font style="font-size:11px">%s</font>' % escape(s) if s else '')
        m.append('<mxCell id="%s" value="%s" style="rounded=1;arcSize=12;html=1;whiteSpace=wrap;fillColor=%s;strokeColor=%s;fontColor=%s;fontSize=%g;" vertex="1" parent="1"><mxGeometry x="%g" y="%g" width="%g" height="%g" as="geometry"/></mxCell>'
                 % (k, q(v), fill, line, '#FFFFFF' if ink == '#fff' else ink, fs if len(t) < 11 else 12, x, y, w, h))
    mx = mxfile(spec.get('id', 'sitemap'), spec['title'], W, H, m)
    return svg(mx, spec['title'], W, H, o, arrow=False), mx


# ---- UI flow: one card per screen, buttons lead to other screens ---------------------------

UW, GAP, VG, HH, LH, AH, PAD, M = 232, 76, 30, 34, 19, 32, 9, 14
UKIND = {'page': '#1e3a5f', 'dialog': '#b45309', 'result': '#15803d'}


def uiflow(spec):
    P, cards = {}, {}
    for i, col in enumerate(spec['columns']):
        y = M
        for item in col:
            if isinstance(item, (int, float)):   # push the next card down
                y += item
                continue
            k = item['id']
            need(k not in cards, 'card id %s is used twice' % k)
            kind = item.get('kind', 'page')
            need(kind in UKIND, 'card %s: kind must be one of %s' % (k, ', '.join(UKIND)))
            lines = item.get('lines', [])
            acts = [(a['label'], a.get('to', ''), a.get('note', '')) for a in item.get('actions', [])]
            for t in lines:
                need(width(t) <= 17.2, 'card %s: line "%s" is too wide; split it' % (k, t))
            for a in acts:
                need(width(a[0]) <= 15.6, 'card %s: button "%s" is too wide' % (k, a[0]))
                need(width(a[2]) <= 16.5, 'card %s: note "%s" is too wide' % (k, a[2]))
            sub = item.get('sub', '')
            h = HH + (20 if sub else 0) + PAD + len(lines) * LH + (6 if lines and acts else 0) + sum(AH + (16 if a[2] else 0) for a in acts) + PAD - 3
            P[k] = (M + i * (UW + GAP), y, h, i)
            cards[k] = (kind, item['title'], sub, item.get('warn', False), lines, acts)
            y += h + VG
    W = M * 2 + len(spec['columns']) * UW + (len(spec['columns']) - 1) * GAP
    H = max(p[1] + p[2] for p in P.values()) + M
    o, m, ports = [], [], {}
    for k, (kind, title, sub, warn, lines, acts) in cards.items():
        x, y, h, i = P[k]
        col = UKIND[kind]
        o.append('<rect x="%g" y="%g" width="%d" height="%g" rx="8" fill="#fff" stroke="%s" stroke-width="1.6"/>' % (x, y, UW, h, col))
        o.append('<path d="M%g %g v-%d q0 -8 8 -8 h%d q8 0 8 8 v%d z" fill="%s"/>' % (x, y + HH, HH - 8, UW - 16, HH - 8, col))
        o.append('<text x="%g" y="%g" text-anchor="middle" font-size="15" font-weight="700" fill="#fff">%s</text>' % (x + UW / 2, y + 23, escape(title)))
        m.append('<mxCell id="%s" value="%s" style="swimlane;html=1;rounded=1;arcSize=6;startSize=%d;fontSize=15;fontColor=#FFFFFF;fillColor=%s;strokeColor=%s;swimlaneFillColor=#FFFFFF;collapsible=0;" vertex="1" parent="1"><mxGeometry x="%g" y="%g" width="%d" height="%g" as="geometry"/></mxCell>'
                 % (q(k), q(title), HH, col, col, x, y, UW, h))
        yy = y + HH
        if sub:
            bg, ink = ('#fef3c7', '#92400e') if warn else ('#e2e8f0', '#334155')
            o.append('<rect x="%g" y="%g" width="%g" height="20" fill="%s"/>' % (x + .8, yy, UW - 1.6, bg))
            o.append('<text x="%g" y="%g" text-anchor="middle" font-size="12" font-weight="600" fill="%s">%s</text>' % (x + UW / 2, yy + 14.5, ink, escape(sub)))
            m.append('<mxCell id="%s_s" value="%s" style="html=1;fillColor=%s;strokeColor=none;fontSize=12;fontStyle=1;fontColor=%s;" vertex="1" parent="%s"><mxGeometry x="1" y="%g" width="%d" height="20" as="geometry"/></mxCell>'
                     % (q(k), q(sub), bg, ink, q(k), yy - y, UW - 2))
            yy += 20
        yy += PAD
        for t in lines:
            o.append('<text x="%g" y="%g" font-size="12.5" fill="#334155">%s</text>' % (x + 10, yy + 13, escape(t)))
            yy += LH
        if lines:
            m.append('<mxCell id="%s_t" value="%s" style="text;html=1;align=left;verticalAlign=top;spacing=0;fontSize=12;fontColor=#334155;" vertex="1" parent="%s"><mxGeometry x="10" y="%g" width="%d" height="%d" as="geometry"/></mxCell>'
                     % (q(k), q('<br>'.join(map(escape, lines))), q(k), yy - y - len(lines) * LH, UW - 14, len(lines) * LH))
            yy += 6 if acts else 0
        for j, (t, to, goes) in enumerate(acts):
            o.append('<rect x="%g" y="%g" width="%d" height="26" rx="5" fill="#e0ecfa" stroke="#3b6ea8"/>' % (x + 9, yy, UW - 18))
            o.append('<text x="%g" y="%g" text-anchor="middle" font-size="13" font-weight="600" fill="#0f172a">%s</text>' % (x + UW / 2, yy + 17.5, escape(t)))
            m.append('<mxCell id="%s_%d" value="%s" style="rounded=1;arcSize=18;html=1;fillColor=#e0ecfa;strokeColor=#3b6ea8;fontSize=13;fontStyle=1;fontColor=#0f172a;" vertex="1" parent="%s"><mxGeometry x="9" y="%g" width="%d" height="26" as="geometry"/></mxCell>'
                     % (q(k), j, q(t), q(k), yy - y, UW - 18))
            ports[(k, j)] = (x + UW - 9, yy + 13)
            yy += AH
            if goes:
                gc, gt = ('#b45309', goes[1:]) if goes[0] == '?' else ('#15803d', '→ ' + goes)
                o.append('<text x="%g" y="%g" text-anchor="middle" font-size="11.5" fill="%s">%s</text>' % (x + UW / 2, yy + 7, gc, escape(gt)))
                m.append('<mxCell id="%s_%dg" value="%s" style="text;html=1;align=center;verticalAlign=middle;spacing=0;fontSize=11;fontColor=%s;" vertex="1" parent="%s"><mxGeometry x="9" y="%g" width="%d" height="14" as="geometry"/></mxCell>'
                         % (q(k), j, q(gt), gc, q(k), yy - y - 4, UW - 18))
                yy += 16
    E = [(k, j, t) for k, it in cards.items() for j, a in enumerate(it[5]) for t in ([a[1]] if isinstance(a[1], str) else a[1]) if t]
    for e in E:
        need(e[2] in P, 'card %s: button %d goes to unknown card %s' % (e[0], e[1] + 1, e[2]))
    for g in range(len(spec['columns']) - 1):
        ge = [e for e in E if P[e[0]][3] == g]
        for e in ge:
            need(P[e[2]][3] in (g, g + 1), 'card %s: a button may lead only to its own column or the next one, not to %s' % (e[0], e[2]))
        end = lambda e: P[e[2]][1] + 17
        down = sorted([e for e in ge if end(e) >= ports[e[:2]][1]], key=lambda e: -ports[e[:2]][1])
        up = sorted([e for e in ge if end(e) < ports[e[:2]][1]], key=lambda e: ports[e[:2]][1])
        order = []   # one vertical line per button
        for e in up + down:
            if e[:2] not in order:
                order.append(e[:2])
        step = min(13, (GAP - 30) / max(1, len(order)))
        x0 = M + g * (UW + GAP) + UW
        for e in ge:
            tx = x0 + 12 + order.index(e[:2]) * step
            px, py = ports[e[:2]]
            X, Y, h, ti = P[e[2]]
            ex = X if ti == g + 1 else X + UW
            pts = [(px, py), (tx, py), (tx, Y + 17), (ex, Y + 17)]
            o.append('<polyline points="%s" fill="none" stroke="#475569" stroke-width="1.6" marker-end="url(#a)"/>' % ' '.join('%g,%g' % z for z in pts))
            m.append('<mxCell id="e_%s_%d_%s" style="edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor=#475569;strokeWidth=1.6;exitX=1;exitY=0.5;entryX=%d;entryY=%.4g;" edge="1" parent="1" source="%s_%d" target="%s"><mxGeometry relative="1" as="geometry"><Array as="points"><mxPoint x="%g" y="%g"/><mxPoint x="%g" y="%g"/></Array></mxGeometry></mxCell>'
                     % (q(e[0]), e[1], q(e[2]), 0 if ti == g + 1 else 1, 17 / h, q(e[0]), e[1], q(e[2]), tx, py, tx, Y + 17))
    for e in [e for e in E if P[e[0]][3] == len(spec['columns']) - 1]:
        need(False, 'card %s is in the last column, which has no space for arrows: move %s to a new column after it' % (e[0], e[2]))
    mx = mxfile(spec.get('id', 'uiflow'), spec['title'], W, H, m)
    return svg(mx, spec['title'], W, H, o), mx


def main(argv):
    for f in (sys.stdout, sys.stderr):
        f.reconfigure(encoding='utf-8')
    kinds = {'swimlane': swimlane, 'sitemap': sitemap, 'uiflow': uiflow}
    if len(argv) < 3 or argv[0] not in kinds or (len(argv) > 3 and (len(argv) != 5 or argv[3] != '--html')):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    spec = json.load(io.open(argv[1], encoding='utf-8'))
    try:
        out, mx = kinds[argv[0]](spec)
    except SpecError as e:
        print('%s: %s' % (argv[1], e), file=sys.stderr)
        return 1
    d = os.path.dirname(os.path.abspath(argv[2]))
    os.makedirs(d, exist_ok=True)
    io.open(argv[2], 'w', encoding='utf-8', newline='\n').write(out)
    if len(argv) == 5:
        # The same diagram in draw.io's own viewer, to check that it opens as an editable diagram.
        page = ('<!DOCTYPE html><meta charset="utf-8"><body style="margin:8px"><div class="mxgraph" data-mxgraph="%s"></div>'
                '<script src="https://viewer.diagrams.net/js/viewer-static.min.js"></script>') % q(json.dumps({'xml': mx, 'nav': False, 'resize': False}))
        io.open(argv[4], 'w', encoding='utf-8', newline='\n').write(page)
    print(argv[2])
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
