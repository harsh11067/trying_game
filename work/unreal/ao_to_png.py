# ao_to_png.py src_dir dst_dir — convert the Radiance .hdr occlusion maps Unreal wrote (no extension) to greyscale JPEGs
# for the game; prints each map's mean so a broken bake (all black / all white) stands out.
import sys, os, numpy as np
from PIL import Image, ImageFilter
sys.path.insert(0, '/tmp/claude-1000/s/075046878036/scratchpad/tools')
src, dst = sys.argv[1], sys.argv[2]; os.makedirs(dst, exist_ok=True)
exec(open('/tmp/claude-1000/s/075046878036/scratchpad/tools/hdr2png.py').read().split('v = read_hdr')[0])
for f in sorted(os.listdir(src)):
    p = os.path.join(src, f)
    if not os.path.isfile(p) or '.' in f: continue
    v = read_hdr(p)[..., 0]
    img = Image.fromarray((np.clip(v, 0, 1) * 255 + 0.5).astype(np.uint8), 'L')
    img = img.filter(ImageFilter.GaussianBlur(0.6))          # soften the 1-sample-per-pixel bake noise
    out = os.path.join(dst, f + '.jpg'); img.save(out, quality=86, optimize=True)
    print(f'{f:22s} {img.size[0]:5d}  mean {v.mean():.3f}  min {v.min():.3f}  {os.path.getsize(out) // 1024} KB')
