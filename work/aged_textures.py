"""Packs the photo-scanned surfaces (Poly Haven, CC0) that age the mill, the lighthouse and the homes (src/render/aged.js).

  python3 -I work/aged_textures.py <dir with <name>_{diff,nor_gl,rough,ao}_2k.jpg> [public/textures/aged [names…]]

Two files a surface: <name>.webp, its colour with the hollows' own shade laid in, and <name>_n.webp: the normal's x and y in
red and green, roughness in blue. Prints the mean colours the shader divides by, so any tint can be laid over the scan.
"""
import sys, json, os
import numpy as np
from PIL import Image
src, out = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else 'public/textures/aged'); os.makedirs(out, exist_ok=True)
# name in the game: (the scan, pixels, metres one tile covers, how much of its ambient occlusion goes into the colour)
SET = {'brick': ('factory_brick', 1024, 1.5, 0.7), 'rust': ('rusty_metal_04', 1024, 2.0, 0.5), 'plate': ('metal_plate_02', 768, 2.0, 0.6), 'flags': ('monastery_stone_floor', 1024, 1.8, 0.8),
       'wood': ('wood_table_worn', 1024, 0.55, 0.6), 'timber': ('rough_wood', 1024, 0.5, 0.8), 'lime': ('white_plaster_rough_02', 1024, 1.0, 0.8), 'stone': ('japanese_stone_wall', 1024, 1.9, 0.8),
       'slates': ('roof_slates_02', 1024, 3.0, 0.8), 'paintwood': ('wood_peeling_paint_weathered', 1024, 0.762, 0.6), 'thatch': ('riet_01', 1024, 2.5, 0.7)}
if len(sys.argv) > 3: SET = {k: SET[k] for k in sys.argv[3:]}      # only these
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)
facts = {}
for name, (scan, px, metres, k) in SET.items():
    im = lambda m, mode='RGB': np.asarray(Image.open(f'{src}/{scan}_{m}_2k.jpg').convert(mode).resize((px, px), Image.LANCZOS), np.float32) / 255
    a = lin(im('diff')); ao = im('ao', 'L')[..., None]; a = a * (1 - k + k * ao)
    n = im('nor_gl'); r = im('rough', 'L')
    Image.fromarray((np.clip(srgb(a), 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}.webp', quality=82, method=6)
    Image.fromarray((np.stack([n[..., 0], n[..., 1], r], -1) * 255 + 0.5).astype(np.uint8)).save(f'{out}/{name}_n.webp', quality=86, method=6)
    ratio = a[..., 0] / np.maximum(a[..., 2], 1e-3); paint = ratio < 1.55
    facts[name] = {'m': metres, 'mean': [round(float(v), 4) for v in a.reshape(-1, 3).mean(0)], 'rough': round(float(r.mean()), 3), 'paint': round(float(paint.mean()), 2), 'paintMean': round(float(a[paint].mean()) if paint.any() else 0, 4), 'ratio': [round(float(v), 2) for v in np.percentile(ratio, [5, 25, 50, 75, 95])]}
    print(name, facts[name], os.path.getsize(f'{out}/{name}.webp') // 1024, os.path.getsize(f'{out}/{name}_n.webp') // 1024, 'KB')
