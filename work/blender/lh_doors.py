# Two doors for the lighthouse. LD_Portal and LD_Leaf: into the tower from the yard, in the frame of the tower (its axis at the origin,
# z straight out through the doorway, y from the terrace): the doorway is cut in the game (cut.js) to ARCH. LD_Front: the leaf of the
# house's front door, hung at its own origin (the hinge, at the floor), reaching along +x, its outside to +z.
import math
from mathutils import Vector
COL.update(Granite='#8e8a82', White='#e4e0d6', Paint='#2f4a3e', Brass='#b08a46', Glass='#b9c8cc', Bulb='#ffe2a8', Wood='#6b4a33', DarkWood='#3f2d20')
FLOOR, HW, SPRING, RISE, ZIN, ZF = 0.45, 0.5, 2.2, 0.24, 1.84, 2.9
def arch(w, extra=0.0, n=12, y0=FLOOR):
    """the outline of the opening from the foot of its left side over the arch to the foot of its right; the arch is a shallow one"""
    h = RISE + extra * 0.6; R = (w * w + h * h) / (2 * h); a = math.asin(w / R); return [(-w, y0)] + [(R * math.sin(-a + 2 * a * i / n), SPRING + h - R + R * math.cos(-a + 2 * a * i / n)) for i in range(n + 1)] + [(w, y0)]

def portal():
    t = Part('LD_Portal', 5)
    # the lining of the passage through the wall: plaster, on a granite sill worn in the middle
    a, b = arch(HW), arch(HW + 0.09); n = len(a)
    t.loft('White', [[(x, y, z) for x, y in a] + [(x, y, z) for x, y in b[::-1]] for z in (ZIN, 2.62)])
    t.loft('Granite', [[(-HW - 0.12, y - 0.3, z), (HW + 0.12, y - 0.3, z), (HW + 0.12, y, z), (0.25, y - 0.012 * k, z), (0, y - 0.018 * k, z), (-0.25, y - 0.012 * k, z), (-HW - 0.12, y, z)] for z, y, k in ((ZIN - 0.02, FLOOR + 0.012, 1), (2.6, FLOOR + 0.012, 1), (ZF + 0.12, FLOOR + 0.006, 1.3), (ZF + 0.16, FLOOR - 0.02, 1.3))])
    # the surround: dressed blocks up the sides, wedge-shaped ones over the arch, the keystone standing proud of the rest
    y = 0.02; i = 0
    while y < SPRING - 0.02:
        h = min((0.36, 0.3, 0.42)[i % 3], SPRING - y)
        for s in (-1, 1): w = (0.36, 0.26)[(i + (s > 0)) % 2]; t.loft('Granite', [[(s * HW, y + 0.004, z), (s * (HW + w - k), y + 0.004 + k, z), (s * (HW + w - k), y + h - 0.004 - k, z), (s * HW, y + h - 0.004, z)] for z, k in ((2.3, 0), (ZF - 0.012, 0), (ZF, 0.012))])
        y += h; i += 1
    I, O = arch(HW, n=11)[1:-1], [(x * 1.0, y) for x, y in arch(HW + 0.27, 0.27, n=11)[1:-1]]
    for k in range(11): key = k == 5; dz = 0.05 if key else 0.0; up = 0.06 if key else 0; e = 0.004; p = [I[k], I[k + 1], (O[k + 1][0], O[k + 1][1] + up), (O[k][0], O[k][1] + up)]; c = (sum(q[0] for q in p) / 4, sum(q[1] for q in p) / 4); s = lambda q, m: (c[0] + (q[0] - c[0]) * m, c[1] + (q[1] - c[1]) * m); t.loft('Granite', [[(*s(q, m), z) for q in p] for z, m in ((2.3, 0.985), (ZF + dz - 0.012, 0.985), (ZF + dz, 0.94))])
    # two steps down to the yard, a scraper for boots
    for z0, z1, yy, w in ((ZF - 0.1, ZF + 0.46, 0.3, 0.92), (ZF - 0.1, ZF + 0.84, 0.15, 1.08)): t.loft('Granite', [[(-w, -0.3, z), (w, -0.3, z), (w, y1, z), (0, y1 - 0.008, z), (-w, y1, z)] for z, y1 in ((z0, yy), (z1 - 0.015, yy), (z1, yy - 0.015))])
    x = HW + 0.62; [t.tube('Iron', [(x + s * 0.12, -0.05, ZF + 0.28), (x + s * 0.12, 0.2, ZF + 0.28), (x + s * 0.16, 0.24, ZF + 0.28)], 0.01, 6) for s in (-1, 1)]; t.box('Iron', (x, 0.15, ZF + 0.28), (0.25, 0.05, 0.006))
    # a ship's lamp in a cage on a bracket over the keystone
    y = SPRING + RISE + 0.52; t.lathe('Iron', [(0.0, 0.02), (0.05, 0.018), (0.06, 0)], (0, y + 0.12, ZF - 0.42), 12, axis=(0, 0, 1)); t.tube('Iron', [(0, y + 0.12, ZF - 0.44), (0, y + 0.16, ZF - 0.2), (0, y + 0.13, ZF + 0.02), (0, y + 0.07, ZF + 0.06)], 0.012, 7)
    c = (0, y - 0.13, ZF + 0.06); t.lathe('Iron', [(0.0, 0.2), (0.03, 0.19), (0.05, 0.165), (0.1, 0.13), (0.104, 0.118), (0.0, 0.118)], c, 18); t.lathe('Glass', [(0.062, 0.118), (0.07, 0.06), (0.066, 0.0), (0.04, -0.045), (0.0, -0.055)], c, 18); t.lathe('Bulb', [(0.0, 0.085), (0.02, 0.07), (0.028, 0.03), (0.018, 0.0), (0.0, -0.006)], c, 10)
    for k in range(6): a = TAU * k / 6; t.tube('Iron', [(c[0] + math.cos(a) * q, c[1] + h, c[2] + math.sin(a) * q) for q, h in ((0.082, 0.12), (0.086, 0.05), (0.078, -0.01), (0.045, -0.06), (0.0, -0.075))], 0.0042, 5)
    t.lathe('Iron', [(0.09, 0.045), (0.092, 0.05), (0.09, 0.055)], c, 18)
    return t.build(bevel=0.006, smooth=40)

def leaf():
    # boards, ledged and braced behind, painted; hung on the left, opening outward; a small round light with a brass rim
    t = Part('LD_Leaf', 7); W = 2 * HW - 0.03; x0 = 0.0; top = lambda x: arch(HW - 0.012)[0] and (lambda h, R: SPRING + h - R + math.sqrt(max(0, R * R - (x - HW + 0.015) ** 2)))(RISE, (HW * HW + RISE * RISE) / (2 * RISE)) - 0.014 - FLOOR
    n = 6; w = W / n; r = 0.105; cy = 1.52; cx = W / 2
    for i in range(n):
        xa, xb = i * w + 0.0025, (i + 1) * w - 0.0025; m = 3; up = [(xa + (xb - xa) * k / m, top(xa + (xb - xa) * k / m)) for k in range(m + 1)]; O = [(xa, 0.012), (xb, 0.012)] + up[::-1]
        if xb < cx - r or xa > cx + r: t.slab('Paint', O, [], -0.022, 0.022)
        else:                                                  # the boards the light is cut through, above and below it
            s = 6; f = lambda x: math.sqrt(max(0, r * r - (x - cx) ** 2)); xs = [xa + (xb - xa) * k / s for k in range(s + 1)]; t.slab('Paint', [(xa, 0.012), (xb, 0.012)] + [(x, cy - f(x)) for x in xs[::-1]], [], -0.022, 0.022); t.slab('Paint', [(x, cy + f(x)) for x in xs] + up[::-1], [], -0.022, 0.022)
    for y in (0.26, 1.02, 1.86): t.plank('Paint', (0.035, y, -0.036), (W - 0.035, y, -0.036), 0.13, 0.03, up=(0, 0, 1), n=2)
    for y in (0.34, 1.1): t.plank('Paint', (0.06, y, -0.036), (W - 0.06, y + (0.6 if y < 1 else 0.68), -0.036), 0.1, 0.028, up=(0, 0, 1))
    for s in (1, -1): t.lathe('Brass', [(r - 0.006, -0.004), (r + 0.036, -0.004), (r + 0.036, 0.008), (r + 0.02, 0.018), (r - 0.002, 0.018), (r - 0.006, 0.0)], (cx, cy, 0.022 * s), 30, axis=(0, 0, s)); [t.lathe('Brass', [(0.0, 0.007), (0.006, 0.005), (0.008, 0)], (cx + math.cos(a) * (r + 0.018), cy + math.sin(a) * (r + 0.018), s * 0.039), 7, axis=(0, 0, s)) for a in (TAU * k / 8 for k in range(8))]
    t.lathe('Glass', [(0.0, 0.0), (r, 0.0)], (cx, cy, 0.0), 24, axis=(0, 0, 1))
    for y in (0.26, 1.86):
        P = [(-0.03, 0.03), (0.12, 0.028), (0.46, 0.021), (0.62, 0.017), (0.67, 0.036), (0.72, 0.026), (0.79, 0.003)]; t.loft('Iron', [[(x, y + h, 0.023), (x, y - h, 0.023), (x, y - h, 0.03), (x, y + h, 0.03)] for x, h in P]); t.log('Iron', (-0.02, y - 0.06, 0.03), (-0.02, y + 0.06, 0.03), 0.017, seg=10, n=1)
        for x in (0.07, 0.24, 0.42, 0.67): t.lathe('Iron', [(0.0, 0.01), (0.008, 0.008), (0.012, 0)], (x, y, 0.029), 8, axis=(0, 0, 1))
    x = W - 0.13
    for s in (1, -1): t.lathe('Iron', [(0.0, 0.012), (0.016, 0.011), (0.042, 0.005), (0.047, 0)], (x, 1.02, s * 0.022), 16, axis=(0, 0, s)); t.tube('Iron', [(x + math.sin(a) * 0.05, 0.98 - math.cos(a) * 0.05, s * (0.042 - 0.005 * math.cos(a))) for a in (TAU * k / 18 for k in range(18))], 0.0068, 7, closed=True); t.log('Iron', (x, 1.028, s * 0.022), (x, 1.028, s * 0.055), 0.009, seg=8, n=1)
    t.box('Iron', (x + 0.005, 0.86, 0.024), (0.06, 0.1, 0.006))
    return t.build(bevel=0.003, smooth=40)

def front():
    t = Part('LD_Front', 9); W, H = 0.96, 2.12; d = 0.024
    for x in (0.055, W / 2, W - 0.055): t.plank('Paint', (x, 0.012, 0), (x, H, 0), 0.11 if x != W / 2 else 0.1, 2 * d, up=(0, 0, 1))
    for y, h in ((0.12, 0.21), (0.98, 0.17), (H - 0.065, 0.13)): t.plank('Paint', (0.1, y, 0), (W - 0.1, y, 0), 2 * d - 0.002, h, up=(0, 1, 0))
    for xa, xb in ((0.11, W / 2 - 0.05), (W / 2 + 0.05, W - 0.11)):
        for ya, yb in ((0.225, 0.895), (1.065, H - 0.13)):
            t.box('Paint', ((xa + xb) / 2, (ya + yb) / 2, 0), (xb - xa, yb - ya, 0.018))
            for s in (-1, 1): k = 0.045; t.loft('Paint', [[(xa + q, ya + q, s * z), (xb - q, ya + q, s * z), (xb - q, yb - q, s * z), (xa + q, yb - q, s * z)] for q, z in ((k, 0.008), (k + 0.03, 0.019))]); [t.tube('Paint', [(xa + 0.006, y, s * 0.0135) if False else (px, py, s * 0.0135) for px, py in pts], 0.0065, 5) for y, pts in ((0, [(xa, ya), (xb, ya)]), (0, [(xa, yb), (xb, yb)]), (0, [(xa, ya), (xa, yb)]), (0, [(xb, ya), (xb, yb)]))]
    for s in (1, -1): t.lathe('Brass', [(0.032, 0.0), (0.03, 0.006), (0.011, 0.01), (0.01, 0.03), (0.022, 0.036), (0.031, 0.05), (0.029, 0.064), (0.015, 0.073), (0.0, 0.074)], (W - 0.06, 1.0, s * d), 18, axis=(0, 0, s)); t.box('Brass', (W - 0.06, 0.9, s * (d + 0.0015)), (0.032, 0.07, 0.003))
    t.box('Brass', (W / 2, 1.0, d + 0.002), (0.24, 0.055, 0.004)); t.box('Iron', (W / 2, 1.0, d + 0.0045), (0.19, 0.026, 0.002)); t.box('Brass', (W / 2, 0.13, d + 0.0015), (W - 0.06, 0.16, 0.003))
    for y in (0.3, 1.06, 1.84): t.log('Brass', (-0.004, y - 0.05, -d), (-0.004, y + 0.05, -d), 0.009, seg=8, n=1)
    return t.build(bevel=0.003, smooth=40)
DOORS = ['LD_Portal', 'LD_Leaf', 'LD_Front']
