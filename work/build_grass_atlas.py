# Builds public/textures/grass_atlas.webp (+ grass_atlas.json) and grass_ground.jpg from the
# user's packs: the diorama photo grass clumps (colour + opacity maps) and the pine pack's blade
# strands. Run with:  python3 -I work/build_grass_atlas.py
import json, os
import numpy as np
from PIL import Image, ImageFilter

ROOT = '/home/hash/game'
RAW = ROOT + '/assets/raw'
OUT = ROOT + '/public/textures'
os.makedirs(OUT, exist_ok=True)

def srgb_to_lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

def bleed(im):
    """fill transparent pixels with nearby opaque colour so mips don't fringe dark"""
    a = np.array(im)[..., 3].astype(float) / 255.0
    rgb = np.array(im)[..., :3].astype(float)
    acc = rgb * a[..., None]; w = a.copy()
    out = rgb.copy()
    filled = a > 0.5
    cur_rgb, cur_w = acc, w
    for r in (1, 2, 4, 8, 16, 32):
        P = Image.fromarray(np.clip(cur_rgb, 0, 255).astype(np.uint8))
        W = Image.fromarray(np.clip(cur_w * 255, 0, 255).astype(np.uint8))
        Pb = np.array(P.filter(ImageFilter.BoxBlur(r))).astype(float)
        Wb = np.array(W.filter(ImageFilter.BoxBlur(r))).astype(float) / 255.0
        col = Pb / np.maximum(Wb[..., None], 1e-4)
        take = (~filled) & (Wb > 0.02)
        out[take] = col[take]
        filled = filled | take
    res = np.dstack([np.clip(out, 0, 255), a * 255]).astype(np.uint8)
    return Image.fromarray(res, 'RGBA')

# ---- sources
dc = Image.open(RAW + '/dae-diorama-forest-loner/textures/T_grass_4_C_512.jpeg').convert('RGB')
do = Image.open(RAW + '/dae-diorama-forest-loner/textures/T_grass_4_O_512.jpeg').convert('L')
dio = dc.copy(); dio.putalpha(do)
def crop(box, flip=False, scale=1.0):
    im = dio.crop(box)
    if flip: im = im.transpose(Image.FLIP_TOP_BOTTOM)
    if scale != 1.0: im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    return im
pine_lush = Image.open(RAW + '/pine-forest-at-sunset/textures/grass-lush-min_4.png').convert('RGBA').transpose(Image.FLIP_TOP_BOTTOM)
pine_str = Image.open(RAW + '/pine-forest-at-sunset/textures/grass_3.png').convert('RGBA').transpose(Image.FLIP_TOP_BOTTOM)

def trim(im, pad=4):
    a = np.array(im)[..., 3]
    ys, xs = np.where(a > 20)
    x0, x1, y0, y1 = max(0, xs.min() - pad), min(im.width, xs.max() + pad + 1), max(0, ys.min() - pad), min(im.height, ys.max() + 1)
    return im.crop((x0, y0, x1, y1))

def main_only(im, grow=5):
    """keep only the plant itself: drop leaf fragments of neighbouring plants that the crop caught
    (alpha islands not joined to the largest one once it is grown a little to bridge thin blades)"""
    from collections import deque
    a = np.array(im)
    solid = a[..., 3] > 40
    grown = np.array(Image.fromarray((solid * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(grow))) > 0
    H, W = grown.shape
    lab = np.zeros((H, W), np.int32); n = 0; sizes = [0]
    for y0, x0 in zip(*np.nonzero(grown)):
        if lab[y0, x0]: continue
        n += 1; q = deque([(y0, x0)]); lab[y0, x0] = n; c = 0
        while q:
            y, x = q.popleft(); c += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < H and 0 <= xx < W and grown[yy, xx] and not lab[yy, xx]:
                        lab[yy, xx] = n; q.append((yy, xx))
        sizes.append(c)
    if n <= 1: return im
    keep = lab == int(np.argmax(sizes))
    a[..., 3] = np.where(keep, a[..., 3], 0)
    print('  main_only: dropped', n - 1, 'island(s),', int((solid & ~keep).sum()), 'px')
    return Image.fromarray(a, 'RGBA')

# name, image, real width (m), real height (m), soil fraction at the bottom to sink below ground
sprites = [
    ('lush',   main_only(trim(crop((36, 356, 328, 512), scale=1.45))),  0.62, 0.36, 0.13),
    ('seed',   main_only(trim(crop((344, 300, 492, 512), scale=1.45))), 0.50, 0.78, 0.14),
    ('clump',  main_only(trim(crop((136, 8, 344, 292), scale=1.35))),  0.55, 0.78, 0.0),
    ('broad',  main_only(trim(crop((300, 168, 512, 288), scale=1.45))), 0.48, 0.30, 0.0),
    ('fan',    main_only(trim(crop((20, 60, 128, 276), flip=True, scale=1.5))), 0.32, 0.60, 0.0),
    ('blades', trim(pine_lush.resize((600, 600), Image.LANCZOS)), 0.75, 0.95, 0.0),
    ('wire',   trim(pine_str.resize((520, 520), Image.LANCZOS)), 0.62, 0.80, 0.0),
]

# ---- shelf pack into 1024 x 1024
W, H = 2048, 1024
atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
order = sorted(range(len(sprites)), key=lambda i: -sprites[i][1].height)
x = y = shelf = 0
rects = [None] * len(sprites)
for i in order:
    im = sprites[i][1]
    if im.width > W: im = im.resize((W, round(im.height * W / im.width)), Image.LANCZOS)
    if x + im.width > W: x = 0; y += shelf + 2; shelf = 0
    assert y + im.height <= H, ('atlas overflow', sprites[i][0], y, im.height)
    atlas.paste(im, (x, y))
    rects[i] = (x, y, im.width, im.height)
    x += im.width + 2; shelf = max(shelf, im.height)
print('atlas used height', y + shelf)
atlas = bleed(atlas)

meta = []
arr = np.array(atlas)
for i, (name, im, wm, hm, sink) in enumerate(sprites):
    x0, y0, w, h = rects[i]
    px = arr[y0:y0 + h, x0:x0 + w]
    m = px[..., 3] > 128
    avg = srgb_to_lin(px[..., :3][m].astype(float)).mean(0)
    # uv rect with v=0 at the bottom of the sprite (texture flipY = true)
    meta.append({'name': name, 'u0': x0 / W, 'v0': 1 - (y0 + h) / H, 'u1': (x0 + w) / W, 'v1': 1 - y0 / H,
                 'w': wm, 'h': hm, 'sink': sink, 'avg': [round(float(c), 4) for c in avg], 'cover': round(float(m.mean()), 3)})
    print(name, rects[i], [round(float(c), 3) for c in avg], 'cover', round(float(m.mean()), 3))
atlas.save(OUT + '/grass_atlas.webp', 'WEBP', quality=90, method=6)
json.dump(meta, open(OUT + '/grass_atlas.json', 'w'), indent=1)

# ---- ground: the pine pack's lush grass photo, 1024 px, plus its average colour (linear)
g = Image.open(RAW + '/pine-forest-at-sunset/textures/grass_color.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
g.save(OUT + '/grass_ground.jpg', quality=88)
gavg = srgb_to_lin(np.array(g).reshape(-1, 3).astype(float)).mean(0)
print('ground avg (linear)', [round(float(c), 4) for c in gavg])
json.dump({'avg': [round(float(c), 4) for c in gavg]}, open(OUT + '/grass_ground.json', 'w'))
# preview on magenta
pv = Image.new('RGBA', (W, H), (255, 0, 255, 255)); pv.alpha_composite(atlas)
os.makedirs(ROOT + '/work/out', exist_ok=True)
pv.convert("RGB").resize((1024, 512)).save(ROOT + '/work/out/atlas_preview.png')

# ---- forest floor: the diorama's dry litter (top of T_grass_2, mirrored so it tiles) + its moss
lit = Image.open(RAW + '/dae-diorama-forest-loner/textures/T_grass_2_C_512.jpeg').convert('RGB').crop((0, 0, 512, 368))
litter = Image.new('RGB', (512, 736)); litter.paste(lit, (0, 0)); litter.paste(lit.transpose(Image.FLIP_TOP_BOTTOM), (0, 368))
litter = litter.resize((512, 512), Image.LANCZOS)
litter.save(OUT + '/forest_litter.jpg', quality=88)
moss = Image.open(RAW + '/dae-diorama-forest-loner/textures/T_grass_1_256.jpeg').convert('RGB')
moss.save(OUT + '/forest_moss.jpg', quality=90)
la = srgb_to_lin(np.array(litter).reshape(-1, 3).astype(float)).mean(0)
ma = srgb_to_lin(np.array(moss).reshape(-1, 3).astype(float)).mean(0)
m_ = np.array(moss).astype(float)
print('litter avg', la.round(4), 'moss avg', ma.round(4), 'moss LR edge', np.abs(m_[:, 0] - m_[:, -1]).mean().round(1), 'inner', np.abs(m_[:, 50] - m_[:, 51]).mean().round(1))
json.dump({'avg': [round(float(c), 4) for c in gavg], 'litter': [round(float(c), 4) for c in la], 'moss': [round(float(c), 4) for c in ma]}, open(OUT + '/grass_ground.json', 'w'))
