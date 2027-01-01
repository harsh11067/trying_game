# The horses' corner by the stone basin, and the miller's things: a hitching rail with a blanket, halter and bridle over it, a hay
# rack that is being eaten from, a saddle on its stand, buckets, a fork, a salt stone; grain sacks, a measure, a sieve and a broom.
# y up, metres, each group about its own origin. Run with th_lib.py loaded (run_stable.py does both).
import math
from mathutils import Vector, Matrix
COL.update(Straw='#b39a5e', Salt='#cfc4b4', Hay='#b7994f', HayPale='#d3bd7c', HayDark='#5f4d26')
NAMES = ['SC_Rail', 'SC_Rack', 'SC_Hay', 'SC_Saddle', 'SC_Bits', 'SC_Salt', 'ML_Sacks', 'ML_Tools']

def cloth(t, key, fn, nu, nv, th=0.012):
    """a thick cloth: fn(u, v) → point, its two faces and its hem"""
    P = [[Vector(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]; N = [[None] * (nv + 1) for _ in range(nu + 1)]
    for i in range(nu + 1):
        for j in range(nv + 1): a = P[min(i + 1, nu)][j] - P[max(i - 1, 0)][j]; b = P[i][min(j + 1, nv)] - P[i][max(j - 1, 0)]; N[i][j] = a.cross(b).normalized()
    rings = []
    for i in range(nu + 1): rings.append([P[i][j] + N[i][j] * th / 2 for j in range(nv + 1)] + [P[i][j] - N[i][j] * th / 2 for j in range(nv, -1, -1)])
    return t.loft(key, rings)

def straws(t, n, at, size=0.3, r=0.0028, key='Straw'):
    for _ in range(n):
        p, d = at(); d = Vector(d).normalized(); L = size * t.r.uniform(0.5, 1.2); a = Vector(p) - d * L / 2; s = d.orthogonal().normalized() * L * t.r.uniform(-0.1, 0.1); w = r * t.r.uniform(0.7, 1.5); t.tube(key, [a, a + d * L / 2 + s, a + d * L], [w, w * 0.9, w * 0.4], 3) if n < 1e9 else None

def rail():
    t = Part('SC_Rail', 11); r = t.r
    for x in (-1.6, 1.6):
        t.log('Hewn', (x, -0.35, 0), (x + 0.02, 1.2, 0.015), 0.072, 0.06, seg=12, n=7, wob=0.12, bend=0.02); t.stone('RiverStone', (x + 0.13, 0.01, 0.05), (0.13, 0.07, 0.1)); t.stone('RiverStone', (x - 0.12, 0.0, -0.06), (0.1, 0.06, 0.12)); t.stone('RiverStone', (x, 0.0, 0.15), (0.11, 0.05, 0.08))
    t.log('Bark', (-2.0, 1.0, 0.085), (2.02, 1.04, 0.09), 0.056, 0.043, seg=12, n=14, wob=0.16, bend=0.045); [t.lash((x, 1.0 + 0.01 * (x > 0), 0.045), (0.25 * s, 1, 0.5 * s), 0.1, 4, 0.0085, key='Rope', tail=s > 0) for x in (-1.6, 1.6) for s in (-1, 1)]
    # where ropes have been tied for years the bark is worn off and the wood shines
    for x in (-0.55, 0.62): t.log('PaleWood', (x - 0.07, 1.012 + 0.005, 0.0915), (x + 0.07, 1.016 + 0.005, 0.0915), 0.0575, 0.0565, seg=12, n=2, wob=0.05)
    # a lead rope: three turns, a hitch, and its end hanging
    P = [Vector((0.62 + 0.02 * k / 7 - 0.03, 1.017 + 0.068 * math.cos(TAU * k / 7), 0.0915 + 0.068 * math.sin(TAU * k / 7))) for k in range(22)]; P += [P[-1] + Vector((0.01, -0.09, 0.03)), P[-1] + Vector((0.02, -0.3, 0.035)), P[-1] + Vector((0.0, -0.55, 0.02)), P[-1] + Vector((0.05, -0.78, 0.05))]; t.tube('Rope', P, 0.009, 6, caps=True); t.tube('Rope', [P[-1] + Vector((0, 0.03, 0)), P[-1] + Vector((0, -0.02, 0)), P[-1] + Vector((0.004, -0.07, 0.01))], [0.014, 0.016, 0.006], 6, caps=True)
    # a blanket thrown over, one side longer, its folds
    def blanket(u, v):
        x = -1.28 + 0.78 * u; s = (v - 0.42) * 1.25; R = 0.064; a = s / R; f = 0.022 * math.sin(u * 15 + s * 2) + 0.014 * math.sin(u * 31 + 2 + s * 3)
        if abs(a) < math.pi / 2: return (x, 1.008 + R * math.cos(a), 0.087 + R * math.sin(a))
        d = (abs(s) - R * math.pi / 2); return (x + 0.03 * math.sin(d * 4 + u * 2), 1.008 - d, 0.087 + math.copysign(R + 0.012 + abs(f) * min(1, d * 5) + 0.05 * d * d, s))
    cloth(t, 'Quilt', blanket, 26, 30, 0.014)
    for k in (0.06, 0.13, 0.87, 0.94): cloth(t, 'Linen' if k in (0.13, 0.87) else 'Indigo', lambda u, v: (lambda p: (p[0], p[1] + (0.0085 if abs((v - 0.42) * 1.25) < 0.1 else 0), p[2] + math.copysign(0.0085, (v - 0.42)) * (abs((v - 0.42) * 1.25) >= 0.1)))(blanket(u, k + (v - 0.5) * 0.035)), 26, 2, 0.003)
    # a bridle on the post's head: crown, cheeks, noseband, two rings and the reins
    def strap(pts, w=0.021, th=0.004, key='Leather'):
        Q = [Vector(p) for p in pts]; R = []
        for i, p in enumerate(Q): d = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized(); o = (p - Vector((1.62, p.y, 0.015))); o = (o - d * o.dot(d)).normalized() if o.length > 1e-4 else Vector((0, 0, 1)); s = d.cross(o).normalized(); R.append([p + s * w / 2 + o * th / 2, p - s * w / 2 + o * th / 2, p - s * w / 2 - o * th / 2, p + s * w / 2 - o * th / 2])
        t.loft(key, R)
    for s in (-1, 1): strap([(1.62, 1.215, 0.015), (1.62 + s * 0.05, 1.205, 0.03), (1.62 + s * 0.082, 1.14, 0.055), (1.62 + s * 0.1, 0.98, 0.075), (1.62 + s * 0.098, 0.8, 0.085), (1.62 + s * 0.085, 0.66, 0.09)])
    strap([(1.62 + 0.108 * math.sin(a), 0.84 + 0.015 * math.cos(a), 0.035 + 0.085 * math.cos(a)) for a in (TAU * k / 16 for k in range(17))], 0.024)
    strap([(1.62 + 0.1 * math.sin(a), 1.07 - 0.03 * math.cos(a), 0.03 + 0.08 * math.cos(a)) for a in (-1.5 + 3.0 * k / 8 for k in range(9))], 0.022)
    for s in (-1, 1): c = Vector((1.62 + s * 0.085, 0.635, 0.095)); t.tube('Iron', [c + Vector((0.006 * s, 0.03 * math.cos(a), 0.03 * math.sin(a))) for a in (TAU * k / 14 for k in range(14))], 0.0042, 6, closed=True)
    t.tube('Iron', [(1.62 - 0.085, 0.635, 0.095), (1.62, 0.628, 0.108), (1.62 + 0.085, 0.635, 0.095)], [0.007, 0.01, 0.007], 8, caps=True)
    strap([(1.62 + 0.085, 0.61, 0.1), (1.71, 0.45, 0.13), (1.68, 0.3, 0.14), (1.62, 0.25, 0.145), (1.555, 0.3, 0.14), (1.53, 0.45, 0.13), (1.535, 0.61, 0.1)], 0.016)
    return t.build(bevel=0.003)

def rack():
    t = Part('SC_Rack', 12); W = 0.98
    for x in (-W, W):
        for s in (-1, 1): t.log('Hewn', (x, -0.3, s * 0.36), (x * 0.985, 1.34, s * 0.42), 0.05, 0.042, seg=10, n=6, wob=0.12, bend=0.02)
        t.log('Hewn', (x, 0.36, -0.5), (x, 0.36, 0.5), 0.036, seg=9, n=3, wob=0.1); t.log('Hewn', (x, 1.24, -0.52), (x, 1.24, 0.52), 0.034, seg=9, n=3, wob=0.1)
        for s in (-1, 1): t.lash((x, 0.36, s * 0.37), (0.2, 1, 0.9 * s), 0.056, 3, 0.007, key='Rope', tail=s > 0); t.lash((x, 1.24, s * 0.415), (0.2, 1, 0.9 * s), 0.052, 3, 0.007, key='Rope', tail=s < 0)
    for s in (-1, 1): t.log('Hewn', (-W - 0.12, 1.19, s * 0.46), (W + 0.12, 1.2, s * 0.46), 0.032, seg=9, n=8, wob=0.12, bend=0.012)
    t.log('Hewn', (-W - 0.06, 0.52, 0), (W + 0.06, 0.52, 0), 0.04, seg=9, n=8, wob=0.1, bend=-0.01)
    for s in (-1, 1):
        for k in range(13): x = -W + 0.09 + k * (2 * W - 0.18) / 12 + t.u(0.012); t.log('PaleWood' if k % 5 == 2 else 'Hewn', (x, 0.53, s * 0.02), (x + t.u(0.015), 1.29 + t.u(0.02), s * 0.475), 0.0145, 0.012, seg=7, n=3, wob=0.14, bend=t.u(0.015))
    # boards under it catch what falls
    for k in range(4): z = -0.27 + k * 0.18; t.plank('Deck', (-W - 0.04, 0.4, z), (W + 0.05 + t.u(0.03), 0.4, z), 0.168, 0.022, n=4, bow=0.006, wane=0.03)
    t.plank('Deck', (-W, 0.47, 0.37), (W, 0.47, 0.37), 0.022, 0.12, n=3, wane=0.03); t.plank('Deck', (-W, 0.47, -0.37), (W, 0.47, -0.37), 0.022, 0.12, n=3, wane=0.03)
    return t.build(bevel=0.003)

def hay():
    t = Part('SC_Hay', 13); W = 0.88; r = t.r; dip = lambda x: 0.15 * math.exp(-((x - 0.42) / 0.2) ** 2) + 0.05 * math.exp(-((x + 0.5) / 0.16) ** 2)      # (somebody has been at it)
    # a dark heart to it, never seen whole; all the rest is stalks
    rings = []
    for i in range(13):
        f = i / 12; x = -W * 0.9 + 1.8 * W * f; e = max(0.06, math.sin(math.pi * (0.02 + 0.96 * f)) ** 0.6); R = []
        for k in range(12):
            a = TAU * k / 12; y = 0.62 + (1.12 - dip(x) - 0.62) * (0.5 + 0.5 * math.sin(a)) * (0.55 + 0.45 * e); w = (0.03 + 0.3 * (y - 0.58) / 0.6) * e; R.append(Vector((x, y + 0.05 * noise.noise(Vector((k * 1.3, i * 1.1, 8))), math.cos(a) * w * (1 + 0.5 * noise.noise(Vector((k * 0.9, i * 0.8, 2)))))))
        rings.append(R)
    t.loft('HayDark', rings)
    def heap(layer):
        def at():
            x = r.uniform(-W, W); u = r.uniform(-1, 1); h = 1.15 + layer - dip(x) + 0.1 * (1 - (x / W) ** 2) - 0.16 * abs(u) ** 2.4 + 0.07 * noise.noise(Vector((x * 4, u * 2, layer * 9))); return (x, h, u * 0.4), (r.uniform(-1, 1), r.uniform(-0.45, 0.35), r.uniform(-0.9, 0.9) + u * 0.5)
        return at
    for l in (-0.05, 0.0, 0.05): straws(t, 330, heap(l), 0.36, 0.0033, 'Hay' if l else 'HayPale')
    # pressed against the bars, and hanging out between them
    def side(): x = r.uniform(-W, W); h = r.random() ** 0.8; s = r.choice((-1, 1)); return (x, 0.58 + 0.58 * h, s * (0.035 + 0.38 * h - 0.02)), (r.uniform(-0.8, 0.8), r.uniform(-1, -0.1), s * r.uniform(-0.1, 0.55))
    straws(t, 620, side, 0.3, 0.0031, 'Hay'); straws(t, 160, side, 0.24, 0.003, 'HayPale')
    def end(): s = r.choice((-1, 1)); h = r.random(); return (s * (W - 0.03 + r.uniform(-0.05, 0.05)), 0.6 + 0.55 * h, r.uniform(-1, 1) * (0.03 + 0.34 * h)), (s * r.uniform(-0.2, 0.8), r.uniform(-1, 0.2), r.uniform(-0.8, 0.8))
    straws(t, 240, end, 0.26, 0.0032, 'Hay')
    def tray(): return (r.uniform(-W, W), 0.425 + r.uniform(0, 0.035), r.uniform(-0.33, 0.33)), (r.uniform(-1, 1), r.uniform(-0.05, 0.05), r.uniform(-1, 1))
    straws(t, 170, tray, 0.22, 0.0028, 'HayPale')
    def ground(): a = r.uniform(0, TAU); d = 0.3 + 0.85 * r.random() ** 0.7; return (math.cos(a) * d * 1.35, 0.014 + r.uniform(0, 0.025), math.sin(a) * d), (r.uniform(-1, 1), r.uniform(-0.04, 0.08), r.uniform(-1, 1))
    straws(t, 300, ground, 0.24, 0.0028, 'HayPale')
    return t.build()

def saddle():
    t = Part('SC_Saddle', 14); Y = 0.92
    t.log('Hewn', (-0.5, Y, 0), (0.52, Y + 0.01, 0), 0.085, 0.078, seg=14, n=6, wob=0.1)
    for x, d in ((-0.36, -1), (0.38, 1)):
        for s in (-1, 1): t.log('Hewn', (x, Y - 0.02, s * 0.03), (x + d * 0.1, -0.06, s * 0.33), 0.036, 0.03, seg=9, n=5, wob=0.12, bend=0.012)
        t.log('Hewn', (x + d * 0.055, 0.42, -0.24), (x + d * 0.055, 0.42, 0.24), 0.022, seg=8, n=2)
    # one section of it across the horse: an arch that spreads into the flaps
    def arch(x, rise, half, drop, n=16, th=0.0): return [Vector((x, Y + 0.1 + rise + th - drop * (1 - math.cos(a)) if abs(a) < 2 else 0, math.sin(a) * half)) for a in (-1.45 + 2.9 * k / n for k in range(n + 1))]
    def shell(key, secs, th): 
        R = []
        for s in secs:
            a = arch(*s); m = []
            for i, p in enumerate(a): d = (a[min(i + 1, len(a) - 1)] - a[max(i - 1, 0)]).normalized(); m.append(p + Vector((0, d.z, -d.y)).normalized() * th)
            R.append(m + a[::-1])
        t.loft(key, R)
    shell('Wool', [(-0.36, 0.0, 0.2, 0.44), (-0.33, 0.004, 0.23, 0.5), (0, -0.004, 0.245, 0.52), (0.33, 0.004, 0.23, 0.5), (0.36, 0.0, 0.2, 0.44)], 0.022)
    shell('Quilt', [(-0.345, 0.0235, 0.208, 0.452), (-0.315, 0.0275, 0.243, 0.5), (-0.29, 0.027, 0.2445, 0.5)], 0.006); shell('Quilt', [(0.29, 0.027, 0.2445, 0.5), (0.315, 0.0275, 0.243, 0.5), (0.345, 0.0235, 0.208, 0.452)], 0.006)
    # the seat: high behind, a dip, and up again to the pommel
    S = [(-0.3, 0.1, 0.13, 0.16), (-0.27, 0.135, 0.165, 0.2), (-0.22, 0.115, 0.175, 0.24), (-0.12, 0.066, 0.17, 0.3), (0.0, 0.05, 0.155, 0.33), (0.1, 0.066, 0.135, 0.31), (0.17, 0.105, 0.11, 0.25), (0.205, 0.14, 0.085, 0.18), (0.225, 0.135, 0.07, 0.14)]; shell('Leather', S, 0.03)
    shell('Leather', [(-0.14, 0.032, 0.235, 0.36), (-0.1, 0.034, 0.25, 0.47), (0.02, 0.034, 0.255, 0.5), (0.13, 0.034, 0.25, 0.46), (0.17, 0.032, 0.235, 0.34)], 0.008)
    t.lathe('Leather', [(0.001, 0), (0.02, 0.0), (0.016, 0.03), (0.014, 0.05), (0.03, 0.066), (0.03, 0.076), (0.001, 0.082)], (0.2, Y + 0.265, 0), 12, axis=(0.28, 1, 0))
    for s in (-1, 1):
        x = 0.03; z = s * 0.268; t.box('Leather', (x, Y - 0.26, z), (0.032, 0.4, 0.006)); t.box('Brass', (x, Y - 0.2, z + s * 0.005), (0.04, 0.03, 0.005))
        c = Vector((x, Y - 0.53, z)); P = [c + Vector((0.058 * math.sin(a) * (1 if math.cos(a) > -0.3 else 1.08), 0.07 * max(math.cos(a), -0.72), 0)) for a in (TAU * k / 18 for k in range(18))]; t.tube('Iron', P, 0.0065, 6, closed=True); t.box('Iron', tuple(c + Vector((0, -0.052, 0))), (0.1, 0.008, 0.036))
        t.box('Leather', (-0.11, Y - 0.3, z * 0.97), (0.05, 0.26, 0.005))
    return t.build(bevel=0.002)

def bucket(t, c, h=0.27, r0=0.115, r1=0.145, full=None, tilt=None):
    n = 13; C = Vector(c)
    for k in range(n):
        a = TAU * k / n; w = TAU / n * 0.485; q = lambda r, y, b: C + Vector((math.cos(a + b) * r, y, math.sin(a + b) * r)); dh = t.u(0.006)
        t.loft('PaleWood' if k % 4 else 'Cedar', [[q(r0, 0, -w), q(r0, 0, w), q(r0 - 0.014, 0, w), q(r0 - 0.014, 0, -w)], [q(r1, h + dh, -w), q(r1, h + dh, w), q(r1 - 0.013, h + dh, w), q(r1 - 0.013, h + dh, -w)]])
    for y in (0.16, 0.78): r = r0 + (r1 - r0) * y; t.lathe('Iron', [(r - 0.002, y * h - 0.011), (r + 0.0035, y * h - 0.011), (r + 0.0042, y * h + 0.011), (r - 0.001, y * h + 0.011)], c, 26)
    t.lathe('PaleWood', [(0.001, 0.022), (r0 - 0.01, 0.022)], c, 13); 
    if full: t.lathe(full[0], [(0.001, full[1] * h), (r0 + (r1 - r0) * full[1] - 0.01, full[1] * h)], c, 18)
    for s in (-1, 1): t.box('Iron', (c[0] + s * (r1 + 0.003), c[1] + h * 0.94, c[2]), (0.008, 0.05, 0.024))
    t.tube('Iron', [C + Vector((math.cos(a) * (r1 + 0.008), h * 0.96 + math.sin(a) * 0.02 - 0.0, 0.006 + math.sin(a) * (r1 + 0.01))) for a in (math.pi * k / 12 for k in range(13))], 0.0045, 6, caps=True)

def bits():
    t = Part('SC_Bits', 15); bucket(t, (0, 0.0, 0), full=('Water', 0.8)); bucket(t, (0.36, 0.0, 0.16), h=0.25)
    # a fork stuck in the turf, its handle polished where hands hold it
    t.log('PaleWood', (0.75, 0.3, -0.25), (0.93, 1.5, -0.32), 0.017, 0.0155, seg=9, n=8, wob=0.05, bend=0.02); a, b = Vector((0.75, 0.32, -0.25)), Vector((0.735, 0.22, -0.244)); t.lathe('Iron', [(0.019, 0), (0.021, 0.1)], tuple(b), 10, axis=(0.15, 1, -0.058))
    for s in (-1, 0, 1): t.tube('Iron', [b, b + Vector((-0.004, -0.025, s * 0.07)), b + Vector((-0.02, -0.1, s * 0.078)), b + Vector((-0.02, -0.25, s * 0.07)), b + Vector((0.005, -0.34, s * 0.066))], [0.007, 0.007, 0.006, 0.005, 0.002], 6, caps=True)
    return t.build(bevel=0.002)

def salt():
    t = Part('SC_Salt', 16); t.log('Hewn', (0, -0.3, 0), (0.01, 0.62, 0.01), 0.085, 0.078, seg=12, n=5, wob=0.14); t.box('Hewn', (0.01, 0.635, 0.01), (0.26, 0.035, 0.24), 0.3)
    t.stone('Salt', (0.01, 0.705, 0.01), (0.1, 0.062, 0.083), seed=4, sub=3, rough=0.3, flat=0.2); t.stone('Salt', (0.085, 0.67, 0.07), (0.022, 0.016, 0.02))
    return t.build(bevel=0.003)

def sack(t, c, h=0.62, r=0.2, lean=0.0, ry=0.0, key='Linen', open_=False):
    C = Vector(c); cs, sn = math.cos(ry), math.sin(ry); ph = t.r.random() * 30; R = []
    prof = [(0.55, 0.0), (0.93, 0.02), (1.06, 0.12), (1.05, 0.3), (1.0, 0.5), (0.94, 0.68), (0.72, 0.8), (0.34, 0.865), (0.24, 0.89), (0.3, 0.93), (0.42, 1.0)] if not open_ else [(0.55, 0.0), (0.93, 0.02), (1.07, 0.14), (1.06, 0.36), (1.0, 0.56), (0.97, 0.7), (1.06, 0.74), (1.1, 0.7), (1.08, 0.66), (1.0, 0.68), (0.93, 0.7), (0.9, 0.62)]
    for k, (w, y) in enumerate(prof):
        ring = []
        for i in range(26):
            a = TAU * i / 26; gather = (0.16 * math.sin(a * 9 + ph) if 0.78 < y and not open_ else 0.02 * math.sin(a * 5 + ph)); q = w * r * (1 + 0.11 * noise.noise(Vector((math.cos(a) * 1.5 + ph, math.sin(a) * 1.5, y * 3))) + gather * (0.5 if y < 0.9 else 1)); sq = 1 + 0.07 * math.cos(4 * a) * (y < 0.25); x, z = math.cos(a) * q * sq, math.sin(a) * q * sq * 0.86; yy = y * h; x += lean * yy * yy; ring.append(C + Vector((x * cs + z * sn, yy, -x * sn + z * cs)))
        R.append(ring)
    t.loft(key, R, cap=True)
    if not open_: p = C + Vector((lean * (0.885 * h) ** 2 * cs, 0.885 * h, -lean * (0.885 * h) ** 2 * sn)); t.lash(p, (0, 1, 0), r * 0.25, 3, 0.006, key='Rope')
    return C

def sacks():
    t = Part('ML_Sacks', 17); sack(t, (0, 0, 0), 0.66, 0.21, 0.1, 0.3); sack(t, (0.43, 0, 0.06), 0.6, 0.2, 0.12, 2.6, key='Wicker' if False else 'Linen'); sack(t, (0.16, 0, 0.42), 0.56, 0.21, 0, 1.1, open_=True)
    C = Vector((0.16, 0.0, 0.42)); rings = [[C + Vector((math.cos(a) * w * 0.19, y + 0.008 * math.sin(a * 3), math.sin(a) * w * 0.165)) for a in (TAU * i / 18 for i in range(18))] for w, y in ((1.0, 0.37), (0.75, 0.395), (0.35, 0.42), (0.03, 0.43))]; t.loft('Straw', rings)      # barley
    for s, y in ((1, 0.012), (-1, 0.45)): pass
    return t.build()

def tools():
    t = Part('ML_Tools', 18)
    # a one-shō measure, corners nailed, with grain in it; its levelling stick; a wooden scoop
    for a, b in (((-0.09, 0), (0.09, 0)), ((0.09, 0), (0.09, 0.18)), ((0.09, 0.18), (-0.09, 0.18)), ((-0.09, 0.18), (-0.09, 0))): t.plank('PaleWood', (a[0], 0.055, a[1]), (b[0], 0.055, b[1]), 0.011, 0.1, n=1)
    t.box('PaleWood', (0, 0.012, 0.09), (0.18, 0.012, 0.18)); t.box('Straw', (0, 0.075, 0.09), (0.168, 0.01, 0.168)); t.log('PaleWood', (-0.15, 0.112, 0.05), (0.16, 0.112, 0.11), 0.009, seg=8, n=1)
    # a sieve leaning
    c = Vector((0.52, 0.2, -0.04)); ax = Vector((0.1, 0.42, 1)).normalized(); t.lathe('PaleWood', [(0.2, -0.045), (0.206, -0.045), (0.206, 0.045), (0.2, 0.045), (0.2, -0.045)], tuple(c), 30, axis=tuple(ax)); t.lathe('Wicker', [(0.001, -0.03), (0.2, -0.03)], tuple(c), 30, axis=tuple(ax)); t.lathe('Bamboo', [(0.2065, -0.012), (0.21, -0.012), (0.21, 0.012), (0.2065, 0.012)], tuple(c), 30, axis=tuple(ax))
    # a bamboo broom against the post
    a, b = Vector((-0.45, 0.5, 0.0)), Vector((-0.3, 1.55, -0.22)); t.bamboo('Bamboo', a, b, 0.014, 7, 0.24); d = (a - b).normalized(); r = t.r
    for k in range(64): s = Vector((r.uniform(-1, 1), 0, r.uniform(-1, 1))); q = a + d * r.uniform(-0.06, 0.02) + s * 0.012; e = a + d * r.uniform(0.38, 0.5) + s * 0.13; e.y = max(e.y, 0.01); t.tube('BambooOld', [q, q.lerp(e, 0.5) + s * 0.018, e], [0.0032, 0.0026, 0.001], 3)
    for k in (0.0, 0.06): t.lash(a + d * k, d, 0.021 + k * 0.1, 4, 0.004, key='Rope', tail=False)
    return t.build(bevel=0.0015)

def stable(): rail(); rack(); hay(); saddle(); bits(); salt(); sacks(); tools(); return {n: tris(scene().objects[n]) for n in NAMES}
