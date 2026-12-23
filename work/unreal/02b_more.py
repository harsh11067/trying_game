# More of the treehouse room, built with Geometry Script (run after lib.py and 02_pieces.py, whose helpers it uses):
# the room's own lining (floorboards, plank walls, ceiling boards, rafters, beams, trim) and more cozy pieces: a wood
# stove with a fire, its hearth, a log basket, curtains, a wall shelf, a sheepskin and drying herbs.
# Shell pieces are in the room frame: X = game lx*100, Y = lz*100 (toward the door wall), Z up from the floor, cm.

# the roof line from the game (treehouse.js): ceiling underside height at x (cm), wall faces, openings
def ceil_z(x): return 258.8 + 145.0 * (1 - abs(x) / 340.0)
XW, Y0, Y1 = 241.0, 49.0, 381.0                       # inner wall faces: sides at ±XW, back at Y0, front at Y1
DOOR = (-137.5, -42.5, 197.0); WIN = (120.0, 155.0, 55.0)
PITCH = math.degrees(math.atan2(145.0, 340.0))

def board(m, mat, cx, cy, z0, w, d, h, along='x', roll=0, pitch=0, yaw=0):
    # one beveled board with its own UVs: the grain (U) runs along the board's length
    t = unreal.DynamicMesh()
    box(t, mat, 0, 0, 0, w, d, h)
    bevel(t, min(0.35, h * 0.2), 1)
    t.set_mesh_u_vs_from_box_projection(0, T(yaw=(90 if along == 'y' else 0), s=(100, 100, 100)), unreal.GeometryScriptMeshSelection(), 2)
    m.append_mesh(t, T(cx, cy, z0, roll, pitch, yaw))

def save_shell(name, m, slots):
    # like save_mesh, but keeps the per-board UV0 (only the AO unwrap is added)
    m.set_num_uv_sets(2)
    m.auto_generate_x_atlas_mesh_u_vs(1, unreal.GeometryScriptXAtlasOptions())
    path = f'{ROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'slots': len(sm.static_materials), 'bounds': bounds(m)}

# ------------------------------------------------------------------ floorboards (along Y, staggered joints)
def s_floor():
    rnd = random.Random(11); m = unreal.DynamicMesh()
    n = 32; bw = (2 * XW) / n
    for i in range(n):
        x = -XW + bw * (i + 0.5); y = Y0 + rnd.uniform(-60, 0)
        while y < Y1:
            L = rnd.uniform(90, 190); ya, yb = max(Y0, y), min(Y1, y + L)
            if yb - ya > 4:
                board(m, rnd.randrange(3), x, (ya + yb) / 2, -1.5, bw - 0.35, yb - ya - 0.35, 2.0 + rnd.uniform(-0.1, 0.1), along='y')
            y += L
    return save_shell('SM_YG_Floor', m, ['Floor1', 'Floor2', 'Floor3'])

# ------------------------------------------------------------------ plank walls (horizontal boards, V-grooves)
def s_walls():
    rnd = random.Random(12); m = unreal.DynamicMesh(); H = 14.5; TH = 1.6
    # side walls, up to the roof line
    for s in (-1, 1):
        z = 0.0
        while z < ceil_z(XW) - 0.5:
            h = min(H, ceil_z(XW) - z)
            board(m, rnd.randrange(3), s * (XW - TH / 2), (Y0 + Y1) / 2, z, TH, Y1 - Y0, h - 0.3, along='y')
            z += H
    # gable walls: rows cut to the slope (a row reaching above the ceiling is hidden behind the ceiling boards)
    def row_half(z0): return min(XW, 340.0 * (1 - (z0 - 258.8) / 145.0)) if z0 > 258.8 else XW
    front = unreal.DynamicMesh()
    for yface, tgt, sgn in ((Y0, m, 1), (Y1, front, -1)):
        z = 0.0
        while z < ceil_z(0) - 0.5:
            hx = row_half(z); h = H
            segs = [(-hx, hx)]
            if tgt is front and z < DOOR[2]: segs = [(-hx, DOOR[0]), (DOOR[1], hx)]
            for xa, xb in segs:
                if xb - xa > 3: board(tgt, rnd.randrange(3), (xa + xb) / 2, yface + sgn * TH / 2, z, xb - xa, TH, h - 0.3)
            z += H
    # the round window through the front lining
    hole = unreal.DynamicMesh(); cyl(hole, 0, WIN[0], Y1 - 15, WIN[1], WIN[2], 30, 40, roll=90)
    front.apply_mesh_boolean(T(), hole, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())
    m.append_mesh(front, T())
    return save_shell('SM_YG_Walls', m, ['Board1', 'Board2', 'Board3'])

# ------------------------------------------------------------------ ceiling boards, rafters, ridge, tie beams, posts
def s_ceiling():
    rnd = random.Random(13); m = unreal.DynamicMesh(); BW = 14.0
    cs = math.cos(math.radians(PITCH)); L = XW / cs
    for s in (-1, 1):
        k = 0
        while k * BW < L:
            d = (k + 0.5) * BW; x = s * d * cs
            board(m, rnd.randrange(3), x, (Y0 + Y1) / 2, ceil_z(x), BW - 0.4, Y1 - Y0, 2.0, along='y', pitch=-s * PITCH)
            k += 1
    B = 3   # beams
    for y in (66, 140, 260, 364):          # rafters under the boards, wall plate to ridge
        for s in (-1, 1):
            xc = s * L / 2 * cs
            board(m, B, xc, y, ceil_z(xc) - 11, L, 8, 11, along='x', pitch=-s * PITCH)
    board(m, B, 0, (Y0 + Y1) / 2, ceil_z(0) - 15, 12, Y1 - Y0, 15, along='y')                    # ridge beam
    for y in (200, 320): board(m, B, 0, y, 254.5, 2 * XW, 12, 15)                                  # tie beams
    for s in (-1, 1): board(m, B, s * (XW - 6), (Y0 + Y1) / 2, ceil_z(XW) - 12, 12, Y1 - Y0, 12, along='y')   # wall plates
    for sx in (-1, 1):
        for y in (Y0 + 6, Y1 - 6): board(m, B, sx * (XW - 6), y, 0, 12, 12, ceil_z(XW) - 12, along='x')   # corner posts
    return save_shell('SM_YG_Ceiling', m, ['Board1', 'Board2', 'Board3', 'Beam'])

# ------------------------------------------------------------------ trim: baseboards, door casing, window ring and sill
def s_trim():
    m = unreal.DynamicMesh(); B, PW = 0, 1
    for s in (-1, 1): board(m, B, s * (XW - 2.7), (Y0 + Y1) / 2, 0, 2.2, Y1 - Y0 - 5, 10, along='y')
    board(m, B, 0, Y0 + 2.7, 0, 2 * XW - 5, 2.2, 10)
    for xa, xb in ((-XW + 2.5, DOOR[0] - 8), (DOOR[1] + 8, XW - 2.5)): board(m, B, (xa + xb) / 2, Y1 - 2.7, 0, xb - xa, 2.2, 10)
    for x in (DOOR[0] - 4, DOOR[1] + 4): board(m, B, x, Y1 - 2.9, 0, 8, 2.6, DOOR[2] + 8, along='x')
    board(m, B, (DOOR[0] + DOOR[1]) / 2, Y1 - 2.9, DOOR[2], DOOR[1] - DOOR[0] + 16, 2.6, 9)
    torus(m, B, T(WIN[0], Y1 - 3, WIN[1], roll=90), WIN[2] + 3.5, 3.2, 36, 8)
    add(m, part(lambda t: box(t, PW, WIN[0], Y1 - 7, WIN[1] - WIN[2] - 7, 84, 14, 3.5), bev=0.8))
    for x in (-24, 24): extrude(m, B, [(0, 0), (10, 0), (0, 9)], 3, T(WIN[0] + x - 1.5, Y1 - 1, WIN[1] - WIN[2] - 7, roll=90, yaw=-90))
    return save_mesh('SM_YG_Trim', m, ['Beam', 'PaleWood'])

# ------------------------------------------------------------------ wood stove (cast iron, fire behind a grill door)
def p_stove():
    IR, CH, FI, BR, CU, BK = range(6)
    m = unreal.DynamicMesh()
    body = part(lambda t: box(t, IR, 0, 0, 14, 50, 40, 46), bev=2.0, sub=2)
    pocket = unreal.DynamicMesh(); box(pocket, CH, 0, 16, 21, 30, 20, 24)
    body.apply_mesh_boolean(T(), pocket, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())
    add(m, body)
    for x in (-20, 20):
        for y in (-15, 15): revolve(m, IR, x, y, 0, [(0, 0), (3.2, 0), (2.4, 4), (2.0, 10), (2.6, 14), (0, 14)], 12)
    add(m, part(lambda t: box(t, IR, 0, 0, 60, 56, 46, 3), bev=1.0))
    add(m, part(lambda t: box(t, IR, 0, 21, 16, 46, 5, 3.5), bev=0.8))           # ash lip
    # door frame and grill bars over the fire pocket
    for x in (-16.5, 16.5): box(m, IR, x, 20.8, 20, 3, 2, 26)
    for z in (19, 45): box(m, IR, 0, 20.8, z, 36, 2, 3)
    for x in (-9, -3, 3, 9): cyl(m, IR, x, 20.4, 21, 0.6, 24, 8)
    ball(m, BR, 19.5, 23, 33, 1.6); box(m, BR, 19.5, 21.5, 29, 1.2, 3, 8)
    # inside the pocket: two logs and the flames
    for k, (x, rot) in enumerate(((-4, 8), (4, -10))): cyl(m, BK, x - 12, 6 + k * 4, 24 + k * 3.5, 3.4, 24, 10, pitch=-90, yaw=rot)
    for x, h, r in ((-6, 13, 3.2), (1, 16, 3.8), (7, 11, 2.8), (-1, 9, 4.5)):
        ball(m, FI, x, 6 + abs(x) * 0.2, 28 + h * 0.45, 50, s=(r / 50, r / 75, h / 100), steps=3)
    # flue collar, stovepipe through the ceiling, damper knob
    cyl(m, IR, 0, -8, 63, 9, 5, 20)
    cyl(m, IR, 0, -8, 68, 7.5, 335, 20)
    for z in (140, 260): cyl(m, IR, 0, -8, z, 8.1, 2, 20)
    cyl(m, BR, 0, -0.2, 118, 0.6, 9, 8, roll=90); ball(m, BR, 0, 9, 118, 1.6)
    # copper kettle on the hot plate
    kx, ky = 13, 7
    revolve(m, CU, kx, ky, 63, [(0, 0), (9.5, 0), (11, 3), (11.2, 7), (9.5, 11.5), (5.5, 13.5), (0, 13.8)], 20)
    revolve(m, CU, kx, ky, 76.5, [(0, 0), (5.6, 0), (4.2, 1.6), (1.2, 2.4), (1.4, 4.6), (0, 4.8)], 14)
    cyl(m, CU, kx - 7, ky, 67, 1.6, 15, 10, pitch=50)
    torus(m, BR, T(kx, ky, 82, pitch=90), 7.5, 0.7, 20, 6)
    return save_mesh('SM_YG_Stove', m, ['Iron', 'Char', 'Fire', 'Brass', 'Copper', 'Bark'])

# ------------------------------------------------------------------ hearth: stone floor pad and brick heat shield
def p_hearth():
    G, S1, S2 = range(3)
    rnd = random.Random(21); m = unreal.DynamicMesh()
    box(m, G, 0, 35, -1.5, 102, 70, 2.6)
    for i in range(5):
        for j in range(4):
            add(m, part(lambda t, i=i, j=j: box(t, S1 if (i + j) % 2 else S2, -40.8 + i * 20.4, 1 + 8.6 + j * 17.2, -1.5, 19.6, 16.4, 3.0 + rnd.uniform(0, 0.4)), bev=0.6, nz=0.25, freq=0.2, seed=i * 7 + j))
    box(m, G, 0, 0.8, 0, 92, 1.6, 132)
    for r in range(16):
        z = 1 + r * 8.2
        xs = []
        xa = -46.0
        if r % 2: xs.append((xa, xa + 10.0)); xa += 10.5
        while xa < 46: xs.append((xa, min(46.0, xa + 20.5))); xa += 21.0
        for a, b in xs:
            if b - a > 2: add(m, part(lambda t, a=a, b=b, z=z: box(t, S1 if rnd.random() < 0.5 else S2, (a + b) / 2, 1.6 + 1.2, z, b - a - 0.9, 2.4, 7.4), bev=0.5))
    return save_mesh('SM_YG_Hearth', m, ['Grout', 'Stone', 'Stone2'])

# ------------------------------------------------------------------ log basket
def p_logbasket():
    WK, BK, PW = range(3)
    rnd = random.Random(31); m = unreal.DynamicMesh()
    revolve(m, WK, 0, 0, 0, [(0, 0), (20, 0), (21, 1), (24.5, 30), (23, 31), (19.3, 1.6), (0, 1.6)], 28)
    for z in range(4, 30, 4): torus(m, WK, T(0, 0, z), 20.3 + z * 0.15, 0.9, 28, 6)
    for s in (-1, 1): torus(m, WK, T(s * 22.5, 0, 31, roll=90), 6, 1.1, 14, 6)          # rope-ish handles at the rim
    for k in range(6):
        ang = rnd.uniform(-25, 25); r = rnd.uniform(3.8, 5.6); z = 20 + (k // 3) * 9 + r
        x0 = (k % 3 - 1) * 11
        L = rnd.uniform(44, 52)
        t = unreal.DynamicMesh(); cyl(t, BK, 0, 0, -L / 2, r, L, 9)
        for e in (-L / 2 - 0.2, L / 2 - 0.2): cyl(t, PW, 0, 0, e, r - 0.4, 0.4, 9)
        noise(t, 0.25, 0.3, k)
        m.append_mesh(t, T(x0, 0, z, pitch=-90 + rnd.uniform(-6, 6), yaw=ang))
    return save_mesh('SM_YG_LogBasket', m, ['Wicker', 'Bark', 'PaleWood'])

# ------------------------------------------------------------------ curtains on the round window (piece faces into the room)
def p_curtains():
    C, CB, BR, RP = range(4)
    m = unreal.DynamicMesh()
    cyl(m, BR, -82, 6, 224, 1.1, 164, 10, pitch=-90)
    for x in (-84, 84): ball(m, BR, x, 6, 224, 2.4)
    for x in (-72, 72): box(m, BR, x, 3, 222, 1.5, 6, 3)
    def drape(x0, x1, z0, z1, mat, amp, waves, seed):
        n = 48; pts = []
        for i in range(n + 1):
            u = i / n; pts.append((x0 + (x1 - x0) * u, 6 + amp * math.sin(u * waves * 2 * math.pi)))
        back = [(x, y + 0.8) for x, y in reversed(pts)]
        t = unreal.DynamicMesh(); extrude(t, mat, pts + back, z1 - z0, T(0, 0, z0))
        noise(t, 0.9, 0.04, seed); normals(t, 70.0)
        return t
    for s in (-1, 1):
        a, b = (-84, -50) if s < 0 else (50, 84)
        add(m, drape(a, b, 96, 221, C, 2.6, 4, 3 + s))
        box(m, CB, (a + b) / 2, 6, 132, abs(b - a) + 2, 7, 4)          # tie-back band
    add(m, drape(-84, 84, 204, 223, CB, 2.0, 9, 9))                    # valance across the top
    return save_mesh('SM_YG_Curtains', m, ['Curtain', 'CurtainB', 'Brass', 'Rope'])

# ------------------------------------------------------------------ wall shelf with jars and a teapot (faces into the room)
def p_wallshelf():
    PW, DW, GL, JA, HO, HB, LN, CE = range(8)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, PW, 0, 11, 145, 72, 22, 3), bev=0.7))
    for x in (-26, 26): extrude(m, DW, [(0, 0), (16, 0), (0, 16)], 2.5, T(x + 1.25, 1, 145, roll=90, yaw=90))
    for k, (x, fill, h) in enumerate(((-24, JA, 15), (-12, HO, 12), (-1, HB, 17))):
        cyl(m, GL, x, 12, 148, 5, h, 16); cyl(m, fill, x, 12, 148.3, 4.5, h * 0.7, 14)
        cyl(m, LN if k != 1 else PW, x, 12, 148 + h, 5.4, 1.6, 16)
    revolve(m, CE, 18, 12, 148, [(0, 0), (6, 0), (8.5, 3), (8.8, 7), (7, 10.5), (3.5, 12), (0, 12.2)], 18)
    ball(m, CE, 18, 12, 161.2, 1.3)
    cyl(m, CE, 9, 12, 152, 1.2, 9, 8, pitch=55)
    torus(m, CE, T(26.5, 12, 155, roll=90), 3.6, 0.8, 14, 6)
    revolve(m, CE, 30, 10, 148, [(0, 0), (3, 0), (3.6, 7), (0, 7)], 12)
    return save_mesh('SM_YG_WallShelf', m, ['PaleWood', 'DarkWood', 'Glass', 'Jam', 'Honey', 'Herb', 'Linen', 'Ceramic'])

# ------------------------------------------------------------------ sheepskin by the bed
def p_sheepskin():
    rnd = random.Random(41); pts = []
    for i in range(40):
        a = 2 * math.pi * i / 40
        r = 1 + 0.12 * math.sin(3 * a + 0.5) + 0.1 * math.sin(5 * a + 1.3) + rnd.uniform(-0.04, 0.04)
        pts.append((math.cos(a) * 44 * r, math.sin(a) * 62 * r))
    t = unreal.DynamicMesh(); extrude(t, 0, densify(pts, 4), 2.2, T(0, 0, 0))
    t.apply_uniform_tessellation(2)
    noise(t, 1.1, 0.22, 4); normals(t, 80.0)
    m = unreal.DynamicMesh(); add(m, t)
    return save_mesh('SM_YG_Sheepskin', m, ['Fleece'])

# ------------------------------------------------------------------ drying herbs hanging from the front tie beam
def p_herbs():
    RP, HB, LV, ST = range(4)
    rnd = random.Random(51); m = unreal.DynamicMesh()
    for x, kind in ((-196, HB), (-172, LV), (-150, HB), (168, LV), (192, HB)):
        top = 254.5; drop = rnd.uniform(10, 18)
        cyl(m, RP, x, 0, top - drop, 0.25, drop, 6)
        cyl(m, RP, x, 0, top - drop - 2, 1.6, 2.2, 10)
        bz = top - drop - 1
        for k in range(9):
            a = k * 40 + rnd.uniform(-10, 10); tilt = rnd.uniform(4, 14); L = rnd.uniform(24, 32)
            xf = T(x, 0, bz, roll=tilt, yaw=a)
            st = unreal.DynamicMesh(); cyl(st, ST, 0, 0, -L, 0.35, L, 5); m.append_mesh(st, xf)
            tip = xf.transform_location(unreal.Vector(0, 0, -L * 0.72))
            if kind == LV:
                for q in range(3):
                    p = xf.transform_location(unreal.Vector(rnd.uniform(-1, 1), rnd.uniform(-1, 1), -L * (0.68 + 0.1 * q)))
                    ball(m, LV, p.x, p.y, p.z, 1.3, s=(0.8, 0.8, 1.6), steps=2)
            else:
                ball(m, HB, tip.x, tip.y, tip.z, 50, s=(0.06, 0.035, 0.12), yaw=a, roll=tilt, steps=3)
    return save_mesh('SM_YG_Herbs', m, ['Rope', 'Herb', 'Lavender', 'Herb'])

ALL2 = {'floor': s_floor, 'walls': s_walls, 'ceiling': s_ceiling, 'trim': s_trim, 'stove': p_stove, 'hearth': p_hearth,
        'logbasket': p_logbasket, 'curtains': p_curtains, 'wallshelf': p_wallshelf, 'sheepskin': p_sheepskin, 'herbs': p_herbs}
