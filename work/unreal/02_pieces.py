# Furniture for the treehouse room, built with Geometry Script. Piece frame: X = width, Y = depth with the
# front at +Y, Z up, cm, floor at Z=0. Placed by 03_place.py; exported to glTF for the game.
import random

def part(fn, bev=None, sub=1, nz=None, seed=1, freq=0.05):
    t = unreal.DynamicMesh(); fn(t)
    if bev: bevel(t, bev, sub)
    if nz: noise(t, nz, freq, seed)
    if bev or nz: normals(t, 70.0 if nz else 50.0)
    return t

def add(m, t, xf=None): m.append_mesh(t, xf or T())

def panel_xz(m, mat, pts, y_front, t):   # flat panel drawn in X (width) / Z (height), thickness t back from y_front
    extrude(m, mat, pts, t, T(0, y_front, 0, roll=-90))

def arch(x0, x1, z, rise, n=12):
    return [(x0 + (x1 - x0) * i / n, z + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]

def sweep_y(m, mat, prof_xz, y0, y1, n=24):
    path = [unreal.Vector(0, y0 + (y1 - y0) * i / n, 0) for i in range(n + 1)]
    m.append_simple_swept_polygon(O(mat), T(), V2([(x, -z) for x, z in reversed(prof_xz)]), path, False, True, 1, 1, 0, 1)

def densify(pts, step):
    out = []
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / step))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    return out

# ------------------------------------------------------------------ bed (head at Y=0, foot at +Y)
def p_bed():
    DW, W, LN, Q, QB, WO = range(6)
    m = unreal.DynamicMesh()
    for x in (-45.5, 45.5):
        for y, h in ((4.5, 100), (201.5, 66)):
            box(m, DW, x, y, 0, 9, 9, h); ball(m, DW, x, y, h + 3.5, 6)
    for x in (-46, 46): box(m, W, x, 103, 20, 5, 192, 16)
    for y in (4.5, 201.5): box(m, W, 0, y, 22, 82, 4, 7)
    panel_xz(m, W, [(-41, 30), (41, 30)] + arch(41, -41, 82, 12), 6.25, 3.5)
    panel_xz(m, W, [(-41, 30), (41, 30)] + arch(41, -41, 54, 6), 203.25, 3.5)
    add(m, part(lambda t: box(t, LN, 0, 103, 34, 86, 190, 17, steps=(4, 12, 1)), bev=3.5, sub=2))
    shoulder = [(-46.5, 25), (-44, 25), (-44, 49), (-40, 51)] + [(x, 51) for x in range(-35, 40, 7)] + [(40, 51), (44, 49), (44, 25), (46.5, 25), (46.5, 50), (45.5, 53.5), (42, 55)] + [(x, 55) for x in range(35, -40, -7)] + [(-42, 55), (-45.5, 53.5), (-46.5, 50)]
    add(m, part(lambda t: sweep_y(t, Q, shoulder, 62, 198, 28), nz=1.1, freq=0.045, seed=3))
    band = [(x * 1.012, (z - 40) * 1.04 + 40) for x, z in shoulder]
    add(m, part(lambda t: sweep_y(t, LN, band, 50, 63, 4), nz=0.5, freq=0.08, seed=5))
    add(m, part(lambda t: ball(t, LN, 0, 27, 59.5, 50, s=(0.37, 0.19, 0.085), roll=-10, steps=6)))
    add(m, part(lambda t: ball(t, QB, -17, 15, 69, 50, s=(0.21, 0.075, 0.19), roll=-16, yaw=8, steps=5)))
    add(m, part(lambda t: ball(t, WO, 19, 17, 66, 50, s=(0.17, 0.07, 0.15), roll=-14, yaw=-10, steps=5)))
    add(m, part(lambda t: box(t, WO, 1, 178, 54.5, 88, 30, 6, yaw=2, steps=(4, 2, 1)), bev=2.2, sub=2, nz=0.6, seed=7))
    return save_mesh('SM_YG_Bed', m, ['DarkWood', 'Wood', 'Linen', 'Quilt', 'QuiltB', 'Wool'])

def p_nightstand():
    W, PW, BR, WX, GL, B2 = range(6)
    m = unreal.DynamicMesh()
    box(m, W, 0, 0, 3, 38, 34, 50)
    add(m, part(lambda t: box(t, PW, 0, 0, 53, 42, 38, 3), bev=0.8))
    box(m, PW, 0, 17.6, 36, 32, 1.5, 13); ball(m, BR, 0, 19.2, 42.5, 1.4)
    for x in (-16, 16):
        for y in (-14, 14): box(m, W, x, y, 0, 4, 4, 3)
    cyl(m, BR, -9, -5, 56, 6, 1.2, 16); cyl(m, WX, -9, -5, 57.2, 2.2, 11, 12); ball(m, GL, -9, -5, 69.8, 1.0, s=(1, 1, 2.2))
    box(m, B2, 8, 4, 56, 15, 21, 3, yaw=14)
    return save_mesh('SM_YG_Nightstand', m, ['Wood', 'PaleWood', 'Brass', 'Wax', 'Glow', 'Book2'])

# ------------------------------------------------------------------ table + what's on it
def p_table():
    PW, W = range(2)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: cyl(t, PW, 0, 0, 70, 40, 4, 40), bev=1.2))
    cyl(m, W, 0, 0, 63, 31, 7, 32)
    revolve(m, W, 0, 0, 0, [(0.5, 8), (9, 8), (9, 11), (6.5, 15), (5, 22), (6.8, 28), (5, 33), (4.2, 46), (5.5, 55), (6.5, 60), (7, 63), (0.5, 63)], 20)
    for k in range(3):
        a = math.radians(k * 120); sa, ca = math.sin(a), math.cos(a)
        box(m, W, -15 * sa, 15 * ca, 0, 7, 32, 8, yaw=k * 120); ball(m, W, -31 * sa, 31 * ca, 3.5, 4.2, s=(1, 1, 0.85))
    return save_mesh('SM_YG_Table', m, ['PaleWood', 'Wood'])

def p_tableset():   # on the table top (Z 74); table centre is the piece origin
    BR, GLS, WX, GL, CE, PA, B1, BL, LF, W = range(10)
    m = unreal.DynamicMesh(); Z = 74
    lx, ly = -12, 9
    revolve(m, BR, lx, ly, Z, [(0.5, 0), (7, 0), (7, 1.2), (5.5, 2.5), (6, 5), (4, 8), (2.2, 9), (2.2, 10.5), (0.5, 10.5)], 18)
    revolve(m, GLS, lx, ly, Z + 10.5, [(2.8, 0), (3.4, 0), (4.6, 4), (4.4, 9), (2.4, 14), (2.4, 17), (1.8, 17), (1.8, 14), (3.8, 9), (4.0, 4), (2.8, 0.4)], 18)
    ball(m, GL, lx, ly, Z + 15.5, 1.1, s=(1, 1, 2.3))
    revolve(m, CE, 15, -9, Z, [(0.5, 0), (4.2, 0), (4.4, 9), (3.8, 9), (3.6, 1.2), (0.5, 1.2)], 16)
    torus(m, CE, T(19.6, -9, Z + 4.6, roll=90), 2.6, 0.65, 12, 6)
    box(m, B1, 6, 15, Z, 24, 17, 0.5, yaw=-8)
    box(m, PA, 6 - 5.8 * math.cos(math.radians(8)), 15 - 5.8 * math.sin(math.radians(8)), Z + 0.5, 11, 16, 1.4, pitch=4, yaw=-8)
    box(m, PA, 6 + 5.8 * math.cos(math.radians(8)), 15 + 5.8 * math.sin(math.radians(8)), Z + 0.5, 11, 16, 1.4, pitch=-4, yaw=-8)
    revolve(m, CE, -22, -12, Z, [(0.5, 0), (3.6, 0), (4.6, 4), (3.2, 9), (1.8, 12), (2.4, 13.5), (0.5, 13.5)], 14)
    rnd = random.Random(4)
    for k, (dx, dy, h) in enumerate(((-3, 1, 17), (3, -2, 14), (0, 3, 20))):
        roll, yaw = dx * 3.5, dy * 9
        cyl(m, W, -22, -12, Z + 12, 0.35, h, 5, roll=roll, pitch=-dx * 3, yaw=yaw)
        tip = (-22 + dx * 2.2, -12 + dy * 1.4, Z + 12 + h)
        for j in range(5):
            ball(m, BL, tip[0] + rnd.uniform(-2.2, 2.2), tip[1] + rnd.uniform(-2.2, 2.2), tip[2] - rnd.uniform(0, 5), rnd.uniform(1.2, 1.8), steps=2)
        ball(m, LF, tip[0] + 1.5, tip[1], tip[2] - 7, 1.6, s=(1.6, 0.5, 0.25), steps=2)
    return save_mesh('SM_YG_TableSet', m, ['Brass', 'Glass', 'Wax', 'Glow', 'Ceramic', 'Paper', 'Book1', 'Blossom', 'Leaf', 'DarkWood'])

def p_chair():
    W, PW, Q = range(3)
    m = unreal.DynamicMesh(); rake = math.tan(math.radians(5))
    for x in (-19, 19):
        box(m, W, x, 16, 0, 4, 4, 44)
        box(m, W, x, -17, 0, 4, 4, 92, roll=-5)
        box(m, W, x, 0, 14, 2.5, 33, 3)
    box(m, W, 0, 16, 14, 34, 2.5, 3)
    add(m, part(lambda t: box(t, PW, 0, 0, 42, 44, 40, 4), bev=0.8))
    add(m, part(lambda t: box(t, PW, 0, -17 - 82 * rake, 79, 42, 3.5, 11, roll=-5), bev=0.8))
    for x in (-9, 0, 9): cyl(m, W, x, -17 - 46 * rake, 46, 1.2, 34, 8, roll=-5)
    add(m, part(lambda t: box(t, Q, 0, 1, 46, 40, 37, 5, steps=(3, 3, 1)), bev=2, sub=2, nz=0.4, seed=11))
    return save_mesh('SM_YG_Chair', m, ['Wood', 'PaleWood', 'Quilt'])

# ------------------------------------------------------------------ armchair under the big limb
def p_armchair():
    U, DW, WO, QB = range(4)
    m = unreal.DynamicMesh()
    for x in (-36, 36):
        for y in (-33, 33): cyl(m, DW, x, y, 0, 2.6, 10.5, 10)
    add(m, part(lambda t: box(t, U, 0, 0, 10, 84, 78, 26, steps=(2, 2, 1)), bev=4, sub=2))
    add(m, part(lambda t: box(t, U, 0, 6, 36, 60, 64, 13, steps=(3, 3, 1)), bev=5, sub=3, nz=0.5, seed=2))
    add(m, part(lambda t: box(t, U, 0, -31, 30, 80, 18, 66, roll=-8, steps=(3, 1, 3)), bev=6, sub=3))
    add(m, part(lambda t: box(t, U, 0, -19, 49, 58, 12, 42, roll=-10, steps=(3, 1, 3)), bev=5, sub=3, nz=0.6, seed=4))
    for s in (-1, 1):
        add(m, part(lambda t: box(t, U, s * 36, 2, 30, 12, 76, 28), bev=3, sub=2))
        m.append_capsule(O(U), T(s * 36, -36, 59, roll=-90 if False else 90, s=(1, 1, 1)), 7.2, 57.6, 5, 12, 0, unreal.GeometryScriptPrimitiveOriginMode.BASE)
    add(m, part(lambda t: (box(t, WO, 37, 6, 65.5, 18, 40, 2.4, steps=(2, 3, 1)), box(t, WO, 45.5, 6, 32, 2.4, 40, 34, steps=(1, 3, 3))), bev=0.9, nz=0.7, seed=9))
    add(m, part(lambda t: ball(t, QB, -16, -8, 64, 50, s=(0.2, 0.07, 0.18), roll=-14, yaw=18, steps=5)))
    return save_mesh('SM_YG_Armchair', m, ['Upholstery', 'DarkWood', 'Wool', 'QuiltB'])

def p_chest():
    W, IR, BR, QB, LN, DW = range(6)
    m = unreal.DynamicMesh()
    box(m, W, 0, 0, 5, 84, 44, 34)
    add(m, part(lambda t: box(t, W, 0, 0, 39, 86, 46, 7), bev=1.2))
    for x in (-30, 30): box(m, IR, x, 0, 4.5, 3.2, 46.8, 42.3)
    box(m, BR, 0, 23.4, 32, 7, 1.4, 9)
    for x in (-38, 38):
        for y in (-18, 18): box(m, DW, x, y, 0, 7, 7, 5)
    add(m, part(lambda t: box(t, QB, 0, 0, 46.5, 60, 38, 7, steps=(3, 2, 1)), bev=2.5, sub=2, nz=0.45, seed=6))
    add(m, part(lambda t: box(t, LN, 2, 1, 53.5, 54, 34, 5, yaw=4, steps=(3, 2, 1)), bev=2, sub=2, nz=0.4, seed=8))
    return save_mesh('SM_YG_Chest', m, ['Wood', 'Iron', 'Brass', 'QuiltB', 'Linen', 'DarkWood'])

# ------------------------------------------------------------------ bookshelf (back against the wall at -Y)
def p_bookshelf():
    PW, W, B1, B2, B3, B4, GLS, CL, LF, CE = range(10)
    m = unreal.DynamicMesh(); rnd = random.Random(21)
    for x in (-44, 44): box(m, PW, x, 0, 0, 2.5, 28, 150)
    box(m, W, 0, -13.5, 0, 85.5, 1, 150)
    for z in (0, 48, 98): box(m, PW, 0, 0.5, z, 85.5, 27, 2.5)
    add(m, part(lambda t: box(t, PW, 0, 0, 147.5, 92, 30, 2.5), bev=0.6))
    for shelf, z in enumerate((2.5, 50.5, 100.5)):
        x = -42.5 + rnd.uniform(0, 3)
        jar_at = rnd.uniform(-15, 25) if shelf != 1 else None
        lean_done = False
        while x < 40:
            if jar_at is not None and x > jar_at:
                cyl(m, GLS, x + 6, 2, z, 5.5, 15, 14); cyl(m, CE, x + 6, 2, z + 15, 5.8, 1.6, 14)
                x += 14; jar_at = None; continue
            w, h, d = rnd.uniform(2.6, 5.2), rnd.uniform(20, 33), rnd.uniform(17, 23)
            if x + w > 41.5: break
            mat = rnd.choice((B1, B2, B3, B4))
            if not lean_done and rnd.random() < 0.13 and x > -30:
                box(m, mat, x + 4, 1, z, w, d, h, pitch=14); x += 9; lean_done = True; continue
            box(m, mat, x + w / 2, 1, z, w, d, h); x += w + rnd.uniform(0, 0.5)
        if shelf == 1:
            for k in range(3): box(m, rnd.choice((B1, B2, B3, B4)), 26, 1, z + k * 4.2, 22 - k * 2, 17 + k, 4.2, yaw=rnd.uniform(-8, 8))
    revolve(m, CL, 26, 0, 150, [(0.5, 0), (5, 0), (7, 10), (7.5, 11), (0.5, 11)], 14)
    for k in range(9):
        a = k * 2.3; ox, oz = 26 + 9 * math.cos(a) * (0.5 + k / 12), 160 - k * 4.5
        ball(m, LF, ox + k * 0.9, 12 + (k % 2) * 2, oz, 2.4, s=(1.3, 0.5, 0.9), steps=2)
    return save_mesh('SM_YG_Bookshelf', m, ['PaleWood', 'Wood', 'Book1', 'Book2', 'Book3', 'Book4', 'Glass', 'Clay', 'Leaf', 'Ceramic'])

def p_rug():
    A, B, C = range(3)
    m = unreal.DynamicMesh(); ro = unreal.GeometryScriptRevolveOptions()
    ball(m, B, 0, 0, 1.1, 6, s=(1.42, 1, 0.25))
    for i, mat in enumerate((A, B, C, B, A, B, C, A)):
        torus(m, mat, T(0, 0, 1.15, s=(1.42, 1, 0.3)), 6 + i * 7.4, 3.8, 24 + i * 8, 6)
    return save_mesh('SM_YG_Rug', m, ['RugA', 'RugB', 'RugC'], angle=80)

# ------------------------------------------------------------------ wall pieces (back against the wall at Y=0)
def hat(t, mat_felt, mat_band):
    revolve(t, mat_felt, 0, 0, 0, [(0.5, 1.5), (8.8, 1.5), (9.8, 0), (18, 0.2), (21, 1.4), (22.3, 3.2), (22.6, 3.8), (21.8, 3.9), (20.5, 2.4), (17.5, 1.4), (10.2, 1.2), (9.8, 2.5), (9.4, 10), (8.8, 13), (6, 14), (3.5, 13.2), (0.5, 12.6)], 28, s=(1.12, 1, 1))
    ro = unreal.GeometryScriptRevolveOptions()
    torus(t, mat_band, T(0, 0, 3.4, s=(1.12, 1, 1)), 9.85, 0.9, 24, 6)

def p_pegrail():
    DW, W, FE, IR, Q, RP = range(6)
    m = unreal.DynamicMesh(); ro = unreal.GeometryScriptRevolveOptions()
    add(m, part(lambda t: box(t, DW, 0, 1.25, 158, 80, 2.5, 11), bev=0.5))
    for x in (-27, 0, 27): cyl(m, W, x, 2.5, 163.5, 1.3, 9, 10, roll=75)
    add(m, part(lambda t: hat(t, FE, IR)), T(-27, 5.5, 160, roll=90))
    for k in range(3):
        torus(m, RP, T(0, 6 + k * 1.2, 147 - k * 1.5, roll=90, yaw=k * 4), 13 - k * 0.6, 1.1, 32, 6)
    add(m, part(lambda t: (box(t, Q, 23.5, 5, 114, 7, 1.6, 50, roll=4, steps=(1, 1, 5)), box(t, Q, 30.5, 6, 121, 7, 1.6, 43, roll=-3, steps=(1, 1, 5)), torus(t, Q, T(27, 5, 163, roll=90), 4.6, 1.4, 12, 6)), bev=0.8, nz=0.6, seed=13))
    return save_mesh('SM_YG_PegRail', m, ['DarkWood', 'Wood', 'Felt', 'Iron', 'Wool', 'Rope'])

def p_lantern():
    BR, GLS, WX, GL, IR = range(5)
    m = unreal.DynamicMesh(); ro = unreal.GeometryScriptRevolveOptions()
    box(m, BR, 0, 0, 205, 16, 16, 2)
    for x in (-7, 7):
        for y in (-7, 7): box(m, BR, x, y, 207, 1.2, 1.2, 16)
    box(m, GLS, 0, 0, 207, 13, 13, 16)
    revolve(m, BR, 0, 0, 223, [(0.5, 0), (9.5, 0), (9.5, 1), (4, 6), (1.5, 7.5), (0.5, 7.5)], 4)
    torus(m, BR, T(0, 0, 232.6, roll=90), 2.2, 0.5, 12, 6)
    cyl(m, WX, 0, 0, 207, 2, 7, 10); ball(m, GL, 0, 0, 215.6, 0.9, s=(1, 1, 2.2))
    for k in range(9):
        torus(m, IR, T(0, 0, 236 + k * 2.4, roll=90, yaw=90 * (k % 2)), 1.4, 0.35, 10, 4)
    return save_mesh('SM_YG_HangingLantern', m, ['Brass', 'Glass', 'Wax', 'Glow', 'Iron'])

def p_fairylights():
    IR, BU = range(2)
    m = unreal.DynamicMesh()
    def z_at(x):
        span = 230; u = (x + span) % span / span if x < 0 else x / span
        return 245 - 16 * math.sin(math.pi * u)
    pts = [unreal.Vector(x, 0, z_at(x)) for x in range(-230, 231, 10)]
    m.append_simple_swept_polygon(O(IR), T(), V2([(-0.25, -0.25), (0.25, -0.25), (0.25, 0.25), (-0.25, 0.25)]), pts, False, True, 1, 1, 0, 1)
    for x in range(-224, 225, 14):
        if abs(x) < 4: continue
        ball(m, BU, x, 0, z_at(x) - 2.6, 1.25, s=(1, 1, 1.35), steps=2)
    return save_mesh('SM_YG_FairyLights', m, ['Iron', 'Bulb'], angle=80)

def p_picture():
    DW, CV = range(2)
    m = unreal.DynamicMesh()
    for z in (128, 171): box(m, DW, 0, 1.5, z, 70, 3, 5)
    for x in (-32.5, 32.5): box(m, DW, x, 1.5, 133, 5, 3, 38)
    box(m, CV, 0, 0.8, 133, 60, 1, 38)
    return save_mesh('SM_YG_Picture', m, ['DarkWood', 'Canvas'])

# ------------------------------------------------------------------ odds and ends
def p_plant():
    CL, LF, SO, ST = range(4)
    m = unreal.DynamicMesh(); rnd = random.Random(7)
    revolve(m, CL, 0, 0, 0, [(0.5, 0), (12, 0), (16.5, 27), (18, 28), (18, 31), (16, 31), (15.6, 29), (0.5, 29)], 22)
    cyl(m, SO, 0, 0, 28, 15.6, 1.2, 20)
    for k in range(12):
        a = k * 137.5; r = rnd.uniform(10, 36); L = rnd.uniform(24, 46)
        ra, aa = math.radians(r), math.radians(a)
        cyl(m, ST, 0, 0, 29, 0.8, L, 6, roll=r, yaw=a)
        tip = (-math.sin(aa) * math.sin(ra) * L, math.cos(aa) * math.sin(ra) * L, 29 + math.cos(ra) * L)
        e = max(-10.0, 70 - r - rnd.uniform(25, 45)); ea = math.radians(e)
        d = (-math.sin(aa) * math.cos(ea), math.cos(aa) * math.cos(ea), math.sin(ea))
        ball(m, LF, tip[0] + d[0] * 14, tip[1] + d[1] * 14, tip[2] + d[2] * 14, 50, s=(0.075, 0.165, 0.01), roll=-e, yaw=a, steps=3)
    return save_mesh('SM_YG_Plant', m, ['Clay', 'Leaf', 'Felt', 'Leaf'], angle=60)

def p_guitar():
    BODY, DW, IR, BR = range(4)
    pts = []
    for i in range(64):
        th = 2 * math.pi * i / 64; dx, dz = math.cos(th), math.sin(th); best = 0
        for cz, r in ((20, 19), (46, 14.5)):
            oz = 32 - cz; b = oz * dz; c = oz * oz - r * r; disc = b * b - c
            if disc >= 0: best = max(best, -b + math.sqrt(disc))
        pts.append([dx * best, 32 + dz * best])
    sm = [((pts[i - 1][0] + 2 * pts[i][0] + pts[(i + 1) % 64][0]) / 4, (pts[i - 1][1] + 2 * pts[i][1] + pts[(i + 1) % 64][1]) / 4) for i in range(64)]
    g = unreal.DynamicMesh()
    panel_xz(g, BODY, sm, 4.5, 9)
    cyl(g, IR, 0, 4.4, 41, 4.6, 0.4, 20, roll=90)
    box(g, DW, 0, 4.9, 18, 12, 0.8, 2.6)
    box(g, DW, 0, 1.6, 58, 5, 2.6, 46)
    box(g, DW, 0, 0.6, 103.5, 8, 1.8, 17, roll=-10)
    for k in range(3):
        for s in (-1, 1): ball(g, BR, s * 5, -0.6 - k * 0.5, 107 + k * 4.4, 0.9, steps=2)
    m = unreal.DynamicMesh(); add(m, g, T(roll=-14))
    return save_mesh('SM_YG_Guitar', m, ['PaleWood', 'DarkWood', 'Iron', 'Brass'])

def p_bookstack():
    B1, B2, B3, B4, WX, GL, BR = range(7)
    m = unreal.DynamicMesh(); z = 0
    for k, (mat, w, d, h, yaw) in enumerate(((B2, 24, 30, 5, 3), (B1, 21, 28, 4.2, -7), (B4, 22, 26, 4.6, 11), (B3, 17, 23, 3.4, -4))):
        box(m, mat, 0, 0, z, w, d, h, yaw=yaw); z += h
    cyl(m, BR, -2, 2, z, 5.5, 1.1, 14); cyl(m, WX, -2, 2, z + 1.1, 2.4, 8, 12); ball(m, GL, -2, 2, z + 10.4, 1.0, s=(1, 1, 2.2))
    return save_mesh('SM_YG_BookStack', m, ['Book1', 'Book2', 'Book3', 'Book4', 'Wax', 'Glow', 'Brass'])

ALL = {'bed': p_bed, 'nightstand': p_nightstand, 'table': p_table, 'tableset': p_tableset, 'chair': p_chair, 'armchair': p_armchair,
       'chest': p_chest, 'bookshelf': p_bookshelf, 'rug': p_rug, 'pegrail': p_pegrail, 'lantern': p_lantern, 'fairylights': p_fairylights,
       'picture': p_picture, 'plant': p_plant, 'guitar': p_guitar, 'bookstack': p_bookstack}
