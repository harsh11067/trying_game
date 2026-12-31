#!/usr/bin/env python3
"""The stubble painted into the hero's skin still read as a beard. Fills the jaw with the skin around it (the colour spreads in from the edge,
as in a soap film), keeps his own pores, and leaves only the faint shadow of a man who shaved this morning.
  python3 -I work/shave_face.py head_in.png head_out.jpg      then: node work/shave_face.mjs head_out.jpg"""
import sys, numpy as np
from PIL import Image, ImageFilter, ImageDraw
im = Image.open(sys.argv[1]).convert('RGB'); N = im.size[0]; k = N / 1024; A = np.asarray(im, float); m = Image.new('L', im.size, 0); D = ImageDraw.Draw(m)
half = [(441, 512), (441, 474), (449, 452), (455, 400), (458, 350), (468, 312), (452, 290), (410, 292), (372, 318), (346, 370), (326, 430), (314, 480), (312, 512)]; poly = [(x, y) for x, y in half] + [(x, 1024 - y) for x, y in half[::-1]]; D.polygon([(x * k, y * k) for x, y in poly], fill=255)
M = np.asarray(m.filter(ImageFilter.GaussianBlur(9 * k)), float) / 255; core = np.asarray(m.filter(ImageFilter.MaxFilter(9)), float) > 0
s = 256; small = np.asarray(im.resize((s, s), Image.BOX), float); c = np.asarray(Image.fromarray(np.uint8(core * 255)).resize((s, s), Image.BOX)) > 8; f = small.copy(); f[c] = small[~c & (small.sum(2) > 150)].mean(0)
ys, xs = np.where(c); y0, y1, x0, x1 = ys.min() - 2, ys.max() + 3, xs.min() - 2, xs.max() + 3; F = f[y0:y1, x0:x1]; C = c[y0:y1, x0:x1]
for _ in range(6000): F[C] = ((np.roll(F, 1, 0) + np.roll(F, -1, 0) + np.roll(F, 1, 1) + np.roll(F, -1, 1)) / 4)[C]
f[y0:y1, x0:x1] = F; fill = np.stack([np.asarray(Image.fromarray(f[..., i].astype(np.float32)).resize((N, N), Image.BICUBIC)) for i in range(3)], 2)
soft = np.asarray(im.filter(ImageFilter.GaussianBlur(3.2 * k)), float); pores = np.clip(A - soft, -14, 12) * 0.3
lum = lambda a: a @ np.array([0.3, 0.59, 0.11]); shade = np.clip(lum(soft) / np.maximum(lum(fill), 1), 0.4, 1.15); shade = 1 - (1 - np.minimum(shade, 1)) * 0.14      # a morning's shadow
new = fill * shade[..., None] * np.array([0.985, 1.0, 1.015]) + pores; out = A * (1 - M[..., None]) + new * M[..., None]
Image.fromarray(np.uint8(np.clip(out, 0, 255))).save(sys.argv[2], quality=92, subsampling=0)
