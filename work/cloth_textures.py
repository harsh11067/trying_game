#!/usr/bin/env python3
"""Period cloths for the house in the tree → public/textures/room/: sashiko (white running stitch on indigo), ticking (woven stripes),
kasuri quilt (faded indigo and madder squares, patched and restitched), the lantern's painted paper. All drawn here, nothing downloaded.
  python3 work/cloth_textures.py [font for the lantern's character]"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
O = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'public', 'textures', 'room'); R = np.random.RandomState(7)
def noise(n, *oct):                                       # tiling value noise
    s = np.zeros((n, n))
    for f, a in oct:
        g = R.rand(f, f); y, x = np.mgrid[0:n, 0:n] * f / n; i, j = y.astype(int), x.astype(int); u, v = y - i, x - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); s += a * ((g[i % f, j % f] * (1 - v) + g[i % f, (j + 1) % f] * v) * (1 - u) + (g[(i + 1) % f, j % f] * (1 - v) + g[(i + 1) % f, (j + 1) % f] * v) * u)
    return s
def weave(n, k=3): y, x = np.mgrid[0:n, 0:n]; return 0.5 + 0.5 * np.sign(np.sin(x * np.pi / k) * np.sin(y * np.pi / k)) * 0.5 + (R.rand(n, n) - 0.5) * 0.5
def save(a, name, q=86): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(os.path.join(O, name), quality=q, method=6); print(name, os.path.getsize(os.path.join(O, name)) // 1024, 'KB')
def stitch(D, pts, w, col, dash=11, gap=6, jit=0.7):
    P = np.array(pts, float); L = np.hypot(*np.diff(P, axis=0).T); C = np.concatenate([[0], np.cumsum(L)]); at = lambda s: (np.interp(s, C, P[:, 0]), np.interp(s, C, P[:, 1])); s = 0
    while s < C[-1]: e = min(C[-1], s + dash * R.uniform(0.85, 1.1)); a, b = at(s), at(e); c = tuple(int(v * R.uniform(0.86, 1.04)) for v in col); D.line([(a[0] + R.uniform(-jit, jit), a[1] + R.uniform(-jit, jit)), (b[0] + R.uniform(-jit, jit), b[1] + R.uniform(-jit, jit))], fill=c, width=w); s = e + gap
def sashiko(n=512):                                       # shippō: linked circles
    base = np.array([38, 54, 82.]) * (0.72 + 0.4 * noise(n, (4, 0.5), (12, 0.3), (40, 0.2)))[..., None] * (0.86 + 0.24 * weave(n))[..., None]; im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)).resize((n * 2, n * 2), Image.BICUBIC); D = ImageDraw.Draw(im); N = n * 2; r = N / 4 * 0.7071
    for i in range(-1, 5):
        for j in range(-1, 5):
            for ox in (0, 0.5):
                cx, cy = (j + ox) * N / 2, (i + ox) * N / 2; T = np.linspace(0, 2 * np.pi, 80); rr = N / 4 * 1.0; stitch(D, [(cx + np.cos(t) * rr, cy + np.sin(t) * rr) for t in T], 5, (212, 208, 196), 26, 13, 1.0)
    save(np.array(im.resize((n, n), Image.LANCZOS)), 'sashiko.webp')
def ticking(n=256):
    y, x = np.mgrid[0:n, 0:n] / n; s = np.zeros((n, n))
    for c, w in ((0.1, 0.022), (0.16, 0.008), (0.6, 0.022), (0.66, 0.008), (0.54, 0.008), (0.04, 0.008)): s = np.maximum(s, np.abs(x - c) < w)
    a = np.array([206, 196, 172.]) * (0.84 + 0.2 * noise(n, (5, 0.6), (20, 0.4)))[..., None]; b = np.array([72, 86, 104.]) * (0.8 + 0.4 * noise(n, (9, 1)))[..., None]; save((a * (1 - s[..., None]) + b * s[..., None]) * (0.88 + 0.2 * weave(n, 2))[..., None], 'ticking.webp')
def boro(n=1024, m=8):                                    # a quilt of old cotton: every square a cloth that was something else first
    P = [(44, 60, 88), (62, 78, 104), (34, 44, 64), (98, 104, 112), (120, 66, 54), (146, 120, 92), (168, 154, 126), (78, 84, 78), (92, 52, 46), (54, 66, 78)]; c = n // m; im = np.zeros((n, n, 3)); y, x = np.mgrid[0:c, 0:c]; last = {}
    for i in range(m):
        for j in range(m):
            while True:
                k = R.randint(len(P))
                if k != last.get((i - 1, j)) and k != last.get((i, j - 1)): break
            last[i, j] = k; col = np.array(P[k], float); t = np.tile(col, (c, c, 1)); kind = R.randint(7); pale = col * 0.35 + np.array([188, 178, 154]) * 0.65
            if kind == 0: s = (x // 6 % 4 == 0); t[s] = t[s] * 0.5 + pale * 0.5                                                  # shima, stripes
            elif kind == 1: s = ((x // 8 % 2) ^ (y // 8 % 2)).astype(bool); t[s] = t[s] * 0.72 + pale * 0.28                          # koushi, checks
            elif kind == 2:                                                                                                      # kasuri: small blurred crosses
                u, v = (x % 32) - 16, (y % 32) - 16; s = np.clip(1.4 - np.minimum(np.maximum(np.abs(u) / 8, np.abs(v) / 2.4), np.maximum(np.abs(v) / 8, np.abs(u) / 2.4)), 0, 1) * R.uniform(0.6, 1, (c, c)); t = t * (1 - s[..., None] * 0.8) + pale * s[..., None] * 0.8
            elif kind == 3: s = (y // 5 % 5 == 0) | (x // 5 % 7 == 0); t[s] = t[s] * 0.65 + pale * 0.35
            im[i * c:(i + 1) * c, j * c:(j + 1) * c] = t
    f = noise(n, (3, 0.5), (9, 0.3), (30, 0.2)); im = im * (0.7 + 0.42 * f)[..., None]; g = im.mean(2, keepdims=True); im = g + (im - g) * 0.86; im = im * (0.86 + 0.24 * weave(n))[..., None]
    y, x = np.mgrid[0:n, 0:n]; seam = np.minimum(np.minimum(x % c, c - x % c), np.minimum(y % c, c - y % c)); im *= (0.6 + 0.4 * np.clip(seam / 7, 0, 1))[..., None]; pic = Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)); D = ImageDraw.Draw(pic)
    for _ in range(9):                                                                                                           # mends: a patch over a worn place, stitched in rows
        k = P[R.randint(4)]; X, Y, W, H = R.randint(0, n - 160), R.randint(0, n - 130), R.randint(60, 130), R.randint(44, 100); ov = Image.new('RGB', (W, H), tuple(int(v * R.uniform(0.8, 1.1)) for v in k)); nz = np.array(ov, float) * (0.75 + 0.4 * R.rand(H, W, 1)); pic.paste(Image.fromarray(np.clip(nz, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.6)), (X, Y))
        for q in range(4, H, 9): stitch(D, [(X - 5, Y + q), (X + W + 5, Y + q)], 1, (196, 190, 174), 6, 5, 0.6)
    for k in range(m):
        for o in (9, c - 9): stitch(D, [(0, k * c + o), (n, k * c + o)], 2, (190, 184, 166), 9, 6, 0.8); stitch(D, [(k * c + o, 0), (k * c + o, n)], 2, (190, 184, 166), 9, 6, 0.8)
    save(np.array(pic), 'boro.webp', 84)
def lantern(font, w=768, h=384):                          # paper lit from inside: brightest by the flame, dark at the hoops; one brushed character, evening
    y, x = np.mgrid[0:h, 0:w]; v = y / h; f = np.array(Image.fromarray((noise(512, (24, 0.4), (70, 0.35), (170, 0.25)) * 255).astype(np.uint8)).resize((w, h)), float) / 255; glow = np.exp(-((v - 0.6) / 0.34) ** 2) * 0.62 + 0.3; hoop = 1 - 0.34 * np.exp(-(((v * 13) % 1 - 0.0) / 0.09) ** 2) - 0.34 * np.exp(-(((v * 13) % 1 - 1.0) / 0.09) ** 2); a = glow * hoop * (0.8 + 0.32 * f); im = np.stack([a * 255, a * 214, a * 150], 2); d = hoop * (0.84 + 0.2 * f); day = np.stack([d * 222, d * 206, d * 172], 2)
    big = Image.new('L', (w, h), 0); D = ImageDraw.Draw(big)
    if font and os.path.exists(font):
        F = ImageFont.truetype(font, 208)
        for cx in (0.25, 0.75): b = D.textbbox((0, 0), '夕', font=F); D.text((w * cx - (b[0] + b[2]) / 2, h * 0.5 - (b[1] + b[3]) / 2), '夕', font=F, fill=255)
        k = np.array(big.filter(ImageFilter.GaussianBlur(1.6)), float) / 255; k = np.clip((k - 0.35) * 3.2 + (f - 0.5) * 0.5 * (k > 0.05), 0, 1) * (0.82 + 0.18 * f); im = im * (1 - k[..., None] * 0.93); day = day * (1 - k[..., None] * 0.9)
    save(im, 'chochin.webp', 88); save(day, 'chochin_day.webp', 88)
def sakiori(L=1536, W=640):                                 # a rag mat: worn-out clothes torn in strips and woven again on a hemp warp; one rag lasts a few rows, then the next
    ind = [(38, 48, 74), (52, 66, 96), (74, 90, 118), (30, 36, 54)]; warm = [(122, 58, 44), (140, 84, 58), (96, 66, 50)]; pale = [(186, 176, 154), (160, 156, 146), (120, 120, 116)]; r, x = 5.5, 0.0; im = np.zeros((W, L, 3)); f = noise(512, (9, 0.4), (40, 0.35), (120, 0.25)); xs = np.arange(L); ys = np.arange(W)[:, None]
    rows = int(L / r) + 1; cols = []; k = 0
    while len(cols) < rows: band = (len(cols) / rows * 9) % 1; P = warm if 0.44 < band < 0.56 else pale if R.rand() < 0.2 else ind; c = np.array(P[R.randint(len(P))], float) * R.uniform(0.82, 1.16); cols += [c] * R.randint(2, 11)
    cols = np.array(cols[:rows + 1]); half = R.rand(rows + 1); wob = (np.array(Image.fromarray((f * 255).astype(np.uint8)).resize((L, W)), float) / 255 - 0.5) * 5; row = (xs[None, :] + wob) / r; i = np.clip(row.astype(int), 0, rows); u = row - i; im = cols[i].copy()
    j = np.clip(i + 1, 0, rows); sw = (ys / W > half[i]) & (np.abs(cols[i] - cols[j]).sum(2) > 1); im[sw] = cols[j][sw]                      # a rag that ran out half-way across
    warp = 7.5; q = (ys / warp + 0.5 * (i % 2)) % 1; hump = np.sin(np.pi * np.clip(u, 0, 1)) ** 0.6 * (0.55 + 0.45 * np.sin(np.pi * q) ** 0.7); slub = np.array(Image.fromarray((noise(512, (60, 0.5), (170, 0.5)) * 255).astype(np.uint8)).resize((L, W)), float) / 255
    im = im * (0.42 + 0.68 * hump)[..., None] * (0.8 + 0.42 * slub)[..., None]; th = (np.abs(q - 0.02) < 0.05) | (np.abs(q - 0.98) < 0.05); im[th & (u > 0.3) & (u < 0.75)] = im[th & (u > 0.3) & (u < 0.75)] * 0.6 + np.array([150, 138, 112]) * 0.4
    wear = np.exp(-(((xs / L - 0.5) / 0.3) ** 2)[None, :] - ((ys / W - 0.55) / 0.34) ** 2); g = im.mean(2, keepdims=True); im = im + (g * 1.12 + 9 - im) * (wear * (0.25 + 0.35 * np.array(Image.fromarray((f * 255).astype(np.uint8)).resize((L, W)), float) / 255))[..., None]; save(im, 'sakiori.webp', 86)
sashiko(); ticking(); boro(); lantern(sys.argv[1] if len(sys.argv) > 1 else '/mnt/c/Windows/Fonts/YuGothB.ttc'); sakiori()
