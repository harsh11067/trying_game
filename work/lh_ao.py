# python3 -I work/lh_ao.py src_dir dst_dir — the Blender-baked AO PNGs (ao_LH_*.png) to greyscale JPEGs for the game
import sys, os
from PIL import Image, ImageFilter
src, dst = sys.argv[1], sys.argv[2]
for f in sorted(os.listdir(src)):
    if not (f.startswith('ao_LH_') and f.endswith('.png')): continue
    im = Image.open(os.path.join(src, f)).convert('L').filter(ImageFilter.GaussianBlur(0.5))
    out = os.path.join(dst, f[3:-4] + '.jpg'); im.save(out, quality=86, optimize=True)
    px = list(im.getdata()); print(f'{f:24s} {im.size[0]:5d} mean {sum(px) / len(px) / 255:.3f} {os.path.getsize(out) // 1024} KB')
