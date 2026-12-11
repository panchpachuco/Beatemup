#!/usr/bin/env python3
"""Cut sprite frames out of the source sheets in art/source and build
per-character atlases in assets/sprites (PNG + JSON).

Each frame is cut from its grid cell, the dark sheet background and grid
lines are removed, soft glows are turned into partial alpha, and the result
is trimmed. Frame offsets are stored relative to an anchor point: the
horizontal centre of the cell and the feet line of the character, so that
animations keep the alignment the artist gave them inside the cells.

Usage: python3 tools/extract.py
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'art', 'source')
OUT = os.path.join(ROOT, 'assets', 'sprites')
META = os.path.join(ROOT, 'tools', 'meta')
os.makedirs(OUT, exist_ok=True)
os.makedirs(META, exist_ok=True)

_sheets = {}


def sheet(name):
    if name not in _sheets:
        _sheets[name] = np.asarray(Image.open(os.path.join(SRC, name + '.jpg')).convert('RGB')).astype(np.float32)
    return _sheets[name]


def remove_lines(a, bg):
    """Paint thin grey grid lines that run across a cell with the background."""
    mx = a.max(2)
    mn = a.min(2)
    line = ((mx - mn) < 24) & (mx > bg.max() + 14) & (mx < 120)
    h, w = line.shape

    def shifted(m, dy, dx):
        out = np.zeros_like(m)
        ys = slice(max(0, dy), h + min(0, dy))
        yd = slice(max(0, -dy), h + min(0, -dy))
        xs = slice(max(0, dx), w + min(0, dx))
        xd = slice(max(0, -dx), w + min(0, -dx))
        out[ys, xs] = m[yd, xd]
        return out

    # a grid line pixel has background (not line) 4px away on both sides
    near_bg = np.abs(a - bg).max(2) < 16
    thin_h = line & shifted(near_bg, 4, 0) & shifted(near_bg, -4, 0)
    thin_v = line & shifted(near_bg, 0, 4) & shifted(near_bg, 0, -4)
    rows = np.where(thin_h.mean(1) > 0.12)[0]
    cols = np.where(thin_v.mean(0) > 0.12)[0]
    for r in rows:
        for rr in range(max(0, r - 2), min(h, r + 3)):
            m = line[rr] & (thin_h[max(0, r - 1):r + 2].any(0) | (np.abs(a[rr] - bg).max(1) < 60))
            a[rr][m] = bg
    for c in cols:
        for cc in range(max(0, c - 2), min(w, c + 3)):
            m = line[:, cc] & (thin_v[:, max(0, c - 1):c + 2].any(1) | (np.abs(a[:, cc] - bg).max(1) < 60))
            a[:, cc][m] = bg
    return a


GLOBAL_BG = np.array([22.0, 23.0, 28.0])


def cutout(a, glow=True, tol=20, min_comp=25, holes=True):
    """Return RGBA float array with the background removed."""
    a = a.copy()
    h, w, _ = a.shape
    border = np.concatenate([a[:3].reshape(-1, 3), a[-3:].reshape(-1, 3), a[:, :3].reshape(-1, 3), a[:, -3:].reshape(-1, 3)])
    dark = border[np.abs(border - GLOBAL_BG).max(1) < 14]
    bg = np.median(dark, 0) if len(dark) > 20 else GLOBAL_BG
    a = remove_lines(a, bg)
    d = np.abs(a - bg).max(2)
    near = d < tol
    # erode first so the flood cannot leak through thin gaps in the outline
    er = ndimage.binary_erosion(near, iterations=2, border_value=1)
    lab, n = ndimage.label(er)
    edge_labels = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))) - {0}
    reached = np.isin(lab, list(edge_labels))
    bgmask = ndimage.binary_dilation(reached, iterations=3) & near
    # enclosed background holes (between legs, wing gaps...)
    very = d < min(tol, 7)
    hl, hn = ndimage.label(very & ~bgmask)
    if hn and holes:
        sizes = ndimage.sum(np.ones_like(d), hl, range(1, hn + 1))
        big = np.where(sizes > 400)[0] + 1
        bgmask |= np.isin(hl, big)
    core = ~bgmask
    # drop specks
    cl, cn = ndimage.label(core)
    if cn:
        sizes = ndimage.sum(np.ones_like(d), cl, range(1, cn + 1))
        bright = ndimage.maximum(a.max(2), cl, range(1, cn + 1))
        objs = ndimage.find_objects(cl)
        total = sizes.sum()
        keep = []
        for k in range(cn):
            sl = objs[k]
            hh = sl[0].stop - sl[0].start
            ww = sl[1].stop - sl[1].start
            if not (sizes[k] >= min_comp or (sizes[k] >= 4 and bright[k] > 150)):
                continue
            if (ww <= 9 and hh >= 18) or (hh <= 9 and ww >= 18):
                continue  # grid line remnant
            touches = sl[1].start <= 1 or sl[1].stop >= w - 1
            if touches and sizes[k] < 0.06 * total:
                continue  # bleed from the neighbouring cell
            keep.append(k + 1)
        core = np.isin(cl, keep)
    core = ndimage.binary_dilation(core, iterations=1)
    alpha = core.astype(np.float32)
    rgb = a.copy()
    if glow:
        lum = a.max(2)
        bgl = bg.max()
        ga = np.clip((lum - bgl - 12) / (255 - bgl) * 1.8, 0, 1)
        ga[core] = 0
        ga[ga < 0.06] = 0
        sel = ga > 0
        aa = ga[sel][:, None]
        rgb[sel] = np.clip((a[sel] - bg * (1 - aa)) / aa, 0, 255)
        alpha = np.maximum(alpha, ga)
    out = np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8)
    return out


def bbox(rgba):
    al = rgba[:, :, 3] > 8
    ys, xs = np.where(al)
    if len(xs) == 0:
        return None
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


class Atlas:
    def __init__(self, name, scale=1.0, tol=14, holes=True):
        self.tol = tol
        self.holes = holes
        self.name = name
        self.scale = scale
        self.frames = []  # (img, ox, oy)
        self.anims = {}

    def add_anim(self, anim, cells, sheet_name, foot=None, glow=True, inset=6, anchors=None, tol=None):
        tol = tol or self.tol
        """cells: list of (x0, y0, x1, y1) in sheet pixels. Anchor = cell centre-x, foot line y.
        foot: y (sheet px) of feet line, default bottom of cell minus inset."""
        s = sheet(sheet_name)
        idx = []
        for i, (x0, y0, x1, y1) in enumerate(cells):
            cx0, cy0, cx1, cy1 = x0 + inset, y0 + inset, x1 - inset, y1 - inset
            sub = s[cy0:cy1, cx0:cx1]
            rgba = cutout(sub, glow=glow, tol=tol, holes=self.holes)
            bb = bbox(rgba)
            ax = (anchors[i] if anchors else (x0 + x1) / 2) - cx0
            ay = (foot if foot is not None else y1 - inset) - cy0
            if bb is None:
                img = np.zeros((2, 2, 4), np.uint8)
                ox, oy = 0, 0
            else:
                bx0, by0, bx1, by1 = bb
                img = rgba[by0:by1, bx0:bx1]
                ox, oy = bx0 - ax, by0 - ay
            pil = Image.fromarray(img, 'RGBA')
            idx.append(len(self.frames))
            self.frames.append((pil, round(ox), round(oy)))
        self.anims[anim] = idx

    def save(self):
        # simple shelf packing
        maxw = 2048
        x = y = rowh = 0
        places = []
        order = sorted(range(len(self.frames)), key=lambda i: -self.frames[i][0].height)
        pos = {}
        for i in order:
            im = self.frames[i][0]
            if x + im.width + 2 > maxw:
                x = 0
                y += rowh + 2
                rowh = 0
            pos[i] = (x, y)
            x += im.width + 2
            rowh = max(rowh, im.height)
        H = y + rowh
        W = maxw if H > 0 else 1
        used_w = max(pos[i][0] + self.frames[i][0].width for i in pos)
        atlas = Image.new('RGBA', (used_w, H), (0, 0, 0, 0))
        frames = []
        for i, (im, ox, oy) in enumerate(self.frames):
            px, py = pos[i]
            atlas.paste(im, (px, py))
            frames.append([px, py, im.width, im.height, ox, oy])
        atlas.save(os.path.join(OUT, self.name + '.webp'), quality=88, alpha_quality=90, method=6)
        meta = {'frames': frames, 'anims': self.anims, 'scale': self.scale}
        with open(os.path.join(META, self.name + '.json'), 'w') as f:
            json.dump(meta, f, separators=(',', ':'))
        print(f'{self.name}: {len(frames)} frames, atlas {atlas.size}')


def grid(xs, y0, y1, cols):
    return [(xs[c], y0, xs[c + 1], y1) for c in cols]


def even(x0, x1, n):
    return [round(x0 + (x1 - x0) * i / n) for i in range(n + 1)]


def split_band(sheet_name, x0, x1, y0, y1, n):
    """Split a gridless band into n frames using empty column gaps."""
    s = sheet(sheet_name)
    sub = s[y0 + 10:y1 - 10, x0:x1]
    bg = np.median(sub[:4].reshape(-1, 3), 0)
    d = np.abs(sub - bg).max(2) > 40
    prof = d.sum(0)
    filled = prof > 3
    # find runs
    runs = []
    i = 0
    W = len(prof)
    while i < W:
        if filled[i]:
            j = i
            while j < W and filled[j]:
                j += 1
            runs.append([i, j])
            i = j
        else:
            i += 1
    # merge runs separated by tiny gaps until n remain
    while len(runs) > n:
        gaps = [runs[k + 1][0] - runs[k][1] for k in range(len(runs) - 1)]
        k = int(np.argmin(gaps))
        runs[k][1] = runs[k + 1][1]
        del runs[k + 1]
    cells = []
    for k, (a, b) in enumerate(runs):
        left = (runs[k - 1][1] + a) // 2 if k > 0 else max(0, a - 10)
        right = (b + runs[k + 1][0]) // 2 if k < len(runs) - 1 else min(W, b + 10)
        cells.append((x0 + left, y0, x0 + right, y1))
    return cells


def legs_anchor(sheet_name, cell, frac=0.22):
    """x of the character's legs (dark, unsaturated pixels near the bottom)."""
    s = sheet(sheet_name)
    x0, y0, x1, y1 = cell
    sub = s[y0:y1, x0:x1]
    h = sub.shape[0]
    part = sub[int(h * (1 - frac) - 12):h - 12]
    bg = np.median(sub[:4].reshape(-1, 3), 0)
    mx = part.max(2)
    mn = part.min(2)
    m = (np.abs(part - bg).max(2) > 22) & (mx < 170) & ((mx - mn) < 90)
    ys, xs = np.where(m)
    if len(xs) < 20:
        return (x0 + x1) / 2
    return x0 + float(np.median(xs))


def build_hero():
    a = Atlas('hero', tol=9, holes=False)
    S = 'hero'
    xs = even(612, 2163, 7)
    a.add_anim('idle', grid(xs, 41, 276, range(5)), S, foot=262)
    a.add_anim('run', grid(xs, 276, 518, range(7)), S, foot=505)
    a.add_anim('jump', grid(xs, 518, 764, range(5)), S, foot=752)
    bounds = {'slash': [598, 830, 1140, 1410, 1768, 2034, 2290], 'fire': [598, 830, 1095, 1412, 1768, 2034, 2290]}
    for anim, y0, y1, foot in (('slash', 764, 1009, 1000), ('fire', 1009, 1254, 1245)):
        cells = grid(bounds[anim], y0, y1, range(6))
        anchors = [legs_anchor(S, c) for c in cells]
        a.add_anim(anim, cells, S, foot=foot, anchors=anchors, inset=2, tol=13)
    cells = grid(even(613, 2000, 6), 1254, 1493, range(6))
    a.add_anim('power', cells, S, foot=1480, tol=18)
    a.save()


def build_bat_demon():
    S = 'bat_demon'
    bat = Atlas('bat', scale=0.8)
    xs = even(544, 2177, 8)
    bat.add_anim('fly', grid(xs, 81, 231, range(8)), S)
    bat.add_anim('attack', grid(xs, 231, 381, range(4)), S)
    bat.add_anim('hurt', grid(xs, 231, 381, range(4, 6)), S)
    bat.add_anim('death', grid(xs, 231, 381, range(6, 8)), S)
    bat.save()

    dm = Atlas('demon', scale=1.7)
    xs = even(543, 2175, 6)
    rows = [463, 671, 878, 1085, 1293, 1493]
    dm.add_anim('idle', grid(xs, rows[0], rows[1], range(6)), S)
    dm.add_anim('cast', grid(xs, rows[1], rows[2], range(6)), S)
    dm.add_anim('breath', grid(xs, rows[2], rows[3], range(6)), S)
    dm.add_anim('claw', grid(xs, rows[3], rows[4], range(3)), S)
    dm.add_anim('shield', grid(xs, rows[3], rows[4], [3]), S)
    dm.add_anim('roar', grid(xs, rows[3], rows[4], [4]), S)
    dm.add_anim('hurt', grid(xs, rows[3], rows[4], [5]), S)
    dm.add_anim('death', grid(xs, rows[4], rows[5], range(5)), S)
    dm.save()


def two_row(atlas, S, xs, r0, r1, r2, top, bottom):
    for name, cols in top:
        atlas.add_anim(name, grid(xs, r0, r1, cols), S)
    for name, cols in bottom:
        atlas.add_anim(name, grid(xs, r1, r2, cols), S)


def build_enemies1():
    S = 'enemies1'
    xs = even(679, 2039, 6)
    sp = Atlas('spider', 0.85)
    two_row(sp, S, xs, 49, 214, 379, [('walk', range(6))], [('attack', range(2)), ('death', range(2, 6))])
    sp.save()
    py = Atlas('pyromancer')
    two_row(py, S, xs, 417, 582, 747, [('walk', range(4)), ('windup', range(4, 6))], [('cast', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    py.save()
    ga = Atlas('gargoyle')
    two_row(ga, S, xs, 785, 950, 1114, [('perch', range(2)), ('fly', range(2, 6))], [('attack', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    ga.save()
    go = Atlas('golem', 1.25)
    two_row(go, S, xs, 1153, 1317, 1482, [('walk', range(4)), ('smash', range(4, 6))], [('burst', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    go.save()


def build_enemies2():
    S = 'enemies2'
    xs = even(679, 2039, 8)
    mi = Atlas('mimic')
    two_row(mi, S, xs, 39, 207, 376, [('idle', [0]), ('wake', range(1, 6))], [('attack', range(4)), ('death', range(4, 7))])
    mi.save()
    ar = Atlas('armor', 1.1)
    two_row(ar, S, xs, 411, 580, 748, [('walk', range(6))], [('attack', range(4)), ('death', range(4, 7))])
    ar.save()
    ey = Atlas('eye', 0.9)
    two_row(ey, S, xs, 783, 951, 1120, [('fly', range(3)), ('charge', range(3, 6))], [('shoot', [0]), ('hurt', [4]), ('death', range(5, 7))])
    # laser frame spans two cells; anchor at the eye (first cell centre)
    ey.add_anim('laser', [(xs[1], 951, xs[3], 1120)], S, anchors=[(xs[1] + xs[2]) / 2])
    ey.add_anim('after', grid(xs, 951, 1120, [3]), S)
    ey.save()
    im = Atlas('imp', 0.85)
    two_row(im, S, xs, 1155, 1324, 1492, [('fly', range(2)), ('spit', range(2, 6))], [('dive', range(4)), ('death', range(4, 6))])
    im.save()


def build_enemies3():
    S = 'enemies3'
    xs = even(821, 1897, 6)
    gh = Atlas('ghost')
    two_row(gh, S, xs, 51, 217, 383, [('fly', range(3)), ('fade', range(3, 6))], [('scream', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    gh.save()
    ar = Atlas('archer')
    two_row(ar, S, xs, 419, 584, 750, [('walk', range(2)), ('aim', range(2, 6))], [('shoot', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    ar.save()
    ra = Atlas('rat')
    two_row(ra, S, xs, 786, 952, 1118, [('walk', range(3)), ('cast', range(3, 6))], [('cloud', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    ra.save()
    cu = Atlas('cultist')
    two_row(cu, S, xs, 1153, 1323, 1492, [('walk', range(4)), ('channel', range(4, 6))], [('magic', range(3)), ('hurt', [3]), ('death', range(4, 6))])
    cu.save()


def build_bosses1():
    S = 'bosses1'
    xs = [450, 820, 1189, 1559, 1928, 2297, 2667]
    fw = Atlas('wyrm', 1.55)
    two = lambda at, r: [(r[0], r[1], r[2]), (r[1], r[2], None)]
    fw.add_anim('idle', grid(xs, 93, 231, range(6)), S)
    fw.add_anim('breath', grid(xs, 231, 370, range(6)), S)
    fw.add_anim('slam', grid(xs, 370, 508, range(3)), S)
    fw.add_anim('death', grid(xs, 370, 508, range(3, 6)), S)
    fw.save()
    sp = Atlas('arachna', 1.6)
    sp.add_anim('idle', grid(xs, 589, 726, range(6)), S)
    sp.add_anim('spit', grid(xs, 726, 862, range(6)), S)
    sp.add_anim('brood', grid(xs, 862, 998, range(2)), S)
    sp.add_anim('death', grid(xs, 862, 998, range(2, 6)), S)
    sp.save()
    hy = Atlas('hydra', 1.6)
    hy.add_anim('idle', grid(xs, 1080, 1216, range(6)), S)
    hy.add_anim('blast', grid(xs, 1216, 1352, range(6)), S)
    hy.add_anim('crush', grid(xs, 1352, 1488, range(3)), S)
    hy.add_anim('death', grid(xs, 1352, 1488, range(3, 6)), S)
    hy.save()


def build_tiles():
    S = sheet('tiles')
    out = os.path.join(ROOT, 'assets', 'tiles')
    os.makedirs(out, exist_ok=True)

    def raw(name, box, inset=6):
        x0, y0, x1, y1 = box
        im = S[y0 + inset:y1 - inset, x0 + inset:x1 - inset]
        Image.fromarray(im.astype(np.uint8)).save(os.path.join(out, name + '.webp'), quality=88, method=6)

    def cut(name, box, scale=1.0, inset=6, glow=True, tol=20):
        x0, y0, x1, y1 = box
        rgba = cutout(S[y0 + inset:y1 - inset, x0 + inset:x1 - inset], glow=glow, tol=tol)
        bb = bbox(rgba)
        img = Image.fromarray(rgba[bb[1]:bb[3], bb[0]:bb[2]], 'RGBA')
        if scale != 1.0:
            img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
        img.save(os.path.join(out, name + '.webp'), quality=90, alpha_quality=95, method=6)

    wc = [84, 288, 492, 692]
    wr = [152, 364, 576]
    for r in range(3):
        for c in range(4):
            raw(f'wall{r}{c}', (wc[c], wr[r], wc[c] + 180, wr[r] + 180), inset=8)
    tx = [84, 280, 476, 672, 872]
    for i in range(4):
        cut(f'torchp{i}', (tx[i], 960, tx[i + 1], 1180), inset=8, glow=False, tol=55)
        cut(f'torcho{i}', (tx[i], 1200, tx[i + 1], 1440), inset=8, glow=False, tol=55)
    lx = [968, 1137, 1306, 1478, 1648, 1818]
    for i, x in enumerate(lx):
        raw(f'lava0{i}', (x, 1144, x + 138, 1284), inset=6)
        raw(f'lava1{i}', (x, 1304, x + 138, 1444), inset=6)
    sx = [968, 1163, 1359, 1555, 1750]
    for i in range(4):
        cut(f'spike{i}', (sx[i], 870, sx[i + 1], 1020), inset=6, glow=False)
    cut('moss0', (968, 152, 1144, 332), glow=False)
    cut('moss1', (1168, 152, 1344, 332), glow=False)
    cut('pillar0', (1850, 148, 2002, 692), glow=False)
    cut('pillar1', (2014, 148, 2166, 692), glow=False)
    cut('pillar2', (2180, 148, 2332, 692), glow=False)
    cut('pillar4', (2490, 356, 2630, 692), glow=False)
    cx = [1852, 2016, 2180, 2344, 2508, 2636]
    for i in range(5):
        cut(f'chest{i}', (cx[i], 828, cx[i + 1], 996), inset=12)
    props = {'chains': (2048, 1144, 2192, 1336), 'ladder': (2192, 1144, 2328, 1336), 'door': (2328, 1144, 2484, 1336),
             'dooropen': (2484, 1144, 2636, 1336), 'bones': (2048, 1336, 2200, 1448), 'barrel': (2200, 1336, 2300, 1448),
             'barrel2': (2300, 1336, 2400, 1448), 'crate': (2400, 1336, 2492, 1448), 'keys': (2492, 1336, 2636, 1448)}
    for k, b in props.items():
        cut(k, b, inset=10, glow=False)
    print('tiles done')


def write_data_js():
    import glob
    out = {}
    for f in sorted(glob.glob(os.path.join(META, '*.json'))):
        out[os.path.basename(f)[:-5]] = json.load(open(f))
    tiles = sorted(os.path.basename(f)[:-5] for f in glob.glob(os.path.join(ROOT, 'assets', 'tiles', '*.webp')))
    with open(os.path.join(ROOT, 'js', 'data.js'), 'w') as f:
        f.write('// Generated by tools/extract.py - sprite atlas metadata\n')
        f.write('window.SPRITE_DATA=' + json.dumps(out, separators=(',', ':')) + ';\n')
        f.write('window.TILE_NAMES=' + json.dumps(tiles) + ';\n')
    print('js/data.js written')


if __name__ == '__main__':
    which = sys.argv[1:] or ['hero', 'bat_demon', 'enemies1', 'enemies2', 'enemies3', 'bosses1', 'tiles']
    for w in which:
        globals()['build_' + w]()
    write_data_js()
