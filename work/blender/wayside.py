# What people have set down along the ways: the resting place on the ridge (four posts, a thatched cap, a wall of field stones), stone
# lanterns, a guide post, trail marks, the fire with its kettle, a cairn, a small Jizo in his shelter, the iron fire basket of the pass,
# a pail, a creel and two rods by the water, and the cattle barn of the western pasture.
# In Blender: exec th_lib.py, shrine.py (for its hexagons), hamlet.py, then this file, then wayside_all().  → yugure_blender/wayside/{wayside.blend, wayside_raw.glb}
SCENE = 'YG_Wayside'
OUT = r"C:\Users\kumar\yugure_blender\wayside"
os.makedirs(OUT, exist_ok=True)
COL.update(Bengara='#7a3423', Bib='#8e2f26', Ash='#8d8880', Embers='#3a1c12', Kettle='#26221f', Rust='#4a3830', Flag='#8a867c')

# ---------------------------------------------------------------- stones fitted together the way they were found
def clip(P, a, b, c):
    """keep what lies on a·x + b·y <= c"""
    out = []; n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]; dp, dq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if dp <= 0: out.append(p)
        if (dp < 0 < dq) or (dq < 0 < dp): f = dp / (dp - dq); out.append((lerp(p[0], q[0], f), lerp(p[1], q[1], f)))
    return out

def fieldstone(t, key, place, w, h, cell=(0.5, 0.34), gap=0.012, bulge=0.05, back=0.1, loop=False, cuts=(), rough=0.02, N=(10, 14)):
    """a face w × h of irregular stones, none cut, each bearing on two others. place(u, v, d) → where it is, d outward. loop: u goes round. cuts: half planes to keep"""
    r = t.r; rows = max(1, round(h / cell[1])); S = []
    for j in range(rows):
        n = max(1, round(w / cell[0] * r.uniform(0.86, 1.14))); o = r.random()
        for i in range(n): S.append((((i + o + t.u(0.3)) % n) * w / n, (j + 0.5 + t.u(0.34)) * h / rows))
    A = S + ([(x + w, y) for x, y in S] + [(x - w, y) for x, y in S] if loop else [])
    for x, y in S:
        P = [(x - 1.2, 0), (x + 1.2, 0), (x + 1.2, h), (x - 1.2, h)]
        if not loop: P = clip(clip(P, -1, 0, 0), 1, 0, w)
        for X, Y in A:
            dx, dy = X - x, Y - y; d = math.hypot(dx, dy)
            if d < 1e-6 or d > 1.9 or len(P) < 3: continue
            P = clip(P, dx / d, dy / d, (dx * (x + X) + dy * (y + Y)) / 2 / d - gap)
        for a, b, c in cuts: P = clip(P, a, b, c) if len(P) > 2 else P
        if len(P) < 3: continue
        for k in range(2): P = [q for i in range(len(P)) for a, b in ((P[i], P[(i + 1) % len(P)]),) for q in ((lerp(a[0], b[0], 0.19), lerp(a[1], b[1], 0.19)), (lerp(a[0], b[0], 0.81), lerp(a[1], b[1], 0.81)))]
        L = [math.hypot(P[(i + 1) % len(P)][0] - P[i][0], P[(i + 1) % len(P)][1] - P[i][1]) for i in range(len(P))]; tot = sum(L)
        if tot < 0.35: continue
        m = max(N[0], min(N[1], round(tot / 0.13))); Q = []; k = 0; acc = 0.0
        for i in range(m):
            s = tot * i / m
            while acc + L[k] < s: acc += L[k]; k += 1
            f = (s - acc) / max(1e-9, L[k]); a, b = P[k], P[(k + 1) % len(P)]; Q.append((lerp(a[0], b[0], f), lerp(a[1], b[1], f)))
        cx, cy = sum(q[0] for q in Q) / m, sum(q[1] for q in Q) / m; B = bulge * r.uniform(0.6, 1.25); tx, ty = t.u(0.35) * B * 4, t.u(0.35) * B * 4
        def lay(k, d): return [place(cx + (u - cx) * k, cy + (v - cy) * k, d + (u - cx) * k * tx + (v - cy) * k * ty + rough * fbm(u * 2.6, v * 2.6, x * 5)) for u, v in Q]
        K = [[t.v(p) for p in L_] for L_ in (lay(1.0, -back), lay(1.0, -0.012), lay(0.93, B * 0.6), lay(0.68, B * 0.95), lay(0.34, B * 1.04))]; c = t.v(place(cx, cy, B * 1.05 + rough * fbm(cx * 2.6, cy * 2.6, x * 5)))
        fs = [t.bm.faces.new([a[i], a[(i + 1) % m], b[(i + 1) % m], b[i]]) for a, b in zip(K, K[1:]) for i in range(m)] + [t.bm.faces.new([K[-1][i], K[-1][(i + 1) % m], c]) for i in range(m)]
        t.tag(fs, key); t.face(fs, None, G(place(cx, cy, -0.35)))
        for f in fs: f.smooth = True

def block(t, key, c, size, seed=0, sub=2, k=0.16, rough=0.05, ry=0.0):
    """a roughly squared stone"""
    n = sub + 1; V_ = {}; fs = []; cs, sn = math.cos(ry), math.sin(ry)
    def v(i, j, l):
        if (i, j, l) not in V_:
            p = Vector((2 * i / n - 1, 2 * j / n - 1, 2 * l / n - 1)); p = p.lerp(p.normalized() * 1.12, k); q = 1 + rough * fbm(p.x * 1.4 + seed, p.y * 1.4, p.z * 1.4 + seed * 2); x, y, z = p.x * size[0] / 2 * q, p.y * size[1] / 2 * q, p.z * size[2] / 2 * q
            V_[i, j, l] = t.v((c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs))
        return V_[i, j, l]
    for a in range(n):
        for b in range(n):
            for e in (0, n):
                for P in (lambda u, w: (u, w, e), lambda u, w: (u, e, w), lambda u, w: (e, u, w)): fs.append(t.bm.faces.new([v(*P(a, b)), v(*P(a + 1, b)), v(*P(a + 1, b + 1)), v(*P(a, b + 1))]))
    t.face(fs, None, G(c))
    for f in fs: f.smooth = True
    return t.tag(fs, key)

# ---------------------------------------------------------------- the resting place on the ridge
PW, PH, PP = 2.2, 1.54, 1.7            # half its terrace, how high that stands, where the posts are
def pav_stone():
    """origin on the floor's middle; the ground lies 1.54 below; the steps go down to the front"""
    t = Part('WS_PavStone', 201); r = t.r; rc = 0.2; side = 2 * (PW - rc); arc = math.pi / 2 * rc; P = 4 * (side + arc)
    def path(u):
        u = u % P; k = int(u // (side + arc)); q = u - k * (side + arc); a = k * math.pi / 2
        if q < side: x, z, n = -PW + rc + q, PW, (0, 1)
        else: b = (q - side) / rc; x, z, n = PW - rc + math.sin(b) * rc, PW - rc + math.cos(b) * rc, (math.sin(b), math.cos(b))
        c, s = math.cos(a), math.sin(a); return x * c + z * s, -x * s + z * c, n[0] * c + n[1] * s, -n[0] * s + n[1] * c
    def at(u, v, d): x, z, nx, nz = path(u); d += 0.15 * (1 - v / (PH + 0.2)); return (x + nx * d, v - PH - 0.24, z + nz * d)       # it leans in as it rises
    fieldstone(t, 'RiverStone', at, P, PH + 0.2, (0.52, 0.34), 0.011, 0.055, 0.12, loop=True, rough=0.03)
    R = [[at(P * i / 40, v, -0.05) for i in range(40)] for v in (0, PH + 0.2)]; fs = t.loft('Soot', R, cap=False); t.face(fs, None, G((0, -PH / 2, 0)))
    # the kerb, the paving laid in beaten earth
    q = 0.0
    while q < P - 0.1: w = min(r.uniform(0.34, 0.62), P - q); x, z, nx, nz = path(q + w / 2); block(t, 'RiverStone', (x - nx * 0.13, -0.075 + t.u(0.008), z - nz * 0.13), (w - 0.018, 0.17, 0.32), seed=q * 3, ry=math.atan2(nx, nz) + t.u(0.03), rough=0.06, k=0.12); q += w
    fs = [t.bm.faces.new([t.v((a * 1.95, -0.018, b * 1.95)) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))])]; t.face(fs, (0, 1, 0)); t.tag(fs, 'Doma')
    fieldstone(t, 'Flag', lambda u, v, d: (u - 1.93, d - 0.012, 1.93 - v), 3.86, 3.86, (0.62, 0.56), 0.014, 0.012, 0.03, rough=0.006, N=(9, 13))
    # five steps, two or three stones to each, and what holds them at the sides
    for k in range(5):
        y, z = -0.24 - 0.26 * k, 2.37 + 0.32 * k; x = -1.0; cut = [r.uniform(0.8, 1.2)] if k % 2 else [r.uniform(0.55, 0.75), r.uniform(1.3, 1.5)]
        for a, b in zip([0] + cut, cut + [2.0]): block(t, 'RiverStone', (x + (a + b) / 2, y - 0.15 + t.u(0.006), z + t.u(0.012)), (b - a - 0.012, 0.3, 0.4), seed=k * 7 + a, rough=0.045, k=0.1, ry=t.u(0.012))
    for s in (-1, 1): fieldstone(t, 'RiverStone', lambda u, v, d: (s * (1.02 + d), v - PH - 0.24, 2.2 + u), 1.7, 1.5, (0.4, 0.3), 0.01, 0.04, 0.1, cuts=[(0.8125 / 1.29, 1 / 1.29, (PH + 0.13) / 1.29)], rough=0.025); fs = [t.bm.faces.new([t.v((s * 0.99, yy, zz)) for zz, yy in ((2.2, -PH - 0.2), (3.78, -PH - 0.2), (3.78, -1.56), (2.2, -0.5))])]; t.face(fs, (s, 0, 0)); t.tag(fs, 'Soot')
    for x, z in ((-PP, -PP), (PP, -PP), (-PP, PP), (PP, PP)): t.stone('RiverStone', (x, 0.03, z), (0.2, 0.075, 0.2), sub=2, rough=0.2, flat=0.5)
    return t.build(bevel=0, smooth=50)

def pav_wood():
    t = Part('WS_PavWood', 211); r = t.r; top = 2.6
    for x, z in ((-PP, -PP), (PP, -PP), (-PP, PP), (PP, PP)): t.log('Hewn', (x, 0.07, z), (x * 0.985, top, z * 0.985), 0.098, 0.084, 14, 7, 0.07, 0.012)
    for s in (-1, 1):        # beams over the posts, their ends left long; ties below
        t.log('Hewn', (-PP - 0.42, top + 0.02, s * PP * 0.985), (PP + 0.42, top + 0.02, s * PP * 0.985), 0.088, 0.08, 12, 7, 0.07, 0.015); t.log('Hewn', (s * PP * 0.985, top + 0.13, -PP - 0.42), (s * PP * 0.985, top + 0.13, PP + 0.42), 0.085, 0.078, 12, 7, 0.07, 0.015)
        for a, b in (((-PP, 2.2, s * PP), (PP, 2.2, s * PP)), ((s * PP, 2.3, -PP), (s * PP, 2.3, PP))): t.plank('Hewn', a, b, 0.11, 0.045, up=(0, 0, 1) if a[2] == b[2] else (1, 0, 0), n=4, bow=0.004, wane=0.03)
    soff = lambda q: 2.13 + (2.52 - q) * 0.8           # under the thatch, q out from the middle
    for sx in (-1, 1):
        for sz in (-1, 1): t.log('Hewn', (sx * 2.5, soff(2.5) - 0.05, sz * 2.5), (sx * 0.04, soff(0.04) - 0.05, sz * 0.04), 0.06, 0.045, 9, 6, 0.09, 0.012)
    for a in range(4):
        c, s = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2); P = lambda x, y, z: (x * c + z * s, y, -x * s + z * c)
        for k in range(-5, 6): x = k * 0.42 + t.u(0.015); e = abs(x) + 0.05; t.bamboo('BambooOld', P(x, soff(2.5) - 0.03, 2.5), P(x, soff(e) - 0.03, e), 0.024, 6, 0.36)
        for q in (2.3, 1.95, 1.6, 1.25, 0.9, 0.55): t.bamboo('BambooOld', P(-q, soff(q) + 0.004, q), P(q, soff(q) + 0.004, q), 0.014, 5, 0.4)
        t.lash(P(0.42, soff(2.3) - 0.01, 2.3), P(0, 0.62, -0.78), 0.03, 3, 0.006, 'Rope', False)
    t.log('Hewn', (0, soff(0.0) - 0.5, 0), (0, soff(0) + 0.1, 0), 0.075, 0.07, 10, 2, 0.05)
    # benches round three sides, a rail of cane behind each
    for (x, z, ry, L) in ((0, -1.5, 0.0, 1.56), (1.5, 0.05, math.pi / 2, 1.42), (-1.5, 0.05, -math.pi / 2, 1.42)):
        c, s = math.cos(ry), math.sin(ry); P = lambda a, y, b: (x + a * c - b * s, y, z + a * s + b * c); f = 1 if z < -1 else -1          # b: toward the middle
        if z > -1: P = lambda a, y, b, sg=(1 if x > 0 else -1): (x - sg * b, y, z + a)
        for a in (-L + 0.14, 0, L - 0.14): t.log('Hewn', P(a, -0.01, 0.12), P(a, 0.4, 0.12), 0.05, 0.046, 9, 2, 0.08); t.log('Hewn', P(a, -0.01, -0.14), P(a, 0.4, -0.14), 0.05, 0.046, 9, 2, 0.08); t.plank('Hewn', P(a, 0.395, -0.2), P(a, 0.395, 0.2), 0.06, 0.05)
        for b, w in ((0.115, 0.2), (-0.1, 0.215)): t.plank('Deck', P(-L, 0.442 + t.u(0.003), b), P(L, 0.442 + t.u(0.003), b + t.u(0.004)), w, 0.042, n=5, bow=0.005, wane=0.02)
        for y in (0.66, 0.86): t.bamboo('BambooOld', P(-L - 0.12, y, -0.215), P(L + 0.12, y + t.u(0.01), -0.215), 0.02, 7, 0.34)
        for k in range(9): a = lerp(-L + 0.08, L - 0.08, k / 8); t.bamboo('BambooOld', P(a, 0.44, -0.2), P(a, 0.92, -0.2), 0.012, 6, 0.3)
        for a in (-L + 0.08, 0, L - 0.08): t.lash(P(a, 0.86, -0.207), (c, 0, s), 0.024, 3, 0.005, 'Rope')
    # the glass: brass draws in a lacquered tube, on a turned post
    t.log('Hewn', (0, -0.05, 2.0), (0, 1.13, 2.0), 0.06, 0.045, 12, 3, 0.03); t.lathe('Brass', [(0.0, 1.12), (0.06, 1.12), (0.062, 1.15), (0.035, 1.17), (0.02, 1.2), (0.0, 1.2)], (0, 0, 2.0), 16); d = Vector((0, -0.07, 1)).normalized(); c = Vector((0, 1.27, 2.0))
    t.lathe('Lacquer', [(0.0, -0.1), (0.043, -0.1), (0.046, 0.34), (0.0, 0.34)], c, 22, d)
    for a, b, q in ((0.33, 0.39, 0.051), (-0.11, -0.085, 0.048), (0.1, 0.12, 0.048), (-0.32, -0.1, 0.036), (-0.5, -0.32, 0.029), (-0.53, -0.5, 0.034)): t.lathe('Brass', [(0.0, a), (q * 0.97, a), (q, a + 0.004), (q, b - 0.004), (q * 0.97, b), (0.0, b)], c, 22, d)
    for s in (-1, 1): t.plank('Brass', (s * 0.05, 1.17, 2.0), (s * 0.052, 1.285, 2.0), 0.022, 0.006, up=(1, 0, 0))
    return t.build(bevel=0.004, smooth=44)

def pav_roof():
    t = Part('WS_PavRoof', 221); r = t.r; E = 2.66; TOP = 4.82; S = 0.8; soff = lambda q: 2.14 + (2.52 - q) * 0.8; rg = lambda h, y, rc, seed=1.0, amp=0.012: ring(h, h, y, rc, seed, amp, 12, 12, 4)
    under = [rg(q, soff(q) + 0.018, 0.02 + 0.13 * q, 1, 0.0) for q in (0.05, 0.6, 1.2, 1.8, 2.3, 2.5)]; fu = t.loft('Thatch', under, cap=False); [setattr(f, 'smooth', True) for f in fu]; t.face(fu, (0, -1, 0))
    R = [rg(2.5, soff(2.5) + 0.018, 0.345, 1, 0.0), rg(E - 0.03, 2.06, 0.5, 2), rg(E + 0.03, 2.14, 0.55, 2), rg(E + 0.06, 2.32, 0.6, 2), rg(E + 0.05, 2.5, 0.62, 3)]
    for i in range(1, 11): q = i / 10; h = lerp(E, 0.14, q); R.append(rg(h, lerp(2.56, TOP, q) - 0.12 * math.sin(math.pi * q), 0.62 * (1 - 0.7 * q) if q < 0.95 else 0.1, 5))
    fs = t.loft('Thatch', R, cap=False); t.face(fs[60 * 0:], None, G((0, 2.45, 0))); lay_uv(t, fs + fu); [setattr(f, 'smooth', True) for f in fs]
    base = rg(E - 0.02, 2.1, 0.52, 2); path = [(p, Vector((p[0], 0, p[2])).normalized()) for p in base + base[:1]]; straws(t, 'Thatch', path, 1200, (0.02, 0.08), 0.25, 0.0032)
    # bark over the peak, tied down, an old jar upturned on it to keep the rain out
    for h, y0, y1 in ((0.34, 4.5, 4.72), (0.24, 4.66, 4.9)): n = 18; t.loft('TBark', [[(math.cos(a) * q * (1 + 0.05 * fbm(math.cos(a), y, math.sin(a))), y, math.sin(a) * q * (1 + 0.05 * fbm(math.cos(a), y, math.sin(a)))) for a in (TAU * k / n for k in range(n))] for q, y in ((h, y0), (h + 0.02, y0 + 0.02), (h * 0.55, y1))])
    t.lash((0, 4.74, 0), (0, 1, 0), 0.21, 4, 0.014, 'Rope', False); t.lathe('Glaze', [(0.2, 4.8), (0.215, 4.81), (0.21, 4.85), (0.19, 4.88), (0.235, 4.98), (0.24, 5.08), (0.2, 5.19), (0.12, 5.25), (0.12, 5.27), (0.0, 5.27)], (0, 0, 0), 26, wob=0.02)
    return t.build(smooth=50)

# ---------------------------------------------------------------- lanterns of stone
def toro():
    """the standing one: the shrine's lantern (shrine.py), cut again by another hand"""
    g = dict(globals()); exec(open(HOME + r"\\shrine.py", encoding='utf-8').read().replace("Part('SH_Lantern', 11)", "Part('WS_Toro', 19)"), g); g['SCENE_SH'] = SCENE; return g['lantern']()

def yukimi():
    """the low one for the water's edge: four bowed legs, a wide cap for the snow to lie on"""
    t = Part('WS_Yukimi', 231); S = 'RiverStone'; t.stone(S, (0, -0.02, 0), (0.5, 0.1, 0.44), seed=9, sub=3, rough=0.2)
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4; c, s = math.cos(a), math.sin(a); R = []
        for q, y, w, h in ((0.14, 0.35, 0.08, 0.045), (0.21, 0.352, 0.082, 0.05), (0.275, 0.325, 0.08, 0.052), (0.315, 0.26, 0.074, 0.048), (0.322, 0.18, 0.068, 0.043), (0.325, 0.11, 0.068, 0.043), (0.345, 0.055, 0.074, 0.05)):
            i = len(R); tx, ty = ((1, 0), (0.95, -0.2), (0.6, -0.75), (0.12, -1), (0, -1), (0.08, -1), (0.22, -1))[i]; nx, ny = -ty, tx; ln = math.hypot(nx, ny); nx, ny = nx / ln, ny / ln
            R.append([((q + nx * u) * c - v * s, y + ny * u, (q + nx * u) * s + v * c) for u, v in ((h, -w * 0.7), (h * 1.1, 0), (h, w * 0.7), (0, w), (-h, w * 0.7), (-h, -w * 0.7), (0, -w))])
        t.loft(S, R)
    t.loft(S, [hexring(q, y, l, 3) for q, y, l in ((0.2, 0.33, 0), (0.29, 0.36, 0), (0.315, 0.385, 0.004), (0.315, 0.425, 0.004), (0.285, 0.445, 0), (0.2, 0.45, 0))])
    R0, y0, y1 = 0.205, 0.445, 0.685
    for k in range(6):
        a = TAU * k / 6; c, s = math.cos(a), math.sin(a); t.loft(S, [[(c * (R0 + dx) - s * dz, y, s * (R0 + dx) + c * dz) for dx, dz in ((-0.028, -0.022), (0.008, -0.026), (0.008, 0.026), (-0.028, 0.022))] for y in (y0, y1)])
        b = a + TAU / 12; n = (math.cos(b), math.sin(b)); q = (-n[1], n[0]); d = R0 * math.cos(math.pi / 6); w = R0 * 0.5; pl = lambda x, y, z, n=n, q=q, d=d: (n[0] * (d + z) + q[0] * x, y, n[1] * (d + z) + q[1] * x)
        t.slab(S, [(-w, y0), (w, y0), (w, y1), (-w, y1)], [[(-0.06, y0 + 0.045), (0.06, y0 + 0.045), (0.06, y1 - 0.045), (-0.06, y1 - 0.045)]], -0.022, 0.0, place=pl)
        for x in (-0.02, 0.02): t.box('Hewn', (n[0] * (d - 0.012) + q[0] * x, (y0 + y1) / 2, n[1] * (d - 0.012) + q[1] * x), (0.007, 0.155, 0.007))
        t.box('Hewn', (n[0] * (d - 0.012), (y0 + y1) / 2, n[1] * (d - 0.012)), (0.012, 0.007, 0.012)); f = panel(t, 'Paper', *(pl(x, 0, -0.024)[::2] for x in (-0.066, 0.066)), y0 + 0.04, y1 - 0.04, n, 0.5)
    t.loft(S, [hexring(q, y, l, 4) for q, y, l in ((0.2, 0.67, 0), (0.42, 0.685, 0.02), (0.56, 0.695, 0.035), (0.575, 0.72, 0.04), (0.555, 0.74, 0.038), (0.44, 0.785, 0.022), (0.3, 0.835, 0.008), (0.17, 0.875, 0.002), (0.11, 0.89, 0))])
    t.lathe(S, [(0.0, 0.875), (0.105, 0.88), (0.115, 0.9), (0.1, 0.915), (0.062, 0.922), (0.075, 0.945), (0.082, 0.975), (0.07, 1.01), (0.035, 1.04), (0.0, 1.06)], seg=16, wob=0.04)
    return t.build(bevel=0.005, smooth=46)

# ---------------------------------------------------------------- guides
def sign():
    """a guide post: squared cedar under a little shingled cap; its two boards are pegged on where they are needed (origin: the peg)"""
    t = Part('WS_SignPost', 241); r = t.r; t.plank('Hewn', (0, -0.45, 0), (0, 2.02, 0), 0.135, 0.135, up=(0, 0, 1), n=6, bow=0.006, wane=0.04)
    for a in range(4):
        c, s = math.cos(a * math.pi / 2), math.sin(a * math.pi / 2); P = lambda x, y, z: (x * c + z * s, y, -x * s + z * c)
        for j, (z0, y0, z1, y1) in enumerate(((0.235, 1.965, 0.09, 2.1), (0.15, 2.05, 0.0, 2.19))):
            f = [P(-z0, y0, z0), P(z0, y0, z0), P(max(z1, 0.004), y1, z1), P(-max(z1, 0.004), y1, z1)]; t.loft('Shake', [[(x, y + d, z) for x, y, z in f] for d in (0, 0.018)])
    t.lathe('Hewn', [(0.0, 2.17), (0.035, 2.18), (0.045, 2.215), (0.03, 2.25), (0.0, 2.265)], seg=10)
    for a, q, s in ((0.4, 0.17, 0.15), (2.0, 0.19, 0.17), (3.6, 0.17, 0.13), (5.0, 0.2, 0.16)): t.stone('RiverStone', (math.cos(a) * q, 0.02, math.sin(a) * q), (s, 0.1, s * 0.8), rough=0.3)
    t.build(bevel=0.005); t = Part('WS_SignBoard', 243); O = [(-0.14, -0.088), (0.2, -0.094), (0.56, -0.086), (0.7, -0.012), (0.705, 0.006), (0.565, 0.088), (0.18, 0.092), (-0.145, 0.084), (-0.13, 0.02)]
    t.slab('PaleWood', O, [], 0.072, 0.098); t.lathe('Iron', [(0.014, 0.098), (0.012, 0.104), (0.0, 0.106)], (-0.035, 0.03, 0), 8, (0, 0, 1)); t.lathe('Iron', [(0.014, 0.098), (0.012, 0.104), (0.0, 0.106)], (0.035, -0.035, 0), 8, (0, 0, 1)); return t.build(bevel=0.004)

def mark():
    """a trail mark: a split chestnut stake, its head painted with red earth"""
    t = Part('WS_Mark', 251); w = 0.052
    def sq(y, k, tw=0.0, x=0.0): c, s = math.cos(tw), math.sin(tw); return [(x + (a * c - b * s) * w * k, y, (a * s + b * c) * w * k) for a, b in ((-1, -0.8), (-0.8, -1), (0.8, -1), (1, -0.8), (1, 0.8), (0.8, 1), (-0.8, 1), (-1, 0.8))]
    t.loft('Hewn', [sq(-0.45, 1.1), sq(0.1, 1.08, 0.02), sq(0.45, 1.03, 0.03, 0.004), sq(0.78, 1.0, 0.05, 0.002)], cap=False); t.loft('Bengara', [sq(0.78, 1.0, 0.05, 0.002), sq(0.79, 1.025, 0.05, 0.002), sq(0.95, 1.02, 0.06), sq(0.96, 0.995, 0.06)], cap=False); t.loft('Hewn', [sq(0.96, 0.995, 0.06), sq(1.05, 0.99, 0.06), sq(1.1, 0.2, 0.06)])
    for a, q, s in ((0.5, 0.12, 0.11), (2.3, 0.13, 0.13), (4.1, 0.12, 0.09)): t.stone('RiverStone', (math.cos(a) * q, 0.0, math.sin(a) * q), (s, 0.075, s * 0.8), rough=0.32, sub=1)
    return t.build()

def cairn():
    t = Part('WS_Cairn', 261); r = t.r
    for k in range(9): a = TAU * k / 9 + t.u(0.2); t.stone('RiverStone', (math.cos(a) * 0.36, 0.04, math.sin(a) * 0.36), (r.uniform(0.14, 0.2), 0.12, r.uniform(0.12, 0.16)), rough=0.34)
    y = 0.05
    for w, h in ((0.33, 0.13), (0.27, 0.11), (0.23, 0.1), (0.17, 0.085), (0.13, 0.07), (0.085, 0.05), (0.05, 0.04)): t.stone('RiverStone', (t.u(0.035), y + h, t.u(0.035)), (w, h, w * r.uniform(0.75, 0.95)), rough=0.24, sub=2); y += h * 1.72
    for k in range(5): a = r.random() * TAU; q = r.uniform(0.55, 0.8); t.stone('RiverStone', (math.cos(a) * q, 0.0, math.sin(a) * q), (0.07, 0.05, 0.06), rough=0.3, sub=1)
    return t.build(smooth=60)

def jizo():
    """the little guardian of travellers, in his board shelter: someone keeps his bib new and brings him rice and flowers"""
    t = Part('WS_Jizo', 271); r = t.r; S = 'RiverStone'; block(t, S, (0, 0.05, 0), (0.78, 0.2, 0.62), 3, rough=0.08, k=0.2); block(t, S, (0, 0.2, -0.02), (0.36, 0.12, 0.32), 5, rough=0.05, k=0.15); Y = 0.255
    t.lathe(S, [(0.0, 0.0), (0.145, 0.0), (0.155, 0.02), (0.13, 0.045), (0.0, 0.05)], (0, Y, 0), 20, wob=0.03); y = Y + 0.04
    t.lathe(S, [(0.0, 0.0), (0.105, 0.0), (0.112, 0.03), (0.108, 0.1), (0.115, 0.18), (0.122, 0.235), (0.108, 0.275), (0.07, 0.3), (0.045, 0.31), (0.0, 0.31)], (0, y, 0), 24, wob=0.03); hy = y + 0.375
    t.stone(S, (0, hy, 0), (0.081, 0.095, 0.083), seed=2, sub=3, rough=0.0)
    for s in (-1, 1): t.stone(S, (s * 0.079, hy - 0.012, -0.004), (0.013, 0.034, 0.019), seed=4, sub=2, rough=0.0); t.tube('Soot', [(s * (0.018 + 0.0065 * k), hy + 0.004 - 0.005 * math.sin(math.pi * k / 5), 0.0832 - 0.0014 * k * k * 0.42) for k in range(6)], 0.0021, 4)
    t.stone(S, (0, hy - 0.014, 0.082), (0.0095, 0.02, 0.009), seed=1, sub=2, rough=0.0); t.tube('Soot', [(x, hy - 0.046 - 0.002 * math.cos(x * 100), 0.0765 - abs(x) * 0.15) for x in (-0.014, -0.007, 0, 0.007, 0.014)], 0.0018, 4)
    for s in (-1, 1): t.stone(S, (s * 0.0125, y + 0.135, 0.116), (0.0125, 0.036, 0.014), seed=6, sub=2, rough=0.0)
    B = []           # the bib, over a cord
    rb_ = lambda h: next((lerp(a[1], b[1], (h - a[0]) / (b[0] - a[0])) for a, b in (((0.0, 0.105), (0.03, 0.112)), ((0.03, 0.112), (0.1, 0.108)), ((0.1, 0.108), (0.18, 0.115)), ((0.18, 0.115), (0.235, 0.122)), ((0.235, 0.122), (0.275, 0.108)), ((0.275, 0.108), (0.3, 0.07)), ((0.3, 0.07), (0.31, 0.045))) if a[0] <= h <= b[0]), 0.05)
    for j in range(8): v = j / 7; h = 0.303 - 0.115 * v; B.append([(math.sin(a) * q, y + hh, math.cos(a) * q) for a in (lerp(-1.25, 1.25, i / 16) * (1 - 0.22 * v * v) for i in range(17)) for hh in (h - 0.02 * v * math.cos(a * 1.2),) for q in (max(rb_(hh), 0.078) + 0.009 + 0.004 * v * (1 + math.sin(a * 9)),)])
    V_ = [[t.v(p) for p in q] for q in B]; fs = [t.bm.faces.new([V_[j][i], V_[j][i + 1], V_[j + 1][i + 1], V_[j + 1][i]]) for j in range(7) for i in range(16)]; t.face(fs, None, G((0, y + 0.2, 0))); t.tag(fs, 'Bib'); t.tube('Bib', [(math.sin(a) * 0.086, y + 0.305, math.cos(a) * 0.086) for a in (TAU * k / 16 for k in range(16))], 0.0055, 5, closed=True)
    # rice on a saucer, a cup, a flower in a cut of bamboo
    t.lathe('Ceramic', [(0.0, 0.0), (0.03, 0.0), (0.05, 0.014), (0.048, 0.016), (0.028, 0.005), (0.0, 0.005)], (-0.1, 0.15, 0.22), 16); t.stone('Rice', (-0.1, 0.172, 0.22), (0.026, 0.02, 0.024), seed=8, sub=2, rough=0.05); t.lathe('Ceramic', [(0.0, 0.0), (0.018, 0.0), (0.026, 0.02), (0.028, 0.042), (0.025, 0.042), (0.022, 0.02), (0.0, 0.014)], (0.03, 0.15, 0.24), 14)
    t.bamboo('Bamboo', (0.17, 0.14, 0.19), (0.172, 0.29, 0.19), 0.02, 9, 0.1)
    for k in range(3): e = (0.17 + t.u(0.05), 0.4 + t.u(0.03), 0.2 + t.u(0.04)); t.tube('Leaf', [(0.172, 0.27, 0.19), (0.171, 0.34, 0.194), e], 0.003, 4); [t.stone('Petal' if k else 'PetalPale', (e[0] + math.cos(a) * 0.012, e[1] + 0.004, e[2] + math.sin(a) * 0.012), (0.011, 0.005, 0.009), sub=1, rough=0.1) for a in (TAU * i / 5 for i in range(5))]
    # the shelter
    panel(t, 'Soot', (-0.345, -0.281), (0.345, -0.281), 0.17, 1.1, (0, 1), 1.0); [panel(t, 'Soot', *(((sx * 0.379, -0.25), (sx * 0.379, 0.2))), 0.2, 1.04, (-sx, 0), 1.0) for sx in (-1, 1)]
    for sx in (-1, 1):
        for z, h in ((-0.27, 1.12), (0.27, 1.12)): t.plank('Hewn', (sx * 0.37, 0.02, z), (sx * 0.37, h, z), 0.055, 0.055, up=(0, 0, 1), n=2, bow=0.002, wane=0.03)
        t.plank('Hewn', (sx * 0.37, 1.1, -0.36), (sx * 0.37, 1.1, 0.42), 0.05, 0.055); y0 = 0.2
        for w in (0.21, 0.2, 0.22, 0.21): t.plank('Cedar', (sx * 0.37, y0 + w / 2, -0.25), (sx * 0.37, y0 + w / 2, 0.2), w - 0.006, 0.014, up=(sx, 0, 0), wane=0.02, n=2); y0 += w
    x = -0.345
    while x < 0.34: w = min(r.uniform(0.12, 0.18), 0.35 - x); t.plank('Cedar', (x + w / 2, 0.17, -0.27), (x + w / 2, 1.1, -0.27), w - 0.005, 0.014, up=(0, 0, 1)); x += w
    for s in (-1, 1):
        u = (s * math.sin(0.55), math.cos(0.55), 0); z = -0.42
        while z < 0.47: w = min(r.uniform(0.12, 0.17), 0.485 - z); t.plank('Shake', (0, 1.375 + t.u(0.004), z + w / 2), (s * 0.54, 1.375 - 0.54 * math.tan(0.55) + t.u(0.004), z + w / 2 + t.u(0.004)), w - 0.005, 0.017, up=u, n=2, bow=0.004); z += w
        t.plank('Hewn', (s * 0.3, 1.375 - 0.3 * math.tan(0.55) + 0.024, -0.45), (s * 0.3, 1.375 - 0.3 * math.tan(0.55) + 0.024, 0.5), 0.03, 0.02, up=u)
    t.plank('Hewn', (-0.36, 1.1, 0.27), (0.36, 1.1, 0.27), 0.05, 0.05, up=(0, 0, 1)); t.log('Hewn', (0, 1.4, -0.47), (0, 1.4, 0.52), 0.035, 0.032, 9, 2, 0.08)
    for z in (-0.27, 0.27): t.slab('Cedar', [(-0.37, 1.1), (0.37, 1.1), (0, 1.33)], [], z - 0.008, z + 0.008)
    return t.build(bevel=0.003, smooth=50)

# ---------------------------------------------------------------- fire
def fire():
    t = Part('WS_Fire', 281); r = t.r
    for k in range(11): a = TAU * k / 11 + t.u(0.08); s = r.uniform(0.12, 0.18); t.stone('RiverStone', (math.cos(a) * 0.56, 0.05, math.sin(a) * 0.56), (s, r.uniform(0.09, 0.13), s * r.uniform(0.75, 0.95)), rough=0.34)
    n = 22; R = [[(math.cos(a) * q * (1 + 0.05 * fbm(math.cos(a) * 2, q, math.sin(a) * 2)), y + 0.012 * fbm(math.cos(a) * 3 * q, 3, math.sin(a) * 3 * q), math.sin(a) * q) for a in (TAU * k / n for k in range(n))] for q, y in ((0.52, 0.0), (0.4, 0.045), (0.24, 0.07), (0.1, 0.08))]; fs = t.loft('Ash', R, cap=False); fs.append(t.bm.faces.new([t.v(p) for p in R[-1]])); t.tag(fs, 'Ash'); t.face(fs, (0, 1, 0)); [setattr(f, 'smooth', True) for f in fs]
    for k in range(7): a = TAU * k / 7 + t.u(0.25); c, s = math.cos(a), math.sin(a); L = r.uniform(0.3, 0.42); t.log('Charred', (c * L, 0.07 + t.u(0.01), s * L), (c * 0.03 + t.u(0.03), 0.2 + 0.03 * (k % 3), s * 0.03 + t.u(0.03)), r.uniform(0.032, 0.045), 0.024, 7, 4, 0.22, 0.008)
    for k in range(15): a = r.random() * TAU; q = r.uniform(0.02, 0.24); t.stone('Embers', (math.cos(a) * q, 0.085, math.sin(a) * q), (0.028, 0.017, 0.022), sub=1, rough=0.4)
    # three poles and a kettle, hung on an iron hook from a cord of vine
    for k in range(3): a = TAU * k / 3 + 0.5; c, s = math.cos(a), math.sin(a); t.log('Hewn', (c * 0.8, -0.05, s * 0.8), (-c * 0.09, 1.86 + 0.03 * k, -s * 0.09), 0.031, 0.021, 8, 6, 0.12, 0.02)
    t.lash((0, 1.72, 0), (0, 1, 0), 0.05, 5, 0.01, 'Rope'); t.tube('Rope', [(0, 1.7, 0), (0.004, 1.4, 0.003), (0, 1.2, 0)], 0.007, 5); t.tube('Iron', [(0, 1.21, 0), (0.0, 1.12, 0), (0.0, 1.03, 0), (0.018, 1.0, 0), (0.032, 1.02, 0), (0.03, 1.05, 0)], 0.0065, 6); K = (0.014, 0.7, 0)
    t.lathe('Kettle', [(0.0, 0.0), (0.07, 0.0), (0.108, 0.025), (0.126, 0.07), (0.122, 0.115), (0.092, 0.15), (0.058, 0.16), (0.056, 0.17), (0.03, 0.18), (0.012, 0.183), (0.01, 0.195), (0.018, 0.205), (0.012, 0.215), (0.0, 0.217)], K, 26); t.tube('Kettle', [(K[0] + 0.1, K[1] + 0.07, 0), (K[0] + 0.15, K[1] + 0.1, 0), (K[0] + 0.172, K[1] + 0.15, 0)], [0.022, 0.015, 0.01], 9, caps=True); t.tube('Kettle', [(K[0] + math.cos(a) * 0.108, K[1] + 0.135 + math.sin(a) * 0.185, 0) for a in (math.pi * k / 12 for k in range(13))], 0.0062, 6)
    return t.build(smooth=50)

def kagari():
    """the fire basket of the pass, hammered by a smith who made ploughshares: flat bars, riveted hoops, three legs"""
    t = Part('WS_Kagari', 291); r = t.r; Y = 1.12
    def bar(P, w, th, key='Rust'):
        rings = []; P = [Vector(p) for p in P]
        for i, p in enumerate(P):
            d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); o = Vector((p.x, 0, p.z)); s = d.cross(o if o.length > 1e-3 else Vector((1, 0, 0))).normalized(); q = s.cross(d).normalized(); rings.append([p + s * w / 2 + q * th / 2, p - s * w / 2 + q * th / 2, p - s * w / 2 - q * th / 2, p + s * w / 2 - q * th / 2])
        t.loft(key, rings)
    def smooth(P, n): 
        out = []; m = len(P) - 1
        for i in range(n + 1):
            u = i / n * m; k = min(int(u), m - 1); f = u - k; a, b, c, d = (Vector(P[max(0, k - 1)]), Vector(P[k]), Vector(P[k + 1]), Vector(P[min(m, k + 2)])); out.append(0.5 * ((2 * b) + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
        return out
    for k in range(12): a = TAU * k / 12; c, s = math.cos(a), math.sin(a); e = r.uniform(-0.02, 0.03); bar(smooth([(c * q, y, s * q) for q, y in ((0.06, Y - 0.01), (0.23, Y + 0.02), (0.34, Y + 0.18), (0.41, Y + 0.42), (0.49, Y + 0.6 + e), (0.535, Y + 0.635 + e))], 9), 0.026, 0.007)
    for q, y, w in ((0.13, Y - 0.002, 0.024), (0.305, Y + 0.11, 0.026), (0.392, Y + 0.33, 0.028), (0.455, Y + 0.53, 0.034)): n = 34; t.loft('Rust', [[(math.cos(a) * (q + d), y + h, math.sin(a) * (q + d)) for d, h in ((0.004, -w / 2), (0.011, -w / 2), (0.011 + 0.3 * w * (q > 0.2), w / 2), (0.004 + 0.3 * w * (q > 0.2), w / 2))] for a in (TAU * k / n for k in range(n))], closed=True); [t.stone('Rust', (math.cos(a) * (q + 0.016), y, math.sin(a) * (q + 0.016)), (0.008, 0.008, 0.008), sub=1, rough=0.0) for a in (TAU * k / 12 for k in range(12)) if q > 0.2]
    for k in range(3): a = TAU * k / 3 + 0.4; c, s = math.cos(a), math.sin(a); t.tube('Rust', smooth([(c * q, y, s * q) for q, y in ((0.31, Y + 0.12), (0.25, Y - 0.1), (0.2, Y - 0.36), (0.29, Y - 0.72), (0.5, 0.06), (0.56, -0.08))], 14), 0.019, 7, caps=True); t.lash((c * 0.2, Y - 0.36, s * 0.2), (0, 1, 0), 0.02, 3, 0.006, 'Rust', False)
    n = 28; t.loft('Rust', [[(math.cos(a) * (0.2 + d), Y - 0.36 + h, math.sin(a) * (0.2 + d)) for d, h in ((-0.03, -0.012), (-0.022, -0.012), (-0.022, 0.012), (-0.03, 0.012))] for a in (TAU * k / n for k in range(n))], closed=True)
    # split pine in it, fat with resin, standing out over the rim; stones to steady its feet
    for k in range(9): a = TAU * k / 9 + t.u(0.2); c, s = math.cos(a), math.sin(a); q = r.uniform(0.3, 0.42); h = Y + r.uniform(0.62, 0.86); t.log('Charred' if k % 3 == 0 else ('Cut' if k % 3 == 1 else 'TBark'), (-c * 0.12, Y + 0.06, -s * 0.12), (c * q, h, s * q), r.uniform(0.034, 0.048), 0.03, 6, 3, 0.25, 0.01)
    for k in range(4): a = TAU * k / 4 + 0.3; t.log('Cut' if k % 2 else 'TBark', (math.cos(a) * 0.26, Y + 0.1 + 0.05 * k, math.sin(a) * 0.26), (-math.cos(a) * 0.26, Y + 0.12 + 0.05 * k, -math.sin(a) * 0.26), 0.045, 0.04, 6, 3, 0.2)
    for k in range(13): a = TAU * k / 13 + t.u(0.12); q = 0.62 + t.u(0.08); s = r.uniform(0.12, 0.2); t.stone('RiverStone', (math.cos(a) * q, 0.03, math.sin(a) * q), (s, r.uniform(0.09, 0.14), s * r.uniform(0.7, 0.95)), rough=0.36)
    for k in range(6): a = r.random() * TAU; q = r.uniform(0.1, 0.4); t.stone('RiverStone', (math.cos(a) * q, 0.0, math.sin(a) * q), (0.1, 0.06, 0.09), rough=0.36, sub=1)
    return t.build(smooth=48)

def hook():
    """a post with an iron arm, where a traveller's lantern can wait: the arm reaches along +x, its eye at (0.255, 1.664)"""
    t = Part('WS_Hook', 301); t.plank('Hewn', (0, -0.3, 0), (0.012, 1.86, 0), 0.1, 0.1, up=(0, 0, 1), n=6, bow=0.008, wane=0.05); t.loft('Hewn', [[(0.012 + a * k, y, b * k) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for k, y in ((0.062, 1.86), (0.062, 1.88), (0.006, 1.95))])
    t.tube('Rust', [(0.04, 1.62, 0), (0.05, 1.7, 0), (0.12, 1.77, 0), (0.22, 1.765, 0), (0.275, 1.72, 0), (0.275, 1.675, 0), (0.25, 1.655, 0), (0.228, 1.675, 0)], [0.008, 0.008, 0.0075, 0.007, 0.0065, 0.006, 0.0055, 0.005], 7, caps=True); t.tube('Rust', [(0.05, 1.5, 0), (0.1, 1.6, 0), (0.17, 1.765, 0)], 0.0055, 6); t.box('Rust', (0.064, 1.56, 0), (0.006, 0.2, 0.034))
    for a, q, s in ((0.8, 0.12, 0.12), (3.0, 0.13, 0.1), (5.0, 0.13, 0.13)): t.stone('RiverStone', (math.cos(a) * q, 0.0, math.sin(a) * q), (s, 0.08, s * 0.8), rough=0.3)
    return t.build(bevel=0.006)

def bench():
    """a pine split down its length and laid on two short rounds, the flat of it worn smooth: the seat is at 0.47"""
    t = Part('WS_LogBench', 305); r = t.r; top = 0.47; R = []
    for i in range(13):
        x = lerp(-0.95, 0.95, i / 12); q = 0.205 * (1 + 0.05 * fbm(x * 1.7, 1, 0)); R.append([(x, top - 0.004 * (k in (0, 12)) - math.sin(a) * q * (1.05 + 0.05 * fbm(x * 3, k * 0.7, 2)), math.cos(a) * q * (1.12 + 0.05 * fbm(x * 3, k * 0.7, 5))) for k, a in enumerate(math.pi * j / 12 for j in range(13))])
    fs = t.loft('TBark', R); t.face(fs, None, G((0, 0.4, 0))); [setattr(f, 'smooth', True) for f in fs]; t.tag([f for f in fs if all(v.co.z > top - 0.012 for v in f.verts)], 'Hewn'); t.tag([f for f in fs if len(f.verts) > 4], 'Cut')
    for x in (-0.62, 0.6): t.log('TBark', (x, 0.12, -0.27), (x + 0.02, 0.125, 0.27), 0.155, 0.148, 13, 3, 0.05); [t.log('Cut', (x + (0.02 if z > 0 else 0), 0.12, z - 0.006), (x + (0.02 if z > 0 else 0), 0.12, z + 0.006), 0.139, 0.139, 13, 1) for z in (-0.27, 0.27)]
    return t.build(smooth=50)

# ---------------------------------------------------------------- by the water
def fishing():
    """a cooper's pail, a creel, and two rods in their rest"""
    t = Part('WS_Fishing', 311); r = t.r; r0, r1, h, th = 0.125, 0.15, 0.24, 0.013
    t.lathe('Cedar', [(0.0, 0.03), (r0 - th, 0.03), (r1 - th, h), (r1, h), (r0, 0.0), (0.0, 0.0)][::-1], (0, 0, 0), 22, wob=0.01); [t.lathe('BambooOld', [(lerp(r0, r1, q) + 0.001, h * q - 0.011), (lerp(r0, r1, q) + 0.008, h * q), (lerp(r0, r1, q) + 0.001, h * q + 0.011)], seg=22) for q in (0.2, 0.72)]; t.lathe('Water', [(0.138, 0.165), (0.0, 0.165)], seg=20)
    for s in (-1, 1): t.plank('Cedar', (s * 0.139, 0.0, 0), (s * 0.152, 0.4, 0), 0.052, 0.014, up=(1, 0, 0), n=2)
    t.log('Hewn', (-0.175, 0.37, 0), (0.175, 0.372, 0), 0.012, 0.012, 8, 2)
    c = (0.46, 0.0, 0.06); fs = t.lathe('Wicker', [(0.0, 0.0), (0.1, 0.0), (0.13, 0.05), (0.138, 0.11), (0.12, 0.18), (0.08, 0.225), (0.075, 0.25), (0.1, 0.285), (0.105, 0.29), (0.096, 0.285), (0.07, 0.25), (0.0, 0.22)], c, 26, wob=0.02)
    for k in range(9): y = 0.02 + 0.024 * k; q = [0.112, 0.124, 0.132, 0.137, 0.139, 0.135, 0.127, 0.115, 0.1][k]; t.tube('Wicker', [(c[0] + math.cos(a) * (q + 0.004 * math.sin(a * 13 + k * math.pi)), y, c[2] + math.sin(a) * (q + 0.004 * math.sin(a * 13 + k * math.pi))) for a in (TAU * i / 39 for i in range(39))], 0.0042, 4, closed=True)
    t.tube('Rope', [(c[0] - 0.08, 0.24, c[2]), (c[0] - 0.17, 0.2, c[2] + 0.05), (c[0] - 0.2, 0.04, c[2] + 0.1), (c[0] - 0.12, 0.008, c[2] + 0.2), (c[0] + 0.05, 0.008, c[2] + 0.22), (c[0] + 0.17, 0.05, c[2] + 0.12), (c[0] + 0.1, 0.24, c[2] + 0.02)], 0.006, 5)
    for x in (-0.42, 0.95): t.log('Hewn', (x, -0.2, -0.3), (x + 0.02, 0.62, -0.3), 0.022, 0.017, 7, 3, 0.1); [t.log('Hewn', (x + 0.02, 0.6, -0.3), (x + 0.02 + s * 0.055, 0.72, -0.3), 0.014, 0.01, 6, 2, 0.1) for s in (-1, 1)]
    for k, (y, z) in enumerate(((0.65, -0.31), (0.672, -0.275))): t.bamboo('Bamboo', (-0.95 - 0.1 * k, y - 0.03, z), (2.35 + 0.25 * k, y + 0.12, z + t.u(0.03)), 0.012, 7, 0.2); t.lash((-0.9, y - 0.03, z), (1, 0, 0), 0.012, 9, 0.0022, 'Rope', False)
    t.tube('Rope', [(2.33, 0.77, -0.3), (1.6, 0.5, -0.27), (0.6, 0.55, -0.27), (-0.6, 0.64, -0.29)], 0.0014, 3)
    return t.build(bevel=0.003)

def stack():
    """a winter's wood between two stakes, dry under boards held by stones: 2.4 m along z, its ends to both sides"""
    t = Part('WS_Stack', 315); r = t.r; [t.log('Hewn', (x, -0.1, z), (x + t.u(0.01), 1.32, z + t.u(0.02)), 0.04, 0.033, 7, 3, 0.12) for x in (-0.13, 0.15) for z in (-1.23, 1.23)]; [t.log('Hewn', (x, 0.03, -1.3), (x, 0.03, 1.3), 0.05, 0.045, 8, 3, 0.1) for x in (-0.13, 0.13)]
    firewood(t, -1.18, 1.18, 0.225, 0.075, 12, 0.45, axis='z', out=1, both=True)
    for k in range(5): z = lerp(-1.12, 1.12, k / 4); t.plank('Hewn', (-0.3, 1.16 + 0.004 * k, z), (0.3, 1.2, z), 0.05, 0.035)
    for sx in (-1, 1):
        for k in range(2): x = sx * (0.09 + 0.17 * k); t.plank('Shake', (x, 1.225 - 0.035 * k + (0.02 if sx > 0 and not k else 0), -1.36 + t.u(0.03)), (x + t.u(0.01), 1.22 - 0.035 * k + (0.02 if sx > 0 and not k else 0), 1.36 + t.u(0.03)), 0.2, 0.018, up=(sx * 0.2, 1, 0), n=6, bow=0.008, wane=0.03)
    for z, x in ((-0.95, 0.06), (-0.3, -0.1), (0.35, 0.09), (0.98, -0.05)): t.stone('RiverStone', (x, 1.275, z), (0.09, 0.05, 0.075), sub=2, rough=0.25)
    return t.build(smooth=42)

def cask():
    """a cedar cask bound in split bamboo, its lid on, a dipper across it"""
    t = Part('WS_Cask', 317); H = 0.86; q = lambda y: 0.3 + 0.045 * math.sin(math.pi * min(1, max(0, y / H)) * 0.92 + 0.12)
    n = 20; R = [[(math.cos(a) * (q(y) + e) * (1 - (0.012 if i % 3 == 0 else 0)), y, math.sin(a) * (q(y) + e) * (1 - (0.012 if i % 3 == 0 else 0))) for i, a in enumerate(TAU * k / (n * 3) for k in range(n * 3))] for y, e in ((0.0, -0.004), (0.02, 0.0), (0.22, 0.0), (0.45, 0.0), (0.68, 0.0), (H - 0.01, 0.0), (H, -0.006), (H, -0.026), (H - 0.05, -0.028))]; t.loft('Cedar', R, cap=False)
    for y in (0.09, 0.15, 0.62, 0.68, 0.78): t.tube('BambooOld', [(math.cos(a) * (q(y) + 0.007 + 0.002 * math.sin(a * 9)), y + 0.004 * math.sin(a * 7 + y * 40), math.sin(a) * (q(y) + 0.007 + 0.002 * math.sin(a * 9))) for a in (TAU * k / 40 for k in range(40))], 0.0085, 5, closed=True)
    for k in range(4): x = lerp(-0.21, 0.21, k / 3); w = math.sqrt(max(0.004, 0.302 ** 2 - (abs(x) + 0.0685) ** 2)); t.plank('Cedar', (x, H - 0.012, -w), (x, H - 0.012, w), 0.137, 0.024, n=2, wane=0.02)
    t.plank('Cedar', (-0.25, H + 0.013, 0.02), (0.25, H + 0.013, 0.02), 0.05, 0.026); c = (0.13, H + 0.028, -0.1); t.lathe('Cedar', [(0.0, 0.0), (0.045, 0.0), (0.047, 0.07), (0.04, 0.07), (0.038, 0.01), (0.0, 0.01)], c, 14); t.log('Cedar', (c[0], c[1] + 0.045, c[2]), (-0.27, H + 0.05, 0.14), 0.009, 0.008, 6, 2)
    return t.build(smooth=42)

# ---------------------------------------------------------------- the yard of the lantern works, and tea by the lake
COL.update(KasaPale='#c9bb98', Felt='#7a2a22', Kasa='#7a3024', Coal='#1b1a1c', Iron='#2e2a27')
def cart():
    """a daihachi handcart let down on its shafts: twenty-one spokes a wheel, a load of paper in straw wrappers on it"""
    t = Part('WY_Cart', 401); r = t.r; WR, WZ, AY, TH = 0.52, 0.47, 0.52, math.asin(0.315); c, s = math.cos(TH), math.sin(TH)
    L = lambda x, y, z: (x * c + y * s, AY - x * s + y * c, z)                       # the bed's own frame, tipped forward about the axle
    for sz in (-1, 1):
        z0 = sz * WZ; ph = r.random()
        for k in range(7):                                                           # seven felloes to a wheel
            a0, a1 = TAU * (k + ph) / 7 + 0.006, TAU * (k + 1 + ph) / 7 - 0.006; t.loft('Hewn', [[(math.cos(a) * q, AY + math.sin(a) * q, z0 + d) for q, d in ((WR - 0.085, -0.026), (WR - 0.006, -0.031), (WR - 0.006, 0.031), (WR - 0.085, 0.026))] for a in (lerp(a0, a1, i / 5) for i in range(6))])
            for j in range(3): a = lerp(a0, a1, (j + 0.5) / 3); t.plank('Hewn', (math.cos(a) * 0.075, AY + math.sin(a) * 0.075, z0), (math.cos(a) * (WR - 0.075), AY + math.sin(a) * (WR - 0.075), z0), 0.034, 0.026, up=(0, 0, 1), n=2, wane=0.05)
        R = [[(math.cos(a) * q, AY + math.sin(a) * q, z0 + d) for q, d in ((WR - 0.006, -0.027), (WR + 0.002, -0.027), (WR + 0.002, 0.027), (WR - 0.006, 0.027))] for a in (TAU * i / 40 for i in range(40))]; t.loft('Rust', R, cap=False, closed=True)
        t.lathe('Hewn', [(0.001, -0.115), (0.056, -0.115), (0.066, -0.09), (0.092, -0.035), (0.092, 0.035), (0.066, 0.09), (0.056, 0.115), (0.001, 0.115)][::-1], (0, AY, z0), 18, (0, 0, 1)); [t.lathe('Rust', [(0.06, q - 0.011), (0.0685, q - 0.011), (0.0685, q + 0.011), (0.06, q + 0.011)], (0, AY, z0), 18, (0, 0, 1)) for q in (-0.098, 0.098)]
        t.log('Rust', (0, AY + 0.03, z0 + sz * 0.135), (0, AY - 0.05, z0 + sz * 0.135), 0.008, 0.007, 6, 1)
        t.plank('Hewn', L(-1.12, 0.105, sz * 0.29), L(1.72, 0.085, sz * 0.27), 0.062, 0.085, n=6, bow=0.006, wane=0.03)
    t.log('Hewn', (0, AY, -WZ - 0.17), (0, AY, WZ + 0.17), 0.033, 0.033, 10, 2); t.plank('Hewn', L(0, 0.045, -0.36), L(0, 0.045, 0.36), 0.12, 0.05, up=L(0, 1, 0))
    t.log('Hewn', L(1.66, 0.09, -0.4), L(1.66, 0.09, 0.4), 0.024, 0.024, 9, 3, 0.05); [t.lash(L(1.66, 0.09, q), (0, 0, 1), 0.026, 5, 0.006, 'Rope') for q in (-0.27, 0.27)]
    for k in range(10): x = lerp(-1.05, 0.98, k / 9); t.plank('Hewn', L(x, 0.158, -0.37 + t.u(0.012)), L(x + t.u(0.01), 0.158, 0.37 + t.u(0.012)), 0.09, 0.022, up=(s, c, 0), n=2, wane=0.04)
    # paper in bales: straw matting rolled round them, tied three times, their ends tucked
    def bale(x, y, z, l=0.62, w=0.2, h=0.13):
        R = []; ph = r.random() * 9
        for q, f in ((-1, 0.0), (-1, 0.72), (-0.97, 0.94), (-0.62, 1.02), (-0.58, 0.955), (-0.54, 1.02), (0, 1.03), (0.54, 1.02), (0.58, 0.955), (0.62, 1.02), (0.97, 0.94), (1, 0.72), (1, 0.0)):
            R.append([L(x + (abs(math.cos(a)) ** 0.42) * (1 if math.cos(a) > 0 else -1) * w * f * (1 + 0.02 * math.sin(a * 5 + ph)), y + (abs(math.sin(a)) ** 0.42) * (1 if math.sin(a) > 0 else -1) * h * f, z + q * l / 2) for a in (TAU * i / 22 for i in range(22))])
        fs = t.loft('Straw', R, cap=False); [setattr(f, 'smooth', True) for f in fs]
        for q in (-0.58, 0.58): t.tube('Rope', [L(x + (abs(math.cos(a)) ** 0.42) * (1 if math.cos(a) > 0 else -1) * w * 0.985, y + (abs(math.sin(a)) ** 0.42) * (1 if math.sin(a) > 0 else -1) * h * 0.985, z + q * l / 2) for a in (TAU * i / 22 for i in range(22))], 0.007, 5, closed=True)
    for x in (-0.72, -0.28, 0.16): bale(x, 0.3, t.u(0.02))
    for x in (-0.5, -0.06): bale(x, 0.555, t.u(0.03))
    for k in range(14): a = TAU * k / 14; q = 0.05 * math.sqrt(r.random()); t.bamboo('Bamboo', L(0.52 + q * math.cos(a), 0.215 + q * math.sin(a), -0.62 + t.u(0.06)), L(0.52 + q * math.cos(a) * 1.1, 0.215 + q * math.sin(a) * 1.1, 0.62 + t.u(0.06)), 0.009, 5, 0.3)
    [t.lash(L(0.52, 0.215, q), (0, 0, 1), 0.058, 3, 0.006, 'Rope') for q in (-0.36, 0.36)]
    for z in (-0.17, 0.17): t.tube('Rope', [L(-1.02, 0.15, z), L(-0.94, 0.36, z), L(-0.72, 0.66, z), L(-0.5, 0.7, z), L(-0.06, 0.7, z), L(0.14, 0.66, z), L(0.38, 0.4, z), L(0.44, 0.15, z)], 0.008, 5)
    return t.build(bevel=0.003, smooth=40)

def rain():
    """the rain tub before a workshop's door, with the pails for a fire stacked on its lid"""
    t = Part('WY_Rain', 403); r = t.r; H = 0.74; r0, r1 = 0.35, 0.4
    for x in (-0.24, 0.24): t.plank('Hewn', (x, 0.0, -0.42), (x + t.u(0.01), 0.0, 0.42), 0.12, 0.1, n=2, wane=0.05)
    def staves(c, r0, r1, h, n, th=0.02, key='Cedar', hoops=(0.14, 0.78), rh=0.012):
        q = lambda y: lerp(r0, r1, y / h); R = [[(c[0] + math.cos(a) * (q(y) + e) * (1 - (0.01 if i % 3 == 0 else 0)), c[1] + y, c[2] + math.sin(a) * (q(y) + e) * (1 - (0.01 if i % 3 == 0 else 0))) for i, a in enumerate(TAU * k / (n * 3) for k in range(n * 3))] for y, e in ((0.0, -0.06), (0.0, 0.0), (h * 0.5, 0.0), (h - 0.004, 0.0), (h, -0.004), (h, -th + 0.003), (h - 0.05, -th), (h * 0.55, -th))]; t.loft(key, R, cap=False)
        for f in hoops: [t.tube('BambooOld', [(c[0] + math.cos(a) * (q(h * f + d) + rh * 0.55), c[1] + h * f + d + rh * 0.22 * math.sin(a * 5 + d * 90), c[2] + math.sin(a) * (q(h * f + d) + rh * 0.55)) for a in (TAU * k / 32 for k in range(32))], rh * 0.75, 5, closed=True) for d in ((0.0,) if rh < 0.008 else (-rh, rh))]
    staves((0, 0.05, 0), r0, r1, H, 22); Y = 0.05 + H
    for k in range(5):                                                               # a round lid of five boards
        x0, x1 = lerp(-0.424, 0.424, k / 5) + 0.0015, lerp(-0.424, 0.424, (k + 1) / 5) - 0.0015; e = [(x, math.sqrt(max(0.0, 0.424 ** 2 - x * x))) for x in (lerp(x0, x1, i / 7) for i in range(8))]; t.slab('Cedar', e + [(x, -z) for x, z in e[::-1] if z > 1e-4], [], 0.0, 0.024, lambda x, y, z: (x, Y + z, y))
    for z in (-0.2, 0.2): t.plank('Cedar', (-0.36, Y + 0.036, z), (0.36, Y + 0.036, z), 0.05, 0.022)
    P = [(-0.255, 0, 0.0), (0.0, 0, 0.02), (0.25, 0, -0.01), (-0.125, 1, 0.01), (0.13, 1, 0.0), (0.0, 2, 0.01)]
    for x, l, z in P:
        y = Y + 0.047 + l * 0.2; staves((x, y, z), 0.092, 0.114, 0.196, 12, 0.011, 'Hewn', (0.24, 0.74), 0.006); t.lathe('Hewn', [(0.001, 0.012), (0.09, 0.012), (0.09, 0.0), (0.001, 0.0)], (x, y, z), 14)
        if l == 2: t.tube('Rope', [(x - 0.105, y + 0.175, z), (x - 0.09, y + 0.27, z + 0.03), (x, y + 0.31, z + 0.04), (x + 0.09, y + 0.27, z + 0.03), (x + 0.105, y + 0.175, z)], 0.006, 5)
        else: a = r.random() * 3; t.tube('Rope', [(x + math.cos(a) * 0.112, y + 0.18, z + math.sin(a) * 0.112), (x + math.cos(a + 0.5) * 0.134, y + 0.11, z + math.sin(a + 0.5) * 0.134), (x + math.cos(a + 1.1) * 0.13, y + 0.07, z + math.sin(a + 1.1) * 0.13), (x + math.cos(a + 1.7) * 0.133, y + 0.12, z + math.sin(a + 1.7) * 0.133), (x + math.cos(a + 2.2) * 0.112, y + 0.18, z + math.sin(a + 2.2) * 0.112)], 0.005, 4)
    c = (0.12, Y + 0.047, 0.24); t.lathe('Cedar', [(0.0, 0.0), (0.05, 0.0), (0.052, 0.075), (0.045, 0.075), (0.043, 0.01), (0.0, 0.01)], c, 14); t.log('Cedar', (c[0], c[1] + 0.05, c[2]), (-0.32, Y + 0.075, 0.27), 0.009, 0.008, 6, 2)
    return t.build(bevel=0.002, smooth=42)

def canes():
    """bamboo for the lantern hoops: poles leaned on the wall to dry, a bundle on two sleepers, split strips coiled. The wall is at z = 0, they stand in front (+z)"""
    t = Part('WY_Canes', 405); r = t.r
    for k in range(17):
        x = lerp(-1.05, 0.95, k / 16) + t.u(0.04); f = 0.62 + t.u(0.12); h = r.uniform(2.3, 3.0); q = r.uniform(0.02, 0.031); t.bamboo('Bamboo' if r.random() < 0.7 else 'BambooOld', (x, -0.02, f), (x + t.u(0.16), h, q + 0.012 + 0.05 * (k % 2)), q, 8, 0.32)
    t.log('Hewn', (-1.25, 0.32, 0.86), (1.15, 0.34, 0.84), 0.034, 0.03, 8, 4, 0.06); [t.log('Hewn', (x, -0.25, 0.9), (x + 0.01, 0.42, 0.9), 0.034, 0.03, 7, 2) for x in (-1.15, 1.05)]; [t.lash((x, 0.33, 0.87), (1, 0, 0), 0.036, 4, 0.007, 'Rope') for x in (-1.15, 1.05)]
    for x in (-0.75, 0.6): t.log('Hewn', (x, 0.035, 1.05), (x + 0.02, 0.035, 1.55), 0.045, 0.04, 8, 2)
    c = (0.15, 1.3)
    for k in range(19): a = k * 2.4; q = 0.03 * math.sqrt(k) * 1.02; y = 0.205 + math.sin(a) * q; t.bamboo('Bamboo', (-1.3 + t.u(0.08), y, c[1] + math.cos(a) * q), (1.2 + t.u(0.08), y + t.u(0.01), c[1] + math.cos(a) * q + t.u(0.01)), 0.0205, 7, 0.34)
    [t.lash((x, 0.205, c[1]), (1, 0, 0), 0.142, 4, 0.009, 'Rope') for x in (-0.8, 0.0, 0.75)]
    for k in range(5): a0 = r.random() * 6; t.tube('Bamboo', [(1.42 + math.cos(a + a0) * (0.27 + 0.006 * math.sin(a * 3 + k)), 0.3 + math.sin(a + a0) * (0.27 + 0.006 * math.sin(a * 3 + k)), 0.42 + 0.022 * k - 0.2 * (0.3 + math.sin(a + a0) * 0.27)) for a in (TAU * i / 34 for i in range(34))], 0.006, 4, closed=True)
    return t.build(smooth=42)

def coal():
    """steam coal behind boards, the shovel standing in it. Its back is at z = 0, it is open to +z"""
    t = Part('WY_Coal', 407); r = t.r; W, D = 0.95, 1.25
    for x, z in ((-W, 0.05), (W, 0.05), (-W, D), (W, D), (0, 0.05)): t.log('Hewn', (x, -0.25, z), (x + t.u(0.01), 0.82 if z < 0.5 else 0.6, z), 0.05, 0.045, 8, 2, 0.08)
    for k in range(4): y = 0.1 + 0.18 * k; t.plank('Hewn', (-W - 0.06, y, 0.1), (W + 0.06, y + t.u(0.01), 0.1), 0.17, 0.03, up=(0, 0, 1), n=4, wane=0.05)
    for sx in (-1, 1):
        for k in range(3): y = 0.1 + 0.18 * k; t.plank('Hewn', (sx * (W - 0.055), y, 0.08), (sx * (W - 0.055), y + t.u(0.01), D + 0.08), 0.17, 0.03, up=(1, 0, 0), n=3, wane=0.05)
    top = lambda x, z: max(-0.03, 0.6 * (1 - (abs(x) / 1.25) ** 2.4) * (1 - max(0, (z - 0.42) / 1.18)) ** 1.15 + 0.05 * fbm(x * 3, z * 3, 5)) if z < 1.6 else -0.03
    NX, NZ = 22, 20; t.face(t.loft('Coal', [[(lerp(-0.87, 0.87, i / NX), top(lerp(-0.87, 0.87, i / NX), lerp(0.11, 1.5, j / NZ)) - 0.055 - 0.12 * max(0, j / NZ - 0.72), lerp(0.11, 1.5, j / NZ)) for j in range(NZ + 1)] for i in range(NX + 1)], cap=False), (0, 1, 0))
    for k in range(430):
        z = 0.13 + 1.6 * r.random() ** 1.1; x = r.uniform(-0.84, 0.84) * (1 if z < D else 0.75); q = r.uniform(0.03, 0.078) * (1.15 if z < D else 0.75); t.stone('Coal', (x, top(x, z) + q * 0.05 - 0.02, z), (q, q * r.uniform(0.6, 0.9), q * r.uniform(0.7, 1.0)), sub=1, rough=0.42)
    a, b = Vector((0.3, 0.36, 0.86)), Vector((0.62, 1.22, 1.12)); t.log('Hewn', a, b, 0.017, 0.016, 8, 3); d = (b - a).normalized(); sd = d.cross(Vector((0, 0, 1))).normalized(); up = sd.cross(d)
    t.log('Hewn', b - sd * 0.07, b + sd * 0.07, 0.014, 0.014, 7, 1); t.loft('Rust', [[a + d * h + sd * (w * u) + up * (k + 0.02 * (1 - abs(u))) for u, k in ((-1, 0.012), (-0.5, 0.0), (0.5, 0.0), (1, 0.012), (1, 0.016), (0.5, 0.004), (-0.5, 0.004), (-1, 0.016))] for h, w in ((-0.32, 0.075), (-0.27, 0.115), (-0.04, 0.12), (0.0, 0.1), (0.03, 0.03))])
    return t.build(smooth=30)

def tea():
    """a broad bench by the lake with a red felt over it, tea for whoever comes, two round cushions. The water lies before it (+z)"""
    t = Part('WL_Tea', 411); r = t.r; X, Z = 0.95, 0.46
    for x in (-X + 0.12, X - 0.12):
        for z in (-Z + 0.06, Z - 0.06): t.plank('Hewn', (x, -0.15, z), (x, 0.36, z), 0.075, 0.075, up=(0, 0, 1))
        t.plank('Hewn', (x, 0.14, -Z + 0.06), (x, 0.14, Z - 0.06), 0.06, 0.035, up=(1, 0, 0)); t.plank('Hewn', (x, 0.355, -Z + 0.02), (x, 0.355, Z - 0.02), 0.07, 0.05)
    t.plank('Hewn', (-X + 0.12, 0.14, 0), (X - 0.12, 0.14, 0), 0.055, 0.035, up=(0, 0, 1))
    for k in range(6): z = lerp(-Z + 0.088, Z - 0.088, k / 5); t.plank('Hewn', (-X, 0.391, z), (X, 0.391, z + t.u(0.003)), 0.146, 0.028, n=5, bow=0.004, wane=0.03)
    # the felt: it lies over the edge back and front, and hangs in shallow folds
    NX = 46; prof = [(-Z - 0.022, 0.2), (-Z - 0.02, 0.3), (-Z - 0.014, 0.385), (-Z + 0.012, 0.412), (-Z * 0.5, 0.412), (0, 0.412), (Z * 0.5, 0.412), (Z - 0.012, 0.412), (Z + 0.014, 0.385), (Z + 0.02, 0.3), (Z + 0.022, 0.2)]
    def cloth(o, x): return [(x + 0.004 * math.sin(k * 1.7 + x * 5), y + (0.003 * fbm(x * 3, z * 4, 3) if y > 0.4 else (0.02 * fbm(x * 1.6, k, 6) if y < 0.25 else 0)) + (o if y > 0.4 else 0), z + (o + max(0, 0.39 - y) * (0.085 * math.sin(x * 17 + 1.3 * math.sin(x * 5)) + 0.03)) * (1 if z > 0 else -1) * (y < 0.4)) for k, (z, y) in enumerate(prof)]
    R = [cloth(0.004, x) + cloth(0.0, x)[::-1] for x in (lerp(-X + 0.045, X - 0.045, i / NX) for i in range(NX + 1))]; fs = t.loft('Felt', R); [setattr(f, 'smooth', True) for f in fs]
    Y = 0.418; c0 = (-0.02, Y, -0.06); t.lathe('Lacquer', [(0.001, 0.0), (0.18, 0.0), (0.195, 0.022), (0.186, 0.022), (0.175, 0.008), (0.001, 0.008)], c0, 26); c = (c0[0] - 0.05, Y + 0.008, c0[2] - 0.05)
    t.lathe('Kettle', [(0.001, 0), (0.045, 0), (0.074, 0.03), (0.078, 0.055), (0.06, 0.088), (0.034, 0.098), (0.034, 0.102), (0.02, 0.108), (0.009, 0.112), (0.011, 0.124), (0.001, 0.128)], c, 22); t.tube('Kettle', [(c[0] + 0.066, c[1] + 0.045, c[2]), (c[0] + 0.1, c[1] + 0.06, c[2]), (c[0] + 0.115, c[1] + 0.088, c[2])], [0.014, 0.01, 0.007], 8)
    t.tube('Kettle', [(c[0], c[1] + 0.09, c[2] - 0.055), (c[0], c[1] + 0.15, c[2] - 0.062), (c[0], c[1] + 0.185, c[2]), (c[0], c[1] + 0.15, c[2] + 0.062), (c[0], c[1] + 0.09, c[2] + 0.055)], 0.0045, 6)
    for x, z in ((0.09, 0.02), (0.02, 0.1)): t.lathe('Ceramic', [(0.001, 0.004), (0.02, 0.0), (0.032, 0.018), (0.035, 0.052), (0.031, 0.052), (0.028, 0.02), (0.001, 0.014)], (c0[0] + x, Y + 0.008, c0[2] + z), 16); t.lathe('Tea', [(0.03, 0.04), (0.001, 0.04)], (c0[0] + x, Y + 0.008, c0[2] + z), 14)
    # three dumplings to a skewer, on a little dish
    d = (0.27, Y, 0.02); t.lathe('Ware', [(0.001, 0.006), (0.05, 0.006), (0.085, 0.02), (0.088, 0.017), (0.055, 0.0), (0.001, 0.0)], d, 20)
    for k in range(2):
        a = 0.5 + 0.35 * k; e = Vector((math.cos(a), 0.05, math.sin(a))).normalized(); o = Vector(d) + Vector((-0.03, 0.03, -0.035 + 0.05 * k)); t.log('Bamboo', o - e * 0.045, o + e * 0.13, 0.0022, 0.0018, 5, 1)
        for j, key in enumerate(('Bib', 'Rice', 'Leaf')): t.lathe(key, [(0.0175 * math.sin(b), -0.0175 * math.cos(b)) for b in (math.pi * i / 8 for i in range(9))], o + e * (0.0 + 0.034 * j), 12)
    for x, z in ((0.63, 0.12), (-0.6, 0.18)): t.lathe('Straw', [(0.001, 0.03), (0.09, 0.032), (0.185, 0.028), (0.2, 0.014), (0.185, 0.0), (0.001, 0.0)], (x, Y - 0.002, z), 26); [t.tube('Rope', [(x + math.cos(a) * q, Y + 0.03, z + math.sin(a) * q) for a in (TAU * i / 26 for i in range(26))], 0.0045, 4, closed=True) for q in (0.05, 0.09, 0.13, 0.17)]
    return t.build(smooth=42)

KR, KH, KN = 1.42, 2.5, 44
def kasa():
    """the big paper umbrella of an outdoor tea: forty-four ribs, oiled paper, a pale ring round it, its pole in a weighted box"""
    t = Part('WL_Kasa', 413); r = t.r; hub = KH; drop = lambda q: 0.5 * (0.86 * q + 0.14 * q * q)
    y = lambda q: hub - drop(q)
    def skin(key, q0, q1, off, up):
        n = max(2, round((q1 - q0) * 14)); R = []
        for i in range(n + 1):
            q = lerp(q0, q1, i / n); R.append([(math.cos(a) * KR * q, y(q) + off - (0.011 * q if k % 2 else 0), math.sin(a) * KR * q) for k, a in enumerate(TAU * k / (KN * 2) for k in range(KN * 2))])
        fs = t.loft(key, R, cap=False); t.face(fs, (0, 1 if up else -1, 0))
    for up in (True, False): o = 0.0 if up else -0.0035; skin('Kasa', 0.05, 0.56, o, up); skin('KasaPale', 0.56, 0.7, o, up); skin('Kasa', 0.7, 1.0, o, up)
    for k in range(KN):
        a = TAU * k / KN; P = lambda q, d: (math.cos(a) * KR * q, y(q) - d, math.sin(a) * KR * q); t.plank('Bamboo', P(0.04, 0.009), P(0.52, 0.009), 0.0085, 0.009, n=1); t.plank('Bamboo', P(0.52, 0.009), P(1.012, 0.009), 0.0085, 0.009, n=1)
        t.plank('Bamboo', (math.cos(a) * 0.05, hub - 0.62, math.sin(a) * 0.05), P(0.5, 0.014), 0.007, 0.007)                                    # the stretchers
    t.tube('Kasa', [(math.cos(a) * KR, y(1.0) - 0.004 - (0.011 if k % 2 else 0), math.sin(a) * KR) for k, a in enumerate(TAU * k / (KN * 2) for k in range(KN * 2))], 0.0045, 4, closed=True)
    for q in (0.3, 0.42): t.tube('Bib' if q < 0.4 else 'Rice', [(math.cos(a) * KR * q, lerp(hub - 0.62, y(0.5) - 0.014, (KR * q - 0.05) / (KR * 0.5 - 0.05)) - 0.004, math.sin(a) * KR * q) for a in (TAU * k / KN for k in range(KN))], 0.0022, 4, closed=True)      # threads laced round the stretchers
    for yy, h in ((hub - 0.045, 0.075), (hub - 0.655, 0.07)): t.lathe('Hewn', [(0.03, 0.0), (0.058, 0.0), (0.062, h * 0.5), (0.055, h), (0.03, h)][::-1], (0, yy, 0), 22)
    t.lathe('Lacquer', [(0.001, 0.145), (0.016, 0.142), (0.024, 0.11), (0.03, 0.06), (0.052, 0.036), (0.098, 0.0), (0.11, -0.028), (0.1, -0.026)], (0, hub + 0.02, 0), 24, wob=0.03); t.lash((0, hub + 0.075, 0), (0, 1, 0), 0.03, 4, 0.005, 'Rope', False)
    t.bamboo('BambooOld', (0, 0.05, 0), (0, hub + 0.03, 0), 0.029, 12, 0.42)
    for sx in (-1, 1): t.plank('Hewn', (sx * 0.19, 0.13, -0.21), (sx * 0.19, 0.13, 0.21), 0.24, 0.026, up=(1, 0, 0)); t.plank('Hewn', (-0.2, 0.13, sx * 0.19), (0.2, 0.13, sx * 0.19), 0.24, 0.026, up=(0, 0, 1))
    t.plank('Hewn', (-0.17, 0.205, 0.0), (0.17, 0.205, 0.0), 0.11, 0.03)
    for k in range(16): a = k * 2.4; q = 0.05 + 0.034 * math.sqrt(k); t.stone('RiverStone', (math.cos(a) * min(q, 0.14), 0.19 + t.u(0.01), math.sin(a) * min(q, 0.14)), (0.05, 0.035, 0.045), sub=1, rough=0.2)
    return t.build(smooth=30)

# ---------------------------------------------------------------- the cattle barn
KX, KZ, KL, KY = 4.6, 2.6, 0.45, 2.99            # half its frame, how much higher than a farmhouse its walls are, the plate
KA, KB = -1.6, 1.5                               # its two inner lines of posts: store | threshing floor | stall
def barn_body():
    """a store behind boards on the left, an open threshing floor in the middle, the stall on the right with bars across it, straw overhead"""
    t = Part('WB_Body', 321); r = t.r; post = lambda x, z, y1=KY + 0.05, w=0.17: t.plank('Hewn', (x, 0.13, z), (x + t.u(0.02), y1, z), w, w, up=(0, 0, 1), n=4, bow=0.008, wane=0.05)
    t.loft('Doma', [[(sx * (KX + h), yy, z) for sx, z in ((-1, -KZ - h), (1, -KZ - h), (1, KZ + 0.9 + h), (-1, KZ + 0.9 + h))] for h, yy in ((0.66, -0.8), (0.58, 0.02), (0.46, 0.1))], cap=False); fl = t.loft('Doma', [[(lerp(-KX - 0.475, KX + 0.475, i / 18), 0.1 + (0.018 * fbm(i * 0.7, j * 0.7, 2) if 0 < i < 18 and 0 < j < 12 else -0.004), lerp(-KZ - 0.475, KZ + 1.375, j / 12)) for j in range(13)] for i in range(19)], cap=False)
    bmesh.ops.delete(t.bm, geom=[f for f in fl if f.is_valid and max(l.calc_length() for l in f.edges) > 2], context='FACES'); t.face([f for f in fl if f.is_valid], (0, 1, 0))
    for (a, b) in (((-KX - 0.6, KZ + 1.46), (KX + 0.6, KZ + 1.46)), ((KX + 0.62, KZ + 1.4), (KX + 0.62, -KZ - 0.55)), ((KX + 0.55, -KZ - 0.6), (-KX - 0.55, -KZ - 0.6)), ((-KX - 0.62, -KZ - 0.55), (-KX - 0.62, KZ + 1.4))):
        d = math.hypot(b[0] - a[0], b[1] - a[1]); q = 0.12; front = a[1] > KZ and b[1] > KZ
        while q < d - 0.05: s = r.uniform(0.09, 0.16) if r.random() < 0.45 else r.uniform(0.16, 0.28); t.stone('RiverStone', (lerp(a[0], b[0], q / d) + t.u(0.035), 0.02 + t.u(0.03), lerp(a[1], b[1], q / d) + t.u(0.045)), (s, r.uniform(0.085, 0.14), s * r.uniform(0.6, 0.95)), sub=2 if front else 1, rough=0.42); q += s * 1.65
    X = (-KX, KA, KB, KX)
    for x in X:
        for z in (-KZ, 0.0, KZ):
            if z == 0 and x == KA: continue
            post(x, z); t.stone('RiverStone', (x, 0.1, z), (0.2, 0.08, 0.19), sub=1, rough=0.2, flat=0.4)
    # plates, ties, and crooked pine beams across, as they grew
    for z in (-KZ, KZ): t.plank('Hewn', (-KX - 0.1, KY, z), (KX + 0.1, KY, z), 0.2, 0.13, up=(0, 0, 1), n=8, bow=0.01, wane=0.04); t.plank('Hewn', (-KX, 2.5, z), (KX, 2.5, z), 0.13, 0.09, up=(0, 0, 1), n=6, bow=0.008, wane=0.04)
    for x in X: t.plank('Hewn', (x, KY - 0.03, -KZ - 0.1), (x, KY - 0.03, KZ + 0.1), 0.18, 0.13, up=(1, 0, 0), n=5, bow=0.012, wane=0.04)
    for x in (-3.1, -0.05, 3.05): t.log('Hewn', (x, KY + 0.05, -KZ), (x + t.u(0.1), KY + 0.02, KZ), 0.12, 0.09, 10, 8, 0.12, 0.16)
    f = t.bm.faces.new([t.v((a * KX, KY + 0.12, b * KZ)) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]); t.face([f], (0, -1, 0)); t.tag([f], 'Soot')
    for k in range(19): x = lerp(-KX + 0.1, KX - 0.1, k / 18); [t.log('BambooOld', (x, KY + 0.03, s * KZ), (x + t.u(0.03), 2.72, s * (KZ + 0.6)), 0.03, 0.028, 6, 1) for s in (1, -1)]
    # ---- outside walls: boards below, earth above; inside them, boards again
    def side(a, b, o, wins=()):
        A, B = (a[0] - o[0] * 0.02, a[1] - o[1] * 0.02), (b[0] - o[0] * 0.02, b[1] - o[1] * 0.02); boards(t, 'Cedar', A, B, 0.22, 1.5, o, (0.15, 0.26)); panel(t, 'Earth', A, B, 1.5, KY, o, holes=wins); IN = (-o[0], -o[1]); i0, i1 = (B[0] + IN[0] * 0.1, B[1] + IN[1] * 0.1), (A[0] + IN[0] * 0.1, A[1] + IN[1] * 0.1); LL = math.hypot(B[0] - A[0], B[1] - A[1]); panel(t, 'Earth', i0, i1, 0.1, KY, IN, 0.6, holes=[(LL - w1, LL - w0, y0, y1) for w0, w1, y0, y1 in wins]); s = ((B[0] - A[0]) / LL, (B[1] - A[1]) / LL)
        t.plank('Hewn', (a[0], 1.52, a[1]), (b[0], 1.52, b[1]), 0.09, 0.12, up=(o[0], 0, o[1]), n=4, wane=0.03); t.plank('Hewn', (a[0], 0.2, a[1]), (b[0], 0.2, b[1]), 0.15, 0.14, up=(o[0], 0, o[1]), n=4, wane=0.03)
        for w0, w1, y0, y1 in wins:
            p = lambda d, k: (A[0] + s[0] * d + o[0] * k, A[1] + s[1] * d + o[1] * k)
            for yy in (y0, y1): q0, q1 = p(w0 - 0.07, -0.03), p(w1 + 0.07, -0.03); t.plank('Hewn', (q0[0], yy, q0[1]), (q1[0], yy, q1[1]), 0.06, 0.17, up=(o[0], 0, o[1]))
            n = max(2, round((w1 - w0) / 0.13)); [t.log('BambooOld', (*[p(lerp(w0, w1, i / n), -0.03)[0]], y0, p(lerp(w0, w1, i / n), -0.03)[1]), (p(lerp(w0, w1, i / n), -0.03)[0], y1, p(lerp(w0, w1, i / n), -0.03)[1]), 0.018, 0.017, 6, 1) for i in range(n + 1)]
    side((KX, KZ), (KX, -KZ), (1, 0), [(1.0, 2.1, 1.75, 2.35), (3.2, 4.3, 1.75, 2.35)]); side((KX, -KZ), (-KX, -KZ), (0, -1), [(1.1, 2.4, 1.85, 2.4), (4.0, 5.2, 1.85, 2.4)]); side((-KX, -KZ), (-KX, KZ), (-1, 0), [(2.2, 3.0, 1.85, 2.4)])
    # ---- the store: earth and a heavy sliding door on its rail; boards between it and the floor
    zf = KZ - 0.03; panel(t, 'Earth', (-KX, zf), (KA, zf), 0.09, KY, (0, 1), holes=[(1.35, 2.7, 0.0, 2.1)]); panel(t, 'Soot', (-KX + 1.3, zf - 0.09), (-KX + 2.75, zf - 0.09), 0.1, 2.12, (0, 1), 1.4)
    t.plank('Hewn', (-KX, 0.22, KZ), (-KX + 1.35, 0.22, KZ), 0.15, 0.13, up=(0, 0, 1), n=2); t.plank('Hewn', (-KX + 0.05, 2.14, KZ + 0.02), (KA, 2.14, KZ + 0.02), 0.11, 0.16, up=(0, 0, 1), n=3, wane=0.03); boards(t, 'Cedar', (-KX, KZ - 0.01), (-KX + 1.33, KZ - 0.01), 0.24, 1.3, (0, 1), (0.15, 0.25)); x = -KX + 1.27
    while x < -KX + 2.72: w = min(r.uniform(0.18, 0.28), -KX + 2.74 - x); t.plank('Cedar', (x + w / 2, 0.14, KZ + 0.075), (x + w / 2, 2.1, KZ + 0.075), w - 0.006, 0.026, up=(0, 0, 1)); x += w
    for y in (0.4, 1.12, 1.84): t.plank('Hewn', (-KX + 1.29, y, KZ + 0.1), (-KX + 2.73, y, KZ + 0.1), 0.08, 0.03, up=(0, 0, 1))
    t.tube('Iron', [(-KX + 1.45, 1.0, KZ + 0.09), (-KX + 1.45, 1.02, KZ + 0.13), (-KX + 1.45, 1.14, KZ + 0.13), (-KX + 1.45, 1.16, KZ + 0.09)], 0.009, 5)
    boards(t, 'Cedar', (KA + 0.03, KZ), (KA + 0.03, -KZ), 0.12, 2.5, (1, 0), (0.18, 0.3)); panel(t, 'Earth', (KA + 0.02, KZ), (KA + 0.02, -KZ), 2.5, KY, (1, 0), 0.8)
    # ---- the stall: bars across its front (the lower two run in the posts), a half wall to the floor, the manger, the trough
    for y, e in ((0.62, 0.0), (1.0, 0.0), (1.36, 0.02)): t.log('Hewn', (KB - 0.05, y, KZ + 0.02), (KX + 0.05, y + e, KZ + 0.02), 0.055, 0.045, 9, 6, 0.1, 0.02)
    for y in (0.5, 0.86, 1.22): t.log('Hewn', (KB, y, -KZ), (KB, y + t.u(0.02), KZ), 0.052, 0.044, 9, 7, 0.1, 0.02)
    for z in (-1.35, 1.3): t.log('Hewn', (KB + 0.02, 0.1, z), (KB + 0.02, 1.4, z), 0.062, 0.055, 9, 3, 0.1); [t.lash((KB + 0.01, y, z), (0, 1, 0), 0.066, 3, 0.01, 'Rope', False) for y in (0.5, 0.86, 1.22)]
    A = [(KB + 0.4, 0.55), (KX - 0.3, 0.55)]; z0 = -KZ + 0.42           # the manger along the back wall
    for z, y, u, w in ((z0 - 0.23, 0.66, (0, 0, 1), 0.34), (z0 + 0.23, 0.66, (0, 0, 1), 0.34), (z0, 0.5, (0, 1, 0), 0.46)): t.plank('Hewn', (KB + 0.35, y, z), (KX - 0.25, y, z), w, 0.04, up=u, n=4, wane=0.02)
    for x in (KB + 0.37, KX - 0.27): t.plank('Hewn', (x, 0.66, z0 - 0.23), (x, 0.66, z0 + 0.23), 0.34, 0.04, up=(1, 0, 0)); [t.log('Hewn', (x, 0.1, z0 + s * 0.17), (x, 0.5, z0 + s * 0.17), 0.05, 0.045, 8, 1) for s in (-1, 1)]
    return t.build(smooth=42)

def heap(t, c, size, n=420, key='Rick', seed=1.0, straw=(0.1, 0.26)):
    """a heap of loose straw against the ground"""
    m, k = 26, 8; R = []; pt = lambda a, f: (lambda q, h: (c[0] + math.cos(a) * size[0] * q, c[1] + size[1] * h, c[2] + math.sin(a) * size[2] * q))((1 - f) * (1 + 0.16 * fbm(math.cos(a) * 1.3 + seed, f * 2, math.sin(a) * 1.3)), (1 - (1 - f) ** 2.2) * (1 + 0.16 * fbm(math.cos(a) * 1.5, f * 3 + seed, math.sin(a) * 1.5)))
    for j in range(k): R.append([pt(TAU * i / m, j / k) for i in range(m)])
    fs = t.loft(key, R, cap=False); fs.append(t.bm.faces.new([t.v(p) for p in R[-1]])); t.tag(fs, key); t.face(fs, None, G((c[0], c[1] - 0.2, c[2]))); lay_uv(t, fs); [setattr(f, 'smooth', True) for f in fs]
    L = []
    for i in range(n): a = t.r.random() * TAU; f = t.r.random() ** 1.3 * 0.9; p = Vector(pt(a, f)); o = Vector((math.cos(a) / size[0], 0.5 + f, math.sin(a) / size[2])).normalized(); s = o.cross(Vector((t.u(1), t.u(1), t.u(1)))).normalized(); d = (s + o * t.r.uniform(0.0, 0.5)).normalized() * t.r.uniform(*straw); ww = d.cross(o).normalized() * 0.0035; p = p + o * 0.01; g = t.bm.faces.new([t.v(p - ww), t.v(p + ww), t.v(p + d)]); L.append(g); [setattr(l[t.uv], 'uv', uv) for l, uv in zip(g.loops, ((0, 0.1), (0.012, 0.1), (0.006, 0)))]; t.face([g], tuple((o.x, o.y, o.z)))
    t.tag(L, key)

def barn_yard():
    t = Part('WB_Yard', 331); r = t.r
    # the loft: poles over the stall and the back of the floor, straw pushed in between them and the roof
    for k in range(16): x = lerp(KA + 0.15, KX - 0.12, k / 15); t.log('Hewn', (x, 2.42, -KZ + 0.02), (x + t.u(0.05), 2.42 + t.u(0.02), KZ - 0.1 if x > KB - 0.1 else 0.0), 0.034, 0.028, 7, 4, 0.12, 0.02)
    t.log('Hewn', (KA, 2.36, 0.0), (KB, 2.36, 0.0), 0.07, 0.065, 9, 5, 0.1, 0.02)
    for x0, x1, z0, z1, n in ((KB + 0.05, KX - 0.06, -KZ + 0.06, KZ - 0.22, 300), (KA + 0.1, KB + 0.05, -KZ + 0.06, -0.12, 200)):
        nx = 14; rings = []
        for i in range(nx + 1): x = lerp(x0, x1, i / nx); f = lambda s: 0.045 * fbm(x * 2.2, s * 3, z1); rings.append([(x, 2.45 + 0.02 * fbm(x * 3, 1, 0), z0), (x, KY + 0.05, z0), (x, KY + 0.05, z1 - 0.3), (x, 2.86 + f(1), z1 - 0.08 + f(2)), (x, 2.66 + f(3), z1 + f(4)), (x, 2.5 + f(5), z1 - 0.03 + f(6)), (x, 2.45 + 0.02 * fbm(x * 3, 2, 0), z1 - 0.1)])
        fs = t.loft('Rick', rings); lay_uv(t, fs); [setattr(g, 'smooth', True) for g in fs]
        straws(t, 'Rick', [((lerp(x0, x1, i / 9), 2.62, z1 + 0.01), (0, 0, 1)) for i in range(10)], n + 160, (0.1, 0.34), 0.5, 0.0055); straws(t, 'Rick', [((lerp(x0, x1, i / 9), 2.44, lerp(z0, z1, 0.5) + (i % 2 - 0.5) * (z1 - z0) * 0.8), (0.1, 0, 0.2)) for i in range(10)], n // 2, (0.08, 0.28), 0.1, 0.005)
    # bedding in the stall and fodder in the manger; the heap on the threshing floor, soft enough to lie in, and what is waiting to be stacked
    heap(t, (3.05, 0.09, 0.1), (1.45, 0.12, 1.9), 380, seed=2); heap(t, (3.05, 0.56, -KZ + 0.42), (1.2, 0.36, 0.2), 200, seed=5, straw=(0.1, 0.24)); heap(t, (-0.35, 0.08, -1.2), (1.15, 0.48, 1.3), 640, seed=7); heap(t, (-0.35, 0.08, -2.18), (1.0, 0.64, 0.36), 240, seed=9)
    for k in range(5): a = Vector((KA + 0.26 + 0.02 * k, 0.1, 0.25 + k * 0.3)); sheaf(t, a, a + Vector((-0.06, 1.12, 0.02 + t.u(0.04))), 0.14)
    [sheaf(t, (1.05 - 0.03 * k, 0.24 + 0.24 * (k // 2), -0.1 + 0.3 * (k % 2)), (0.05 - 0.03 * k, 0.25 + 0.24 * (k // 2), 0.02 + 0.3 * (k % 2)), 0.14) for k in range(3)]
    # tools of the season on the store's front: a sickle, a straw raincoat, a hat, a coil; the plough against the wall, a yoke over the bar
    z = KZ + 0.05; t.tube('Rope', [(-KX + 0.62 + math.cos(TAU * k / 15) * 0.14 + 0.004 * (k % 2), 1.72 + math.sin(TAU * k / 15) * 0.16, z + 0.02 + 0.012 * (k % 4)) for k in range(61)], 0.0095, 5); [t.log('Hewn', (x, y, z - 0.06), (x, y + 0.03, z + 0.11), 0.014, 0.011, 6, 1) for x, y in ((-KX + 0.62, 1.86), (-KX + 1.05, 2.0), (KA - 0.16, 1.86))]
    hat(t, (-KX + 1.05, 1.9, z + 0.1), (0, 0.14, 1))
    c = (KA - 0.0, 1.8, KZ + 0.13)                            # the raincoat hangs in tiers of straw from the corner post
    for j, (y, w, h, d) in enumerate(((1.8, 0.2, 0.34, 0.05), (1.58, 0.27, 0.36, 0.065), (1.34, 0.31, 0.42, 0.075))): straws(t, 'Rick', [((c[0] + lerp(-w, w, i / 8), y - 0.05 * abs(2 * i / 8 - 1), c[2] + d * (1 - 0.5 * abs(2 * i / 8 - 1))), ((i / 8 - 0.5) * 0.3, 0, 1)) for i in range(9)], 170, (h * 0.8, h * 1.1), 0.02, 0.007)
    f = t.bm.faces.new([t.v(p) for p in ((c[0] - 0.24, 1.8, c[2]), (c[0] + 0.24, 1.8, c[2]), (c[0] + 0.32, 1.02, c[2] + 0.02), (c[0] - 0.32, 1.02, c[2] + 0.02))]); t.face([f], (0, 0, 1)); t.tag([f], 'Rick'); lay_uv(t, [f]); t.tube('Rope', [(c[0] - 0.2, 1.82, c[2] + 0.05), (c[0] - 0.1, 1.86, c[2] + 0.06), (c[0], 1.9, c[2] - 0.03), (c[0] + 0.1, 1.86, c[2] + 0.06), (c[0] + 0.2, 1.82, c[2] + 0.05)], 0.01, 5)
    # the plough: beam, stilt and share, as an ox draws it, leaning by the right-hand post
    q = Vector((KX + 0.02, 0.1, KZ + 0.62)); t.log('Oak', q + Vector((-0.55, 0.12, 0.05)), q + Vector((-0.05, 1.32, -0.42)), 0.032, 0.026, 8, 5, 0.08, 0.05); t.log('Oak', q + Vector((-0.42, 0.42, -0.06)), q + Vector((-1.75, 0.62, 0.1)), 0.036, 0.03, 8, 7, 0.08, 0.12); t.plank('Oak', q + Vector((-0.78, 0.045, 0.08)), q + Vector((-0.3, 0.06, 0.03)), 0.1, 0.075, n=2); t.slab('Iron', [(-0.07, 0), (0.07, 0), (0.05, 0.16), (0.0, 0.24), (-0.05, 0.16)], [], -0.008, 0.008, lambda x, y, d: (q.x - 0.74 - y, q.y + 0.05 + d - y * 0.12, q.z + 0.08 + x)); t.log('Oak', q + Vector((-0.16, 1.02, -0.33)), q + Vector((0.12, 1.06, -0.3)), 0.016, 0.014, 7, 1)
    t.tube('Oak', [(2.2, 1.47, KZ + 0.02), (2.36, 1.52, KZ + 0.02), (2.56, 1.62, KZ + 0.02), (2.8, 1.5, KZ + 0.02), (3.04, 1.62, KZ + 0.02), (3.24, 1.52, KZ + 0.02), (3.4, 1.47, KZ + 0.02)], [0.03, 0.04, 0.046, 0.05, 0.046, 0.04, 0.03], 9, caps=True); [t.tube('Rope', [(x, 1.6, KZ + 0.03), (x - 0.06, 1.2, KZ + 0.09), (x + 0.06, 1.02, KZ + 0.1), (x + 0.12, 1.22, KZ + 0.09), (x + 0.02, 1.6, KZ + 0.02)], 0.008, 5) for x in (2.52, 3.02)]
    # a hollowed log for water, a fork, a basket, a rake; firewood under the west eave
    c = Vector((KB + 0.75, 0.1, KZ + 0.62)); n = 13; prof = [(math.cos(a), math.sin(a)) for a in (math.pi + math.pi * k / 8 for k in range(9))]; out = lambda x: [(x, 0.2 + b * 0.2 + 0.03, a * 0.22) for a, b in prof]; inn = lambda x: [(x, 0.2 + b * 0.135 + 0.03, a * 0.165) for a, b in prof]
    P = lambda L: [(c.x + a, c.y + b, c.z + d) for a, b, d in L]; t.loft('TBark', [P(out(x) + inn(x)[::-1]) for x in (-0.62, -0.3, 0, 0.3, 0.62)]); [t.loft('Cut', [P(out(x)), P(out(x + 0.05))]) for x in (-0.66, 0.61)]; f = t.bm.faces.new([t.v((c.x + a, c.y + 0.185, c.z + b)) for a, b in ((-0.61, -0.16), (0.61, -0.16), (0.61, 0.16), (-0.61, 0.16))]); t.face([f], (0, 1, 0)); t.tag([f], 'Water'); [t.log('Hewn', (c.x + x, c.y + 0.03, c.z - 0.24), (c.x + x, c.y + 0.03, c.z + 0.24), 0.05, 0.05, 8, 1) for x in (-0.42, 0.42)]
    t.log('Oak', (KB + 0.12, 0.1, KZ + 0.34), (KB + 0.06, 1.62, KZ + 0.1), 0.017, 0.016, 7, 4, 0.05, 0.01); [t.log('Oak', (KB + 0.06, 1.6, KZ + 0.1), (KB + 0.06 + s * 0.09, 1.98, KZ + 0.12 + 0.02 * abs(s)), 0.011, 0.007, 6, 3, 0.06, 0.02) for s in (-1, 0, 1)]
    t.lathe('Wicker', [(0.0, 0.0), (0.2, 0.0), (0.26, 0.14), (0.31, 0.34), (0.32, 0.35), (0.3, 0.34), (0.25, 0.14), (0.19, 0.02), (0.0, 0.02)], (-0.05, 0.1, KZ - 0.25), 20, wob=0.05); heap(t, (-0.05, 0.34, KZ - 0.25), (0.28, 0.12, 0.28), 60, seed=9, straw=(0.06, 0.15))
    firewood(t, -KZ + 0.1, KZ - 1.3, -KX - 0.52, 0.11, 12, 0.4, axis='z', out=-1); [t.log('Hewn', (-KX - 0.32, 0.05, z), (-KX - 0.32 + t.u(0.03), 1.4, z), 0.032, 0.028, 6, 2) for z in (-KZ + 0.04, KZ - 1.26)]
    return t.build(smooth=48)

WAY = ['WS_PavStone', 'WS_PavWood', 'WS_PavRoof', 'WS_Toro', 'WS_Yukimi', 'WS_SignPost', 'WS_SignBoard', 'WS_Mark', 'WS_Cairn', 'WS_Jizo', 'WS_Fire', 'WS_Kagari', 'WS_Hook', 'WS_LogBench', 'WS_Fishing', 'WS_Stack', 'WS_Cask', 'WY_Cart', 'WY_Rain', 'WY_Canes', 'WY_Coal', 'WL_Tea', 'WL_Kasa', 'WB_Roof', 'WB_Body', 'WB_Yard']
def wayside_all(bake=True, only=None):
    F = dict(WS_PavStone=pav_stone, WS_PavWood=pav_wood, WS_PavRoof=pav_roof, WS_Toro=toro, WS_Yukimi=yukimi, WS_SignPost=sign, WS_Mark=mark, WS_Cairn=cairn, WS_Jizo=jizo, WS_Fire=fire, WS_Kagari=kagari, WS_Hook=hook, WS_LogBench=bench, WS_Fishing=fishing, WS_Stack=stack, WS_Cask=cask, WY_Cart=cart, WY_Rain=rain, WY_Canes=canes, WY_Coal=coal, WL_Tea=tea, WL_Kasa=kasa, WB_Roof=lambda: thatch_a('WB_Roof', KX, KZ, 6.0, 341, KL, 20, 12, 8), WB_Body=barn_body, WB_Yard=barn_yard)
    with using():
        for n, f in F.items():
            if not only or n in only: f()
        S = scene().objects; out = {n: tris(S[n]) for n in WAY if n in S}
        if bake:
            keep(OUT + r"\wayside.blend", SCENE)
            for grp in (['WS_PavStone', 'WS_PavWood', 'WS_PavRoof'], ['WB_Roof', 'WB_Body', 'WB_Yard']): finish(grp, [((0, -0.03, 0.5), (14, 0.06, 12))] if grp[0][:2] == 'WB' else [((0, -1.6, 0), (12, 0.1, 12))], dist=1.2, low=0.22)
            for n in WAY:
                if n[:6] not in ('WS_Pav',) and n[:2] != 'WB': finish([n], [((0, -0.03, 0), (6, 0.06, 6))] if n != 'WS_SignBoard' else (), dist=0.5)
            out['bytes'] = export(WAY, OUT + r"\wayside_raw.glb")
    return out
