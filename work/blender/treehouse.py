# The house in the blossom tree, as a mountain carpenter would have put it up a century and more ago (run inside Blender).
# A pegged timber frame with earth plaster between the posts, charred cedar boards below; a roof of split boards held down by poles and
# river stones (ishioki itabuki: that is how it was done where nails were dear), thick bargeboards against the wind, a bamboo gutter with
# a rope to lead the rain into a barrel; a deck of single planks on round posts; rails tied and wedged; stairs housed in their strings.
# Game frame: x right, y up from the top of the deck, z to the front (lake side). The room inside keeps its measures.
exec(open(r"C:\Users\kumar\yugure_blender\treehouse\th_lib.py").read())
DECK_H = 4.4; DX, DZ0, DZ1 = 5.2, -2.6, 6.6
HX, HZ0, HZ1, HH = 2.5, 0.4, 3.9, 2.7; RW, RH = 3.4, 1.45; ZR0, ZR1 = -0.1, 5.0
DOOR = (-1.375, -0.425, 1.97); WIN = (1.2, 1.55, 0.55)
STAIR = {-1: -1.2198 - DECK_H, 1: -0.9911 - DECK_H}; SL, SW, SZ = 8.2, 1.5, 5.0         # where the stairs meet the ground (from the game's terrain; living_check compares)
POSTS = [(-4.9, -2.3, 0.248), (4.9, -2.3, 0.037), (-4.9, 6.3, -0.835), (4.9, 6.3, -0.928), (-4.9, 2.2, -0.149), (4.9, 2.2, -0.61)]
SLOPE = math.hypot(RW, RH); PITCH = math.atan2(RH, RW)
roof_y = lambda x: HH + RH * (1 - abs(x) / RW)                              # middle of the roof's thickness
def on_roof(side, s, off=0.0, z=0.0):                                       # s metres down the slope from the ridge, `off` above its middle
    c, n = math.cos(PITCH), math.sin(PITCH); return Vector((side * (s * c + off * n), HH + RH - s * n + off * c, z))


def deck():
    t = Part('TH_Deck', 3); r = t.r
    # planks run out toward the lake; joints fall on the joists; the ones under the room lie a little lower
    x = -DX; i = 0
    while x < DX - 0.05:
        w = min(r.uniform(0.17, 0.235), DX - x); cx = x + w / 2; rows = [(DZ0, DZ1, 0)]
        if abs(cx) < HX + 0.02: rows = [(DZ0, HZ0 + 0.02, 0), (HZ0 + 0.02, HZ1 - 0.02, -0.04), (HZ1 - 0.02, DZ1, 0)]
        for z0, z1, dy in rows:
            z = z0
            while z < z1 - 0.01:
                L = min(z1 - z, r.choice((2.2, 2.8, 3.3, 3.9)) if z > z0 or i % 3 else 1.7)
                if z1 - (z + L) < 0.9: L = z1 - z
                e = r.uniform(0, 0.012) if z + L >= DZ1 - 0.01 else 0
                t.plank('Deck', (cx, -0.02 + dy + t.u(0.0022), z + 0.003), (cx + t.u(0.002), -0.02 + dy + t.u(0.0022), z + L - 0.003 + e), w - r.uniform(0.006, 0.011), 0.04, n=max(1, int(L / 1.1)), bow=0.0025, roll=t.u(0.008)); z += L
        x += w; i += 1
    o = t.build(bevel=0.005)
    t = Part('TH_Frame', 5)
    # girders on the posts, round joists across them, an edge board that hides their ends
    for x in (-4.9, 0.0, 4.9): t.plank('Hewn', (x, -0.33, DZ0 - 0.12), (x, -0.33, DZ1 + 0.12), 0.22, 0.27, n=6, bow=0.012, wane=0.04)
    z = DZ0 + 0.25
    while z < DZ1: t.log('Hewn', (-DX - 0.1, -0.12, z), (DX + 0.1, -0.12, z + t.u(0.03)), 0.078, 0.066, seg=8, n=6, wob=0.12, bend=0.015); z += 0.86
    for z in (DZ0 + 0.0, DZ1 - 0.0): t.plank('Cedar', (-DX - 0.02, -0.14, z), (DX + 0.02, -0.14, z), 0.05, 0.2, up=(0, 1, 0), n=5, wane=0.05)
    for x in (-DX, DX): t.plank('Cedar', (x, -0.14, DZ0 - 0.02), (x, -0.14, DZ1 + 0.02), 0.05, 0.2, up=(0, 1, 0), n=5, wane=0.05)
    # posts: whole trunks, peeled, on stones; natural crooks brace them to the girders
    for x, z, g in POSTS:
        y0 = g - DECK_H; t.log('Hewn', (x + t.u(0.05), y0 - 0.25, z + t.u(0.05)), (x, -0.44, z), 0.205, 0.155, seg=12, n=8, wob=0.1, bend=0.04, up=(0, 0, 1)); t.stone('RiverStone', (x, y0 + 0.02, z), (0.38, 0.17, 0.34), sub=3)
        s = -1 if x > 0 else 1; f = 1 if z < 2 else -1
        for (dx, dz) in ((s, 0), (0, f)) + (((0, -f),) if z == 2.2 else ()):
            a = Vector((x + dx * 0.1, -1.62, z + dz * 0.1)); b = Vector((x + dx * 1.18, -0.42, z + dz * 1.18)); m = a.lerp(b, 0.5) + Vector((dx * 0.12, -0.12, dz * 0.12)); t.tube('Hewn', [a, a.lerp(m, 0.55) + Vector((dx * .02, -.03, dz * .02)), m, m.lerp(b, 0.5) + Vector((dx * .02, -.03, dz * .02)), b], [0.075, 0.072, 0.068, 0.064, 0.062], 8, caps=True)
    # a tie from post to post along the sides, wedged where it comes through
    for x in (-4.9, 4.9):
        t.plank('Hewn', (x, -2.05, -2.62), (x, -2.05, 6.62), 0.055, 0.15, n=5, bow=0.01)
        for z in (-2.3, 2.2, 6.3):
            for d in (-0.21, 0.21): t.plank('PaleWood', (x, -2.13, z + d), (x, -1.93, z + d), 0.075, 0.026, up=(0, 0, 1), roll=0.0)
    # iron dogs over the girder ends
    for x in (-4.9, 4.9):
        for z in (DZ0 + 0.3, DZ1 - 0.3): t.tube('Iron', [(x + 0.12, -0.62, z), (x + 0.125, -0.36, z), (x + 0.125, -0.3, z + 0.16), (x + 0.1, -0.3, z + 0.17)], 0.008, 6)
    t.build(bevel=0.008)


def rails():
    t = Part('TH_Rails', 11)
    def run(a, b, ends=(1, 1)):
        A, B = Vector((a[0], 0, a[1])), Vector((b[0], 0, b[1])); L = (B - A).length; d = (B - A) / L; n = max(1, round(L / 1.45)); side = Vector((d.z, 0, -d.x)); E0, E1 = (0.13 if ends[0] else -0.02), (0.13 if ends[1] else -0.02)
        for i in range(n + 1):
            p = A + d * L * i / n; h = 1.0 + (0.12 if i in (0, n) else 0)
            t.plank('Hewn', p + Vector((0, -0.3, 0)), p + Vector((0, h - 0.045, 0)), 0.105, 0.105, up=d, n=2, bow=0.004, wane=0.05)
            if i in (0, n): t.loft('Hewn', [[p + Vector((sx * k * d.x + sz * k * side.x, y, sx * k * d.z + sz * k * side.z)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, k in ((h - 0.045, 0.062), (h - 0.02, 0.066), (h - 0.005, 0.062), (h + 0.045, 0.012))])
        # the hand rail: a peeled pole that runs on past the corners; the through rail with its wedges; a cane below, tied
        t.log('Hewn', A - d * E0 + Vector((0, 0.985, 0)), B + d * E1 + Vector((0, 0.985, 0)), 0.05, 0.043, seg=10, n=max(3, int(L)), wob=0.1, bend=0.008)
        t.plank('Cedar', A - d * E0 * 0.8 + Vector((0, 0.6, 0)), B + d * E1 * 0.8 + Vector((0, 0.6, 0)), 0.034, 0.1, n=max(2, int(L)), bow=0.005, wane=0.05)
        t.bamboo('Bamboo', A - d * E0 * 0.5 + side * 0.066 + Vector((0, 0.27, 0)), B + d * E1 * 0.5 + side * 0.066 + Vector((0, 0.275, 0)), 0.024)
        for i in range(n + 1):
            p = A + d * L * i / n
            for s in (-1, 1):
                if 0 < i < n or (i == 0 and s > 0) or (i == n and s < 0): t.plank('PaleWood', p + d * s * 0.068 + Vector((0, 0.66, 0)) - side * 0.03, p + d * s * 0.068 + Vector((0, 0.66, 0)) + side * 0.03, 0.022, 0.03)
            t.lash(p + side * 0.034 + Vector((0, 0.27, 0)), (0, 1, 0) if i % 2 else d, 0.066, 3, 0.0055)
    run((-DX, DZ1), (DX, DZ1)); run((-DX, DZ0), (DX, DZ0))
    run((-DX, DZ0), (-DX, 4.2), (0, 0)); run((DX, DZ0), (DX, 4.2), (0, 0)); run((-DX, 5.8), (-DX, DZ1), (0, 0)); run((DX, 5.8), (DX, DZ1), (0, 0))
    t.build(bevel=0.005)


def stairs():
    t = Part('TH_Stairs', 17)
    for side in (-1, 1):
        yb = STAIR[side]; rise = -yb; n = max(6, round(rise / 0.23)); tx, bx = side * DX, side * (DX + SL); go = SL / n; at = lambda f, dy=0.0, dz=0.0: Vector((bx + (tx - bx) * f, yb + rise * f + dy, SZ + dz))
        for i in range(n):      # treads let into the strings, a little hollowed by feet
            f = (i + 0.5) / n; y = yb + rise * (i + 1) / n; x = bx + (tx - bx) * f
            rings = []
            for k in range(7):
                q = k / 6; z = SZ + (q - 0.5) * (SW + 0.02); dip = 0.007 * math.exp(-((q - 0.5) / 0.2) ** 2); w = go / 2 + 0.028
                rings.append([(x + side * w, y - dip * 1.6, z), (x - side * w, y - dip * 0.4, z), (x - side * w, y - 0.05, z), (x + side * w, y - 0.05, z)])
            t.loft('Deck', rings)
            if i % 4 == 1:      # through tenons, wedged
                for dz in (-1, 1): t.plank('Deck', (x, y - 0.026, SZ + dz * (SW / 2)), (x, y - 0.026, SZ + dz * (SW / 2 + 0.085)), 0.12, 0.045, up=(0, 1, 0)); t.plank('PaleWood', (x - 0.02, y - 0.075, SZ + dz * (SW / 2 + 0.062)), (x - 0.02, y + 0.03, SZ + dz * (SW / 2 + 0.062)), 0.03, 0.016, up=(0, 0, 1))
        for dz in (-SW / 2 - 0.005, SW / 2 + 0.005):
            t.plank('Hewn', at(-0.02, -0.02, dz), at(1.0, -0.02, dz), 0.055, 0.34, up=Vector((0, 1, 0)), n=6, bow=0.006, wane=0.03)
            m = 5
            for k in range(m + 1):
                f = 0.015 + 0.955 * k / m; p = at(f, 0, dz + (0.035 if dz > 0 else -0.035)); t.plank('Hewn', p + Vector((0, -0.22, 0)), p + Vector((0, 0.95, 0)), 0.085, 0.085, up=(1, 0, 0), n=2, bow=0.004, wane=0.05)
            o = 0.035 if dz > 0 else -0.035
            t.log('Hewn', at(-0.02, 0.965, dz + o), at(0.985, 0.965, dz + o), 0.044, 0.04, seg=10, n=9, wob=0.1, bend=0.01)
            t.bamboo('Bamboo', at(0.0, 0.5, dz + o * 2.6), at(0.975, 0.5, dz + o * 2.6), 0.023)
            for k in range(m + 1): t.lash(at(0.015 + 0.955 * k / m, 0.5, dz + o * 1.5), (0, 1, 0), 0.062, 3, 0.0055)
        # the stone one steps up from
        t.stone('RiverStone', (bx + side * 0.36, yb - 0.02, SZ), (0.42, 0.13, 0.72), sub=3, rough=0.1); t.stone('RiverStone', (bx + side * 0.95, yb - 0.07, SZ + 0.3), (0.3, 0.1, 0.34), sub=3, rough=0.12); t.stone('RiverStone', (bx + side * 1.32, yb - 0.08, SZ - 0.32), (0.27, 0.1, 0.3), sub=3, rough=0.12)
    t.build(bevel=0.005)


def house():
    t = Part('TH_House', 23); r = t.r; HS = HH + RH * (1 - HX / RW) - 0.09; ring = [(WIN[0] + math.cos(a) * (WIN[2] + 0.012), WIN[1] + math.sin(a) * (WIN[2] + 0.012)) for a in (TAU * k / 40 for k in range(40))]
    # the earth walls
    front = [(-HX, 0), (DOOR[0], 0), (DOOR[0], DOOR[2]), (DOOR[1], DOOR[2]), (DOOR[1], 0), (HX, 0), (HX, HS), (0, HH + RH - 0.06), (-HX, HS)]
    t.slab('Earth', front, [ring], HZ1 - 0.09, HZ1 + 0.075); t.slab('Earth', [(-HX, 0), (HX, 0), (HX, HS), (0, HH + RH - 0.06), (-HX, HS)], [], HZ0 - 0.075, HZ0 + 0.09)
    for s in (-1, 1): t.slab('Earth', [(HZ0, 0), (HZ1, 0), (HZ1, HS), (HZ0, HS)], [], s * HX - 0.09, s * HX + 0.09 if s < 0 else s * HX + 0.075, place=lambda a, y, z: (z, y, a))
    # the frame stands a little proud of them
    F, B = HZ1 + 0.09, HZ0 - 0.09
    def post(x, z, y0, y1, w=0.15, d=0.06): t.plank('Hewn', (x, y0, z), (x + t.u(0.004), y1, z), w, d, up=(0, 0, 1), n=3, bow=0.004, wane=0.03)
    def beam(a, b, h=0.13, d=0.07, up=(0, 1, 0)): t.plank('Hewn', a, b, d, h, up=up, n=4, bow=0.005, wane=0.03)
    for x in (-HX, HX):
        for z in (HZ0, HZ1): t.plank('Hewn', (x, 0, z), (x, HS + 0.12, z), 0.27, 0.27, up=(0, 0, 1), n=5, bow=0.004, wane=0.025)
    for z, s in ((F, 1), (B, -1)):
        zz = z + s * 0.012
        if s > 0: beam((-HX, 0.075, zz), (DOOR[0] - 0.1, 0.075, zz), 0.15, 0.08); beam((DOOR[1] + 0.1, 0.075, zz), (HX, 0.075, zz), 0.15, 0.08)
        else: beam((-HX, 0.075, zz), (HX, 0.075, zz), 0.15, 0.08)
        beam((-HX - 0.24, 2.3, zz), (HX + 0.24, 2.3, zz), 0.17, 0.1)                 # the tie beam, its ends out in the weather
        beam((-1.42, 3.1, zz), (1.42, 3.1, zz), 0.13, 0.08); post(0, zz, 2.38, HH + RH - 0.12, 0.16, 0.07)
        for sx in (-1, 1): post(sx * 1.05, zz, 2.38, 3.05, 0.11, 0.06); t.plank('Hewn', (sx * 0.02, HH + RH - 0.13, zz), (sx * (HX + 0.1), HS - 0.02, zz), 0.07, 0.13, n=4, bow=0.004)
    # door frame: two stout posts and a lintel that oversails them, pegged
    for x in (DOOR[0] - 0.055, DOOR[1] + 0.055): t.plank('Hewn', (x, 0, F + 0.015), (x, DOOR[2] + 0.03, F + 0.015), 0.11, 0.1, up=(0, 0, 1), n=3, bow=0.003, wane=0.02)
    beam((DOOR[0] - 0.24, DOOR[2] + 0.08, F + 0.02), (DOOR[1] + 0.24, DOOR[2] + 0.08, F + 0.02), 0.11, 0.12); t.plank('Deck', (DOOR[0], 0.012, HZ1 + 0.01), (DOOR[1], 0.012, HZ1 + 0.01), 0.2, 0.035)
    for x in (DOOR[0] - 0.055, DOOR[1] + 0.055): t.log('PaleWood', (x, DOOR[2] + 0.08, F + 0.06), (x, DOOR[2] + 0.08, F + 0.1), 0.014, seg=8, n=1)
    # charred boards below, battens over their joints, a drip rail along the top
    def boards(a, b, z, s, y0=0.15, y1=0.84, axis='x', skip=()):
        L = b - a; n = max(2, round(L / 0.19)); w = L / n; at = (lambda u, o: (u, 0, z + s * o)) if axis == 'x' else (lambda u, o: (z + s * o, 0, u)); up = (0, 0, s) if axis == 'x' else (s, 0, 0)
        for i in range(n): u = a + (i + 0.5) * w; p = Vector(at(u, 0.012)); t.plank('Charred', p + Vector((0, y0, 0)), p + Vector((0, y1 + t.u(0.004), 0)), w - 0.004, 0.02, up=up, n=2, bow=0.003, roll=t.u(0.02))
        for i in range(1, n): p = Vector(at(a + i * w, 0.03)); t.plank('Charred', p + Vector((0, y0, 0)), p + Vector((0, y1, 0)), 0.034, 0.022, up=up, n=2, bow=0.002)
        p, q = Vector(at(a, 0.035)), Vector(at(b, 0.035)); t.plank('Hewn', p + Vector((0, y1 + 0.03, 0)), q + Vector((0, y1 + 0.03, 0)), 0.1, 0.05, n=3, roll=0.0, wane=0.03)
    boards(-HX + 0.13, DOOR[0] - 0.11, HZ1 + 0.075, 1); boards(DOOR[1] + 0.11, HX - 0.13, HZ1 + 0.075, 1); boards(-HX + 0.13, HX - 0.13, HZ0 - 0.075, -1)
    for s in (-1, 1):
        boards(HZ0 + 0.13, HZ1 - 0.13, s * HX + s * 0.075, s, axis='z'); X = s * (HX + 0.09)
        beam((X, 0.075, HZ0), (X, 0.075, HZ1), 0.15, 0.08); [beam((X, 2.3, p), (X, 2.3, q), 0.17, 0.1) for p, q in ([(HZ0 - 0.2, HZ1 + 0.2)] if s < 0 else [(HZ0 - 0.2, 0.56), (1.84, HZ1 + 0.2)])]; t.plank('Hewn', (X, 0.86, 2.15), (X, 2.24, 2.15), 0.14, 0.06, up=(s, 0, 0), n=3, bow=0.003)
        # a barred slit high in the wall, shuttered behind
        zc = 1.28 if s < 0 else 3.02; t.box('Charred', (X - s * 0.01, 1.72, zc), (0.03, 0.46, 0.92))
        for y in (1.47, 1.97): beam((X + s * 0.012, y, zc - 0.55), (X + s * 0.012, y, zc + 0.55), 0.06, 0.07)
        for z in (zc - 0.5, zc + 0.5): t.plank('Hewn', (X + s * 0.012, 1.47, z), (X + s * 0.012, 1.97, z), 0.055, 0.06, up=(s, 0, 0))
        for k in range(8): z = zc - 0.41 + k * 0.117; t.bamboo('BambooOld', (X + s * 0.022, 1.48, z), (X + s * 0.022, 1.96, z), 0.011, 6)
    # the great limb goes out through the wall: a hewn frame, clay packed round the bark, and a rope collar over the joint
    ly, lz, X = 2.25, 1.2, HX + 0.09; ax = Vector((2, 0.2, 0.2)).normalized(); e1 = ax.cross(Vector((0, 1, 0))).normalized(); e2 = ax.cross(e1)
    for z in (lz - 0.64, lz + 0.64): t.plank('Hewn', (X, 1.58, z), (X, HS - 0.02, z), 0.12, 0.09, up=(1, 0, 0), n=4, bow=0.003, wane=0.03)
    for y in (1.62, 2.89): beam((X + 0.012, y, lz - 0.82), (X + 0.012, y, lz + 0.82), 0.12, 0.1)
    for sz in (-1, 1): t.plank('Hewn', (X, 1.68, lz + sz * 0.34), (X, 1.92, lz + sz * 0.585), 0.09, 0.07, up=(1, 0, 0)); t.plank('Hewn', (X, 2.83, lz + sz * 0.34), (X, 2.58, lz + sz * 0.585), 0.09, 0.07, up=(1, 0, 0))
    def round_limb(x, r): c = Vector((x, ly + (x - 2.6) * 0.1, lz + (x - 2.6) * 0.1)); return [c + (e1 * math.cos(a) + e2 * math.sin(a)) * r * (1 + 0.02 * math.sin(a * 3 + x * 20)) for a in (TAU * k / 32 for k in range(32))]
    t.loft('Earth', [round_limb(x, q) for x, q in ((2.52, 0.62), (2.6, 0.6), (2.655, 0.55), (2.69, 0.5), (2.71, 0.4))], cap=False)
    n = 34 * 4; t.tube('Rope', [Vector((2.7 + 0.034 * 4 * i / n, ly + 0.012, lz + 0.012)) + (e1 * math.cos(TAU * 4 * i / n) + e2 * math.sin(TAU * 4 * i / n)) * (0.505 + 0.006 * math.sin(i * 0.31)) for i in range(n + 1)], 0.019, 6)
    # the round window: a bent ring in four lengths, scarfed and pinned, with a light lattice
    c = (WIN[0], WIN[1], F); R = WIN[2]; t.lathe('Hewn', [(R - 0.005, -0.2), (R - 0.005, 0.045), (R + 0.012, 0.062), (R + 0.082, 0.062), (R + 0.1, 0.045), (R + 0.1, -0.02)], c, 56, axis=(0, 0, 1))
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        for da in (-0.1, 0.1): x, y = WIN[0] + math.cos(a + da) * (R + 0.048), WIN[1] + math.sin(a + da) * (R + 0.048); t.log('PaleWood', (x, y, F + 0.055), (x, y, F + 0.072), 0.011, seg=8, n=1)
    for x in (-0.33, -0.11, 0.11, 0.33): h = math.sqrt(R * R - x * x); t.box('Hewn', (WIN[0] + x, WIN[1], F - 0.03), (0.016, 2 * h, 0.024))
    for y in (-0.2, 0.2): h = math.sqrt(R * R - y * y); t.box('Hewn', (WIN[0], WIN[1] + y, F - 0.018), (2 * h, 0.016, 0.02))
    t.build(bevel=0.005)


def door():
    # hung on the left post; its own origin is the hinge line at the threshold
    t = Part('TH_Door', 31); W, H = DOOR[1] - DOOR[0] - 0.05, DOOR[2] - 0.03; n = 5; w = W / n
    for i in range(n): x = (i + 0.5) * w; t.plank('Cedar', (x, 0.012, 0), (x, H + t.u(0.002), 0), w - 0.005, 0.034, up=(0, 0, 1), n=4, bow=0.002, roll=t.u(0.012))
    for y in (0.24, 1.0, 1.72): t.plank('Hewn', (0.03, y, -0.03), (W - 0.03, y, -0.03), 0.034, 0.1, n=2, wane=0.03)
    t.plank('Hewn', (0.07, 0.3, -0.03), (W - 0.09, 0.94, -0.03), 0.03, 0.085, up=(0, 1, 0), n=2)
    for y in (0.24, 1.72):      # long strap hinges, beaten flat, leaf-ended
        P = [(-0.01, 0.026), (0.1, 0.024), (0.34, 0.02), (0.5, 0.016), (0.55, 0.03), (0.6, 0.022), (0.66, 0.003)]; t.loft('Iron', [[(x, y + h, 0.0175), (x, y - h, 0.0175), (x, y - h, 0.023), (x, y + h, 0.023)] for x, h in P]); t.log('Iron', (-0.012, y - 0.05, 0.02), (-0.012, y + 0.05, 0.02), 0.013, seg=10, n=1)
        for x in (0.06, 0.2, 0.36, 0.555): t.lathe('Iron', [(0.0, 0.0085), (0.006, 0.0065), (0.009, 0)], (x, y, 0.0225), 8, axis=(0, 0, 1))
    # a ring to pull it by, on a hammered rose; a wooden latch inside
    x = W - 0.12; t.lathe('Iron', [(0.0, 0.012), (0.012, 0.011), (0.034, 0.005), (0.038, 0)], (x, 1.0, 0.017), 16, axis=(0, 0, 1), wob=0.06); t.tube('Iron', [(x + math.sin(a) * 0.043, 0.965 - math.cos(a) * 0.045 + 0.0, 0.034 - 0.004 * math.cos(a)) for a in (TAU * k / 18 for k in range(18))], 0.0055, 7, closed=True); t.lathe('Iron', [(0.0, 0.03), (0.009, 0.024), (0.009, 0.0)], (x, 1.008, 0.017), 10, axis=(0, 0, 1))
    t.plank('PaleWood', (W - 0.3, 1.08, -0.045), (W + 0.02, 1.08, -0.045), 0.03, 0.045, up=(0, 1, 0)); t.box('Hewn', (W - 0.2, 1.08, -0.045), (0.035, 0.1, 0.05)); t.tube('Leather', [(W - 0.13, 1.06, -0.06), (W - 0.12, 0.98, -0.065), (W - 0.125, 0.9, -0.062)], 0.004, 5)
    t.build(bevel=0.003)


def roof():
    t = Part('TH_Roof', 41); r = t.r
    # sheathing, rafters and the round purlins that carry them out over the gables
    for s in (-1, 1):
        k = 0.0
        while k < SLOPE: w = min(0.24, SLOPE - k); t.plank('Cedar', on_roof(s, k + w / 2, -0.055, ZR0), on_roof(s, k + w / 2, -0.055, ZR1), w - 0.004, 0.03, up=(s * math.sin(PITCH), math.cos(PITCH), 0), n=2); k += w
        z = ZR0 + 0.18
        while z < ZR1:
            inner = z > HZ0 - 0.05 and z < HZ1 + 0.05; a = 2.72 if inner else 0.02; t.plank('Hewn', on_roof(s, a, -0.115, z), on_roof(s, SLOPE - 0.03, -0.115, z), 0.062, 0.085, up=(s * math.sin(PITCH), math.cos(PITCH), 0), n=3, bow=0.004, cut1=0.25); z += 0.43
        for q, rr in ((1.72, 0.075), (2.72, 0.085)):
            for a, b in ((HZ1 + 0.05, ZR1 + 0.05), (ZR0 - 0.05, HZ0 - 0.05)): p = on_roof(s, q, -0.16 - rr, 0); t.log('Hewn', (p.x, p.y, a), (p.x, p.y, b), rr, seg=10, n=2, wob=0.08)
    for a, b in ((HZ1 + 0.05, ZR1 + 0.08), (ZR0 - 0.08, HZ0 - 0.05)): t.log('Hewn', (0, HH + RH - 0.27, a), (0, HH + RH - 0.27, b), 0.1, seg=12, n=2, wob=0.08)
    # split boards, course over course from the eave up, each lifting where it has dried
    rows = 9; exp = (SLOPE + 0.06) / rows; tilt = 0.045
    for s in (-1, 1):
        for j in range(rows):
            low = SLOPE + 0.09 - j * exp; z = ZR0 - 0.06 - r.uniform(0, 0.1)
            while z < ZR1 + 0.05:
                w = r.uniform(0.12, 0.25); a, b = max(z, ZR0 - 0.07), min(z + w, ZR1 + 0.07); z += w
                if b - a < 0.05: continue
                top = max(0.02, low - exp - 0.2); lift = r.uniform(0, 0.012) + (0.022 if r.random() < 0.07 else 0); slip = r.uniform(-0.018, 0.018) + (0.05 if r.random() < 0.04 else 0); zc = (a + b) / 2; y = -0.03 + 0.012
                n = 1; t.plank('Shake', on_roof(s, top, y, zc), on_roof(s, low + slip, y + tilt * (low - top) + lift, zc + t.u(0.004)), b - a - 0.007, r.uniform(0.012, 0.019), up=(s * math.sin(PITCH), math.cos(PITCH), 0), n=n, roll=t.u(0.02), cut1=t.u(0.4))
    o = t.build(bevel=0.0)
    t = Part('TH_RoofTop', 43); r = t.r
    # poles across the boards, stones along the poles
    for s in (-1, 1):
        for q in (0.62, 1.4, 2.18, 2.96, SLOPE - 0.06):
            t.log('Hewn', on_roof(s, q, 0.085, ZR0 - 0.03), on_roof(s, q + t.u(0.02), 0.085, ZR1 + 0.03), 0.04, 0.034, seg=8, n=6, wob=0.14, bend=0.012, up=(0, 1, 0)); z = ZR0 + r.uniform(0.15, 0.4)
            while z < ZR1 - 0.1:
                a = r.uniform(0.085, 0.14); h = a * r.uniform(0.62, 0.8)
                if not (s > 0 and q < 0.7 and 0.35 < z < 1.05): t.stone('RiverStone', on_roof(s, q - 0.045 - a * 0.72, 0.055 + h * 0.8, z), (a * r.uniform(0.85, 1.1), h, a * r.uniform(0.85, 1.45)), rough=r.uniform(0.28, 0.42))
                z += r.uniform(0.42, 0.72)
    # ridge: two boards, a cane along the top, crossed pieces tied over it
    for s in (-1, 1): t.plank('Shake', on_roof(s, 0.17, 0.082, ZR0 - 0.1), on_roof(s, 0.17, 0.082, ZR1 + 0.1), 0.36, 0.026, up=(s * math.sin(PITCH), math.cos(PITCH), 0), n=5, bow=0.004, wane=0.03)
    y = HH + RH + 0.135; t.log('Hewn', (0, y, ZR0 - 0.16), (0, y, ZR1 + 0.16), 0.055, 0.05, seg=10, n=7, wob=0.1, bend=0.02)
    for z in (0.12, 1.45, 2.45, 3.5, 4.78):
        for s in (-1, 1): t.plank('Hewn', (s * 0.34, y - 0.24, z + s * 0.035), (-s * 0.21, y + 0.24, z + s * 0.035), 0.07, 0.055, up=(0, 0, 1), n=1, cut1=0.4)
        t.lash((0, y, z - 0.075), (0, 0, 1), 0.056, 3, 0.008); t.lash((0, y, z + 0.075), (0, 0, 1), 0.056, 3, 0.008)
    # bargeboards, thick and faintly bowed, a pendant where they meet; eave boards
    for z, f in ((ZR1 + 0.045, 1), (ZR0 - 0.045, -1)):
        for s in (-1, 1):
            rings = []
            for i in range(9):
                q = i / 8; d = q * (SLOPE + 0.14); sag = -0.035 * math.sin(math.pi * q) + 0.045 * q ** 3; w = 0.125 + 0.03 * q ** 2; a, b = on_roof(s, d, 0.03 + sag + 0.03, 0), on_roof(s, d, 0.03 + sag - w * 1.55, 0)
                if i == 8: b = on_roof(s, d - 0.05, 0.03 + sag - w * 1.55, 0)
                if i == 0: a.x = b.x = 0
                rings.append([(a.x, a.y, z - 0.026), (b.x, b.y, z - 0.026), (b.x, b.y, z + 0.026), (a.x, a.y, z + 0.026)])
            t.loft('Hewn', rings)
        P = [(0, 0.05), (0.075, 0.03), (0.1, -0.04), (0.082, -0.1), (0.125, -0.13), (0.12, -0.18), (0.07, -0.185), (0.045, -0.235), (0, -0.3)]; out = P + [(-x, y) for x, y in P[-2:0:-1]]; t.slab('Hewn', [(x, HH + RH - 0.12 + yy) for x, yy in out], [], z + f * 0.022, z + f * 0.052); t.lathe('Iron', [(0, 0.012), (0.014, 0.008), (0.02, 0)], (0, HH + RH - 0.15, z + f * 0.05), 6, axis=(0, 0, f))
    for s in (-1, 1): p = on_roof(s, SLOPE + 0.0, -0.1, 0); t.plank('Hewn', (p.x, p.y, ZR0), (p.x, p.y, ZR1), 0.028, 0.11, n=4, bow=0.004)
    # split-cane gutters in hooks of bent iron; the left one lets go of its water down a rope into the barrel
    for s in (-1, 1):
        p = on_roof(s, SLOPE + 0.12, -0.12, 0); t.split_bamboo('BambooOld', (p.x, p.y - 0.03, ZR0 - 0.24), (p.x, p.y + 0.02, ZR1 + 0.08), 0.055)
        for z in (0.3, 1.7, 3.1, 4.6): yy = p.y - 0.03 + 0.05 * (z - ZR0) / (ZR1 - ZR0); t.tube('Iron', [(p.x - s * 0.12, yy + 0.05, z)] + [(p.x + math.cos(a) * 0.061 * -s, yy - math.sin(a) * 0.061, z) for a in (math.pi * k / 7 for k in range(8))], 0.005, 5)
    # stovepipe: riveted sheet iron in two lengths, a collar on the boards, a hat on three legs
    c = (0.15, 0, 0.7); py = lambda y: (c[0], y, c[2]); t.lathe('Iron', [(0.075, 0), (0.075, 0.5), (0.081, 0.5), (0.081, 0.56), (0.075, 0.56), (0.074, 0.94), (0.068, 0.94), (0.067, 0.6)], py(3.98), 18); t.lathe('Iron', [(0.2, 0), (0.17, 0.03), (0.085, 0.09), (0.078, 0.16)], py(4.13), 18); t.lathe('Iron', [(0.165, 0.0), (0.16, 0.012), (0.09, 0.075), (0.0, 0.11), (0.0, 0.1), (0.155, 0.0)], py(4.99), 18)
    for k in range(3): a = TAU * k / 3; t.tube('Iron', [(c[0] + math.cos(a) * 0.078, 4.8, c[2] + math.sin(a) * 0.078), (c[0] + math.cos(a) * 0.1, 4.93, c[2] + math.sin(a) * 0.1), (c[0] + math.cos(a) * 0.115, 5.02, c[2] + math.sin(a) * 0.115)], 0.006, 5)
    t.build(bevel=0.004)


EXT = ['TH_Deck', 'TH_Frame', 'TH_Rails', 'TH_Stairs', 'TH_House', 'TH_Door', 'TH_Roof', 'TH_RoofTop']
def run():
    with using():
        deck(); rails(); stairs(); house(); door(); roof()
        out = {n: tris(scene().objects[n]) for n in EXT}
    return out, sum(out.values())
