# The mountains across the water are real: the Hotaka range above Kamikochi, Japan, from the public "Terrain Tiles" (AWS open
# data, terrarium encoding). Run with the folder that holds h.npy (heights in metres, 15.408 m a pixel, z13 tiles stitched).
# Out: public/textures/land/alps.png, 768 x 768: R,G = height (16 bit), B = how much of the sky the ground there sees.
import sys, numpy as np
from PIL import Image
H = np.load(sys.argv[1] + '/h.npy').astype(np.float64); MPP = 15.408
P0 = (760.0, 1010.0)          # the valley floor by Taisho pond: the player's island stands here, north up
K, HALF, N = 1.75, 3900.0, 768  # one game metre is 1.75 real ones; half the width of the map, in game metres
def smp(A, x, y):
    x = np.clip(x, 0, A.shape[1] - 1.001); y = np.clip(y, 0, A.shape[0] - 1.001); i = x.astype(int); j = y.astype(int); fx = x - i; fy = y - j
    fx = fx * fx * (3 - 2 * fx) * 0.5 + fx * 0.5; fy = fy * fy * (3 - 2 * fy) * 0.5 + fy * 0.5
    return (A[j, i] * (1 - fx) + A[j, i + 1] * fx) * (1 - fy) + (A[j + 1, i] * (1 - fx) + A[j + 1, i + 1] * fx) * fy
u = (np.arange(N) + 0.5) / N * 2 * HALF - HALF; X, Z = np.meshgrid(u, u)
h = (smp(H, P0[0] + X * K / MPP, P0[1] + Z * K / MPP) - 1490.0) * 0.74
# sharpen what the 30 m survey rounded off: crests up, gullies down
def blur(a, r):
    k = np.exp(-0.5 * (np.arange(-3 * r, 3 * r + 1) / r) ** 2); k /= k.sum(); p = np.pad(a, 3 * r, mode='edge')
    p = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, p); return np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 1, p)
h = h + 0.9 * (h - blur(h, 2)) + 0.35 * (h - blur(h, 6))
h = np.maximum(h, -60)
cell = 2 * HALF / N; sky = np.zeros_like(h); D = 16
for a in range(D):
    t = 2 * np.pi * a / D; best = np.zeros_like(h)
    for s in [1, 2, 3, 4.5, 6.5, 9, 13, 18, 25, 34]:
        q = smp(h, np.arange(N)[None, :] + np.cos(t) * s, np.arange(N)[:, None] + np.sin(t) * s); best = np.maximum(best, (q - h) / (s * cell))
    sky += 1 - best / np.sqrt(1 + best * best)
sky /= D
v = np.clip((h + 60) / 1500 * 65535, 0, 65535).astype(np.uint32)
out = np.stack([v >> 8, v & 255, np.clip(sky * 255, 0, 255).astype(np.uint32)], -1).astype(np.uint8)
Image.fromarray(out).save('public/textures/land/alps.png', optimize=True); print('height', h.min(), h.max(), 'sky', sky.min(), sky.mean())
