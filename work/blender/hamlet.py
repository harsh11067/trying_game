# The hamlet: a thatched farmhouse and a smaller hut under stone-weighted boards, a rick of rice straw, the lantern of a country road,
# a pole fence tied with rope, a bench with the afternoon's tea, and the landing stage. Old mountain-village ways of building: posts on
# stones, earth walls with boards below, paper windows, a veranda, eaves deep enough to stack firewood under.
# In Blender: exec th_lib.py, then this file, then hamlet_all().  → yugure_blender/hamlet/{hamlet.blend, hamlet_raw.glb}
SCENE = 'YG_Hamlet'
OUT = r"C:\Users\kumar\yugure_blender\hamlet"
os.makedirs(OUT, exist_ok=True)
COL.update(Thatch='#6c6152', Rick='#a88f56', Doma='#7d6c56', Soot='#1c1714', Rope='#7d6844', Ware='#4b5047', Rice='#d9d6c8', Nori='#1d2420', Sheath='#8c8a52', TBark='#5a4836', Cut='#a5855a', Oak='#6b4a30', Ceramic='#c3b699', Paper2='#c4b592', LampPaper='#e9dcc0', Tea='#6d6a24')
def lerp(a, b, t): return a + (b - a) * t
def fbm(x, y, z): return noise.noise(Vector((x, y, z))) + 0.5 * noise.noise(Vector((x * 2.1, y * 2.1, z * 2.1 + 9)))

def panel(t, key, a, b, y0, y1, out, step=0.34, holes=()):
    """a flat wall from a to b (x, z), its face toward `out`, cut fine enough to hold the shade under the eaves; holes: (from, to, y0, y1) along it"""
    L = math.hypot(b[0] - a[0], b[1] - a[1]); ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    cut = lambda lo, hi, ex: sorted({round(v, 4) for v in [lo, hi] + [e for e in ex if lo < e < hi] + [lo + (hi - lo) * i / max(1, round((hi - lo) / step)) for i in range(1, max(1, round((hi - lo) / step)))]})
    X = cut(0, L, [h[0] for h in holes] + [h[1] for h in holes]); Y = cut(y0, y1, [h[2] for h in holes] + [h[3] for h in holes]); V = {}; fs = []
    def v(i, j):
        if (i, j) not in V: V[i, j] = t.v((a[0] + ux * X[i], Y[j], a[1] + uz * X[i]))
        return V[i, j]
    flip = (uz * out[0] - ux * out[1]) < 0
    for i in range(len(X) - 1):
        for j in range(len(Y) - 1):
            mx, my = (X[i] + X[i + 1]) / 2, (Y[j] + Y[j + 1]) / 2
            if any(h[0] < mx < h[1] and h[2] < my < h[3] for h in holes): continue
            q = [v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1)]; f = t.bm.faces.new(q); fs.append(f)
            for l, (x, y) in zip(f.loops, ((X[i], Y[j]), (X[i + 1], Y[j]), (X[i + 1], Y[j + 1]), (X[i], Y[j + 1]))): l[t.uv].uv = (x, y)
    t.face(fs, (out[0], 0, out[1])); return t.tag(fs, key)

def lay_uv(t, fs, dirs=4):
    """thatch lies down the slope: u along the eave, v up the roof, in metres"""
    for f in fs:
        f.normal_update(); n = f.normal; gx, gy, gz = n.x, n.z, -n.y
        if abs(gy) > 0.93: ax, up = Vector((1, 0, 0)), Vector((0, 0, 1))
        elif abs(gz) >= abs(gx): s = 1 if gz > 0 else -1; k = math.hypot(gy, gz); ax, up = Vector((s, 0, 0)), Vector((0, abs(gz) / k, -s * gy / k))
        else: s = 1 if gx > 0 else -1; k = math.hypot(gy, gx); ax, up = Vector((0, 0, -s)), Vector((-s * gy / k, abs(gx) / k, 0))
        for l in f.loops: c = l.vert.co; p = Vector((c.x, c.z, -c.y)); l[t.uv].uv = (p.dot(ax), p.dot(up))

def straws(t, key, path, n, L=(0.05, 0.14), out=0.5, w=0.006):
    """loose ends sticking out along a line of (point, outward)"""
    fs = []
    for i in range(n):
        q = t.r.random() * (len(path) - 1); k = int(q); (p0, o0), (p1, o1) = path[k], path[k + 1]; p = Vector(p0).lerp(Vector(p1), q - k); o = Vector(o0).lerp(Vector(o1), q - k).normalized(); s = o.cross(Vector((0, 1, 0))).normalized()
        d = (o * (out + t.u(0.35)) + Vector((0, -1, 0)) + s * t.u(0.5)).normalized() * t.r.uniform(*L); p = p + Vector((0, t.u(0.035), 0)) + o * t.u(0.02); ww = s * w * t.r.uniform(0.6, 1.5)
        fs.append(t.bm.faces.new([t.v(p - ww), t.v(p + ww), t.v(p + d)]))
    t.tag(fs, key)
    for f in fs:
        for l, uv in zip(f.loops, ((0, 0.1), (0.012, 0.1), (0.006, 0))): l[t.uv].uv = uv

def bars(t, key, a, b, y0, y1, out, nx, ny, w=0.012, d=0.016, frame=0.03):
    """a paper screen's frame and bars, from a to b (x, z)"""
    A, B = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); O = Vector((out[0], 0, out[1])); L = (B - A).length; s = (B - A) / L; at = lambda x, y: A + s * x + Vector((0, y, 0)) + O * (d / 2)
    for x in (frame / 2, L - frame / 2): t.plank(key, at(x, y0), at(x, y1), frame, d * 1.6, up=O)
    for y in (y0 + frame, y1 - frame / 2): t.plank(key, at(frame, y), at(L - frame, y), frame * (1.7 if y < (y0 + y1) / 2 else 1), d * 1.6, up=O)
    for i in range(1, nx): t.plank(key, at(L * i / nx, y0 + frame), at(L * i / nx, y1 - frame), w, d, up=O)
    for j in range(1, ny): y = lerp(y0 + frame, y1 - frame / 2, j / ny); t.plank(key, at(frame, y), at(L - frame, y), w, d * 0.9, up=O)

def boards(t, key, a, b, y0, y1, out, w=(0.13, 0.22), th=0.018):
    """upright weatherboards, each a little different, a thin batten over some joints"""
    A, B = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); O = Vector((out[0], 0, out[1])); L = (B - A).length; s = (B - A) / L; x = 0.0
    panel(t, 'Soot', a, b, y0, y1, out, 1.4)          # dark behind the gaps
    while x < L - 0.02:
        ww = min(t.r.uniform(*w), L - x); c = A + s * (x + ww / 2) + O * (th / 2 + t.r.uniform(0, 0.006)); t.plank(key, c + Vector((0, y0 + t.u(0.012), 0)), c + Vector((0, y1 + t.u(0.004), 0)), ww - 0.006, th, up=O, roll=t.u(0.012)); x += ww
    m = (y0 + y1) / 2
    for y in (y0 + 0.16, y1 - 0.1): t.plank(key, A + s * 0.02 + O * (th + 0.014) + Vector((0, y, 0)), B - s * 0.02 + O * (th + 0.014) + Vector((0, y, 0)), 0.045, 0.02, up=O)

def firewood(t, x0, x1, z0, y0, rows, L=0.4, axis='x', out=1, r0=0.05, both=False):
    """split logs stacked with their ends out"""
    y = y0
    for j in range(rows):
        x = x0 + (r0 if j % 2 else 0)
        while x < x1 - r0:
            r = t.r.uniform(0.75, 1.2) * r0; k = t.r.random(); n = 3 if k < 0.45 else (4 if k < 0.6 else 7); a0 = t.r.random() * TAU; e = z0 + out * t.u(0.03); prof = [(math.cos(a0 + TAU * i / n) * r * t.r.uniform(0.85, 1.15), math.sin(a0 + TAU * i / n) * r * t.r.uniform(0.85, 1.1)) for i in range(n)]
            P = (lambda q, u, v: (q, v, u)) if axis == 'z' else (lambda q, u, v: (u, v, q)); rings = [[P(e - out * L * f, x + r + u, y + r0 + v) for u, v in prof] for f in (1, 0)]
            R = [[t.v(p) for p in q] for q in rings]; side = [t.bm.faces.new([R[0][i], R[0][(i + 1) % n], R[1][(i + 1) % n], R[1][i]]) for i in range(n)]; t.tag(side, 'TBark' if n == 7 else 'Cut'); t.tag([t.bm.faces.new(R[1])] + ([t.bm.faces.new(R[0][::-1])] if both else []), 'Cut'); x += r * 2.02
        y += r0 * 1.72

# ---------------------------------------------------------------- the thatched farmhouse
AX, AZ, FL, PL, CZ = 3.0, 2.0, 0.5, 2.54, 2.34            # half its frame, floor, wall plate
def ring(hx, hz, y, rc, seed=0.0, amp=0.03, nx=14, nz=10, nc=4):
    P = []; rc = min(rc, hx * 0.98, hz * 0.98)
    for (sx, sz, a0, n) in ((1, 1, 0, nx), (1, -1, 0, nz), (-1, -1, 0, nx), (-1, 1, 0, nz)):
        pass
    side = lambda a, b, n: [(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)) for i in range(n)]
    corner = lambda cx, cz, a: [(cx + math.cos(a + math.pi / 2 * i / nc) * rc, cz + math.sin(a + math.pi / 2 * i / nc) * rc) for i in range(nc)]
    X, Z = hx - rc, hz - rc; pts = corner(X, Z, 0) + side((X, hz), (-X, hz), nx) + corner(-X, Z, math.pi / 2) + side((-hx, Z), (-hx, -Z), nz) + corner(-X, -Z, math.pi) + side((-X, -hz), (X, -hz), nx) + corner(X, -Z, math.pi * 1.5) + side((hx, -Z), (hx, Z), nz)
    for x, z in pts: k = 1 + amp * fbm(x * 0.9 + seed, y * 1.3, z * 0.9); P.append((x * k, y + amp * 0.9 * fbm(x * 0.7, seed + 4, z * 0.7), z * k))
    return P

def thatch_a(name='HA_Roof', ax=AX, az=AZ, top=5.42, seed=11, lift=0.0, nx=14, nz=10, riders=6):
    """the great roof: hipped below, a gable astride it. ax, az: half the frame; top: its ridge over the ground of a farmhouse; lift: how much higher the walls are"""
    t = Part(name, seed); r = t.r; E = 0.86; Y0, TOP, TH = 2.66, top, 0.62; hz0, hx0 = az + E, ax + E
    hz = lambda q: lerp(hz0, 0.1, q); y = lambda q: lerp(Y0, TOP, q) - 0.13 * math.sin(math.pi * q)
    rg = lambda *a: ring(*a, nx, nz)
    R = [rg(ax - 0.08, az - 0.08, PL + 0.04, 0.3, 1, 0.0), rg(hx0 - 0.42, hz0 - 0.42, 2.34, 0.45, 1, 0.01), rg(hx0 - 0.12, hz0 - 0.12, 2.17, 0.6, 1, 0.012), rg(hx0 - 0.02, hz0 - 0.02, 2.2, 0.66, 2, 0.012), rg(hx0 + 0.06, hz0 + 0.06, 2.38, 0.7, 2, 0.012), rg(hx0 + 0.07, hz0 + 0.07, 2.56, 0.7, 3, 0.012)]
    for i in range(9): q = TH * i / 8; R.append(rg(hx0 - (hz0 - hz(q)) * 0.98 + (0.03 if i == 0 else 0), hz(q) + (0.03 if i == 0 else 0), y(q), 0.72 * (1 - 0.55 * q), 5, 0.012))
    fs = t.loft('Thatch', R, cap=False); t.tag([t.bm.faces.new([t.v(p) for p in R[-1]])], 'Thatch')
    # the upper roof stands on the hips like an open book, its ends thick and combed
    gx = hx0 - (hz0 - hz(TH)) + 0.3; Q = [TH - 0.13 + (1 - TH + 0.13) * i / 6 for i in range(7)]; prof = lambda k: [(hz(q) + 0.012 + 0.03 * min(1, i / 2) - k * (0.1 + 0.2 * min(1, i / 3)), y(q) + 0.012 + 0.03 * min(1, i / 2) - k * (0.09 + 0.18 * min(1, i / 3))) for i, q in enumerate(Q)]
    for s in (1, -1):
        rings = []
        for i in range(15):
            x = lerp(-gx, gx, i / 14); e = 0.05 * abs(2 * i / 14 - 1) ** 4; o = [(x, yy + e + 0.02 * fbm(x, q, 3 + s), s * (z + 0.02 * fbm(x * 0.8, q + 7, s))) for q, (z, yy) in enumerate(prof(0))]; u = [(x, yy + e, s * max(0.0, z)) for z, yy in prof(1)]; rings.append(o + u[::-1])
        fs += t.loft('Thatch', rings, cap=True)
    lay_uv(t, [f for f in fs if f.is_valid]); 
    for f in t.bm.faces: f.smooth = True
    base = rg(hx0 - 0.07, hz0 - 0.07, 2.185, 0.62, 1.5, 0.012); path = []
    for p in base + base[:1]: o = Vector((p[0], 0, p[2] * 1.3)); path.append((p, o.normalized()))
    straws(t, 'Thatch', path, int(1500 * (hx0 + hz0) / 6.72), (0.02, 0.075), 0.25, 0.0032)
    for sx in (1, -1):
        for s in (1, -1): straws(t, 'Thatch', [((sx * gx, yy - 0.1, s * z), (sx, 0, 0)) for z, yy in prof(0)], 60, (0.05, 0.13), 0.9, 0.005)
        # the smoke gets out here: a lattice in each gable, black behind
        x = sx * (gx - 0.42); tri = [(-hz(TH) + 0.12, y(TH) - 0.12), (hz(TH) - 0.12, y(TH) - 0.12), (0, TOP - 0.42)]; f = t.bm.faces.new([t.v((x - sx * 0.05, b, a * sx)) for a, b in tri]); t.face([f], (sx, 0, 0)); t.tag([f], 'Soot')
        z = -hz(TH) + 0.26
        while z < hz(TH) - 0.2: h = (TOP - 0.46 - y(TH) + 0.12) * (1 - abs(z) / (hz(TH) - 0.12)); t.plank('Hewn', (x, y(TH) - 0.12, z), (x, y(TH) - 0.12 + h, z), 0.035, 0.03, up=(sx, 0, 0)); z += 0.105
        t.plank('Hewn', (x, y(TH) - 0.06, -hz(TH) + 0.1), (x, y(TH) - 0.06, hz(TH) - 0.1), 0.1, 0.07, up=(sx, 0, 0)); t.plank('Hewn', (x + sx * 0.03, y(TH) + 0.28, -hz(TH) + 0.45), (x + sx * 0.03, y(TH) + 0.28, hz(TH) - 0.45), 0.06, 0.05, up=(sx, 0, 0))
    # the ridge: cedar bark folded over it, canes along it, crossed timbers sitting astride like riders
    cap = []
    for i in range(15): x = lerp(-gx - 0.06, gx + 0.06, i / 14); cap.append([(x, TOP + 0.13 - 0.62 * abs(k) ** 1.45 + 0.012 * fbm(x * 2, k, 1), k * 0.62) for k in (-1, -0.7, -0.42, -0.18, 0, 0.18, 0.42, 0.7, 1)] + [(x, TOP + 0.05 - 0.62 * abs(k) ** 1.45, k * 0.56) for k in (1, 0.42, 0, -0.42, -1)])
    t.loft('TBark', cap, cap=True)
    for s in (1, -1):
        for zz, yy in ((0.24, 0.1), (0.52, -0.31)): t.bamboo('BambooOld', (-gx - 0.16, TOP + yy + 0.035, s * zz), (gx + 0.16, TOP + yy + 0.035, s * zz), 0.028, 6, 0.42)
    n = riders
    for i in range(n):
        x = lerp(-gx + 0.18, gx - 0.18, i / (n - 1))
        for s in (1, -1): t.log('Hewn', (x + s * 0.055, TOP + 0.52, -s * 0.2), (x + s * 0.055 + t.u(0.02), TOP - 0.62, s * 0.86), 0.058, 0.05, 7, 3, 0.1, 0.02)
        t.lash((x - 0.05, TOP + 0.26, 0), (1, 0, 0), 0.075, 3, 0.011, 'Rope')
    t.log('Hewn', (-gx - 0.3, TOP + 0.36, 0), (gx + 0.3, TOP + 0.38, 0), 0.075, 0.065, 9, 8, 0.1, 0.03)
    if lift: bmesh.ops.translate(t.bm, vec=G((0, lift, 0)), verts=t.bm.verts)
    return t.build()

def body_a():
    t = Part('HA_Body', 21); r = t.r; post = lambda x, z, y0=0.13, y1=PL + 0.05, w=0.13: t.plank('Hewn', (x, y0, z), (x, y1, z), w, w, up=(0, 0, 1), n=2, bow=0.004, wane=0.03)
    # beaten earth under the eaves, stones along the drip
    t.loft('Doma', [[(sx * (AX + h), yy, z) for sx, z in ((-1, -AZ - h), (1, -AZ - h), (1, AZ + 1.05 + h), (-1, AZ + 1.05 + h))] for h, yy in ((0.62, -0.7), (0.56, 0.02), (0.44, 0.1))], cap=False); fl = t.loft('Doma', [[(lerp(-AX - 0.455, AX + 0.455, i / 10), 0.1 + (0.012 * fbm(i, j, 2) if 0 < i < 10 and 0 < j < 8 else -0.004), lerp(-AZ - 0.455, AZ + 1.505, j / 8)) for j in range(9)] for i in range(11)], cap=False)
    bmesh.ops.delete(t.bm, geom=[f for f in fl if f.is_valid and max(l.calc_length() for l in f.edges) > 2], context='FACES')
    L = [((-AX - 0.55, AZ + 1.6), (AX + 0.55, AZ + 1.6)), ((AX + 0.58, AZ + 1.5), (AX + 0.58, -AZ - 0.5)), ((AX + 0.5, -AZ - 0.56), (-AX - 0.5, -AZ - 0.56)), ((-AX - 0.58, -AZ - 0.5), (-AX - 0.58, AZ + 1.5))]
    for (a, b) in L:
        d = math.hypot(b[0] - a[0], b[1] - a[1]); q = 0.12
        front = a[1] > AZ and b[1] > AZ
        while q < d - 0.05: s = r.uniform(0.08, 0.15) if r.random() < 0.45 else r.uniform(0.15, 0.26); t.stone('RiverStone', (lerp(a[0], b[0], q / d) + t.u(0.035), 0.02 + t.u(0.03), lerp(a[1], b[1], q / d) + t.u(0.045)), (s, r.uniform(0.085, 0.13), s * r.uniform(0.6, 0.95)), sub=2 if front else 1, rough=0.42); q += s * 1.6
    X = (-AX, -0.9, 1.05, AX); Zs = (-AZ, 0.0, AZ)
    for x in X:
        for z in (-AZ, AZ): post(x, z); t.stone('RiverStone', (x, 0.1, z), (0.17, 0.07, 0.17), sub=1, rough=0.2, flat=0.4)
    for x in (-AX, AX): post(x, 0); t.stone('RiverStone', (x, 0.1, 0), (0.17, 0.07, 0.17), sub=1, rough=0.2, flat=0.4)
    P = [((-AX, AZ), (AX, AZ), (0, 1)), ((AX, AZ), (AX, -AZ), (1, 0)), ((AX, -AZ), (-AX, -AZ), (0, -1)), ((-AX, -AZ), (-AX, AZ), (-1, 0))]
    for a, b, o in P:
        for y, h in ((PL - 0.02, 0.17), (2.27, 0.1)): t.plank('Hewn', (a[0], y, a[1]), (b[0], y, b[1]), h, 0.1, up=(o[0], 0, o[1]), n=4, bow=0.006, wane=0.03)
        if o[1] != 1: t.plank('Hewn', (a[0], 0.27, a[1]), (b[0], 0.27, b[1]), 0.14, 0.11, up=(o[0], 0, o[1]), n=3, wane=0.03); t.plank('Hewn', (a[0], 1.24, a[1]), (b[0], 1.24, b[1]), 0.075, 0.09, up=(o[0], 0, o[1]), n=3)
    # rafters' ends in the shadow of the thatch
    for k in range(15): x = lerp(-AX + 0.1, AX - 0.1, k / 14); [t.log('BambooOld', (x, PL + 0.03, s * AZ), (x + t.u(0.03), 2.27, s * (AZ + 0.6)), 0.028, 0.026, 6, 1) for s in (1, -1)]
    # ---- front: the big door on the left, paper screens behind the veranda, the shutter case at the right end
    zf = AZ - 0.03; panel(t, 'Earth', (-AX, zf), (AX, zf), 2.3, PL, (0, 1)); panel(t, 'Earth', (-AX, zf), (-0.9, zf), 0.2, 2.24, (0, 1), holes=[(0.16, 1.46, 0.0, 2.05)])
    for x in (-AX + 0.13, -AX + 1.48): t.plank('Hewn', (x, 0.12, AZ), (x, 2.24, AZ), 0.09, 0.1, up=(0, 0, 1))
    t.plank('Hewn', (-AX + 0.1, 2.07, AZ), (-AX + 1.5, 2.07, AZ), 0.1, 0.11, up=(0, 0, 1)); panel(t, 'Soot', (-AX + 0.13, AZ - 0.07), (-AX + 1.48, AZ - 0.07), 0.1, 2.07, (0, 1), 1.4); x = -AX + 0.18
    while x < -AX + 1.42: w = min(r.uniform(0.16, 0.24), -AX + 1.43 - x); t.plank('Cedar', (x + w / 2, 0.15, AZ - 0.05), (x + w / 2, 2.03, AZ - 0.05), w - 0.005, 0.024, up=(0, 0, 1)); x += w
    for y in (0.32, 0.85, 1.38, 1.88): t.plank('Hewn', (-AX + 0.18, y, AZ - 0.025), (-AX + 1.43, y, AZ - 0.025), 0.06, 0.026, up=(0, 0, 1))
    t.tube('Iron', [(-1.68, 0.98, AZ - 0.005), (-1.68, 1.0, AZ + 0.025), (-1.68, 1.1, AZ + 0.025), (-1.68, 1.12, AZ - 0.005)], 0.008, 5)
    for i in range(3): a, b = lerp(-0.83, 2.02, i / 3), lerp(-0.83, 2.02, (i + 1) / 3); zz = AZ - (0.02 if i % 2 else 0.055); panel(t, 'Paper', (a, zz), (b, zz), FL + 0.3, 2.22, (0, 1), 0.6); panel(t, 'Cedar', (a, zz + 0.004), (b, zz + 0.004), FL + 0.03, FL + 0.33, (0, 1), 0.9); bars(t, 'PaleWood', (a, zz), (b, zz), FL + 0.02, 2.22, (0, 1), 4, 7, 0.011, 0.014, 0.034)
    t.plank('Hewn', (-0.9, FL, AZ), (AX, FL, AZ), 0.09, 0.13, up=(0, 0, 1)); boards(t, 'Charred', (2.03, AZ + 0.2), (2.97, AZ + 0.2), FL - 0.03, 2.2, (0, 1), (0.12, 0.17)); boards(t, 'Charred', (2.03, AZ + 0.01), (2.03, AZ + 0.2), FL - 0.03, 2.2, (-1, 0)); boards(t, 'Charred', (2.97, AZ + 0.2), (2.97, AZ + 0.01), FL - 0.03, 2.2, (1, 0)); t.box('Shake', (2.5, 2.23, AZ + 0.14), (1.08, 0.03, 0.34))
    # the veranda, silvered boards end-on to the room, on short posts
    x = -0.93
    while x < AX + 0.02: w = min(r.uniform(0.15, 0.24), AX + 0.03 - x); t.plank('Deck', (x + w / 2, FL - 0.045 + t.u(0.002), AZ + 0.05), (x + w / 2, FL - 0.045 + t.u(0.002), AZ + 0.92 + t.u(0.006)), w - 0.006, 0.03, roll=t.u(0.006)); x += w
    t.plank('Hewn', (-0.93, FL - 0.11, AZ + 0.82), (AX + 0.03, FL - 0.11, AZ + 0.82), 0.09, 0.1, up=(0, 1, 0), n=3, bow=0.004)
    for x in (-0.85, 0.42, 1.7, AX - 0.05): t.plank('Hewn', (x, 0.13, AZ + 0.82), (x, FL - 0.14, AZ + 0.82), 0.1, 0.1, up=(0, 0, 1)); t.stone('RiverStone', (x, 0.1, AZ + 0.82), (0.14, 0.055, 0.13), sub=1, flat=0.4)
    f = panel(t, 'Soot', (-0.9, AZ + 0.1), (AX, AZ + 0.1), 0.1, FL - 0.1, (0, 1), 0.8)
    t.stone('RiverStone', (0.45, 0.13, AZ + 1.22), (0.52, 0.16, 0.24), sub=2, rough=0.16, flat=0.2)
    # ---- the other three sides: boards below, earth above, a barred window in each end
    def side(a, b, o, wins=()):
        off = (o[0] * -0.02, o[1] * -0.02); A, B = (a[0] + off[0], a[1] + off[1]), (b[0] + off[0], b[1] + off[1]); boards(t, 'Cedar', A, B, 0.3, 1.22, o); panel(t, 'Earth', A, B, 1.22, PL, o, holes=[(w0, w1, y0, y1) for w0, w1, y0, y1 in wins]); LL = math.hypot(B[0] - A[0], B[1] - A[1]); s = ((B[0] - A[0]) / LL, (B[1] - A[1]) / LL)
        for w0, w1, y0, y1 in wins:
            p = lambda d, k=0.0: (A[0] + s[0] * d + o[0] * k, A[1] + s[1] * d + o[1] * k); panel(t, 'Paper', p(w0, -0.05), p(w1, -0.05), y0, y1, o, 0.5)
            for yy in (y0, y1): q0, q1 = p(w0 - 0.05, 0.02), p(w1 + 0.05, 0.02); t.plank('Hewn', (q0[0], yy, q0[1]), (q1[0], yy, q1[1]), 0.055, 0.09, up=(o[0], 0, o[1]))
            d = w0
            while d <= w1 + 0.01: q = p(d, 0.025); t.plank('Hewn', (q[0], y0, q[1]), (q[0], y1, q[1]), 0.028, 0.034, up=(o[0], 0, o[1])); d += (w1 - w0) / max(1, round((w1 - w0) / 0.095))
    side((AX, AZ), (AX, -AZ), (1, 0), [(0.75, 1.75, 1.4, 2.12)]); side((AX, -AZ), (-AX, -AZ), (0, -1), [(1.2, 2.0, 1.55, 2.12), (4.2, 4.9, 1.55, 2.12)]); side((-AX, -AZ), (-AX, AZ), (-1, 0), [(2.6, 3.3, 1.5, 2.12)])
    return t.build()

def hat(t, c, axis, R=0.245, H=0.115):
    """a sedge hat, sewn round and round"""
    n = 9; prof = [(0.001, 0.0)] + [(R * (i / n) ** 0.92 + (0.0 if i % 2 else 0.003), -H * (i / n) ** 1.12) for i in range(1, n + 1)]; fs = t.lathe('Straw', prof, c, 20, axis); A = Vector(axis).normalized(); t.face(fs, A)
    for f in fs:
        for l in f.loops: u, v = l[t.uv].uv; l[t.uv].uv = (v * 0.25, u * 1.5)          # the straw runs round, not out
    back = t.lathe('Straw', [(r_ * 0.985, h - 0.006) for r_, h in prof], c, 20, axis); t.face(back, -A)

def yard_a():
    t = Part('HA_Yard', 31); r = t.r
    # firewood along the west wall, held by two stakes; a ladder; a tub, a basket and a broom by the door; the rain barrel
    firewood(t, -AZ + 0.12, -0.12, -AX - 0.47, 0.11, 11, 0.36, axis='z', out=-1); [t.log('Hewn', (-AX - 0.3, 0.05, z), (-AX - 0.3 + t.u(0.03), 1.3, z), 0.03, 0.026, 6, 2) for z in (-AZ + 0.06, -0.08)]
    for s in (0, 1): t.log('Hewn', (-AX - 0.92, 0.05, 0.62 + s * 0.4), (-AX - 0.42, 2.9, 0.66 + s * 0.34), 0.032, 0.026, 7, 4, 0.08, 0.02)
    for k in range(8): q = (k + 0.7) / 8.4; x, y = lerp(-AX - 0.92, -AX - 0.42, q), lerp(0.05, 2.9, q); t.log('Hewn', (x, y, 0.58 + 0.04 * q), (x, y, 1.08 - 0.02 * q), 0.017, 0.017, 6, 1)
    def tub(c, r0, r1, h, th=0.016, key='Cedar'): t.lathe(key, [(0.001, 0.025), (r0 - th, 0.025), (r1 - th, h), (r1, h), (r0, 0.0), (0.001, 0.0)][::-1], c, 20); [t.lathe('BambooOld', [(lerp(r0, r1, q) + 0.002, h * q - 0.012), (lerp(r0, r1, q) + 0.01, h * q), (lerp(r0, r1, q) + 0.002, h * q + 0.012)], c, 20) for q in (0.22, 0.74)]
    tub((-1.22, 0.1, AZ + 0.42), 0.2, 0.235, 0.24); t.lathe('Water', [(0.215, 0.19), (0.001, 0.19)], (-1.22, 0.1, AZ + 0.42), 18); tub((AX + 0.34, 0.06, AZ + 0.36), 0.25, 0.29, 0.62); t.lathe('Water', [(0.27, 0.56), (0.001, 0.56)], (AX + 0.34, 0.06, AZ + 0.36), 18)
    t.lathe('Wicker', [(0.001, 0.0), (0.15, 0.0), (0.2, 0.12), (0.235, 0.3), (0.245, 0.31), (0.23, 0.3), (0.19, 0.12), (0.14, 0.02), (0.001, 0.02)], (-AX + 0.1, 0.1, AZ + 0.38), 16, wob=0.05)
    t.bamboo('BambooOld', (-1.36, 0.42, AZ + 0.17), (-1.3, 1.52, AZ + 0.07), 0.013, 6, 0.3); [t.tube('Straw', [(-1.36, 0.46, AZ + 0.17), (-1.365 + t.u(0.05), 0.3, AZ + 0.2 + t.u(0.03)), (-1.37 + t.u(0.12), 0.115, AZ + 0.24 + t.u(0.06))], 0.005, 3) for _ in range(26)]; t.lash((-1.36, 0.42, AZ + 0.17), (0, 1, 0), 0.03, 4, 0.006, 'Rope')
    # straw sandals on the step, a sedge hat and a coil of rope on pegs, a cane under the eaves for whatever is drying
    for s in (-1, 1):
        c = Vector((0.45 + s * 0.09, 0.285, AZ + 1.2)); sole = [(c.x + math.cos(a) * 0.045, c.y, c.z + math.sin(a) * 0.12) for a in (TAU * k / 12 for k in range(12))]; t.loft('Straw', [sole, [(x, y + 0.016, z) for x, y, z in sole]]); t.tube('Rope', [(c.x - 0.035, c.y + 0.012, c.z + 0.03), (c.x - 0.02, c.y + 0.045, c.z - 0.03), (c.x, c.y + 0.02, c.z - 0.07), (c.x + 0.02, c.y + 0.045, c.z - 0.03), (c.x + 0.035, c.y + 0.012, c.z + 0.03)], 0.005, 4)
    c = (-1.14, 1.62, AZ + 0.17); hat(t, c, (0, 0.14, 1)); t.tube('Rope', [(AX + 0.07 + 0.012 * (k % 3), 1.62 + math.sin(TAU * k / 14) * 0.13, 0.12 - 0.0 + math.cos(TAU * k / 14) * 0.1) for k in range(43)], 0.009, 5)
    t.bamboo('Bamboo', (-0.8, 2.07, CZ - 0.01), (2.95, 2.08, CZ + 0.01), 0.018, 6, 0.36); [t.tube('Rope', [(x, 2.45, CZ - 0.05), (x, 2.05, CZ), (x + 0.02, 2.45, CZ + 0.03)], 0.005, 4) for x in (-0.5, 1.2, 2.75)]
    return t.build()

def dried(name, kind):
    """what hangs from that cane in its season: persimmons and maize in autumn, white radishes into the winter"""
    t = Part(name, 77); r = t.r; n = 22 if kind == 'kaki' else 17
    for i in range(n):
        x = lerp(-0.62, 2.8, (i + 0.5) / n) + t.u(0.02); y = 2.05
        if kind == 'kaki':
            m = r.choice((4, 5, 5, 6, 6, 6)); dr = r.uniform(0.0, 0.05); t.tube('Rope', [(x, y, CZ), (x + t.u(0.01), y - dr - 0.1 * m - 0.03, CZ)], 0.003, 3)
            for k in range(m):
                yy = y - dr - 0.1 - 0.098 * k + t.u(0.012); q = r.uniform(0.024, 0.034); fs = t.lathe('Persimmon', [(0.001, q * 0.85), (q * 0.7, q * 0.72), (q, 0.08 * q), (q * 0.78, -q * 0.75), (0.001, -q * 1.1)], (x + t.u(0.012), yy, CZ + t.u(0.012)), 7, wob=0.12)
        else:
            L = r.uniform(0.36, 0.5); d = Vector((t.u(0.02), -1, t.u(0.03))).normalized(); p = Vector((x, y - 0.05, CZ)); t.log('Rice', p, p + d * L, 0.03, 0.012, 8, 4, 0.12, 0.02); [t.tube('Leaf', [p, p + Vector((t.u(0.05), 0.05, t.u(0.05))), p + Vector((t.u(0.1), -0.05 - r.random() * 0.06, 0.04 + t.u(0.06)))], 0.006, 3) for _ in range(4)]; t.lash(p + Vector((0, 0.01, 0)), (0, 1, 0), 0.016, 2, 0.004, 'Rope', False)
    return t.build()

# ---------------------------------------------------------------- the smaller hut, boards and stones on its roof
BX, BZ, BP = 2.35, 1.7, math.radians(27); BY = 2.42; BR = BY + BZ * math.tan(BP) + 0.12; BE = 2.48; BS = BE / math.cos(BP); BW = BX + 0.62
def rb(s, d, off=0.0, x=0.0): return Vector((x, BR - d * math.sin(BP) + off * math.cos(BP), s * (d * math.cos(BP) + off * math.sin(BP))))
def roof_b():
    t = Part('HB_Roof', 51); r = t.r; up = lambda s: (0, math.cos(BP), s * math.sin(BP))
    for s in (-1, 1):
        x = -BW + 0.1
        while x < BW: t.plank('Hewn', rb(s, 0.05, -0.075, x), rb(s, BS - 0.04, -0.075, x), 0.055, 0.075, up=up(s), n=2, cut1=0.25); x += 0.46
        t.plank('Cedar', rb(s, BS / 2, -0.026, -BW + 0.03), rb(s, BS / 2, -0.026, BW - 0.03), BS, 0.02, up=up(s)); rows = 7; ex = (BS + 0.05) / rows
        for j in range(rows):
            low = BS + 0.07 - j * ex; x = -BW - r.uniform(0, 0.08)
            while x < BW:
                w = r.uniform(0.13, 0.27); a, b = max(x, -BW - 0.03), min(x + w, BW + 0.03); x += w
                if b - a < 0.05: continue
                top = max(0.02, low - ex - 0.16); lift = r.uniform(0, 0.012) + (0.025 if r.random() < 0.07 else 0); t.plank('Shake', rb(s, top, -0.008, (a + b) / 2), rb(s, low + t.u(0.018), -0.008 + 0.05 * (low - top) + lift, (a + b) / 2 + t.u(0.004)), b - a - 0.007, r.uniform(0.013, 0.02), up=up(s), roll=t.u(0.02), cut1=t.u(0.4))
        for q in (0.5, 1.2, 1.9, BS - 0.08):
            t.log('Hewn', rb(s, q, 0.092, -BW - 0.05), rb(s, q + t.u(0.03), 0.092, BW + 0.05), 0.036, 0.03, 7, 5, 0.12, 0.014); x = -BW + r.uniform(0.15, 0.45)
            while x < BW - 0.1: a = r.uniform(0.08, 0.14); h = a * r.uniform(0.6, 0.8); t.stone('RiverStone', rb(s, q - 0.04 - a * 0.72, 0.066 + h * 0.8, x), (a * r.uniform(0.9, 1.4), h, a * r.uniform(0.85, 1.1)), sub=1, rough=r.uniform(0.3, 0.44)); x += r.uniform(0.5, 0.85)
        t.plank('Hewn', rb(s, BS + 0.0, -0.075, -BW), rb(s, BS, -0.075, BW), 0.028, 0.1, up=up(s), n=3)
        for sx in (-1, 1): t.plank('Hewn', rb(s, -0.02, -0.03, sx * (BW + 0.035)), rb(s, BS + 0.08, -0.03, sx * (BW + 0.035)), 0.17, 0.034, up=(sx, 0, 0), n=4, bow=0.01)
    # a little roof of its own over the smoke hole
    for x in (-0.55, 0.55):
        for s in (-1, 1): t.plank('Hewn', (x, BR - 0.1, s * 0.2), (x, BR + 0.26, s * 0.2), 0.06, 0.06, up=(0, 0, 1))
    for s in (-1, 1): t.plank('Shake', (-0.8, BR + 0.36, s * 0.19), (0.8, BR + 0.36, s * 0.19), 0.44, 0.022, up=(0, math.cos(0.45), s * math.sin(0.45)), n=2); panel(t, 'Soot', (-0.52, s * 0.17), (0.52, s * 0.17), BR - 0.12, BR + 0.27, (0, s), 0.6); [t.plank('Hewn', (x, BR - 0.02, s * 0.2), (x, BR + 0.27, s * 0.2), 0.025, 0.02, up=(0, 0, 1)) for x in (-0.36, -0.18, 0, 0.18, 0.36)]
    t.log('Hewn', (-0.86, BR + 0.48, 0), (0.86, BR + 0.48, 0), 0.05, 0.045, 8, 3, 0.1)
    for s in (-1, 1):
        for a, b in ((-BW - 0.08, -0.82), (0.82, BW + 0.08)): t.plank('Shake', rb(s, 0.15, 0.085, a), rb(s, 0.15, 0.085, b), 0.32, 0.024, up=up(s), n=3, bow=0.004)
    for a, b in ((-BW - 0.16, -0.84), (0.84, BW + 0.16)): t.log('Hewn', (a, BR + 0.13, 0), (b, BR + 0.13, 0), 0.055, 0.05, 8, 4, 0.1, 0.01)
    return t.build()

def body_b():
    t = Part('HB_Body', 61); r = t.r; post = lambda x, z, y1=BY: t.plank('Hewn', (x, 0.12, z), (x, y1, z), 0.12, 0.12, up=(0, 0, 1), n=2, bow=0.004, wane=0.03)
    t.loft('Doma', [[(sx * (BX + h), yy, sz * (BZ + h + (0.35 if sz > 0 else 0))) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for h, yy in ((0.5, -0.7), (0.42, 0.02), (0.34, 0.09))], cap=False); fl = t.loft('Doma', [[(lerp(-BX - 0.355, BX + 0.355, i / 8), 0.09 + (0.01 * fbm(i, j, 5) if 0 < i < 8 and 0 < j < 6 else -0.004), lerp(-BZ - 0.355, BZ + 0.705, j / 6)) for j in range(7)] for i in range(9)], cap=False)
    bmesh.ops.delete(t.bm, geom=[f for f in fl if f.is_valid and max(l.calc_length() for l in f.edges) > 2], context='FACES')
    for (a, b) in (((-BX - 0.4, BZ + 0.76), (BX + 0.4, BZ + 0.76)), ((BX + 0.44, BZ + 0.7), (BX + 0.44, -BZ - 0.4)), ((BX + 0.4, -BZ - 0.44), (-BX - 0.4, -BZ - 0.44)), ((-BX - 0.44, -BZ - 0.4), (-BX - 0.44, BZ + 0.7))):
        d = math.hypot(b[0] - a[0], b[1] - a[1]); q = 0.1
        front = a[1] > BZ and b[1] > BZ
        while q < d - 0.05: s = r.uniform(0.08, 0.14) if r.random() < 0.45 else r.uniform(0.14, 0.24); t.stone('RiverStone', (lerp(a[0], b[0], q / d) + t.u(0.035), 0.01 + t.u(0.03), lerp(a[1], b[1], q / d) + t.u(0.045)), (s, r.uniform(0.08, 0.12), s * r.uniform(0.6, 0.95)), sub=2 if front else 1, rough=0.42); q += s * 1.6
    for x in (-BX, -0.6, BX):
        for z in (-BZ, BZ): post(x, z); t.stone('RiverStone', (x, 0.09, z), (0.16, 0.065, 0.16), sub=1, flat=0.4)
    for x in (-BX, BX): post(x, 0, BR - 0.1); t.stone('RiverStone', (x, 0.09, 0), (0.16, 0.065, 0.16), sub=1, flat=0.4)
    P = [((-BX, BZ), (BX, BZ), (0, 1)), ((BX, BZ), (BX, -BZ), (1, 0)), ((BX, -BZ), (-BX, -BZ), (0, -1)), ((-BX, -BZ), (-BX, BZ), (-1, 0))]
    for a, b, o in P:
        for y, h in ((BY - 0.05, 0.15), (1.28, 0.08), (0.22, 0.12)):
            if y < 2 and o[1] == 1: t.plank('Hewn', (-0.6, y, BZ), (BX, y, BZ), h, 0.09, up=(0, 0, 1), n=3); continue
            t.plank('Hewn', (a[0], y, a[1]), (b[0], y, b[1]), h, 0.09, up=(o[0], 0, o[1]), n=4, bow=0.005, wane=0.03)
    for y, zz in ((BY + 0.42, 0.9),): [t.plank('Hewn', (sx * BX, y, -zz), (sx * BX, y, zz), 0.09, 0.08, up=(1, 0, 0), n=2) for sx in (-1, 1)]
    for sx in (-1, 1):       # gables, boarded
        f = t.bm.faces.new([t.v((sx * (BX - 0.04), yy, zz)) for zz, yy in ((-BZ, BY), (BZ, BY), (0, BY + BZ * math.tan(BP)))]); t.face([f], (sx, 0, 0)); t.tag([f], 'Soot'); z = -BZ + 0.02
        while z < BZ: w = min(r.uniform(0.14, 0.22), BZ - z); c = z + w / 2; h = (BZ - abs(c)) * math.tan(BP); t.plank('Cedar', (sx * (BX - 0.02), BY + 0.02, c), (sx * (BX - 0.02), BY + h + 0.02, c), w - 0.005, 0.02, up=(sx, 0, 0)); z += w
    # front: a board door on the left, a barred paper window over charred boards on the right
    zf = BZ - 0.02; panel(t, 'Earth', (-BX, zf), (-0.6, zf), 0.1, BY, (0, 1), holes=[(0.22, 1.32, 0.0, 1.98)]); panel(t, 'Earth', (-0.6, zf), (BX, zf), 1.26, BY, (0, 1), holes=[(0.75, 2.15, 1.38, 2.1)]); boards(t, 'Charred', (-0.6, zf), (BX, zf), 0.24, 1.26, (0, 1))
    for x in (-BX + 0.19, -BX + 1.35): t.plank('Hewn', (x, 0.11, BZ), (x, 2.05, BZ), 0.08, 0.1, up=(0, 0, 1))
    t.plank('Hewn', (-BX + 0.14, 2.01, BZ), (-BX + 1.4, 2.01, BZ), 0.09, 0.11, up=(0, 0, 1)); panel(t, 'Soot', (-BX + 0.19, BZ - 0.07), (-BX + 1.35, BZ - 0.07), 0.09, 2.01, (0, 1), 1.4); x = -BX + 0.23
    while x < -BX + 1.29: w = min(r.uniform(0.15, 0.23), -BX + 1.31 - x); t.plank('Cedar', (x + w / 2, 0.13, BZ - 0.05), (x + w / 2, 1.97, BZ - 0.05), w - 0.005, 0.022, up=(0, 0, 1)); x += w
    for y in (0.34, 1.05, 1.76): t.plank('Hewn', (-BX + 0.23, y, BZ - 0.028), (-BX + 1.31, y, BZ - 0.028), 0.055, 0.024, up=(0, 0, 1))
    panel(t, 'Paper', (0.15, BZ - 0.08), (1.55, BZ - 0.08), 1.38, 2.1, (0, 1), 0.5); bars(t, 'PaleWood', (0.15, BZ - 0.08), (0.85, BZ - 0.08), 1.38, 2.1, (0, 1), 3, 3); bars(t, 'PaleWood', (0.85, BZ - 0.08), (1.55, BZ - 0.08), 1.38, 2.1, (0, 1), 3, 3)
    for y in (1.36, 2.12): t.plank('Hewn', (0.08, y, BZ + 0.01), (1.62, y, BZ + 0.01), 0.06, 0.1, up=(0, 0, 1))
    for k in range(14): x = lerp(0.15, 1.55, k / 13); t.plank('Hewn', (x, 1.38, BZ + 0.015), (x, 2.1, BZ + 0.015), 0.028, 0.034, up=(0, 0, 1))
    boards(t, 'Charred', (BX - 0.02, BZ), (BX - 0.02, -BZ), 0.24, 1.26, (1, 0)); panel(t, 'Earth', (BX - 0.02, BZ), (BX - 0.02, -BZ), 1.26, BY + 0.05, (1, 0), holes=[(1.1, 1.9, 1.5, 2.05)]); panel(t, 'Paper', (BX - 0.07, BZ - 1.1), (BX - 0.07, BZ - 1.9), 1.5, 2.05, (1, 0), 0.5)
    for y in (1.48, 2.07): t.plank('Hewn', (BX, y, BZ - 1.04), (BX, y, BZ - 1.96), 0.055, 0.09, up=(1, 0, 0))
    for k in range(8): z = BZ - lerp(1.1, 1.9, k / 7); t.plank('Hewn', (BX, 1.5, z), (BX, 2.05, z), 0.028, 0.034, up=(1, 0, 0))
    boards(t, 'Charred', (BX, -BZ + 0.02), (-BX, -BZ + 0.02), 0.24, 1.26, (0, -1)); panel(t, 'Earth', (BX, -BZ + 0.02), (-BX, -BZ + 0.02), 1.26, BY, (0, -1)); boards(t, 'Charred', (-BX + 0.02, -BZ), (-BX + 0.02, BZ), 0.24, 1.26, (-1, 0)); panel(t, 'Earth', (-BX + 0.02, -BZ), (-BX + 0.02, BZ), 1.26, BY + 0.05, (-1, 0))
    return t.build()

def yard_b():
    t = Part('HB_Yard', 71); r = t.r
    # a plank on two rounds under the window, firewood behind and at the end, a chopping block, a hoe and a rake against the wall, bundles of straw
    t.plank('Deck', (0.05, 0.4, BZ + 0.38), (1.85, 0.41, BZ + 0.4), 0.27, 0.05, n=3, bow=0.006, wane=0.05); [t.log('TBark', (x, 0.08, BZ + 0.39), (x, 0.375, BZ + 0.39), 0.13, 0.12, 12, 2, 0.08) for x in (0.4, 1.5)]
    firewood(t, -BZ + 0.1, BZ - 0.5, BX + 0.38, 0.09, 9, 0.34, axis='z', out=1); [t.log('Hewn', (BX + 0.24, 0.04, z), (BX + 0.24, 1.1, z), 0.028, 0.024, 6, 2) for z in (-BZ + 0.04, BZ - 0.46)]
    c = (BX + 1.0, 0, BZ + 0.5); t.log('TBark', (c[0], -0.12, c[2]), (c[0], 0.42, c[2]), 0.2, 0.185, 14, 3, 0.07, caps=False); t.lathe('Cut', [(0.187, 0.42), (0.1, 0.424), (0.001, 0.42)], c, 14, wob=0.02); t.log('Oak', (c[0] + 0.02, 0.5, c[2]), (c[0] + 0.32, 0.82, c[2] + 0.36), 0.016, 0.018, 7, 3); t.slab('Iron', [(-0.05, 0), (0.05, 0), (0.035, 0.17), (-0.03, 0.17)], [], -0.013, 0.013, lambda x, y, z: (c[0] + x * 0.7, 0.4 + y, c[2] + z + x * 0.7))
    for x, top in ((-BX - 0.09, 'hoe'), (-BX - 0.12, 'rake')):
        z = 0.5 if top == 'hoe' else -0.2; t.log('Oak', (x - 0.24, 0.05, z), (x, 1.5, z + 0.06), 0.015, 0.016, 7, 3)
        if top == 'hoe': t.slab('Iron', [(-0.075, 0), (0.075, 0), (0.06, 0.24), (-0.06, 0.24)], [], -0.006, 0.006, lambda a, b, d: (x - 0.02 - b, 1.5 + d - b * 0.35, z + 0.06 + a))
        else: t.plank('Hewn', (x, 1.5, z - 0.16), (x, 1.5, z + 0.28), 0.03, 0.03); [t.plank('Hewn', (x, 1.5, z - 0.14 + k * 0.065), (x - 0.09, 1.5, z - 0.14 + k * 0.065), 0.012, 0.012) for k in range(7)]
    for k in range(4): p = Vector((-BX - 0.42 + (k % 2) * 0.08, 0.05, -1.45 + k * 0.27)); sheaf(t, p, p + Vector((0.22, 1.0, 0.03)), 0.12)
    return t.build()

def sheaf(t, a, b, r, key='Rick'):
    """straw tied in a bundle, its cut ends down"""
    A, B = Vector(a), Vector(b); d = (B - A); L = d.length; d /= L; s = d.cross(Vector((0, 0, 1))).normalized(); q = s.cross(d); prof = ((0.0, 0.95), (0.3, 0.82), (0.58, 0.55), (0.75, 0.85), (1.0, 1.25)); n = 9; rings = [[A + d * L * f + (s * math.cos(a) + q * math.sin(a)) * r * k * (1 + t.u(0.1)) for a in (TAU * i / n for i in range(n))] for f, k in prof]
    fs = t.loft(key, rings); lay_uv(t, fs)
    for f in fs: f.smooth = True
    t.lash(A + d * L * 0.58, d, r * 0.56, 3, 0.009, 'Rope'); straws(t, key, [((A + d * L + (s * math.cos(a) + q * math.sin(a)) * r * 1.15), (s * math.cos(a) + q * math.sin(a))) for a in (TAU * i / 8 for i in range(9))], 26, (0.06, 0.16), 0.7, 0.004)

def rick():
    """rice straw kept for the winter, stacked in skirts round a pole"""
    t = Part('HM_Rick', 81); t.log('Hewn', (0, 0, 0), (0.03, 2.95, 0.02), 0.05, 0.032, 8, 4, 0.1, 0.02); tiers = [(0.02, 1.12, 0.62), (0.44, 1.14, 0.6), (0.86, 1.08, 0.62), (1.28, 0.95, 0.62), (1.68, 0.72, 0.62), (2.06, 0.44, 0.56)]
    for i, (y, R, h) in enumerate(tiers):
        n = 30; top = R * (0.5 if i < 3 else 0.3) if i < 5 else 0.07; rings = []
        for f, k in ((0, 0.86), (0.02, 1.0), (0.2, 0.985), (0.55, 0.82), (1, 0)):
            rr = lerp(top, R, k) if k else top; rings.append([(math.cos(a) * rr * (1 + 0.05 * fbm(math.cos(a) * 2, i * 3, math.sin(a) * 2) + (t.u(0.02) if f < 0.1 else 0)), y + h * f + (t.u(0.025) if f < 0.1 else 0), math.sin(a) * rr * (1 + 0.05 * fbm(math.cos(a) * 2, i * 3 + 5, math.sin(a) * 2))) for a in (TAU * j / n for j in range(n))])
        fs = t.loft('Rick', rings, cap=(i == 5)); lay_uv(t, fs)
        for f in fs: f.smooth = True
        straws(t, 'Rick', [((math.cos(a) * R * 0.98, y + 0.05, math.sin(a) * R * 0.98), (math.cos(a), 0, math.sin(a))) for a in (TAU * j / 24 for j in range(25))], 150, (0.08, 0.2), 0.45, 0.006)
    t.lash((0.01, 2.6, 0.01), (0, 1, 0), 0.07, 5, 0.014, 'Rope'); straws(t, 'Rick', [((math.cos(a) * 0.07, 2.66, math.sin(a) * 0.07), (math.cos(a), 0, math.sin(a))) for a in (TAU * j / 8 for j in range(9))], 60, (0.1, 0.22), 0.9, 0.005)
    return t.build()

def lamp():
    """a road lantern: a post on its stone, a paper box, a small board roof"""
    t = Part('HM_Lamp', 91); t.stone('RiverStone', (0, 0.0, 0), (0.24, 0.13, 0.22), sub=2, rough=0.2); t.plank('Hewn', (0, 0.05, 0), (0, 1.24, 0), 0.1, 0.1, up=(0, 0, 1), n=4, bow=0.004, wane=0.05)
    for s in (-1, 1): t.plank('Hewn', (s * 0.05, 0.98, 0), (s * 0.15, 1.24, 0), 0.04, 0.045, up=(0, 0, 1)); 
    t.box('Hewn', (0, 1.255, 0), (0.42, 0.035, 0.42)); t.box('Hewn', (0, 1.69, 0), (0.38, 0.03, 0.38)); w = 0.15
    for sx in (-1, 1):
        for sz in (-1, 1): t.plank('Hewn', (sx * w, 1.27, sz * w), (sx * w, 1.68, sz * w), 0.03, 0.03, up=(0, 0, 1))
    for a, b, o in (((-w, w), (w, w), (0, 1)), ((w, w), (w, -w), (1, 0)), ((w, -w), (-w, -w), (0, -1)), ((-w, -w), (-w, w), (-1, 0))): panel(t, 'LampPaper', a, b, 1.275, 1.675, o, 0.5); bars(t, 'Hewn', a, b, 1.275, 1.675, o, 2, 3, 0.011, 0.012, 0.016)
    for s in (-1, 1):
        u = (0, math.cos(0.5), s * math.sin(0.5)); t.plank('Hewn', (-0.27, 1.79, s * 0.13), (0.27, 1.79, s * 0.13), 0.33, 0.014, up=u)
        for x0, x1 in ((-0.3, -0.11), (-0.105, 0.09), (0.095, 0.3)): t.plank('Shake', ((x0 + x1) / 2, 1.888, s * 0.0), ((x0 + x1) / 2 + t.u(0.004), 1.735 + t.u(0.004), s * 0.3), x1 - x0, 0.014, up=u, cut1=t.u(0.4))
    for sx in (-1, 1): t.slab('Hewn', [(-0.2, 1.7), (0.2, 1.7), (0, 1.86)], [], sx * 0.2 - 0.01, sx * 0.2 + 0.01, lambda x, y, z: (z, y, x))
    t.log('Hewn', (-0.33, 1.905, 0), (0.33, 1.905, 0), 0.024, 0.022, 7, 2)
    return t.build()

def fence():
    """posts split from logs, two poles tied across them: one bay runs from z = 0 to z = 1"""
    for i in range(3): t = Part(f'HM_Post{i}', 101 + i); t.log('Hewn', (0, -0.45, 0), (t.u(0.03), 1.18 + t.u(0.06), t.u(0.03)), 0.072, 0.058, 8, 5, 0.16, 0.012); t.lash((0.035, 0.5, 0), (0, 0, 1), 0.075, 3, 0.011, 'Rope'); t.lash((0.035, 0.95, 0), (0, 0, 1), 0.075, 3, 0.011, 'Rope'); t.build()
    for i in range(3): t = Part(f'HM_Rail{i}', 111 + i); [t.log('Hewn', (0.105, y, -0.05), (0.105 + t.u(0.01), y + t.u(0.02), 1.05), 0.042, 0.034, 7, 6, 0.14, t.u(0.018)) for y in (0.5, 0.95)]; t.build()

def endai():
    """a slatted bench for the evening cool, with the tea just poured"""
    t = Part('HM_Endai', 121)
    for x in (-0.68, 0.68):
        for z in (-0.3, 0.3): t.plank('Hewn', (x * 1.03, -0.12, z * 1.05), (x, 0.37, z), 0.065, 0.065, up=(0, 0, 1))
        t.plank('Hewn', (x, 0.16, -0.3), (x, 0.16, 0.3), 0.05, 0.03, up=(1, 0, 0)); t.plank('Hewn', (x, 0.365, -0.37), (x, 0.365, 0.37), 0.06, 0.05, up=(0, 1, 0))
    t.plank('Hewn', (-0.68, 0.16, 0), (0.68, 0.16, 0), 0.05, 0.03, up=(0, 0, 1))
    for s in (-1, 1): t.plank('Hewn', (-0.86, 0.39, s * 0.37), (0.86, 0.39, s * 0.37), 0.075, 0.045, up=(0, 0, 1), n=2)
    for k in range(13): t.bamboo('Bamboo', (-0.82, 0.408, lerp(-0.315, 0.315, k / 12)), (0.82, 0.408, lerp(-0.315, 0.315, k / 12)), 0.0215, 6, 0.4)
    t.build(); t = Part('HM_Tea', 123); Y = 0.432; r = t.r
    # a tray: teapot, two cups; rice balls on a bamboo sheath; a fan; two round straw cushions
    t.lathe('Lacquer', [(0.001, 0.0), (0.17, 0.0), (0.185, 0.022), (0.176, 0.022), (0.165, 0.008), (0.001, 0.008)], (0.08, Y, 0.02), 24); c = (0.04, Y + 0.008, -0.03)
    t.lathe('Ware', [(0.001, 0), (0.04, 0), (0.062, 0.03), (0.058, 0.062), (0.03, 0.078), (0.03, 0.083), (0.012, 0.09), (0.012, 0.1), (0.001, 0.104)], c, 20); t.tube('Ware', [(c[0] + 0.05, c[1] + 0.035, c[2]), (c[0] + 0.08, c[1] + 0.05, c[2]), (c[0] + 0.095, c[1] + 0.075, c[2])], [0.013, 0.009, 0.006], 8); t.tube('Ware', [(c[0], c[1] + 0.045, c[2] - 0.055), (c[0] - 0.005, c[1] + 0.06, c[2] - 0.13)], [0.011, 0.009], 8, caps=True)
    for x, z in ((0.17, 0.05), (0.06, 0.1)): t.lathe('Ceramic', [(0.001, 0.004), (0.02, 0.0), (0.032, 0.018), (0.035, 0.052), (0.031, 0.052), (0.028, 0.02), (0.001, 0.014)], (x, Y + 0.008, z), 16); t.lathe('Tea', [(0.03, 0.04), (0.001, 0.04)], (x, Y + 0.008, z), 14)
    e = [(-0.3 + 0.17 * math.cos(a) * (1 + 0.25 * (math.cos(a) > 0)), Y + 0.003 + 0.018 * abs(math.sin(a)) ** 3, 0.09 + 0.075 * math.sin(a)) for a in (TAU * k / 16 for k in range(16))]; t.loft('Sheath', [e, [(x, y + 0.003, z) for x, y, z in e]])
    for k, (x, z, a) in enumerate(((-0.38, 0.08, 0.2), (-0.29, 0.1, -0.35), (-0.2, 0.085, 0.5))):
        R = []
        for q, f in ((-1, 0.72), (-0.75, 0.94), (0, 1.0), (0.75, 0.94), (1, 0.72)):
            R.append([(x + math.cos(a) * u - math.sin(a) * q * 0.016, Y + 0.04 + v, z + math.sin(a) * u + math.cos(a) * q * 0.016) for u, v in ((math.sin(b) * 0.034 * f * (1 + 0.14 * math.cos(3 * b)), math.cos(b) * 0.034 * f * (1 + 0.14 * math.cos(3 * b))) for b in (TAU * i / 15 for i in range(15)))])
        fs = t.loft('Rice', R); [setattr(f, 'smooth', True) for f in fs]; t.box('Nori', (x, Y + 0.022, z), (0.03, 0.034, 0.036), -a)
    F = [(0, 0)] + [(math.cos(a) * 0.115, 0.03 + math.sin(a) * 0.115 + 0.05) for a in (math.pi * (0.02 + 0.96 * k / 12) for k in range(13))]; pl = lambda x, y, z: (-0.62 + x * 0.8 - y * 0.6, Y + z + 0.003, -0.02 + x * 0.6 + y * 0.8); t.slab('Paper2', F, [], 0, 0.003, pl); t.bamboo('Bamboo', pl(0, 0.04, 0.003), pl(0, -0.11, 0.003), 0.006, 6, 0.2)
    for x in (0.52,): t.lathe('Straw', [(0.001, 0.028), (0.08, 0.03), (0.17, 0.026), (0.185, 0.012), (0.17, 0.0), (0.001, 0.0)], (x, Y, 0), 22)
    t.build()

def dock(width=2.6, end=-18.75, top=-1.95, y=0.62):
    """the landing stage: two steps down from the bank, then planks out over the lake to z = end; its posts stand on the bed"""
    t = Part('HM_Dock', 131); r = t.r; z = top; hw = width / 2; BED = ((0, 1.2), (-2, 0.5), (-5, -0.8), (-9, -2.1), (-13, -2.7), (-19, -3.5))
    def bed(z):
        for (a, h), (b, k) in zip(BED, BED[1:]):
            if z >= b: return lerp(h, k, (z - a) / (b - a))
        return BED[-1][1]
    while z > end + 0.02: w = min(r.uniform(0.19, 0.3), z - end); e0, e1 = t.u(0.05), t.u(0.05); t.plank('Deck', (-hw - 0.04 + e0, y - 0.022 + t.u(0.004), z - w / 2), (hw + 0.04 + e1, y - 0.022 + t.u(0.004), z - w / 2 + t.u(0.012)), w - 0.012, 0.04, n=2, bow=0.004, wane=0.015, roll=t.u(0.012)); z -= w
    for z0, yy in ((-1.2, 0.98), (-1.58, 0.8)):          # the steps, each a thick plank on two logs let into the bank
        t.plank('Deck', (-hw + 0.1, yy - 0.03, z0 - 0.19), (hw - 0.1, yy - 0.03, z0 - 0.19), 0.37, 0.06, n=4, bow=0.005, wane=0.03)
        for x in (-hw + 0.35, hw - 0.35): t.log('Hewn', (x, yy - 0.14, z0 + 0.12), (x, yy - 0.14, z0 - 0.4), 0.075, 0.07, 8, 2, 0.08)
    for x in (-hw + 0.22, 0, hw - 0.22): t.log('Hewn', (x, y - 0.115, top + 0.12), (x, y - 0.115, end + 0.1), 0.075, 0.07, 8, 8, 0.06, 0.0)
    n = 6
    for i in range(n + 1):
        z = lerp(top - 0.35, end + 0.3, i / n); t.log('Hewn', (-hw - 0.2, y - 0.25, z), (hw + 0.2, y - 0.25, z + t.u(0.03)), 0.065, 0.06, 8, 3, 0.08)
        for s in (-1, 1):
            tall = i == n or (i == 3 and s < 0) or (i == 2 and s > 0); tp = y + (r.uniform(0.62, 0.82) if tall else r.uniform(-0.12, -0.05)); x = s * (hw + 0.11); t.log('Hewn', (x + s * 0.12, bed(z) - 0.5, z + 0.09 + t.u(0.06)), (x, tp, z + 0.09), 0.105, 0.088, 10, 6, 0.1, 0.02); t.lash((x, y - 0.25, z + 0.02), (0, 1, 0), 0.105, 4, 0.013, 'Rope')
            if tall: t.lash((x, tp - 0.22, z + 0.09), (0, 1, 0), 0.098, 5, 0.014, 'Rope')
        if i % 2 == 0 and i > 0: t.log('Hewn', (-hw - 0.1, y - 0.35, z + 0.1), (hw + 0.1, max(bed(z) + 0.4, y - 2.1), z + 0.1), 0.04, 0.04, 7, 2, 0.08)
    for s in (-1, 1): t.plank('Hewn', (s * hw, y + 0.035, end + 6), (s * hw, y + 0.035, end + 0.05), 0.07, 0.07, n=4, bow=0.004, wane=0.03)
    # a coil of rope by the last post
    t.tube('Rope', [(0.95 + math.cos(k * 0.55) * (0.1 + 0.022 * (k // 11)), y + 0.018 + 0.014 * ((k // 11) % 2), end + 1.5 + math.sin(k * 0.55) * (0.1 + 0.022 * (k // 11))) for k in range(66)], 0.013, 5)
    return t.build()

NAMES = ['HA_Roof', 'HA_Body', 'HA_Yard', 'HA_Kaki', 'HA_Daikon', 'HB_Roof', 'HB_Body', 'HB_Yard', 'HM_Rick', 'HM_Lamp', 'HM_Post0', 'HM_Post1', 'HM_Post2', 'HM_Rail0', 'HM_Rail1', 'HM_Rail2', 'HM_Endai', 'HM_Tea', 'HM_Dock']
def hamlet_all(bake=True):
    with using():
        thatch_a(); body_a(); yard_a(); dried('HA_Kaki', 'kaki'); dried('HA_Daikon', 'daikon'); roof_b(); body_b(); yard_b(); rick(); lamp(); fence(); endai(); dock()
        S = scene().objects
        for n in NAMES: S[n].data['made'] = 1
        out = {n: tris(S[n]) for n in NAMES}
        if bake:
            keep(OUT + r"\hamlet.blend", SCENE)
            for grp in (['HA_Roof', 'HA_Body', 'HA_Yard'], ['HA_Kaki'], ['HA_Daikon'], ['HB_Roof', 'HB_Body', 'HB_Yard'], ['HM_Rick'], ['HM_Lamp'], ['HM_Endai', 'HM_Tea'], ['HM_Dock'], ['HM_Post0'], ['HM_Post1'], ['HM_Post2'], ['HM_Rail0'], ['HM_Rail1'], ['HM_Rail2']): finish(grp, [((0, -0.03, 0.5), (12, 0.06, 12))] if grp[0][:2] in ('HA', 'HB') and len(grp) > 1 else (), dist=1.1 if grp[0][:2] in ('HA', 'HB') else 0.6)
            out['bytes'] = export(NAMES, OUT + r"\hamlet_raw.glb")
    return out
