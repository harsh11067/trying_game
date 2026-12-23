# The lighthouse keeper's room (run after lib.py and 02_pieces.py, whose helpers it uses). The house itself is
# modelled in Blender (work/blender/lh_house.py); this furnishes it. Frame: X = east (game local lx * 100), Y = south
# (seaward, (lz + 3.7) * 100), Z up from the floor (game local y 0.45), cm. Inside faces: x = ±390, y = ±250; the
# passage door to the tower is in the south wall at x = 0, the front door in the east wall at y = -40, the chimney
# breast on the west wall at y = -120. Ceiling 290, two beams at x = ±140 (underside 269).
import random
LROOT = '/Game/Yugure/Lighthouse'
NEWMATS = {'Oilskin': ('#d9a531', 0.45, 0, 0), 'Chart': ('#e6dcc0', 0.9, 0, 0), 'Navy': ('#2b3550', 0.9, 0, 0),
           'SeaPaint': ('#2f4a3e', 0.6, 0, 0), 'Oilcloth': ('#b9cfc4', 0.35, 0, 0), 'Ink': ('#2a3a4a', 0.8, 0, 0)}

def ensure_mats():
    base = unreal.load_asset(f'{ROOT}/Materials/M_YG_Base')
    for k, (hx, r, mt, g) in NEWMATS.items():
        name = f'MI_YG_{k}'; path = f'{ROOT}/Materials/{name}'
        if EAL.does_asset_exist(path): continue
        inst = AT.create_asset(name, f'{ROOT}/Materials', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        MEL.set_material_instance_parent(inst, base)
        MEL.set_material_instance_vector_parameter_value(inst, 'Color', lin(hx))
        MEL.set_material_instance_scalar_parameter_value(inst, 'Roughness', r)
        MEL.set_material_instance_scalar_parameter_value(inst, 'Metallic', mt)
        MEL.set_material_instance_scalar_parameter_value(inst, 'Glow', g)
        EAL.save_asset(path, only_if_is_dirty=False)

def save_l(name, m, slots):
    finish(m)
    path = f'{LROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'bounds': bounds(m)}

def panel_yz(m, mat, pts, x0, t):      # a flat panel drawn in Y (local x) / Z (local y), extruded t along +X from x0
    extrude(m, mat, pts, t, T(x0, 0, 0, roll=-90, yaw=90))

def lean_cyl(m, mat, foot, top, r, n=8):   # a round bar from foot to top (points in cm)
    dx, dy, dz = top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]
    L = math.sqrt(dx * dx + dy * dy + dz * dz); h = math.hypot(dx, dy)
    tilt = math.degrees(math.atan2(h, dz)); az = math.degrees(math.atan2(dy, dx))
    # roll -tilt leans Z toward -Y; the yaw then turns -Y onto the bar's heading
    cyl(m, mat, foot[0], foot[1], foot[2], r, L, n, roll=-tilt, yaw=az + 90 if h > 1e-6 else 0)

# ------------------------------------------------------------------ floor: wide pine boards running east-west
def l_floor():
    rnd = random.Random(11); m = unreal.DynamicMesh()
    y = -250.0
    while y < 249.9:
        w = min(16.0, 250 - y); x = -390.0 + rnd.uniform(0, 160)
        cuts = [-390.0, x] if x > -385 else [-390.0]
        while x < 390: x += rnd.uniform(220, 360); cuts.append(min(x, 390.0))
        for a, b in zip(cuts, cuts[1:]):
            if b - a < 4: continue
            mat = rnd.randrange(3)
            add(m, part(lambda t, a=a, b=b, mat=mat: box(t, mat, (a + b) / 2, y + w / 2, -3, b - a - 0.5, w - 0.5, 3 - rnd.uniform(0, 0.25)), bev=0.35))
        y += w
    return save_l('SM_YL_Floor', m, ['Floor1', 'Floor2', 'Floor3'])

# ------------------------------------------------------------------ box bed with navy curtains (back at Y -50)
def l_boxbed():
    DW, W, LN, Q, QB, WO, NV, BR, BK, WX = range(10)
    m = unreal.DynamicMesh()
    box(m, DW, 0, -48, 0, 206, 4, 192)                                   # back
    for x in (-101, 101): box(m, DW, x, 0, 0, 4, 100, 192)               # ends
    add(m, part(lambda t: box(t, DW, 0, 0, 188, 210, 104, 5), bev=1))    # roof board
    add(m, part(lambda t: box(t, W, 0, 49, 166, 210, 5, 22), bev=0.8))  # pelmet
    add(m, part(lambda t: box(t, W, 0, 47, 0, 200, 6, 40), bev=0.8))    # front rail
    for x in (-99, 99): add(m, part(lambda t, x=x: box(t, DW, x, 48, 0, 8, 8, 192), bev=1))
    for x in (-60, 0, 60): add(m, part(lambda t, x=x: box(t, W, x, -45, 8, 30, 2, 170), bev=0.5))   # boarded back
    add(m, part(lambda t: box(t, LN, 0, 0, 26, 194, 92, 16, steps=(4, 3, 1)), bev=3.5, sub=2))
    add(m, part(lambda t: box(t, Q, 12, 4, 41, 166, 92, 6, steps=(8, 4, 1)), bev=2.5, sub=2, nz=0.9, freq=0.05, seed=3))
    add(m, part(lambda t: box(t, LN, -66, 4, 43, 14, 90, 5, steps=(2, 4, 1)), bev=2, sub=2, nz=0.4, seed=4))
    add(m, part(lambda t: ball(t, LN, -84, -2, 50, 50, s=(0.16, 0.34, 0.09), roll=4, steps=6)))
    add(m, part(lambda t: box(t, WO, 78, 2, 47, 30, 86, 7, steps=(2, 4, 1)), bev=2.5, sub=2, nz=0.5, seed=7))
    add(m, part(lambda t: box(t, QB, 78, 2, 54, 30, 86, 1.2), bev=0.4))
    cyl(m, BR, -103, 42, 176, 1.1, 206, 8, pitch=-90)                     # curtain rod
    for x0 in (-90, 88):                                                  # curtains gathered at each end
        add(m, part(lambda t, x0=x0: [cyl(t, NV, x0 + dx, 42 + (k % 2) * 2, 6, 5.5 - abs(dx) * 0.1, 168, 10) for k, dx in enumerate((-7, -2, 3, 8))], nz=1.6, freq=0.06, seed=int(x0 + 200)))
    box(m, W, -88, -34, 118, 20, 26, 2)                                   # head shelf: a book and a candle
    box(m, BK, -90, -36, 120, 14, 18, 3)
    cyl(m, BR, -82, -26, 120, 3.5, 1, 12); cyl(m, WX, -82, -26, 121, 1.2, 9, 10)
    return save_l('SM_YL_BoxBed', m, ['DarkWood', 'Wood', 'Linen', 'Quilt', 'QuiltB', 'Wool', 'Navy', 'Brass', 'Book2', 'Wax'])

# ------------------------------------------------------------------ pot-belly stove on a stone hearth (front +Y)
def l_stove():
    IR, ST, FI, CH, BR, EN = range(6)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, ST, 0, 6, 0, 104, 112, 5), bev=1.2))
    for (x, y) in ((-17, -17), (17, -17), (-17, 17), (17, 17)):
        cyl(m, IR, x, y, 5, 2.6, 22, 8); ball(m, IR, x * 1.06, y * 1.06, 7, 3.6)
    revolve(m, IR, 0, 0, 25, [(0, 0), (30, 0), (30, 5), (26, 7), (0, 7)], 24)
    revolve(m, IR, 0, 0, 31, [(0, 0), (23, 0), (28, 12), (31, 28), (29, 44), (23, 56), (20, 60), (0, 60)], 28)
    torus(m, IR, T(0, 0, 61), 30.4, 1.6, 28, 6)
    revolve(m, IR, 0, 0, 91, [(0, 0), (22, 0), (22, 4), (16, 8), (11, 9), (0, 9)], 24)
    add(m, part(lambda t: box(t, IR, 0, 28, 46, 22, 4, 19), bev=0.8))   # door, with its mica window
    box(m, FI, 0, 30.2, 50, 14, 0.6, 11)
    box(m, BR, 8, 31, 55, 5, 1.5, 1.5)
    box(m, IR, 0, 24, 34, 24, 10, 6); box(m, BR, 0, 29.5, 36, 6, 1.2, 1.5)  # ash pan
    revolve(m, CH, 0, 0, 34, [(0, 0), (20, 0), (18, 8), (0, 10)], 16)    # coals glowing behind the door
    revolve(m, FI, 0, 0, 38, [(0, 0), (16, 0), (12, 8), (0, 12)], 14)
    cyl(m, IR, 0, 0, 100, 7.5, 100, 14); ball(m, IR, 0, 0, 202, 8.2, steps=3)   # stovepipe, elbow, back into the breast
    cyl(m, IR, 0, -52, 202, 7.5, 52, 14, roll=90)
    torus(m, IR, T(0, -46, 202, roll=90), 9.2, 1.2, 16, 6)
    torus(m, IR, T(0, 0, 160), 8.6, 1.0, 16, 6)                          # damper ring
    revolve(m, EN, -2, 6, 100, [(0, 0), (9, 0), (11.5, 5), (11, 11), (7, 15), (2.5, 16.5), (0, 16.5)], 18)   # kettle
    ball(m, EN, -2, 6, 117.5, 1.8)
    lean_cyl(m, EN, (-11, 6, 104), (-19, 6, 113), 1.4, 8)
    torus(m, IR, T(-2, 6, 118, roll=90), 7.5, 0.6, 14, 5)
    return save_l('SM_YL_Stove', m, ['Iron', 'Stone', 'Fire', 'Char', 'Brass', 'Enamel'])

# ------------------------------------------------------------------ the keeper's desk: logbook, lamp, pigeonholes
def l_desk():
    W, DW, PW, BR, LE, PA, IR, GL, GW, CH, CE = range(11)
    m = unreal.DynamicMesh()
    for x in (-56, 56):
        for y in (-25, 25): add(m, part(lambda t, x=x, y=y: box(t, W, x, y, 0, 5, 5, 70), bev=0.6))
    add(m, part(lambda t: box(t, W, 0, 0, 60, 116, 54, 10), bev=0.5))
    for x in (-29, 29):
        add(m, part(lambda t, x=x: box(t, PW, x, 27.5, 61, 52, 1.6, 8), bev=0.3)); ball(m, BR, x, 29, 65, 1.3)
    add(m, part(lambda t: box(t, DW, 0, 0, 70, 124, 64, 4), bev=0.8))
    # pigeonholes along the back
    box(m, DW, 0, -27, 74, 120, 10, 1.5); box(m, DW, 0, -27, 106, 122, 12, 2); box(m, DW, 0, -31.5, 74, 120, 1.5, 32)
    for k in range(7):
        box(m, DW, -60 + k * 20, -27, 74, 1.5, 10, 32)
    box(m, DW, 0, -27, 90, 120, 10, 1.2)
    rnd = random.Random(5)
    for k in range(6):
        for zz in (75.5, 91.5):
            if rnd.random() < 0.7: box(m, PA, -50 + k * 20 + rnd.uniform(-2, 2), -27, zz, 14, 8, rnd.uniform(2, 9))
    # the logbook open on the blotter, pen and inkwell
    box(m, LE, -4, 8, 74, 46, 32, 1.4)
    box(m, PA, -15.5, 8, 75.4, 21.5, 30, 1.1, roll=0, pitch=-2); box(m, PA, 7.5, 8, 75.4, 21.5, 30, 1.1, pitch=2)
    for k in range(9): box(m, CH, 7.5, -3 + k * 2.8, 76.55, 16, 0.25, 0.05)   # its ruled, half-written page
    for k in range(5): box(m, CH, -16 + (k % 2) * 3, 1 + k * 2.8, 76.55, 13 - (k % 3) * 3, 0.25, 0.05)
    lean_cyl(m, IR, (24, 2, 75), (32, 14, 76), 0.45, 6)
    revolve(m, GL, 30, -6, 74, [(0, 0), (3.5, 0), (3.5, 4), (1.4, 5.5), (1.4, 6.5), (0, 6.5)], 12)
    revolve(m, CH, 30, -6, 74.2, [(0, 0), (3.1, 0), (3.1, 3), (0, 3)], 10)
    # brass oil lamp with a glass chimney
    revolve(m, BR, -44, -6, 74, [(0, 0), (7, 0), (7.5, 1.5), (4, 4), (2.5, 9), (6.5, 13), (6.5, 17), (3, 19), (3, 21), (0, 21)], 18)
    revolve(m, GL, -44, -6, 95, [(3.2, 0), (4.8, 6), (5.2, 10), (3.4, 16), (3, 24), (0, 24)], 16)
    ball(m, GW, -44, -6, 99, 1.1, s=(1, 1, 2.2))
    box(m, CE, 44, 10, 74, 16, 12, 2.2)                                   # a tin of biscuits... and a mug of tea
    revolve(m, CE, 46, -8, 74, [(0, 0), (4, 0), (4.2, 9), (3.7, 9), (3.7, 1), (0, 1)], 14)
    torus(m, CE, T(50.5, -8, 78.5, roll=90), 2.6, 0.6, 10, 5)
    return save_l('SM_YL_Desk', m, ['Wood', 'DarkWood', 'PaleWood', 'Brass', 'Leather', 'Paper', 'Iron', 'Glass', 'Glow', 'Char', 'Ceramic'])

# ------------------------------------------------------------------ Windsor chair (front +Y)
def l_chair():
    W, PW = range(2)
    m = unreal.DynamicMesh()
    for (x, y) in ((-18, 15), (18, 15), (-18, -15), (18, -15)):
        lean_cyl(m, W, (x * 1.18, y * 1.2, 0), (x, y, 42), 1.7, 8)
    lean_cyl(m, W, (-20, 0, 14), (20, 0, 14), 1.1, 6)
    for x in (-19.5, 19.5): lean_cyl(m, W, (x, -17, 14), (x, 17, 14), 1.1, 6)
    add(m, part(lambda t: box(t, PW, 0, 0, 42, 44, 41, 4.5), bev=1.2))
    for x in (-15, -9, -3, 3, 9, 15): lean_cyl(m, W, (x, -16, 46), (x * 1.12, -22, 90), 0.9, 6)
    for x in (-19, 19): lean_cyl(m, W, (x, -15, 46), (x * 1.12, -22, 92), 1.5, 8)
    add(m, part(lambda t: box(t, W, 0, -22.5, 88, 46, 4, 8, roll=8), bev=1))
    return save_l('SM_YL_Chair', m, ['Wood', 'PaleWood'])

# ------------------------------------------------------------------ rocking chair by the stove, a knitted throw on it
def l_rocker():
    W, PW, Q, WO = range(4)
    m = unreal.DynamicMesh()
    zb = lambda y: 5.0 * (y / 46.0) ** 2
    for x in (-24, 20):
        bot = [(y, zb(y)) for y in range(-50, 47, 6)]
        top = [(y, zb(y) + 4.5) for y in range(46, -51, -6)]
        add(m, part(lambda t, x=x, bot=bot, top=top: panel_yz(t, W, bot + top, x, 4), bev=0.6))
    for x in (-22, 22):
        lean_cyl(m, W, (x, 17, zb(17) + 4), (x, 17, 60), 1.8, 8)               # front legs, carrying the arms
        lean_cyl(m, W, (x, -18, zb(-18) + 4), (x, -30, 112), 2.0, 8)            # back posts, raked
        add(m, part(lambda t, x=x: box(t, W, x, -4, 60, 6, 46, 3), bev=0.8))
    add(m, part(lambda t: box(t, PW, 0, 0, 40, 48, 42, 4), bev=1.2))
    add(m, part(lambda t: box(t, Q, 0, 2, 44, 42, 38, 5, steps=(3, 3, 1)), bev=2, sub=2, nz=0.4, seed=12))
    for x in (-14, -7, 0, 7, 14): lean_cyl(m, W, (x, -19, 44), (x, -29, 104), 1.0, 6)
    add(m, part(lambda t: box(t, W, 0, -29.5, 102, 48, 4, 10, roll=10), bev=1))
    add(m, part(lambda t: box(t, WO, 4, -26, 62, 36, 3, 40, roll=10, steps=(4, 1, 4)), bev=1, nz=1.0, freq=0.07, seed=21))
    add(m, part(lambda t: box(t, WO, 4, -21, 101, 36, 12, 4, steps=(4, 2, 1)), bev=1.2, nz=0.8, seed=22))
    return save_l('SM_YL_Rocker', m, ['Wood', 'PaleWood', 'Quilt', 'Wool'])

# ------------------------------------------------------------------ braided rag rug (oval)
def l_rug():
    m = unreal.DynamicMesh(); mats = [0, 1, 2, 1, 0, 2, 1, 0]
    ball(m, 1, 0, 0, 0.4, 6.5, s=(1.4, 1, 0.12))
    for i in range(1, 8):
        torus(m, mats[i], T(0, 0, 0.9, s=(1.4, 1, 0.38)), 6.4 * i, 3.4, 40 + 6 * i, 6)
    return save_l('SM_YL_Rug', m, ['RugA', 'RugB', 'RugC'])

# ------------------------------------------------------------------ coal scuttle and a few split logs
def l_scuttle():
    IR, CH, BA, W, BR = range(5)
    m = unreal.DynamicMesh()
    revolve(m, IR, 0, 0, 0, [(0, 0), (13, 0), (16, 26), (17, 28), (0, 28)], 18)
    rnd = random.Random(4)
    for k in range(9): ball(m, CH, rnd.uniform(-9, 9), rnd.uniform(-9, 9), 28 + rnd.uniform(0, 3), rnd.uniform(3, 5), steps=2)
    torus(m, BR, T(0, 0, 30, pitch=90), 15, 0.8, 16, 5)
    for k, (y, z) in enumerate(((-30, 6), (-24, 6), (-27, 15))):
        cyl(m, BA, -22, y + 60, z, 6, 44, 7, pitch=-90); cyl(m, W, 22.2, y + 60, z, 5.2, 0.4, 7, pitch=-90)
    return save_l('SM_YL_Scuttle', m, ['Iron', 'Char', 'Bark', 'PaleWood', 'Brass'])

# ------------------------------------------------------------------ sea chest with rope beckets
def l_seachest():
    SP, RO, IR, W = range(4)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, SP, 0, 0, 0, 92, 48, 42), bev=1.2))
    add(m, part(lambda t: box(t, SP, 0, 0, 42, 95, 51, 7), bev=1.5))
    for x in (-46.2, 46.2):
        torus(m, RO, T(x * 1.03, 0, 30, pitch=90), 7, 1.3, 14, 6)
        box(m, W, x, 0, 26, 3, 14, 10)
    for x in (-36, 36): box(m, IR, x, 0, -0.1, 4, 49.5, 49.6)
    box(m, IR, 0, 25.6, 36, 7, 1.2, 9)
    return save_l('SM_YL_SeaChest', m, ['SeaPaint', 'Rope', 'Iron', 'Wood'])

# ------------------------------------------------------------------ oilskins, sou'wester, boots, storm lantern on pegs
def l_oilskins():
    W, OS, RB, RO, IR, GL = range(6)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, W, 0, -2, 150, 128, 3, 11), bev=0.6))
    for x in (-45, -15, 15, 45): cyl(m, W, x, -0.5, 155, 1.3, 9, 8, roll=90)
    coat = [(-21, 152), (21, 152), (29, 66), (24, 58), (-24, 58), (-29, 66)]
    add(m, part(lambda t: extrude(t, OS, coat, 12, T(-45, 9, 0, roll=-90)), bev=2, nz=1.5, freq=0.06, seed=31))
    add(m, part(lambda t: ball(t, OS, -45, 3, 150, 10, s=(1.5, 1, 0.8), steps=4), nz=1))
    for s in (-1, 1): add(m, part(lambda t, s=s: lean_cyl(t, OS, (-45 + s * 22, 3, 148), (-45 + s * 27, 4, 92), 5.5, 8), nz=0.8, seed=33))
    t = unreal.DynamicMesh(); revolve(t, OS, 0, 0, 0, [(0, 0), (19, 0), (19, 1.2), (10, 2), (8.5, 10), (0, 11)], 18)
    m.append_mesh(t, T(-15, 6, 146, roll=-75))                                 # the sou'wester hanging by its brim
    torus(m, RO, T(15, 5, 128, roll=90), 13, 1.6, 22, 6)                       # a coil of line
    torus(m, RO, T(16, 6, 122, roll=88), 12, 1.6, 22, 6)
    cyl(m, IR, 45, 3, 120, 0.4, 32, 6)                                         # storm lantern on the last peg
    revolve(m, IR, 45, 3, 104, [(0, 0), (7, 0), (7, 3), (4, 4), (0, 4)], 12)
    revolve(m, GL, 45, 3, 108, [(4.5, 0), (5.5, 5), (4.5, 11), (0, 11)], 12)
    for a in (0, 120, 240): lean_cyl(m, IR, (45 + 6 * math.cos(math.radians(a)), 3 + 6 * math.sin(math.radians(a)), 107), (45 + 5 * math.cos(math.radians(a)), 3 + 5 * math.sin(math.radians(a)), 120), 0.5, 5)
    revolve(m, IR, 45, 3, 119, [(0, 0), (5, 0), (2.5, 4), (0, 4)], 12)
    for (x, yaw) in ((-30, 4), (-12, -8)):                                     # sea boots on the floor
        cyl(m, RB, x, 10, 4, 6.5, 38, 12); box(m, RB, x, 15, 0, 11, 24, 9, yaw=yaw)
        torus(m, RB, T(x, 10, 42), 6.6, 1.1, 12, 5)
    return save_l('SM_YL_Oilskins', m, ['Wood', 'Oilskin', 'Rubber', 'Rope', 'Iron', 'Glass'])

# ------------------------------------------------------------------ shelves: charts, almanacs, tins, a ship in a bottle
def l_shelves():
    W, CHT, B1, B2, B3, B4, EN, CO, GL, DW, LE, RD, NV, BR = range(14)
    rnd = random.Random(9); m = unreal.DynamicMesh()
    for x in (-73, 73): add(m, part(lambda t, x=x: box(t, W, x, 0, 0, 4, 34, 204), bev=0.6))
    box(m, W, 0, -16, 0, 150, 2, 204)
    for z in (6, 50, 96, 142, 186): add(m, part(lambda t, z=z: box(t, W, 0, 0, z, 146, 32, 2.5), bev=0.4))
    add(m, part(lambda t: box(t, DW, 0, 0, 204, 156, 38, 4), bev=0.8)); box(m, W, 0, 15, 0, 146, 2, 6)
    for k in range(7):                                                         # rolled charts, a loose stack
        cyl(m, CHT, -68 + rnd.uniform(0, 4), -6 + (k % 3) * 9, 9 + (k // 3) * 6.5 + 3, 3.2, 70 + rnd.uniform(-8, 8), 12, pitch=-90)
    x = 8
    while x < 68:                                                              # almanacs and tide tables
        w = rnd.uniform(2.5, 5); h = rnd.uniform(22, 30); mat = rnd.choice([B1, B2, B3, B4, LE])
        box(m, mat, x + w / 2, 0, 9, w - 0.3, rnd.uniform(18, 24), h, roll=0); x += w
    x = -68
    while x < 30:
        w = rnd.uniform(2.5, 5); h = rnd.uniform(20, 32); mat = rnd.choice([B1, B2, B3, B4])
        box(m, mat, x + w / 2, 0, 52.5, w - 0.3, rnd.uniform(17, 22), h); x += w
    box(m, B3, 48, 0, 52.5, 30, 22, 4, yaw=4); box(m, B2, 47, 0, 56.5, 28, 20, 3.5, yaw=-3)
    for k, (xx, mat, r, h) in enumerate(((-58, EN, 6, 14), (-44, CO, 5.5, 18), (-31, EN, 5, 11), (-18, RD, 6, 16))):
        cyl(m, mat, xx, 2, 98.5, r, h, 14); cyl(m, BR, xx, 2, 98.5 + h, r * 0.9, 1.2, 14)
    add(m, part(lambda t: box(t, DW, 18, 2, 98.5, 32, 24, 14), bev=1))        # the sextant's box
    box(m, BR, 18, 14.2, 104, 5, 0.6, 3)
    cyl(m, GL, 36, 2, 106, 6.5, 24, 16, pitch=-90)                             # ship in a bottle, lying on its stand
    box(m, DW, 50, 2, 98.5, 26, 10, 3); box(m, DW, 46, 2, 104.5, 10, 3, 1.5); box(m, W, 46, 2, 105.5, 7, 3, 3)
    lean_cyl(m, W, (46, 2, 106), (46, 2, 111), 0.3, 4); box(m, CHT, 46, 2, 109, 5, 0.3, 3)
    for k in range(4):                                                         # signal flags, folded
        box(m, [RD, NV, CHT, RD][k], -56 + k * 2, 0, 144.5 + k * 4, 26, 24, 3.8, yaw=rnd.uniform(-5, 5))
    for k in range(3): revolve(m, GL, -20 + k * 11, 0, 144.5, [(2.6, 0), (4.2, 7), (4.4, 12), (2.8, 20), (2.6, 26), (0, 26)], 14)
    revolve(m, CO, 30, 0, 144.5, [(0, 0), (8, 0), (8, 10), (3, 16), (1.5, 18), (0, 18)], 14)  # oil can
    lean_cyl(m, CO, (30, 0, 158), (30, 14, 172), 0.8, 6)
    for k in range(4): box(m, LE, 52, 0, 144.5 + k * 4.2, 30, 22, 4, yaw=rnd.uniform(-4, 4))
    for k in range(5): box(m, CHT, -40 + k * 1.5, 0, 188.5 + k * 1.2, 58, 30, 1.2, yaw=rnd.uniform(-6, 6))
    return save_l('SM_YL_Shelves', m, ['Wood', 'Chart', 'Book1', 'Book2', 'Book3', 'Book4', 'Enamel', 'Copper', 'Glass', 'DarkWood', 'Leather', 'PaintRed', 'Navy', 'Brass'])

# ------------------------------------------------------------------ brass telescope on a wooden tripod (looks along +Y)
def l_telescope():
    W, BR, LE, GL, IR = range(5)
    m = unreal.DynamicMesh(); apex = (0, 0, 118)
    for a in (90, 210, 330):
        f = (42 * math.cos(math.radians(a)), 42 * math.sin(math.radians(a)), 0)
        lean_cyl(m, W, f, apex, 1.7, 8); cyl(m, IR, f[0], f[1], 0, 2.0, 2, 8)
    ball(m, BR, 0, 0, 120, 4.2)
    lean_cyl(m, BR, (0, -42, 116), (0, 58, 130), 4.0, 16)                      # the tube, tilted to the horizon
    lean_cyl(m, BR, (0, 44, 128), (0, 58, 130), 5.0, 16)
    lean_cyl(m, LE, (0, -6, 121), (0, 24, 125.2), 4.4, 16)
    lean_cyl(m, BR, (0, -58, 114), (0, -42, 116), 2.2, 12)
    lean_cyl(m, GL, (0, 57.8, 130), (0, 58.6, 130.1), 4.7, 16)
    return save_l('SM_YL_Telescope', m, ['Wood', 'Brass', 'Leather', 'Glass', 'Iron'])

# ------------------------------------------------------------------ banjo barometer (front +Y, back on the wall)
def l_barometer():
    DW, CE, BR, IR, GL = range(5)
    m = unreal.DynamicMesh()
    body = [(6, 40.5), (5, 84), (9, 88), (0, 96), (-9, 88), (-5, 84), (-6, 40.5)] + [(13 * math.cos(math.radians(a)), 28 + 13 * math.sin(math.radians(a))) for a in range(118, 420, 16)]
    add(m, part(lambda t: extrude(t, DW, body, 4, T(0, 4, 0, roll=-90)), bev=0.6))
    cyl(m, CE, 0, 4, 28, 10.5, 0.8, 32, roll=90); torus(m, BR, T(0, 4.9, 28, roll=90), 10.8, 0.7, 32, 6)
    box(m, IR, 2.5, 5.2, 30.5, 0.5, 0.3, 9, roll=0, pitch=-35)
    box(m, CE, 0, 4.2, 48, 4, 0.6, 26); box(m, GL, 0, 4.7, 48, 1.4, 0.8, 22)
    ball(m, BR, 0, 3, 95, 1.6)
    return save_l('SM_YL_Barometer', m, ['DarkWood', 'Ceramic', 'Brass', 'Iron', 'Glass'])

# ------------------------------------------------------------------ ship's clock (front +Y); the hands are their own meshes
def l_clock():
    BR, CF, IR, GL = range(4)
    m = unreal.DynamicMesh()
    cyl(m, BR, 0, 0, 0, 16, 6, 32, roll=90)
    torus(m, BR, T(0, 6.4, 0, roll=90), 14.6, 1.6, 32, 8)
    cyl(m, CF, 0, 5.6, 0, 13.6, 0.4, 32, roll=90)
    for k in range(12):
        a = math.radians(k * 30); L = 2.6 if k % 3 == 0 else 1.4
        rb = 12.4 - L
        box(m, IR, rb * math.sin(a), 6.05, rb * math.cos(a), 0.7 if k % 3 else 1.1, 0.15, L, pitch=-k * 30)
    for a in (45, 135, 225, 315): ball(m, BR, 16.5 * math.cos(math.radians(a)), 3, 16.5 * math.sin(math.radians(a)), 1.2)
    return save_l('SM_YL_Clock', m, ['Brass', 'ClockFace', 'Iron', 'Glass'])

def l_hand(name, L, w):
    m = unreal.DynamicMesh()
    box(m, 0, 0, 0, -L * 0.18, w, 0.25, L * 1.18); ball(m, 0, 0, 0, 0, 0.9, s=(1, 0.4, 1))
    return save_l(name, m, ['Iron'])

# ------------------------------------------------------------------ framed chart of the island (front +Y)
def l_chart():
    DW, CHT, NV, GL = range(4)
    m = unreal.DynamicMesh()
    for (x, z, w, h) in ((0, -26, 76, 4), (0, 26, 76, 4), (-36, 0, 4, 56), (36, 0, 4, 56)):
        add(m, part(lambda t, x=x, z=z, w=w, h=h: box(t, DW, x, 1.5, z - h / 2, w, 3, h), bev=0.4))
    box(m, CHT, 0, 0.6, -24, 68, 0.4, 48)
    # the island's coast, its 10 m contour and the headland, drawn in ink
    pts = []
    for k in range(40):
        a = k / 40 * math.tau
        r = 15 + 2.2 * math.sin(3 * a + 1) + 1.4 * math.cos(5 * a) + (5 if abs(((a - 2.3 + math.pi) % math.tau) - math.pi) < 0.3 else 0)
        pts.append((r * math.cos(a) * 1.2, r * math.sin(a)))
    for s, mat in ((1.0, NV), (1.28, NV)):
        for a, b in zip(pts, pts[1:] + pts[:1]):
            ax, az, bx, bz = a[0] * s, a[1] * s, b[0] * s, b[1] * s
            L = math.hypot(bx - ax, bz - az)
            box(m, mat, (ax + bx) / 2, 0.95, (az + bz) / 2 - 0.15, L + 0.3, 0.1, 0.3 if s == 1 else 0.15, pitch=math.degrees(math.atan2(bz - az, bx - ax)))
    box(m, NV, 26, 0.95, 14, 0.4, 0.1, 6); box(m, NV, 26, 0.95, 17, 3, 0.1, 0.4)   # the north arrow
    box(m, GL, 0, 2.6, -24, 68, 0.2, 48)
    return save_l('SM_YL_Chart', m, ['DarkWood', 'Chart', 'Ink', 'Glass'])

# ------------------------------------------------------------------ kitchen table with an oilcloth, tea and bread
def l_table():
    W, PW, OC, CE, EN, CA, ST, JA, LN = range(9)
    m = unreal.DynamicMesh()
    for x in (-58, 58):
        for y in (-33, 33): revolve(m, W, x, y, 0, [(0, 0), (2.8, 0), (3.3, 12), (2.4, 30), (3.4, 48), (2.9, 62), (3.2, 72), (0, 72)], 12)
    for (x, y, w, d) in ((0, -33, 112, 2.5), (0, 33, 112, 2.5), (-58, 0, 2.5, 62), (58, 0, 2.5, 62)): box(m, W, x, y, 60, w, d, 11)
    add(m, part(lambda t: box(t, PW, 0, 0, 72, 136, 86, 4), bev=0.8))
    box(m, OC, 0, 0, 76, 118, 78, 0.35)
    for (x, y, w, d) in ((0, -39.2, 118, 0.35), (0, 39.2, 118, 0.35), (-59.2, 0, 0.35, 78), (59.2, 0, 0.35, 78)): box(m, OC, x, y, 66, w, d, 10.2)
    revolve(m, CE, -18, -8, 76.3, [(0, 0), (6, 0), (9, 4), (9.5, 9), (7, 14), (3, 15), (3, 16), (1.2, 18), (0, 18)], 18)   # teapot
    lean_cyl(m, CE, (-9, -8, 80), (-1, -8, 88), 1.0, 8); torus(m, CE, T(-27.5, -8, 85, roll=90), 4.5, 0.9, 12, 5)
    for (x, y) in ((8, -14), (20, 6)):
        revolve(m, EN, x, y, 76.3, [(0, 0), (4, 0), (4.2, 9), (3.7, 9), (3.7, 1), (0, 1)], 14); torus(m, EN, T(x + 4.5, y, 80.8, roll=90), 2.6, 0.6, 10, 5)
    add(m, part(lambda t: box(t, PW, -38, 18, 76.3, 30, 20, 2), bev=0.4))
    add(m, part(lambda t: ball(t, CA, -40, 18, 82, 12, s=(1.2, 0.75, 0.6), steps=5), nz=0.5, seed=41))
    box(m, ST, -24, 22, 78.4, 14, 1.4, 0.3, yaw=20)
    cyl(m, CE, 34, -14, 76.3, 11, 1.2, 24)
    add(m, part(lambda t: ball(t, ST, 34, -14, 78.2, 8, s=(1, 0.28, 0.16), yaw=25)))
    revolve(m, JA, 40, 16, 76.3, [(0, 0), (4, 0), (4.2, 8), (3.4, 9.5), (0, 9.5)], 12)
    cyl(m, LN, 40, 16, 85.5, 5.2, 1.2, 12, roll=0)
    return save_l('SM_YL_Table', m, ['Wood', 'PaleWood', 'Oilcloth', 'Ceramic', 'Enamel', 'Canvas', 'Steel', 'Jam', 'Linen'])

# ------------------------------------------------------------------ hanging oil lamp under the beam (hook at Z 269)
def l_hanglamp():
    IR, BR, GL, EI, GW = range(5)
    m = unreal.DynamicMesh()
    for k in range(9):
        torus(m, IR, T(0, 0, 266 - k * 3.2, roll=90 if k % 2 else 0, pitch=90 if k % 2 == 0 else 0), 1.5, 0.35, 8, 4)
    revolve(m, BR, 0, 0, 236, [(0, 0), (3, 0), (3, 2), (0, 2)], 10)
    for a in (0, 120, 240): lean_cyl(m, BR, (0, 0, 237), (17 * math.cos(math.radians(a)), 17 * math.sin(math.radians(a)), 214), 0.35, 4)
    revolve(m, EI, 0, 0, 208, [(5, 9), (19, 3), (20, 2), (6, 8.5)], 24)                       # white enamel shade
    revolve(m, GL, 0, 0, 190, [(3.2, 0), (5, 6), (5.4, 10), (3.4, 16), (3, 26), (0, 26)], 16)
    revolve(m, BR, 0, 0, 176, [(0, 0), (4, 0), (8, 5), (8, 11), (4, 14), (0, 14)], 18)
    ball(m, GW, 0, 0, 195, 1.2, s=(1, 1, 2.2))
    return save_l('SM_YL_HangLamp', m, ['Iron', 'Brass', 'Glass', 'EnamelIn', 'Glow'])

# ------------------------------------------------------------------ plate shelf (front +Y, back on the wall at Y -12)
def l_plates():
    W, CE, GL, HO, JA, EN, CO = range(7)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, W, 0, 0, 0, 100, 24, 2.5), bev=0.4)); add(m, part(lambda t: box(t, W, 0, 0, 44, 100, 24, 2.5), bev=0.4))
    for x in (-49, 49): box(m, W, x, 0, 0, 2.5, 24, 46.5)
    box(m, W, 0, -11, 0, 100, 2, 46.5); box(m, W, 0, 4, 2.5, 96, 1.2, 4)
    for k in range(5): cyl(m, CE, -38 + k * 9, -6, 13, 11, 1.2, 24, roll=70)
    for (x, mat, h) in ((14, HO, 13), (24, JA, 11), (33, GL, 15)): revolve(m, mat, x, 2, 2.5, [(0, 0), (4, 0), (4.2, h - 2), (3, h), (0, h)], 12)
    box(m, EN, 43, 0, 2.5, 9, 9, 12)
    for (x, mat) in ((-30, EN), (-12, CO), (6, EN)):                           # mugs hanging under the shelf
        lean_cyl(m, W, (x, 2, 0), (x, 8, -3), 0.4, 5)
        revolve(m, mat, x, 8, -14, [(0, 0), (4, 0), (4.2, 9), (3.7, 9), (3.7, 1), (0, 1)], 12)
    return save_l('SM_YL_Plates', m, ['Wood', 'Ceramic', 'Glass', 'Honey', 'Jam', 'Enamel', 'Copper'])

LALL = {'floor': l_floor, 'boxbed': l_boxbed, 'stove': l_stove, 'desk': l_desk, 'chair': l_chair, 'rocker': l_rocker, 'rug': l_rug,
        'scuttle': l_scuttle, 'seachest': l_seachest, 'oilskins': l_oilskins, 'shelves': l_shelves, 'telescope': l_telescope,
        'barometer': l_barometer, 'clock': l_clock, 'handH': lambda: l_hand('SM_YL_HandH', 8, 1.4), 'handM': lambda: l_hand('SM_YL_HandM', 11.5, 1.0),
        'chart': l_chart, 'table': l_table, 'hanglamp': l_hanglamp, 'plates': l_plates}

# where each stands: label: (mesh, X, Y, Z, yaw)
LPLACE = {
    'Floor': ('SM_YL_Floor', 0, 0, 0, 0), 'BoxBed': ('SM_YL_BoxBed', -62, -198, 0, 0),
    'Stove': ('SM_YL_Stove', -288, -120, 0, -90), 'Rocker': ('SM_YL_Rocker', -196, -30, 0, 128), 'Rug': ('SM_YL_Rug', -222, -88, 0, 90),
    'Scuttle': ('SM_YL_Scuttle', -350, -25, 0, 0), 'Plates': ('SM_YL_Plates', -336, -238, 118, 0),
    'Desk': ('SM_YL_Desk', -262, 218, 0, 180), 'DeskChair': ('SM_YL_Chair', -262, 160, 0, 0),
    'Barometer': ('SM_YL_Barometer', -390, 196, 110, -90), 'Chart': ('SM_YL_Chart', -132, 250, 176, 180),
    'Clock': ('SM_YL_Clock', 0, 250, 247, 180), 'HandH': ('SM_YL_HandH', 0, 243.4, 247, 180), 'HandM': ('SM_YL_HandM', 0, 243.1, 247, 180),
    'Shelves': ('SM_YL_Shelves', 371, 150, 0, 90), 'Telescope': ('SM_YL_Telescope', 262, 175, 0, 0),
    'Table': ('SM_YL_Table', 140, 32, 0, 0), 'ChairW': ('SM_YL_Chair', 72, 32, 0, -90), 'ChairE': ('SM_YL_Chair', 208, 26, 0, 96),
    'HangLamp': ('SM_YL_HangLamp', 140, 32, 0, 0), 'SeaChest': ('SM_YL_SeaChest', 226, -222, 0, 0), 'Oilskins': ('SM_YL_Oilskins', 388, -172, 0, 90),
}
