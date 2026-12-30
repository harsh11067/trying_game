# Branches for the near conifers, put together from photo-scanned twigs (Poly Haven "Fir Tree 01", CC0).
# python3 -I work/tree_atlas.py <folder with the *_twig_*.jpg/png files>  ->  public/textures/trees/fir.webp
import sys, math, numpy as np
from PIL import Image
D = sys.argv[1] + '/'; OUT = 'public/textures/trees/'; rng = np.random.default_rng(4)
def load(a):
    c = np.asarray(Image.open(D + a + '_twig_diff.jpg').convert('RGB')).astype(np.float32) / 255; al = np.asarray(Image.open(D + a + '_twig_alpha.png').convert('L')).astype(np.float32) / 255; n = np.asarray(Image.open(D + a + '_twig_nor_gl.jpg').convert('RGB')).astype(np.float32) / 255 * 2 - 1
    return np.dstack([c ** 2.2, al, n])                       # linear colour, cover, normal
def crop(t, x0, y0, x1, y1, turn=0):
    k = t.shape[0] / 480; s = t[int(y0 * k):int(y1 * k), int(x0 * k):int(x1 * k)]
    q = 4; h, w = s.shape[0] // q * q, s.shape[1] // q * q; s = s[:h, :w].copy(); a = s[..., 3:4].copy(); s[..., :3] *= a; s[..., 4:] *= a        # averaged once here: the twigs are stamped at about a sixth of their scanned size
    s = s.reshape(h // q, q, w // q, q, 7).mean((1, 3)); a = np.maximum(s[..., 3:4], 1e-4); s[..., :3] /= a; s[..., 4:] /= a
    return s
def stamp(dst, s, base, ang, size, dark, root=(0.5, 1.0), flip=False):
    # draws the twig s with its foot at base, pointing along ang (0 = up, clockwise), size pixels tall
    if flip: s = s[:, ::-1].copy(); s[..., 4] *= -1
    h, w = s.shape[:2]; k = size / h; R = int(math.hypot(w, h) * k) + 2; bx, by = base; x0, x1, y0, y1 = max(0, int(bx - R)), min(dst.shape[1], int(bx + R)), max(0, int(by - R)), min(dst.shape[0], int(by + R))
    if x1 <= x0 or y1 <= y0: return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32); dx, dy = xx - bx, yy - by; ca, sa = math.cos(ang), math.sin(ang)
    u = (dx * ca + dy * sa) / k + root[0] * w; v = (-dx * sa + dy * ca) / k + root[1] * h; ok = (u >= 0) & (u < w - 1.01) & (v >= 0) & (v < h - 1.01)
    # average the source over the footprint: the twigs are drawn much smaller than they were scanned
    q = np.zeros(u.shape + (7,), np.float32); m = max(1, int(round(1 / k)))
    for a in range(m):
        for b in range(m):
            U = np.clip(u + (a + 0.5) / m / k - 0.5 / k, 0, w - 1).astype(int); V = np.clip(v + (b + 0.5) / m / k - 0.5 / k, 0, h - 1).astype(int); p = s[V, U]; q[..., 3] += p[..., 3]; q[..., :3] += p[..., :3] * p[..., 3:4]; q[..., 4:] += p[..., 4:] * p[..., 3:4]
    cov = np.maximum(q[..., 3:4], 1e-4); q[..., :3] /= cov; q[..., 4:] /= cov; al = np.clip(q[..., 3] / (m * m) * 1.35, 0, 1) * ok
    nx, ny = q[..., 4].copy(), q[..., 5].copy(); q[..., 4] = nx * ca + ny * sa; q[..., 5] = -nx * sa + ny * ca
    A = al[..., None]; d = dst[y0:y1, x0:x1]; d[..., :3] = d[..., :3] * (1 - A) + q[..., :3] * dark * A; d[..., 4:] = d[..., 4:] * (1 - A) + q[..., 4:] * A; d[..., 3] = d[..., 3] * (1 - al) + al
def line(dst, a, b, w, col):
    L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(2, int(L * 2))
    for i in range(n + 1):
        t = i / n; x, y = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t; r = w * (1 - 0.5 * t); yy, xx = np.mgrid[int(y - r - 1):int(y + r + 2), int(x - r - 1):int(x + r + 2)]
        for Y, X in zip(yy.ravel(), xx.ravel()):
            if 0 <= Y < dst.shape[0] and 0 <= X < dst.shape[1] and (X - x) ** 2 + (Y - y) ** 2 <= r * r: dst[Y, X, :3] = col; dst[Y, X, 3] = 1; dst[Y, X, 4:] = (0, 0, 1)
def spray(W, H, twigs, seed, pine=False):
    r = np.random.default_rng(seed); t = np.zeros((H, W, 7), np.float32); t[..., 6] = 1; cx = W / 2; bend = r.uniform(-14, 14); main = lambda s: (cx + bend * math.sin(s * 2.8), H - 4 - s * (H - 90)); wood = np.array([0.055, 0.036, 0.022], np.float32)
    ts = []; s = 0.03
    k = 0
    while s < 0.97: ts.append((s, 1 if k % 2 else -1)); s += 0.066 + r.uniform(0, 0.02); k += 1
    pts = [main(i / 30) for i in range(31)]
    for layer in range(2):                                    # the undersides first, darker, then what the light falls on
        for s, side in ts:
            if (r.random() < 0.35) == (layer == 1) and layer == 0: pass
            bx, by = main(s); L = W * 0.47 * (0.38 + 0.62 * math.sin(math.pi * min(1, 0.22 + 0.85 * (1 - s)) * 0.55 + 0.1)) * (1 - 0.62 * s) * r.uniform(0.62, 1.12); a = side * r.uniform(0.7, 1.12) * (1 - 0.25 * s)
            ex, ey = bx + math.sin(a) * L, by - math.cos(a) * L; line(t, (bx, by), (ex, ey), 2.6 if layer == 0 else 1.6, wood * (0.7 + 0.5 * layer)); n = max(2, int(L / (40 if pine else 30)))
            for i in range(n):
                f = (i + 0.6) / n; px, py = bx + (ex - bx) * f, by + (ey - by) * f; q = twigs[r.integers(len(twigs))]; size = (150 if pine else 128) * (0.72 + 0.35 * (1 - f)) * r.uniform(0.82, 1.15) * (1 - 0.25 * s); dirs = [a + r.uniform(-0.6, 0.6)]
                for d in dirs: stamp(t, q, (px - math.sin(d) * size * 0.25, py + math.cos(d) * size * 0.25), d, size, (0.3 if layer == 0 else r.uniform(0.7, 1.25)), flip=r.random() < 0.5)
            stamp(t, twigs[r.integers(len(twigs))], (ex - math.sin(a) * 26, ey + math.cos(a) * 26), a, 104 * (1 - 0.3 * s), 1.08, flip=r.random() < 0.5)
    for i in range(30): line(t, pts[i], pts[i + 1], 4.2 * (1 - i / 34), wood)
    for i in range(3, 30, 3): d = r.uniform(-0.5, 0.5); stamp(t, twigs[r.integers(len(twigs))], pts[i], d, 96, 1.0, flip=r.random() < 0.5)
    stamp(t, twigs[0], (pts[-2][0], pts[-2][1] + 12), 0.0, 128, 1.1)
    return t
def save(name, t, avg_to):
    a = t[..., 3]; m = a > 0.5; av = (t[..., :3] * m[..., None]).sum((0, 1)) / m.sum(); print(name, 'cover', m.mean().round(3), 'mean', av)
    c = np.clip(t[..., :3] / av.mean() * avg_to, 0, 1)
    # colour bleeds out under the clear parts so the smaller sizes keep no dark rims
    fill = c * a[..., None]; w = a.copy()
    for r in (2, 4, 8, 16, 32):
        def bl(x): return (np.roll(x, r, 0) + np.roll(x, -r, 0) + np.roll(x, r, 1) + np.roll(x, -r, 1) + x)
        f2, w2 = bl(fill), bl(w); e = w < 0.05; fill[e] = f2[e]; w[e] = w2[e]
    c = np.where(a[..., None] > 0.02, c, fill / np.maximum(w, 1e-3)[..., None])
    rgba = np.dstack([np.clip(c, 0, 1) ** (1 / 2.2), a]); Image.fromarray((rgba * 255 + 0.5).clip(0, 255).astype(np.uint8), 'RGBA').save(OUT + name + '.webp', quality=88, exact=True)
fir = load('fir_tree_01'); F = [crop(fir, 146, 192, 312, 375), crop(fir, 303, 214, 458, 342), crop(fir, 311, 18, 452, 180), crop(fir, 88, 20, 208, 152)]
for name, tw, pine in (('fir', F, False),):
    A = np.zeros((1024, 1024, 7), np.float32); A[..., 6] = 1
    A[:896, :512] = spray(512, 896, tw, 11, pine); A[:896, 512:] = spray(512, 896, tw, 29, pine)
    core = np.zeros((128, 1024, 7), np.float32); core[..., :3] = 0.006; core[..., 6] = 1
    for i in range(620): stamp(core, tw[rng.integers(len(tw))], (rng.uniform(-20, 1044), rng.uniform(10, 190)), rng.uniform(-3.1, 3.1), rng.uniform(60, 100), rng.uniform(0.3, 0.75))
    core[..., 3] = 1; A[896:] = core; save(name, A, 0.36)
