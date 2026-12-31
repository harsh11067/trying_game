#!/usr/bin/env python3
"""Second half of wall_ao.mjs: lift the shadow of the curtain that is gone.  python3 work/wall_ao.py where.bin"""
import sys, numpy as np
from PIL import Image
F = 'public/textures/ao/SM_YG_Walls.jpg'; im = Image.open(F); print(im.size, im.mode); A = np.array(im.convert('L'), float) / 255; N = A.shape[0]; W = np.fromfile(sys.argv[1], np.float32).reshape(N, N, 2); x, y = W[..., 0], W[..., 1]; ok = np.isfinite(x)
out = ok & ((x < 0.1) | (x > 2.35)) & (y > 0.9) & (y < 2.3) & (x > -0.3); base = float(np.median(A[out])) if out.any() else 0.8; inr = ok & (x > 0.28) & (x < 2.16) & (y > 0.86) & (y < 2.42); print('clear wall', round(base, 3), 'behind the curtain', round(float(np.median(A[inr])), 3), int(inr.sum()))
box = np.minimum.reduce([x - 0.18, 2.26 - x, y - 0.78, 2.52 - y]); k = np.clip(np.nan_to_num(box, nan=-1) / 0.1, 0, 1); k = k * k * (3 - 2 * k); d = np.hypot(x - 1.2, y - 1.55) - 0.66; want = base * (1 - 0.38 * np.exp(-np.clip(np.nan_to_num(d, nan=9), 0, 9) / 0.07)); new = np.where(ok, A + (np.maximum(A, want) - A) * k, A)
Image.fromarray(np.uint8(np.clip(new, 0, 1) * 255 + 0.5)).convert(im.mode).save(F, quality=90)
