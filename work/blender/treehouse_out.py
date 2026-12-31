# The house grows out of its tree: what stands, hangs and climbs about it outside. Same frame as treehouse.py (deck top y 0, z to the lake).
# Braces that spring from the trunk to carry the deck; posts under the front gable with an old wisteria on them; a raised smoke vent on
# the ridge; a lookout on the left-hand limb with a woven rail and its ladder; a swing under the great limb; a hoist; paper lanterns.
import math
from mathutils import Vector, Matrix
COL.update(Wist='#7a6bb0', WistPale='#b9aedb', WLeaf='#5b7a35', Trunkwood='#5a4736', Globe='#e6d3a8', Peach='#d8895c')
NEST = (-4.4, 5.0, -0.55, 1.25); LADDER = ((-4.4, 0.0, 1.42), (-4.4, 5.0, 0.76)); SWING = (7.2, 2.98, 1.0, -4.55); GROUND0 = -4.45

def braces():
    t = Part('TX_Braces', 61); r = t.r
    c0 = Vector((0.12, -2.55, 0.05))
    # a collar of hewn blocks and rope round the trunk, and out of it crooked limbs that somebody chose for their bend
    for k in range(3):
        n = 60; R = 1.27 - k * 0.012; t.tube('Rope', [c0 + Vector((math.cos(TAU * i / n) * R, 0.17 - k * 0.06 + 0.012 * math.sin(i * 0.9 + k), math.sin(TAU * i / n) * R)) for i in range(n)], 0.034, 6, closed=True)
    ends = [(-4.85, 4.7), (-2.2, 6.2), (2.2, 6.2), (4.85, 4.7), (4.85, 0.6), (2.6, -2.35), (-2.6, -2.35), (-4.85, 0.6)]
    for i, (x, z) in enumerate(ends):
        a = math.atan2(z - c0.z, x - c0.x); d = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-d.z, 0, d.x)); A = c0 + d * 1.12 + Vector((0, -0.12 - 0.05 * (i % 3), 0)); B = Vector((x, -0.36, z)); L = (B - A).length; P = []; w = r.uniform(-0.12, 0.12)
        for k in range(11): f = k / 10; p = A.lerp(B, f); p.y = A.y + (B.y - A.y) * (f ** 0.62) + 0.0; P.append(p + s * w * math.sin(math.pi * f) + Vector((0, 0.05 * math.sin(f * 9 + i), 0)) * math.sin(math.pi * f))
        R = [0.165 - 0.075 * (k / 10) + 0.012 * math.sin(k * 2.1 + i) for k in range(11)]; t.tube('Hewn', P, R, 10, caps=True)
        t.box('Hewn', tuple(A - d * 0.03 + Vector((0, -0.1, 0))), (0.34, 0.42, 0.3), -a + math.pi / 2)
        # a fork, where the branch it was cut from had one
        q = P[6]; e = q + d * L * 0.22 + s * (0.55 if i % 2 else -0.55); e.y = -0.24; t.tube('Hewn', [q, q.lerp(e, 0.45) + Vector((0, 0.12, 0)), e], [0.085, 0.07, 0.055], 8, caps=True)
        for k, q in ((1, P[1]), (9, P[9])): t.lash(q, P[k + 1] - P[k - 1], R[k], 4, 0.011, key='Rope', tail=k > 4)
    return t.build(bevel=0.006)

def porchposts():
    t = Part('TX_Posts', 63)
    for s in (-1, 1):
        x = s * 3.2; t.log('Hewn', (x, 0, 4.86), (x - s * 0.03, 2.52, 4.84), 0.095, 0.078, seg=11, n=8, wob=0.13, bend=0.05, up=(0, 0, 1)); t.stone('RiverStone', (x, 0.02, 4.86), (0.17, 0.06, 0.16), sub=2)
        t.tube('Hewn', [(x, 1.72, 4.85), (x - s * 0.22, 2.12, 4.85), (x - s * 0.62, 2.46, 4.85), (x - s * 0.9, 2.62, 4.85)], [0.055, 0.052, 0.046, 0.04], 8, caps=True)
        t.lash((x - s * 0.03, 2.4, 4.84), (0, 1, 0), 0.082, 5, 0.008, key='Rope')
    # a pole from post to post over the steps to the door: the wisteria runs along it
    t.log('Hewn', (-3.75, 2.47, 4.98), (3.75, 2.5, 4.98), 0.05, 0.042, seg=9, n=12, wob=0.12, bend=0.03)
    for s in (-1, 1): t.lash((s * 3.2, 2.48, 4.96), (0.6, 0.8, 0), 0.075, 4, 0.008, key='Rope')
    return t.build(bevel=0.004)

def vent():
    t = Part('TX_Vent', 65); r = t.r; z0, z1 = 1.42, 3.72; W = 0.62; yb, yt = 3.86, 4.62; sl = 0.42; RX = 0.98
    ry = lambda x: yt + 0.05 + (RX - abs(x)) * sl
    for z in (z0, z1):
        for s in (-1, 1): t.plank('Hewn', (s * W, yb, z), (s * W, yt + 0.12, z), 0.09, 0.09, up=(0, 0, 1), n=2, wane=0.04)
        t.plank('Hewn', (-W - 0.1, yt, z), (W + 0.1, yt, z), 0.08, 0.1, n=2); t.plank('Hewn', (0, yt, z), (0, ry(0) - 0.04, z), 0.08, 0.07, up=(0, 0, 1))
        s = 1 if z > 2.5 else -1; t.slab('Hewn', [(-W, yb), (W, yb), (W, yt), (-W, yt)], [[(-W + 0.09, 4.2), (W - 0.09, 4.2), (W - 0.09, yt - 0.06), (-W + 0.09, yt - 0.06)]], z - 0.015, z + 0.015)
        for i in range(9): x = -W + 0.13 + i * 0.12; t.box('Hewn', (x, 4.42, z + s * 0.02), (0.022, 0.42, 0.03))
        t.box('Globe', (0, 4.4, z - s * 0.03), (2 * W - 0.18, 0.36, 0.008))
    for s in (-1, 1):
        t.plank('Hewn', (s * W, yt, z0 - 0.12), (s * W, yt, z1 + 0.12), 0.08, 0.1, n=3); t.plank('Hewn', (s * W, 4.06, z0), (s * W, 4.06, z1), 0.05, 0.14, n=3)
        for i in range(15): z = z0 + 0.12 + i * 0.147; t.box('Hewn', (s * (W + 0.005), 4.36, z), (0.03, 0.52, 0.022))
        t.box('Globe', (s * (W - 0.03), 4.36, (z0 + z1) / 2), (0.008, 0.5, z1 - z0 - 0.1))
        up = (s * sl, 1, 0); nrm = Vector(up).normalized(); L = RX + 0.02
        # split boards in three courses
        for j in range(3):
            z = z0 - 0.3
            while z < z1 + 0.28:
                w = r.uniform(0.12, 0.22); x1 = L - j * 0.31; x0 = max(0.0, x1 - 0.5); a = Vector((s * x0, ry(x0) + 0.02 + j * 0.006, z + w / 2)); b = Vector((s * (x1 + t.u(0.015)), ry(x1) + 0.045 + j * 0.006 + r.uniform(0, 0.012), z + w / 2)); t.plank('Shake', a, b, min(w, z1 + 0.3 - z) - 0.006, 0.016, up=up, roll=t.u(0.02)); z += w
        for q in (0.35, 0.86):
            a = Vector((s * q, ry(q) + 0.1, z0 - 0.26)); b = Vector((s * q, ry(q) + 0.1, z1 + 0.26)); t.log('Hewn', a, b, 0.028, 0.024, seg=7, n=4, wob=0.14, bend=0.01); z = z0 - 0.05
            while z < z1 + 0.1: k = r.uniform(0.06, 0.1); t.stone('RiverStone', (s * (q - 0.07 - k * 0.5), ry(q - 0.09) + 0.085 + k * 0.4, z), (k, k * 0.7, k * r.uniform(0.9, 1.4)), sub=2, rough=0.35); z += r.uniform(0.34, 0.6)
        for z, f in ((z0 - 0.3, -1), (z1 + 0.3, 1)): t.plank('Hewn', (0, ry(0) + 0.0, z), (s * (RX + 0.08), ry(RX + 0.08) + 0.01, z), 0.04, 0.12, n=3, bow=0.004)
    y = ry(0) + 0.075; t.log('Hewn', (0, y, z0 - 0.4), (0, y, z1 + 0.4), 0.045, 0.04, seg=9, n=5, wob=0.1, bend=0.012)
    for z in (z0 - 0.1, (z0 + z1) / 2, z1 + 0.1):
        for s in (-1, 1): t.plank('Hewn', (s * 0.24, y - 0.16, z + s * 0.028), (-s * 0.17, y + 0.2, z + s * 0.028), 0.05, 0.045, up=(0, 0, 1), cut1=0.4)
        t.lash((0, y, z + 0.055), (0, 0, 1), 0.046, 3, 0.006, key='Rope')
    return t.build(bevel=0.004)

def nest():
    t = Part('TX_Nest', 67); r = t.r; cx, y, cz, R = NEST
    # bearers across the limb, tied down; boards sawn to a rough round
    for z, x0, x1 in ((cz - 0.62, cx - 1.05, cx + 1.05), (cz + 0.1, cx - 1.2, cx + 1.2), (cz + 0.78, cx - 0.98, cx + 0.98)): t.log('Hewn', (x0 - 0.12, y - 0.11, z), (x1 + 0.12, y - 0.11, z), 0.062, 0.055, seg=9, n=5, wob=0.12, bend=0.015)
    x = -R
    while x < R - 0.04:
        w = min(r.uniform(0.15, 0.2), R - x); m = x + w / 2; h = math.sqrt(max(0.0, R * R - m * m)); x += w
        if h > 0.15: t.plank('Deck', (cx + m, y - 0.025 + t.u(0.004), cz - h + t.u(0.03)), (cx + m, y - 0.025 + t.u(0.004), cz + h + t.u(0.03)), w - 0.009, 0.042, n=3, bow=0.004, roll=t.u(0.012))
    limb = lambda x: Vector((x, 4.0 + (-3.0 - x) / 2.6 * 0.8, -1.0 + (-3.0 - x) / 2.6 * 0.2))
    for x in (-3.55, -4.4, -5.2): p = limb(x); t.lash((p.x, p.y + 0.12, p.z), (1, 0.31, 0), 0.4, 5, 0.016, key='Rope', tail=False)
    # legs that stand on the deck, and a crook from each up to the bearers
    for x, z in ((-5.05, 0.42), (-5.05, -1.75), (-3.42, -1.72)):
        t.log('Hewn', (x, 0, z), (x + (cx - x) * 0.1, y - 0.16, z + (cz - z) * 0.06), 0.075, 0.06, seg=10, n=8, wob=0.13, bend=0.05); t.stone('RiverStone', (x, 0.01, z), (0.13, 0.05, 0.12), sub=2)
    # a rail woven of withies between stakes, round all of it but the head of the ladder (to the front)
    gap = 0.34; n = 15; a0 = math.pi / 2 + gap; a1 = math.pi / 2 + TAU - gap; at = lambda f, k=0.0: (cx + math.cos(a0 + (a1 - a0) * f) * (R - 0.05 + k), cz + math.sin(a0 + (a1 - a0) * f) * (R - 0.05 + k))
    for i in range(n + 1): px, pz = at(i / n); h = 0.98 if i in (0, n) else 0.78 + t.u(0.04); q = 0.042 if i in (0, n) else 0.024; t.log('Hewn', (px, y - 0.12, pz), (px + t.u(0.02), y + h, pz + t.u(0.02)), q, q * 0.85, seg=8, n=3, wob=0.12)
    m = n * 6
    for j in range(17):
        yy = y + 0.07 + j * 0.04; ph = j % 2; P = []
        for i in range(m + 1): f = i / m; k = 0.032 * math.cos(math.pi * (f * n + ph)); px, pz = at(f, k); P.append((px, yy + 0.008 * math.sin(i * 0.7 + j * 2) + t.u(0.003), pz))
        t.tube('BambooOld' if j % 5 == 3 else 'Hewn', P, [0.0125 + 0.003 * math.sin(i * 0.21 + j) for i in range(m + 1)], 5)
    for k in range(2): t.tube('Hewn', [(lambda q: (q[0], y + 0.77 + 0.018 * math.sin(i * 0.8 + k * 3), q[1]))(at(i / m, 0.02 * math.sin(i * 0.8 + k * 3.14))) for i in range(m + 1)], 0.02, 6)
    for i in range(24): f = r.random(); px, pz = at(f, 0.02); a = r.random() * TAU; t.tube('Hewn', [(px, y + r.uniform(0.1, 0.7), pz), (px + math.cos(a) * 0.09, y + r.uniform(0.15, 0.8), pz + math.sin(a) * 0.09)], [0.008, 0.003], 4)
    # straw to sit on, a folded blanket, a lantern hook
    for k in range(5): t.lathe('Straw', [(0.0, 0.03), (0.2 - k * 0.0, 0.034), (0.235, 0.022), (0.23, 0.0), (0.0, 0.0)], (cx - 0.1, y - 0.004 + k * 0.022, cz + 0.12), 22, wob=0.05)
    t.box('Indigo', (cx - 0.72, y + 0.05, cz - 0.1), (0.42, 0.09, 0.32), 0.5); t.box('Cushion', (cx - 0.71, y + 0.115, cz - 0.1), (0.36, 0.05, 0.28), 0.58)
    return t.build(bevel=0.004)

def ladder():
    t = Part('TX_Ladder', 69); A, B = Vector(LADDER[0]), Vector(LADDER[1]); d = (B - A).normalized(); L = (B - A).length; n = 16; T = B + d * 0.95
    for s in (-1, 1): t.log('Hewn', A + Vector((s * 0.235, -0.02, 0)), T + Vector((s * 0.2, 0, 0)), 0.042, 0.033, seg=9, n=9, wob=0.1, bend=0.012, up=(1, 0, 0))
    for i in range(1, n + 1):
        p = A + d * (L * i / (n + 0.6)); w = 0.29; t.log('PaleWood', p + Vector((-w, 0, 0)), p + Vector((w, t.u(0.006), 0)), 0.02, 0.019, seg=8, n=2, wob=0.06)
        for s in (-1, 1): t.lash(p + Vector((s * 0.228, 0, 0)), d, 0.04, 2.4, 0.006, key='Rope', tail=i % 3 == 0)
    return t.build(bevel=0.0)

def swing():
    # the seat hangs from its own origin on the limb; the ropes are drawn in the game, they stretch and sway
    t = Part('TX_Seat', 71); t.plank('Deck', (-0.34, 0, 0), (0.34, 0, 0), 0.24, 0.038, n=3, bow=0.004, wane=0.02)
    for s in (-1, 1): t.tube('Rope', [(s * 0.27 + math.cos(a) * 0.0, -0.03 + 0.055 * 0, 0.13 * math.cos(a)) if math.sin(a) < 0 else (s * 0.27, 0.0 + 0.17 * math.sin(a), 0.13 * math.cos(a)) for a in (TAU * k / 20 for k in range(20))], 0.014, 6, closed=True); t.lash((s * 0.27, 0.185, 0), (0, 1, 0), 0.018, 4, 0.008, key='Rope')
    t.build(bevel=0.005)
    t = Part('TX_SwingTop', 72); x, y, z, _ = SWING
    for s in (-1, 1): t.lash((x + s * 0.27, y + 0.01 + s * 0.08, z + 0.02 - s * 0.03), (1, 0.42, -0.2), 0.235, 5, 0.017, key='Rope', tail=False)
    return t.build(bevel=0.0)

def hoist():
    t = Part('TX_Hoist', 73); x, z = 5.12, -1.15
    t.log('Hewn', (x - 0.05, -0.3, z), (x - 0.05, 2.35, z), 0.075, 0.062, seg=10, n=6, wob=0.1, bend=0.02, up=(0, 0, 1)); t.log('Hewn', (x - 0.55, 2.02, z), (x + 1.35, 2.5, z), 0.06, 0.05, seg=9, n=5, wob=0.1, bend=0.02); t.tube('Hewn', [(x - 0.02, 1.35, z), (x + 0.3, 1.86, z), (x + 0.82, 2.3, z)], [0.05, 0.045, 0.04], 8, caps=True)
    t.lash((x - 0.05, 2.14, z), (0.25, 1, 0), 0.085, 5, 0.01, key='Rope'); q = (x + 1.22, 2.2, z)
    t.tube('Iron', [(q[0], 2.46, z), (q[0], 2.35, z)], 0.009, 6); [t.box('Hewn', (q[0], q[1], z + s * 0.035), (0.13, 0.24, 0.018)) for s in (-1, 1)]; t.lathe('PaleWood', [(0.085, -0.02), (0.07, 0.0), (0.085, 0.02), (0.0, 0.02)], q, 18, axis=(0, 0, 1)); t.lathe('Iron', [(0.014, -0.05), (0.014, 0.05), (0, 0.05)], q, 8, axis=(0, 0, 1))
    for yy in (0.72, 1.0): t.tube('Iron', [(x + 0.03, yy, z), (x + 0.1, yy + 0.02, z), (x + 0.12, yy + (0.07 if yy > 0.8 else -0.05), z)], 0.009, 6)
    for k in range(5): t.tube('Rope', [(x + 0.1 + 0.012 * k, 0.86 + 0.15 * math.sin(a), z + 0.05 * math.cos(a) * (1 + 0.15 * k)) for a in (TAU * i / 16 for i in range(16))], 0.009, 5, closed=True)
    t.build(bevel=0.004)
    t = Part('TX_Creel', 74); r = t.r      # the basket: woven cane, a bail of rope, apples... peaches from the orchard
    R = lambda f: 0.19 + 0.075 * math.sin(f * 1.5); H = 0.3
    for j in range(15): f = j / 14; t.tube('Wicker', [((R(f) + 0.007 * math.cos(math.pi * (i * 0.5 + j))) * math.cos(TAU * i / 40), -0.62 + f * H, (R(f) + 0.007 * math.cos(math.pi * (i * 0.5 + j))) * math.sin(TAU * i / 40)) for i in range(40)], 0.0105, 5, closed=True)
    for i in range(20): a = TAU * i / 20; t.tube('Wicker', [((R(f)) * math.cos(a), -0.63 + f * H, R(f) * math.sin(a)) for f in (0, 0.33, 0.66, 1.0)], 0.008, 5)
    t.lathe('Wicker', [(0.0, 0.0), (0.19, 0.0), (0.19, 0.012), (0, 0.012)], (0, -0.635, 0), 20); t.tube('Wicker', [((R(1) + 0.012 * math.cos(3 * a)) * math.cos(a), -0.315 + 0.01 * math.sin(3 * a), (R(1) + 0.012 * math.cos(3 * a)) * math.sin(a)) for a in (TAU * i / 60 for i in range(60))], 0.013, 5, closed=True)
    for k in range(3): a = TAU * k / 3; t.tube('Rope', [(R(1) * math.cos(a), -0.32, R(1) * math.sin(a)), (0.05 * math.cos(a), -0.07, 0.05 * math.sin(a)), (0, 0.0, 0)], 0.007, 5)
    for k in range(9): a = k * 2.4; q = 0.13 * math.sqrt(k / 8); t.stone('Peach', (q * math.cos(a), -0.40 + 0.045 * (k < 4), q * math.sin(a)), (0.047, 0.045, 0.047), sub=2, rough=0.05)
    return t.build(bevel=0.0)

def globe():
    """a small paper lantern, hung from its own origin; ribs of split cane under the paper"""
    t = Part('TX_Globe', 75); H, W = 0.2, 0.095; n = 9; prof = []
    for i in range(n * 2 + 1): f = i / (n * 2); prof.append((0.045 + (W - 0.045) * math.sin(math.pi * f) ** 0.62 + (0.0032 if i % 2 == 0 else -0.0012), -0.075 - H * (1 - f)))
    t.lathe('Globe', prof, (0, 0, 0), 16)
    for y in (-0.075, -0.075 - H): t.lathe('Lacquer', [(0.0, -0.01), (0.049, -0.01), (0.051, 0.0), (0.049, 0.012), (0.0, 0.012)], (0, y, 0), 14)
    t.tube('Lacquer', [(0, 0, 0), (0, -0.07, 0)], 0.003, 5); t.tube('Rope', [(0, -0.285, 0), (0, -0.33, 0), (0.002, -0.4, 0)], [0.006, 0.013, 0.004], 6)
    return t.build(bevel=0.0)

def wisteria():
    # an old vine: two stems that have turned round each other up the left post, along the pole and away over the gable
    t = Part('TX_WVine', 81); r = t.r; P = []; x0, z0 = -3.2, 4.86
    def helix(R, ph, turns, n=88): w = lambda f: R + 0.014 * math.sin(f * 15 + ph) + 0.007 * math.sin(f * 41); return [(x0 + math.cos(ph + TAU * turns * i / n) * w(i / n), -0.02 + 2.5 * i / n, z0 + math.sin(ph + TAU * turns * i / n) * w(i / n)) for i in range(n + 1)]
    runs = []
    for ph, R, w in ((0.0, 0.125, 0.04), (2.6, 0.13, 0.03)):
        h = helix(R, ph, 2.6); k0 = h[-1]; ex = 6.7 if ph == 0 else 4.2; along = [(k0[0] + ex * i / 40, 2.5 + 0.055 * math.sin(i * 0.9 + ph) + 0.02, 4.98 + 0.06 * math.cos(i * 0.9 + ph)) for i in range(1, 41)]; pts = h + along; t.tube('Trunkwood', pts, [w * (1.35 - 1.0 * i / len(pts)) * (1 + 0.09 * math.sin(i * 0.55) + 0.05 * math.sin(i * 1.3 + ph)) for i in range(len(pts))], 11); runs.append(along)
    up = [Vector((s * (3.42 - 3.42 * f), 2.62 + 1.46 * f + 0.05 * math.sin(f * 17), 5.1 + 0.03 * math.sin(f * 11))) for s in (-1,) for f in (i / 26 for i in range(27))]; t.tube('Trunkwood', [Vector((-3.25, 2.5, 4.96))] + up, [0.03 - 0.018 * i / 27 for i in range(28)], 7); runs.append([tuple(p) for p in up])
    rt = [(3.3 - 0.0 * i, 2.5 - 0.02 * i, 4.98 + 0.02 * i) for i in range(3)]; t.tube('Trunkwood', [(5.19, 1.0 + 0.0, 5.7 - 0.0), (4.6, 1.75, 5.3), (3.9, 2.35, 5.05), (3.4, 2.5, 4.98)], [0.008, 0.012, 0.016, 0.02], 6); runs.append([(5.19 - 1.79 * f, 1.0 + 1.6 * f ** 0.8, 5.7 - 0.72 * f) for f in (i / 10 for i in range(11))])
    t.build(bevel=0.0, smooth=70)
    spots = [Vector(p) for q in runs for p in q]
    L = Part('TX_WLeaves', 82); r = L.r
    def leaf(p, d, side, s): n = d.cross(side).normalized(); a, b, c, e = p, p + d * s * 0.45 + side * s * 0.19 + n * s * 0.03, p + d * s, p + d * s * 0.45 - side * s * 0.19 + n * s * 0.03; L.tag([L.bm.faces.new([L.v(a), L.v(b), L.v(c)]), L.bm.faces.new([L.v(a), L.v(c), L.v(e)])], 'WLeaf')
    for p in spots:
        for _ in range(5):
            a = r.random() * TAU; d = Vector((math.cos(a), r.uniform(-0.7, 0.25), math.sin(a) * 0.8 + 0.25)).normalized(); q = p + d * 0.02; ln = r.uniform(0.17, 0.27); sd = d.cross(Vector((0, 1, 0))).normalized()
            for k in range(1, 6):                                      # a leaf of leaflets in pairs, drooping
                c = q + d * ln * k / 5 + Vector((0, -0.05 * (k / 5) ** 2, 0))
                for s in (-1, 1): leaf(c, (sd * s + d * 0.55 + Vector((0, -0.35, 0))).normalized(), d, r.uniform(0.055, 0.085))
            leaf(q + d * ln + Vector((0, -0.05, 0)), (d + Vector((0, -0.4, 0))).normalized(), sd, 0.085)
    L.build(bevel=0.0, smooth=10)
    F = Part('TX_WBlooms', 83); r = F.r
    for p in spots:
        for _ in range(2):
            if r.random() < 0.3: continue
            o = p + Vector((r.uniform(-0.09, 0.09), -0.02, r.uniform(-0.05, 0.12))); ln = r.uniform(0.24, 0.52); m = int(ln * 78); F.tube('WLeaf', [o, o + Vector((0.005, -ln * 0.5, 0.004)), o + Vector((0, -ln, 0))], 0.0028, 3)
            for k in range(m):
                f = k / m; a = k * 2.4; w = 0.052 * (1 - f) ** 0.7 + 0.008; q = o + Vector((math.cos(a) * w, -0.03 - f * ln, math.sin(a) * w)); s = 0.021 * (1.15 - 0.75 * f); out = Vector((math.cos(a), 0.15, math.sin(a))); sd = Vector((-out.z, 0, out.x)); up = Vector((0, 1, 0)); c0, c1, c2, c3 = q + up * s - sd * s * 0.1, q + sd * s, q - up * s * 0.9 + out * s * 0.5, q - sd * s
                F.tag([F.bm.faces.new([F.v(c0), F.v(c1), F.v(c2)]), F.bm.faces.new([F.v(c0), F.v(c2), F.v(c3)])], 'WistPale' if f < 0.45 and k % 3 else 'Wist')
    return F.build(bevel=0.0, smooth=10)

def under():
    # beneath the deck: billets split and stacked between two posts to dry, a block with the hatchet in it, a sawhorse, a shelf of pots
    t = Part('TX_Under', 85); r = t.r; g = lambda x, z: UG(x, z)
    for row in range(2):
        z = -1.98
        while z < 1.9:
            h = 0.0; w = 0.0
            while h < 0.98 - 0.12 * math.sin(z * 1.9 + row): k = r.uniform(0.045, 0.085); zz = z + t.u(0.03); y = g(-4.9, z) + 0.1 + h + k; a = r.uniform(0, 6); L = r.uniform(0.19, 0.22); x = -5.02 + row * 0.46; seg = r.choice((3, 4, 5)); ring = lambda xx: [(xx, y + math.sin(a + TAU * i / seg) * k * 1.12, zz + math.cos(a + TAU * i / seg) * k * 1.12) for i in range(seg)]; t.loft('Hewn' if r.random() < 0.45 else 'PaleWood', [ring(x - L), ring(x + L)]); h += k * 1.75
            z += 0.135
    for z in (-1.7, 0.0, 1.6):
        for x in (-5.15, -4.45): t.log('Hewn', (x, g(x, z) + 0.05, z - 0.45), (x, g(x, z) + 0.06, z + 0.5), 0.045, seg=7, n=2)
    bx, bz = -2.9, -1.35; y = g(bx, bz); t.lathe('Hewn', [(0.0, 0.46), (0.25, 0.455), (0.265, 0.44), (0.26, 0.2), (0.3, -0.12), (0.0, -0.12)], (bx, y, bz), 18, wob=0.1)      # chopping block
    t.plank('Hewn', (bx + 0.05, y + 0.5, bz + 0.02), (bx + 0.42, y + 0.83, bz + 0.2), 0.03, 0.022, n=3, bow=0.01); t.loft('Iron', [[(bx + 0.02 + dx, y + 0.43 + dy, bz + 0.005 + dz) for dx, dz in ((-e, -0.055), (e, -0.055), (e, 0.055), (-e, 0.055))] for dy, dx, e in ((0.0, 0.0, 0.002), (0.05, 0.02, 0.008), (0.12, 0.05, 0.014))])
    for k in range(26): a = r.random() * TAU; q = r.uniform(0.3, 0.95); px, pz = bx + math.cos(a) * q, bz + math.sin(a) * q; t.box('PaleWood', (px, g(px, pz) + 0.025, pz), (r.uniform(0.03, 0.1), 0.012, r.uniform(0.02, 0.04)), r.random() * 3)
    # stepping stones from the path to the foot of each stair
    for S, xs in ((1, (6.4, 7.5, 8.6, 9.7, 10.8, 12.0)), (-1, (-6.4, -7.5, -8.6, -9.7, -10.8, -12.0))):
        for k, x in enumerate(xs): z = 6.35 + 0.35 * math.sin(k * 1.7 + S); t.stone('RiverStone', (x, g(x, z) - 0.015, z), (r.uniform(0.27, 0.36), 0.07, r.uniform(0.22, 0.3)), sub=3, rough=0.12)
    return t.build(bevel=0.004)

OUT = ['TX_Braces', 'TX_Posts', 'TX_Vent', 'TX_Nest', 'TX_Ladder', 'TX_Seat', 'TX_SwingTop', 'TX_Hoist', 'TX_Creel', 'TX_Globe', 'TX_WVine', 'TX_WLeaves', 'TX_WBlooms', 'TX_Under']
def outside():
    with using(): [f() for f in (braces, porchposts, vent, nest, ladder, swing, hoist, globe, wisteria, under)]; return {n: tris(scene().objects[n]) for n in OUT}
