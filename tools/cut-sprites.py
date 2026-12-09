"""art/ の生成画像（マゼンタ背景・黒背景）から、ゲーム用の透過PNGを切り出す。
使い方: python3 tools/cut-sprites.py   （リポジトリ直下で実行）"""
from PIL import Image
import os

def key_magenta(im):
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            m = min(r, b) - g          # マゼンタらしさ
            if m > 90: px[x, y] = (0, 0, 0, 0)
            elif m > 35:
                k = (m - 35) / 55
                px[x, y] = (min(r, g + 50), g, min(b, g + 50), int(255 * (1 - k)))   # 色かぶりも抑える
    return im

def key_black(im):
    im = im.convert('RGBA'); px = im.load(); w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            l = max(r, g, b)
            if l < 14: px[x, y] = (0, 0, 0, 0)
            elif l < 40: px[x, y] = (r, g, b, int(255 * (l - 14) / 26))
    return im

def drop_edge_bits(im):
    # セルの端に触れている小さな塊（隣の絵のはみ出し）を消す
    w, h = im.size; a = im.split()[3].load(); px = im.load()
    seen = [[False] * w for _ in range(h)]; comps = []
    for y0 in range(h):
        for x0 in range(w):
            if seen[y0][x0] or a[x0, y0] < 40: continue
            st = [(x0, y0)]; seen[y0][x0] = True; pts = []; edge = False
            while st:
                x, y = st.pop(); pts.append((x, y))
                if x in (0, w - 1) or y in (0, h - 1): edge = True
                for nx, ny in ((x+1, y), (x-1, y), (x, y+1), (x, y-1)):
                    if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and a[nx, ny] >= 40:
                        seen[ny][nx] = True; st.append((nx, ny))
            comps.append((pts, edge))
    big = max(len(p) for p, _ in comps)
    for pts, edge in comps:
        if (edge and len(pts) < big * .3) or len(pts) < 12:
            for x, y in pts: px[x, y] = (0, 0, 0, 0)
    return im

def cells(src, cols, rows, names, outdir, keyer, scale=1, pad=2):
    im = Image.open(src); W, H = im.size
    os.makedirs(outdir, exist_ok=True)
    for i, name in enumerate(names):
        if not name: continue
        c, r = i % cols, i // cols
        box = (W * c // cols, H * r // rows, W * (c + 1) // cols, H * (r + 1) // rows)
        cell = drop_edge_bits(keyer(im.crop(box)))
        # 小さなゴミ（他のセルからはみ出た端）を避けるため、不透明度の高い部分で範囲を取る
        alpha = cell.split()[3].point(lambda v: 255 if v > 60 else 0)
        bb = alpha.getbbox()
        bb = (max(0, bb[0] - pad), max(0, bb[1] - pad), min(cell.width, bb[2] + pad), min(cell.height, bb[3] + pad))
        out = cell.crop(bb)
        if scale != 1: out = out.resize((round(out.width * scale), round(out.height * scale)), Image.LANCZOS)
        out.save(os.path.join(outdir, name + '.png'), optimize=True)
        print(name, out.size)

cells('art/miner.jpg', 1, 1, ['miner'], 'assets/units', key_magenta, scale=.5)
cells('art/workers.jpg', 3, 1, ['harvester', 'scout', 'cargo'], 'assets/units', key_magenta)
cells('art/combat.jpg', 2, 2, ['assault', 'sniper', 'heavy', 'engineer'], 'assets/units', key_magenta)
cells('art/enemies.jpg', 3, 2, ['beetle', 'swarm', 'flyer', 'golem', 'serpent', 'guardian'], 'assets/enemies', key_magenta)
cells('art/planets.jpg', 3, 2, ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'], 'assets/planets', key_black)
