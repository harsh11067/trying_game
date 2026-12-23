# The lantern works: a small brick factory by the lake (run after lib.py and 02_pieces.py, whose helpers it uses).
# Frame: X = game lx*100 (east), Y = game lz*100 (south, the door side), Z up from the floor, in cm. The hall's inside
# faces are x = ±900, y = ±600; brick walls stand outside them. A sawtooth roof of three north-light bays tops it.
# Parts the game turns (flywheel, line shaft, press gears, clock hands) are their own meshes, built round their axle.
FROOT = '/Game/Yugure/Factory'
HX, HY, EH, TOOTH, WT = 900.0, 600.0, 500.0, 180.0, 35.0
BAYS = [(-600.0, -200.0), (-200.0, 200.0), (200.0, 600.0)]          # each bay: glazing at y0 (north), slope down to y1
DOOR = (-460.0, -140.0, 360.0)                                      # south door: x0, x1, height
CLOCK_Y = 165                     # the wall clock's place on the east wall (between the window at y 0 and the office)
def roof_z(y):                                                      # underside of the roof slab at y (inside)
    for y0, y1 in BAYS:
        if y0 <= y <= y1: return EH + TOOTH * (1 - (y - y0) / (y1 - y0))
    return EH

def strut_yz(m, mat, x, a, b, w=10.0, h=10.0):                      # a box from (y, z) a to b at x
    dy, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dy, dz)
    t = unreal.DynamicMesh(); box(t, mat, 0, L / 2, -h / 2, w, L, h)
    m.append_mesh(t, T(x, a[0], a[1], roll=-math.degrees(math.atan2(dz, dy))))

def save_f(name, m, slots):
    finish(m)
    path = f'{FROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'slots': len(sm.static_materials), 'bounds': bounds(m)}

def cut(m, fn):
    h = unreal.DynamicMesh(); fn(h)
    m.apply_mesh_boolean(T(), h, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())

# windows: (wall, centre along the wall, sill height, width, height)
WINDOWS = [('E', -380, 110, 150, 260), ('E', 0, 110, 150, 260), ('W', -380, 110, 150, 260), ('W', 0, 110, 150, 260), ('W', 380, 110, 150, 260),
           ('S', 160, 110, 150, 260), ('S', 520, 110, 150, 260), ('N', -560, 230, 150, 200), ('N', -180, 230, 150, 200), ('N', 560, 230, 150, 200)]

# ------------------------------------------------------------------ concrete floor in poured panels, painted walkway
def f_floor():
    rnd = random.Random(3); m = unreal.DynamicMesh()
    for i in range(6):
        for j in range(4):
            x0, y0 = -HX + i * 300, -HY + j * 300
            add(m, part(lambda t, x0=x0, y0=y0: box(t, rnd.randrange(2), x0 + 150, y0 + 150, -8, 299, 299, 8), bev=0.6))
    for x0, x1, y0, y1 in ((-470, -130, 300, 600), (-470, 700, 260, 300), (-470, 700, -60, -20)):   # yellow walkway lines
        for xa, xb, ya, yb in ((x0, x1, y0, y0 + 8), (x0, x0 + 8, y0, y1)):
            box(m, 2, (xa + xb) / 2, (ya + yb) / 2, 0, xb - xa, yb - ya, 0.4)
    return save_f('SM_YF_Floor', m, ['Concrete1', 'Concrete2', 'PaintYellow'])

# ------------------------------------------------------------------ brick walls, piers, plinth, sills and lintels
def f_walls():
    B, BD, ST = range(3)
    m = unreal.DynamicMesh()
    # east and west: sawtooth tops following the bays (drawn in the Y/Z plane, extruded along X)
    prof = [(-HY - WT, 0), (HY + WT, 0), (HY + WT, EH)]
    for y0, y1 in reversed(BAYS): prof += [(y1, EH), (y0, EH + TOOTH), (y0, EH)] if y0 > -HY else [(y1, EH), (y0, EH + TOOTH)]
    prof += [(-HY - WT, EH + TOOTH)]
    clean = []
    for p in prof:
        if not clean or (abs(p[0] - clean[-1][0]) > 0.1 or abs(p[1] - clean[-1][1]) > 0.1): clean.append(p)
    for side in (-1, 1):
        w = unreal.DynamicMesh(); extrude(w, B, clean, WT, T(HX if side > 0 else -HX - WT, 0, 0, roll=-90, yaw=90))
        for wall, c, sill, ww, wh in WINDOWS:
            if wall == ('E' if side > 0 else 'W'): cut(w, lambda h, c=c, sill=sill, ww=ww, wh=wh: box(h, 0, side * (HX + WT / 2), c, sill, WT * 3, ww, wh))
        add(m, w)
    # north wall (the first bay's glazing sits on it) and the south wall with the door
    for y, sname in ((-HY - WT / 2, 'N'), (HY + WT / 2, 'S')):
        w = unreal.DynamicMesh(); box(w, B, 0, y, 0, 2 * HX + 2 * WT, WT, EH)
        for wall, c, sill, ww, wh in WINDOWS:
            if wall == sname: cut(w, lambda h, c=c, sill=sill, ww=ww, wh=wh: box(h, 0, c, y, sill, ww, WT * 3, wh))
        if sname == 'S': cut(w, lambda h: box(h, 0, (DOOR[0] + DOOR[1]) / 2, y, -5, DOOR[1] - DOOR[0], WT * 3, DOOR[2] + 5))
        add(m, w)
    # piers inside and out, a dark plinth course outside, stone sills and lintels at each window
    for side in (-1, 1):
        for y in (-HY + 21, -200, 200, HY - 21):
            box(m, BD, side * (HX - 14), y, 0, 28, 46, EH - 10)          # inside
            box(m, BD, side * (HX + WT + 14), y, 0, 28, 46, EH - 10)     # outside
    rnd = random.Random(21)
    for x0, x1, y0, y1 in ((-HX - WT - 8, HX + WT + 8, -HY - WT - 8, -HY - WT), (-HX - WT - 8, HX + WT + 8, HY + WT, HY + WT + 8),
                           (-HX - WT - 8, -HX - WT, -HY - WT, HY + WT), (HX + WT, HX + WT + 8, -HY - WT, HY + WT)):
        # dressed stone blocks in two courses above ground and rough footing below it
        along = x1 - x0 > y1 - y0; L = (x1 - x0) if along else (y1 - y0); k = 0; t = 0.0
        while t < L - 1:
            w = min(L - t, rnd.uniform(70, 120))
            for z0, h in ((-110, 70), (-40, 52), (12, 48)):
                off = 0 if z0 != 12 else 35
                tt = t + off if z0 == 12 else t
                ww = min(w, L - tt)
                if ww <= 2: continue
                if along: add(m, part(lambda q, a=x0 + tt + ww / 2, ww=ww, z0=z0, h=h: box(q, ST, a, (y0 + y1) / 2, z0, ww - 1.5, y1 - y0 + 4, h - 1.5), bev=1.2))
                else:     add(m, part(lambda q, a=y0 + tt + ww / 2, ww=ww, z0=z0, h=h: box(q, ST, (x0 + x1) / 2, a, z0, x1 - x0 + 4, ww - 1.5, h - 1.5), bev=1.2))
            t += w; k += 1
    box(m, ST, 0, -HY - WT / 2, -110, 2 * HX + 2 * WT, WT, 110); box(m, ST, 0, HY + WT / 2, -110, 2 * HX + 2 * WT, WT, 110)
    box(m, ST, -HX - WT / 2, 0, -110, WT, 2 * HY, 110); box(m, ST, HX + WT / 2, 0, -110, WT, 2 * HY, 110)
    # steps down from the door: a threshold stone and four treads
    dx0, dx1 = DOOR[0] - 40, DOOR[1] + 40
    add(m, part(lambda q: box(q, ST, (DOOR[0] + DOOR[1]) / 2, HY + WT / 2, -2, DOOR[1] - DOOR[0], WT + 2, 2), bev=0.8))
    for i in range(4):
        y = HY + WT + 8 + i * 36
        add(m, part(lambda q, i=i, y=y: box(q, ST, (dx0 + dx1) / 2, y + 18, -110, dx1 - dx0 - i * 10, 36, 110 - 28 * (i + 1) + 26), bev=1.5))
    for wall, c, sill, ww, wh in WINDOWS:
        n = {'E': (1, 0), 'W': (-1, 0), 'N': (0, -1), 'S': (0, 1)}[wall]
        for z, th, ext in ((sill - 8, 8, 14), (sill + wh, 14, 10)):
            if n[0]: box(m, ST, n[0] * (HX + WT / 2), c, z, WT + 2 * ext, ww + 24, th)
            else: box(m, ST, c, n[1] * (HY + WT / 2), z, ww + 24, WT + 2 * ext, th)
    box(m, ST, (DOOR[0] + DOOR[1]) / 2, HY + WT / 2, DOOR[2], DOOR[1] - DOOR[0] + 40, WT + 16, 22)
    return save_f('SM_YF_Walls', m, ['Brick', 'BrickDark', 'Stone'])  # (Stone: sills, lintels, foundation, steps)

# ------------------------------------------------------------------ steel window frames and glass (walls and roof)
def f_glazing():
    S, G = range(2)
    m = unreal.DynamicMesh()
    for wall, c, sill, ww, wh in WINDOWS:
        n = {'E': (1, 0), 'W': (-1, 0), 'N': (0, -1), 'S': (0, 1)}[wall]
        def pane(fx, fy):
            if n[0]: return lambda a, b, w_, h_: box(m, fy, n[0] * (HX + WT / 2), c + a, sill + b, fx, w_, h_)
            return lambda a, b, w_, h_: box(m, fy, c + a, n[1] * (HY + WT / 2), sill + b, w_, fx, h_)
        frame = pane(6, S); glass = pane(1, G)
        glass(0, 0, ww, wh)
        for a in (-ww / 2 + 2, -ww / 6, ww / 6, ww / 2 - 2): frame(a, 0, 4, wh)
        for b in (0, wh / 4, wh / 2, 3 * wh / 4, wh - 4): frame(0, b, ww, 4)
    for y0, y1 in BAYS:      # north-light glazing above each bay's north edge
        y = y0 - (WT / 2 if y0 <= -HY else 0)
        box(m, G, 0, y, EH, 2 * HX, 1, TOOTH)
        for x in range(-900, 901, 60): box(m, S, x, y, EH, 5, 8, TOOTH)
        for z in (EH, EH + TOOTH / 2, EH + TOOTH - 5): box(m, S, 0, y, z, 2 * HX + 10, 8, 5)
    return save_f('SM_YF_Glazing', m, ['Steel', 'Glass'])

# ------------------------------------------------------------------ sawtooth roof slabs, gutters, steel trusses
def f_roof():
    SL, S, SD = range(3)
    m = unreal.DynamicMesh()
    for y0, y1 in BAYS:
        a, b = (y0, EH + TOOTH), (y1 + (WT if y1 >= HY else 0), EH - (TOOTH / (y1 - y0)) * (WT if y1 >= HY else 0))
        for x0, x1 in ((-HX - WT - 20, HX + WT + 20),):
            dy, dz = b[0] - a[0], b[1] - a[1]; L = math.hypot(dy, dz)
            t = unreal.DynamicMesh(); box(t, SL, 0, L / 2, 0, x1 - x0, L + 20, 12)
            for k in range(int((x1 - x0) / 28)):                                                   # tile rolls (maru-gawara)
                xr = x0 + 14 + k * 28
                cyl(t, SL, xr, -10, 12, 6.5, L + 20, 8, roll=90)
                cyl(t, SL, xr, L + 8.5, 12, 7.5, 2.5, 10, roll=90)                                  # round eave end
            for c in range(int(L / 26)): box(t, SL, 0, 6 + c * 26, 12, x1 - x0, 2.5, 3.5)           # courses
            m.append_mesh(t, T(0, a[0], a[1], roll=-math.degrees(math.atan2(dz, dy))))
        box(m, SD, 0, y1 - 10 if y1 < HY else HY + WT + 8, EH - 8, 2 * HX + 2 * WT, 20, 10)                 # gutter
        cyl(m, SL, -HX - WT - 20, y0, EH + TOOTH + 2, 11, 2 * HX + 2 * WT + 40, 10, pitch=-90)              # ridge cap
    for x in (-600, -300, 0, 300, 600):      # a light steel truss under each bay
        for y0, y1 in BAYS:
            strut_yz(m, S, x, (y0, EH - 30), (y1, EH - 30), 12, 14)
            strut_yz(m, S, x, (y0, EH - 30), (y0, EH + TOOTH), 10, 12)
            strut_yz(m, S, x, (y0, EH + TOOTH - 8), (y1, EH - 8), 10, 12)
            for f in (0.33, 0.66):
                yy = y0 + (y1 - y0) * f
                strut_yz(m, S, x, (yy, EH - 30), (yy, roof_z(yy) - 6), 6, 6)
                strut_yz(m, S, x, (yy, EH - 30), (yy - (y1 - y0) * 0.33, roof_z(yy - (y1 - y0) * 0.33) - 6), 6, 6)
    for x in (-HX + 10, HX - 10):            # wall plates
        box(m, S, x, 0, EH - 40, 20, 2 * HY, 12)
    return save_f('SM_YF_Roof', m, ['Kawara', 'Steel', 'SteelDark'])

# ------------------------------------------------------------------ sliding doors (open), rail
def f_doors():
    TB, ST = range(2)
    m = unreal.DynamicMesh(); dw = (DOOR[1] - DOOR[0]) / 2 + 6
    box(m, ST, (DOOR[0] + DOOR[1]) / 2 - 140, HY + WT + 10, DOOR[2] + 18, (DOOR[1] - DOOR[0]) * 2 + 40, 8, 10)
    for k, x0 in enumerate((DOOR[0] - 2 * dw + 10, DOOR[0] - dw + 4)):
        y = HY + WT + 6 + k * 9
        for i in range(int(dw / 16)):
            add(m, part(lambda t, i=i: box(t, TB, x0 + 8 + i * 16, y, 4, 15.4, 5, DOOR[2] + 8), bev=0.5))
        for z in (30, DOOR[2] / 2, DOOR[2] - 30): box(m, ST, x0 + dw / 2, y + 3, z, dw, 1.5, 9)
        t = unreal.DynamicMesh(); box(t, TB, 0, 0, -6, math.hypot(dw - 20, DOOR[2] / 2 - 60), 4, 12)
        m.append_mesh(t, T(x0 + dw / 2, y + 3, DOOR[2] / 2 - 30, pitch=-math.degrees(math.atan2(DOOR[2] / 2 - 60, dw - 20)) * -1))
        for x in (x0 + 20, x0 + dw - 20): cyl(m, ST, x, y, DOOR[2] + 14, 5, 4, 12, roll=90)
    return save_f('SM_YF_Doors', m, ['Timber', 'SteelDark'])

# ------------------------------------------------------------------ the entrance: a timber canopy with a tiled lean-to,
# two lit chochin lanterns and an indigo noren with a white crest across the doorway
def f_entrance():
    DW, KW, LL, INK, NR, NC = range(6)
    m = unreal.DynamicMesh()
    yw = HY + WT; x0, x1 = DOOR[0] - 90, DOOR[1] + 90; zc = 418; P = 130
    box(m, DW, (x0 + x1) / 2, yw + 8, zc - 16, x1 - x0, 16, 16)                                  # wall plate
    for x in (x0 + 10, (x0 + x1) / 2, x1 - 10):
        add(m, part(lambda q, x=x: box(q, DW, x, yw + P / 2, zc - 6, 12, P, 14), bev=1))           # rafters out
        strut_yz(m, DW, x, (yw + 2, zc - 95), (yw + P * 0.62, zc - 8), 10, 10)                   # brackets
    box(m, DW, (x0 + x1) / 2, yw + P - 6, zc - 12, x1 - x0 + 20, 12, 12)                         # front beam
    L = math.hypot(P + 25, 38)
    t = unreal.DynamicMesh(); box(t, KW, 0, L / 2, 0, x1 - x0 + 40, L, 6)
    for k in range(int((x1 - x0 + 40) / 28)):
        xr = -(x1 - x0 + 40) / 2 + 14 + k * 28
        cyl(t, KW, xr, 0, 6, 5.5, L, 8, roll=90); cyl(t, KW, xr, L - 2, 6, 6.5, 2.5, 10, roll=90)
    m.append_mesh(t, T((x0 + x1) / 2, yw, zc + 40, roll=-math.degrees(math.atan2(-38, P + 25))))
    for x in (DOOR[0] - 45, DOOR[1] + 45):                                                       # lanterns on hooks
        cyl(m, INK, x, yw + P - 6, zc - 40, 0.6, 28, 4)
        lantern(m, LL, INK, x, yw + P - 6, zc - 42, r=19, h=46)
    # noren: four panels from a rod just inside the door head, a white crest across the middle two
    w = (DOOR[1] - DOOR[0]) - 20; pw = w / 4
    cyl(m, DW, DOOR[0] + 6, HY + WT / 2 + 4, DOOR[2] - 12, 2, w + 8, 8, pitch=-90)
    for i in range(4):
        xc = DOOR[0] + 10 + pw * (i + 0.5)
        for j in range(6):            # a little sway, so it reads as cloth
            zz = DOOR[2] - 14 - (j + 1) * 20
            box(m, NR, xc + math.sin(i * 1.7 + j * 0.6) * 0.6, HY + WT / 2 + 4 + math.sin(j * 0.9 + i) * 1.2, zz, pw - 2.5, 1.2, 20.5)
    xm = DOOR[0] + 10 + w / 2
    t = unreal.DynamicMesh(); cyl(t, NC, 0, 0, 0, 30, 0.6, 32); cut(t, lambda h: cyl(h, 0, 0, 0, -1, 24, 3, 32))
    cyl(t, NC, 0, 0, 0, 9, 0.6, 20)
    m.append_mesh(t, T(xm, HY + WT / 2 + 5.8, DOOR[2] - 80, roll=90))
    return save_f('SM_YF_Entrance', m, ['DarkWood', 'Kawara', 'LanternLit', 'LanternInk', 'Noren', 'NorenCrest'])

# ------------------------------------------------------------------ brick chimney (outside, north-east)
def f_chimney():
    B, BD, ST = range(3)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, BD, 0, 0, 0, 190, 190, 120), bev=2))
    for k in range(13):
        w = 170 - k * 4
        box(m, B, 0, 0, 120 + k * 100, w, w, 100)
    for z, w in ((1420, 170), (1440, 160)): box(m, BD, 0, 0, z, w, w, 20)
    box(m, ST, 0, 0, 1460, 150, 150, 12)
    cut(m, lambda h: box(h, 0, 0, 0, 1300, 90, 90, 300))
    cyl(m, BD, 0, 0, 1472, 30, 50, 16)
    return save_f('SM_YF_Chimney', m, ['Brick', 'BrickDark', 'Stone'])

# ------------------------------------------------------------------ riveted boiler on a brick setting, firebox, gauges
def f_boiler():
    B, ST, IR, FI, BR, CU = range(6)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, B, 0, 0, 0, 380, 200, 120), bev=1))
    cyl(m, IR, -170, 0, 175, 85, 340, 32, pitch=-90)           # the shell, axis along X
    for x in range(-160, 171, 55):
        torus(m, IR, T(x, 0, 175, pitch=90), 86.5, 1.8, 36, 4)
        for k in range(24):
            a = k * math.tau / 24; ball(m, IR, x + 3, math.cos(a) * 87, 175 + math.sin(a) * 87, 1.6, steps=1)
    for x in (-170, 170): ball(m, IR, x, 0, 175, 85, s=(0.18, 1, 1), steps=3)
    cyl(m, IR, 60, 0, 255, 26, 30, 20); ball(m, IR, 60, 0, 285, 26, s=(1, 1, 0.5), steps=3)        # steam dome
    add(m, part(lambda t: box(t, IR, 200, 0, 20, 30, 120, 100), bev=2))                          # firebox front
    box(m, FI, 214, 0, 38, 4, 60, 34)                                                           # the glow behind the grate
    for z in (40, 50, 60, 70): box(m, IR, 216, 0, z, 3, 64, 3)
    add(m, part(lambda t: box(t, IR, 222, -40, 30, 6, 34, 50), bev=1))                          # door, swung open
    for y in (-30, 30):                                                                         # pressure gauges, brass
        cyl(m, IR, 140, y, 262, 2, 20, 8); cyl(m, BR, 128, y, 290, 11, 4, 24, pitch=90); cyl(m, CU, 132, y, 290, 9, 1, 24, pitch=90)
    cyl(m, BR, -60, 0, 260, 5, 40, 12); ball(m, BR, -60, 0, 302, 7)                              # safety valve
    cyl(m, CU, 60, 0, 300, 8, 120, 16)                                                          # steam main up to the header
    cyl(m, IR, -140, 0, 250, 24, 40, 20); cyl(m, IR, -140, 0, 290, 24, 400, 20, roll=-90)         # flue: up, then north through the wall to the chimney
    ball(m, IR, -140, 0, 290, 24)
    return save_f('SM_YF_Boiler', m, ['BrickDark', 'Stone', 'Iron', 'Fire', 'Brass', 'Copper'])

# ------------------------------------------------------------------ horizontal steam engine (the flywheel is its own piece)
def f_engine():
    PG, IR, BR, ST = range(4)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, ST, 0, 0, 0, 340, 120, 40), bev=2))
    add(m, part(lambda t: box(t, PG, -40, 0, 40, 240, 70, 30), bev=3))                            # bed plate
    cyl(m, PG, -170, 0, 110, 42, 90, 28, pitch=-90); add(m, part(lambda t: box(t, PG, -125, 0, 150, 70, 50, 30), bev=2))   # cylinder, valve chest
    for y in (-18, 18): box(m, IR, -20, y, 96, 130, 8, 28)                                         # crosshead guides
    cyl(m, IR, -80, 0, 110, 4, 125, 12, pitch=-90)                                                # piston rod
    box(m, IR, 40, 0, 100, 30, 26, 20)                                                            # crosshead
    for y in (-55, 55): add(m, part(lambda t, y=y: box(t, PG, 130, y, 40, 50, 24, 85), bev=2))   # main bearings
    cyl(m, IR, 130, -70, 135, 10, 140, 16, roll=90)                                               # crankshaft
    cyl(m, IR, 40, 0, 112, 5, 92, 12, pitch=-80)                                                  # connecting rod
    cyl(m, BR, -125, 0, 180, 3, 60, 10); ball(m, BR, -140, 0, 238, 6); ball(m, BR, -110, 0, 238, 6)   # governor
    cyl(m, BR, -125, 0, 240, 3, 12, 10)
    return save_f('SM_YF_Engine', m, ['PaintGreen', 'Iron', 'Brass', 'Stone'])

def f_flywheel():   # round its axle (along Y, the engine's crankshaft), centred at the origin
    IR, PR = range(2)
    m = unreal.DynamicMesh()
    t = unreal.DynamicMesh(); revolve(t, IR, 0, 0, -14, [(0, 0), (118, 0), (122, 3), (122, 25), (118, 28), (0, 28)], 48)
    cut(t, lambda h: cyl(h, 0, 0, 0, -30, 104, 60, 48))
    add(m, t, T(roll=90))
    cyl(m, IR, 0, -20, 0, 18, 40, 20, roll=90)
    for k in range(6):
        a = k * 60
        s = unreal.DynamicMesh(); box(s, IR, 52, 0, -5, 96, 10, 10); add(m, s, T(roll=90, yaw=0, pitch=a))
    box(m, PR, 110, -14, -3, 6, 28, 6)        # a painted mark so you can see it turn
    return save_f('SM_YF_Flywheel', m, ['Iron', 'PaintRed'])

# ------------------------------------------------------------------ line shaft (turns, along X) and its hangers (still)
SHAFT_Y, SHAFT_Z = 20.0, 420.0
PULLEYS = [(-560, 30), (-200, 26), (500, 22), (760, 40)]
def f_shaft():
    IR, LE = range(2)
    m = unreal.DynamicMesh()
    cyl(m, IR, -800, 0, 0, 4.5, 1640, 12, pitch=-90)
    for x, r in PULLEYS:
        t = unreal.DynamicMesh(); revolve(t, IR, 0, 0, -9, [(0, 0), (r, 0), (r + 1.5, 2), (r + 1.5, 16), (r, 18), (0, 18)], 28)
        cut(t, lambda h, r=r: cyl(h, 0, 0, 0, -20, r - 5, 40, 28))
        add(m, t, T(x, 0, 0, pitch=90))
        for k in range(4): s = unreal.DynamicMesh(); box(s, IR, 0, r / 2, -2, 4, r, 4); add(m, s, T(x, 0, 0, roll=k * 90 + 45))
        box(m, LE, x, 0, r - 0.5, 12, 6, 2)   # a scrap of leather tied on, to see it turn
    return save_f('SM_YF_Shaft', m, ['Iron', 'Leather'])

def f_hangers():
    IR, LE = range(2)
    m = unreal.DynamicMesh()
    for x in (-700, -380, -20, 380, 680):
        box(m, IR, x, SHAFT_Y, SHAFT_Z, 8, 8, EH - 30 - SHAFT_Z)
        add(m, part(lambda t, x=x: box(t, IR, x, SHAFT_Y, SHAFT_Z - 12, 18, 16, 22), bev=2))
    # belts from the pulleys down to the machines (flat leather), and the drive belt up from the flywheel
    # belts: shaft pulley -> the press's small gear, the conveyor's end roller, and up from the engine's flywheel
    for x, r, (ty, tz, tr) in ((-200, 26, (118, 100, 28)), (500, 22, (160, 85, 6)), (760, 40, (-160, 135, 122))):
        for s in (-1, 1):
            a = (SHAFT_Y + s * r, SHAFT_Z); b = (ty + s * tr, tz)
            dy, dz = b[0] - a[0], b[1] - a[1]
            t = unreal.DynamicMesh(); box(t, LE, 0, math.hypot(dy, dz) / 2, -0.4, 12, math.hypot(dy, dz), 0.8)
            m.append_mesh(t, T(x, a[0], a[1], roll=-math.degrees(math.atan2(dz, dy))))
    return save_f('SM_YF_Hangers', m, ['Iron', 'Leather'])

# ------------------------------------------------------------------ paper press (gears are their own pieces)
def f_press():
    PG, IR, BR, PA = range(4)
    m = unreal.DynamicMesh()
    for x in (-60, 60): add(m, part(lambda t, x=x: extrude(t, PG, [(-50, 0), (50, 0), (30, 160), (-30, 160)], 14, T(x - 7, 0, 0, roll=-90, yaw=90)), bev=2))
    add(m, part(lambda t: box(t, PG, 0, 0, 160, 150, 70, 20), bev=3))
    cyl(m, IR, 0, 0, 60, 6, 100, 12)                                     # the screw
    add(m, part(lambda t: box(t, IR, 0, 0, 60, 100, 60, 10), bev=1))     # platen
    add(m, part(lambda t: box(t, PG, 0, 0, 20, 110, 70, 12), bev=2))     # bed
    for k in range(6): box(m, PA, 0, 0, 32 + k * 2.2, 92, 54, 2)          # a stack of paper sheets
    for y, z in ((0, 100), (78, 100)): cyl(m, IR, -84, y, z, 5, 24, 12, pitch=-90)        # stub axles for the gear pair
    return save_f('SM_YF_Press', m, ['PaintGreen', 'Iron', 'Brass', 'Paper'])

def gear(name, R, teeth, thick, mat_names):   # round its axle (X), centred
    IR, PR = range(2)
    m = unreal.DynamicMesh()
    pts = []
    for k in range(teeth * 4):
        a = k * math.tau / (teeth * 4); r = R + (6 if (k % 4) in (1, 2) else 0)
        pts.append((math.cos(a) * r, math.sin(a) * r))
    t = unreal.DynamicMesh(); extrude(t, IR, pts, thick, T(-thick / 2, 0, 0, roll=-90, yaw=90))
    cut(t, lambda h: cyl(h, 0, -thick * 2, 0, 0, R * 0.62, thick * 4, 28, pitch=-90))
    add(m, t)
    cyl(m, IR, -thick / 2 - 4, 0, 0, R * 0.2, thick + 8, 16, pitch=-90)
    for k in range(5): s = unreal.DynamicMesh(); box(s, IR, 0, R * 0.4, -3, thick * 0.7, R * 0.5, 6); add(m, s, T(roll=k * 72))
    box(m, PR, 0, 0, R * 0.66, thick + 1, 6, 4)
    return save_f(name, m, mat_names)

# ------------------------------------------------------------------ guillotine paper cutter, conveyor
def f_cutter():
    PG, IR, ST, PA, RB = range(5)
    m = unreal.DynamicMesh()
    add(m, part(lambda t: box(t, PG, 0, 0, 0, 140, 90, 90), bev=3))
    add(m, part(lambda t: box(t, ST, 0, 0, 90, 150, 100, 6), bev=1))
    for x in (-70, 70): add(m, part(lambda t, x=x: box(t, PG, x, -40, 96, 14, 20, 110), bev=2))
    add(m, part(lambda t: box(t, IR, 0, -40, 160, 154, 16, 20), bev=1))
    box(m, ST, 0, -32, 150, 138, 2, 12)                                  # the blade
    cyl(m, IR, 82, -40, 170, 3, 50, 10, roll=90); ball(m, RB, 82, 10, 170, 6)
    for k in range(10): box(m, PA, -10, 10, 96 + k * 1.6, 100, 60, 1.4)
    return save_f('SM_YF_Cutter', m, ['PaintGreen', 'Iron', 'Steel', 'Paper', 'Rubber'])

def f_conveyor():   # along X, 600 long, belt top at 95
    PG, IR, RB = range(3)
    m = unreal.DynamicMesh()
    for y in (-38, 38): add(m, part(lambda t, y=y: box(t, PG, 0, y, 78, 600, 6, 14), bev=1))
    for x in range(-280, 281, 70):
        for y in (-36, 36): box(m, IR, x, y, 0, 6, 6, 78)
        box(m, IR, x, 0, 20, 6, 78, 5)
    for x in range(-290, 291, 25): cyl(m, IR, x, -34, 86, 4, 68, 10, roll=90)
    box(m, RB, 0, 0, 90, 600, 66, 2); box(m, RB, 0, 0, 80, 600, 66, 2)
    for x in (-300, 300): cyl(m, RB, x, -34, 85, 6, 68, 14, roll=90)
    return save_f('SM_YF_Conveyor', m, ['PaintGreen', 'Iron', 'Rubber'])

# ------------------------------------------------------------------ paper lanterns on drying racks
def lantern(m, red, ink, x, y, ztop, r=18, h=34):
    prof = [(0, 0), (r * 0.55, 0)]
    n = 9
    for k in range(n + 1):
        z = 2 + (h - 4) * k / n; s = math.sin(math.pi * (0.12 + 0.76 * k / n))
        prof.append((r * (0.55 + 0.45 * s) + (0.6 if k % 2 else 0), z))
    prof += [(r * 0.55, h), (0, h)]
    revolve(m, red, x, y, ztop - h - 3, prof, 20)
    for zz in (ztop - h - 4, ztop - 3): cyl(m, ink, x, y, zz, r * 0.6, 3, 16)
    cyl(m, ink, x, y, ztop, 0.4, 10, 4)

def f_racks():
    TB, LR, LC, INK, RP = range(5)
    rnd = random.Random(7); m = unreal.DynamicMesh()
    for k, x0 in enumerate((-820, -560, -300)):
        for x in (x0, x0 + 220):
            for y in (-560, -440): add(m, part(lambda t, x=x, y=y: box(t, TB, x, y, 0, 8, 8, 230), bev=0.8))
        for y in (-560, -440): box(m, TB, x0 + 110, y, 222, 236, 8, 8)
        for z, y in ((222, -560), (222, -440)):
            for i in range(5):
                lx = x0 + 22 + i * 44
                lantern(m, LR if rnd.random() < 0.55 else LC, INK, lx, y, z - 10, r=15 + rnd.uniform(-2, 3), h=30 + rnd.uniform(-3, 5))
        for y in (-560, -440): cyl(m, RP, x0, y, 216, 0.5, 220, 4, pitch=-90)
    return save_f('SM_YF_Racks', m, ['Timber', 'LanternRed', 'LanternCream', 'LanternInk', 'Rope'])

# ------------------------------------------------------------------ the foreman's office (glazed), clock (hands apart)
def f_office():
    TB, GL, DW, PA, BR, CF, ST = range(7)
    m = unreal.DynamicMesh()
    x0, x1, y0, y1, h = 560, HX, 250, HY, 260
    for x in range(int(x0), int(x1) + 1, 85): add(m, part(lambda t, x=x: box(t, TB, x, y0, 0, 8, 8, h), bev=0.8))
    for y in range(int(y0), int(y1) + 1, 87): add(m, part(lambda t, y=y: box(t, TB, x0, y, 0, 8, 8, h), bev=0.8))
    for z in (0, 100, h - 8): box(m, TB, (x0 + x1) / 2, y0, z, x1 - x0, 8, 8); box(m, TB, x0, (y0 + y1) / 2, z, 8, y1 - y0, 8)
    box(m, TB, (x0 + x1) / 2, y0, 8, x1 - x0, 4, 92); box(m, TB, x0, (y0 + y1) / 2 + 60, 8, 4, y1 - y0 - 120, 92)
    box(m, GL, (x0 + x1) / 2, y0, 108, x1 - x0, 1, h - 116); box(m, GL, x0, (y0 + y1) / 2, 108, 1, y1 - y0, h - 116)
    # desk, chair, filing cabinet, ledger
    add(m, part(lambda t: box(t, DW, 760, 470, 72, 150, 75, 5), bev=1))
    for x, y in ((692, 440), (828, 440), (692, 500), (828, 500)): box(m, DW, x, y, 0, 6, 6, 72)
    add(m, part(lambda t: box(t, DW, 790, 470, 40, 60, 70, 30), bev=1))
    box(m, PA, 740, 460, 77, 40, 28, 4); box(m, BR, 800, 450, 77, 10, 10, 14)
    add(m, part(lambda t: box(t, DW, 760, 380, 45, 42, 40, 5), bev=1))
    for x, y in ((744, 364), (776, 364), (744, 396), (776, 396)): box(m, DW, x, y, 0, 4, 4, 45)
    box(m, DW, 760, 362, 45, 42, 4, 45)
    add(m, part(lambda t: box(t, ST, 880, 300, 0, 40, 60, 130), bev=1))
    for z in (20, 55, 90): box(m, BR, 859, 300, z, 2, 14, 3)
    # wall clock on the brick pier between the east window and the office, facing into the hall (-X)
    cyl(m, DW, HX, CLOCK_Y, 330, 38, 10, 32, pitch=90)
    cyl(m, CF, HX - 10, CLOCK_Y, 330, 33, 2, 32, pitch=90)
    for k in range(12):
        a = k * math.tau / 12; box(m, DW, HX - 12, CLOCK_Y + math.cos(a) * 28, 330 + math.sin(a) * 28 - 2, 1, 2, 4 if k % 3 else 6)
    box(m, ST, HX - 4, CLOCK_Y, 372, 6, 4, 10)                                     # the iron hook it hangs from
    return save_f('SM_YF_Office', m, ['Timber', 'Glass', 'DarkWood', 'Paper', 'Brass', 'ClockFace', 'SteelDark'])

def f_hand(name, L, w):   # a clock hand pointing up (+Z) from its pivot, lying in the Y/Z plane
    m = unreal.DynamicMesh(); box(m, 0, 0, 0, -4, 1, w, L + 4); ball(m, 0, 0, 0, 0, 2.5)
    return save_f(name, m, ['LanternInk'])

# ------------------------------------------------------------------ enamel pendant lamps hanging from the trusses
LAMPS = [(-600, -400), (-600, 0), (-600, 400), (0, -400), (0, 0), (0, 400), (600, -400), (600, 0), (600, 400)]
def f_lamps():
    EN, EI, BU, IR = range(4)
    m = unreal.DynamicMesh()
    for x, y in LAMPS:
        zt = EH - 30; zb = 330
        cyl(m, IR, x, y, zb + 22, 0.6, zt - zb - 22, 6)
        revolve(m, EN, x, y, zb, [(0, 24), (6, 24), (10, 18), (30, 2), (32, 0), (31, -1), (9, 17), (5, 22), (0, 22)], 24)
        ball(m, BU, x, y, zb + 9, 6)
    return save_f('SM_YF_Lamps', m, ['Enamel', 'EnamelIn', 'Bulb', 'Iron'])

# ------------------------------------------------------------------ steam pipes along the north wall, valves
def f_pipes():
    CU, IR, PR = range(3)
    m = unreal.DynamicMesh()
    # heating line along the north wall, three drops to the radiators with red hand-wheels
    cyl(m, CU, -880, -560, 420, 7, 1180, 16, pitch=-90)
    for x in (-700, -300, 100):
        cyl(m, CU, x, -560, 300, 5, 120, 12); ball(m, CU, x, -560, 420, 8)
        cyl(m, IR, x, -560, 322, 7, 16, 12); cyl(m, IR, x, -560, 330, 2, 18, 8, roll=90)
        torus(m, PR, T(x, -540, 330, roll=90), 12, 1.4, 20, 6)
        box(m, PR, x, -540, 329, 24, 2, 2); box(m, PR, x, -540, 318, 2, 2, 24)
        add(m, part(lambda t, x=x: box(t, IR, x, -575, 120, 90, 20, 170), bev=2))           # radiator
        for k in range(8): cyl(m, IR, x - 39 + k * 11, -575, 125, 4, 160, 10)
    for x in range(-860, 300, 120): box(m, IR, x, -580, 405, 6, 40, 4)
    # steam main: from the boiler's dome along the hall to the engine's valve chest
    cyl(m, CU, -500, -250, 420, 8, 1005, 16, pitch=-90); ball(m, CU, -500, -250, 420, 9.5); ball(m, CU, 505, -250, 420, 9.5)
    cyl(m, CU, 505, -250, 180, 8, 240, 16)
    for x in range(-400, 505, 200): torus(m, IR, T(x, -250, 420, pitch=90), 9.5, 2.2, 16, 4); box(m, IR, x, -250, 428, 2, 2, 42)
    torus(m, IR, T(505, -250, 300), 9.5, 2.2, 16, 4)
    cyl(m, IR, 505, -250, 330, 2, 22, 8, roll=90); torus(m, PR, T(505, -228, 330, roll=90), 11, 1.4, 20, 6)
    box(m, PR, 505, -228, 329, 22, 2, 2); box(m, PR, 505, -228, 319, 2, 2, 22)
    return save_f('SM_YF_Pipes', m, ['Copper', 'Iron', 'PaintRed'])

# ------------------------------------------------------------------ the small things: crates, barrels, sacks, paper rolls, benches
# (the hand tools and the workbench clutter come from Blender; see work/blender/)
def f_stock():
    TB, ST, SK, PA, IR, DW = range(6)
    rnd = random.Random(9); m = unreal.DynamicMesh()
    def crate(x, y, z, s=60, yaw=0):
        t = unreal.DynamicMesh()
        for k in range(5): add(t, part(lambda tt, k=k: box(tt, TB, 0, -s / 2 + 6 + k * (s - 12) / 4, 0, s, (s - 12) / 4 - 1, s), bev=0.4))
        for e in (-1, 1):
            for z0 in (0, s - 6): box(t, DW, 0, e * (s / 2 - 3), z0, s + 2, 6, 6)
        m.append_mesh(t, T(x, y, z, yaw=yaw))
    for x, y, z, s, yw in ((-700, 520, 0, 60, 5), (-640, 520, 0, 60, -8), (-670, 520, 60, 60, 12), (-560, 540, 0, 50, 20), (380, -300, 0, 60, 0)): crate(x, y, z, s, yw)
    for x, y in ((-820, 420), (-820, 340), (-760, 380)):     # barrels
        revolve(m, TB, x, y, 0, [(0, 0), (26, 0), (30, 20), (31, 45), (30, 70), (26, 90), (0, 90)], 24)
        for z in (8, 30, 60, 82): torus(m, IR, T(x, y, z), 29.5 if 20 < z < 70 else 27.5, 1.2, 28, 4)
    for x, y in ((60, 540), (120, 545), (90, 500), (170, 530)):   # sacks of pulp
        add(m, part(lambda t, x=x, y=y: ball(t, SK, x, y, 26, 26, s=(1.0, 0.75, 1.1), steps=4), nz=2.0, freq=0.06, seed=x + y))
    for k, (x, y) in enumerate(((260, 520), (330, 520), (295, 480))):   # big rolls of paper
        z = 0 if k < 2 else 58
        cyl(m, PA, x, y, z + 30, 30, 120, 28, roll=-90)
        cyl(m, IR, x, y - 2, z + 30, 6, 124, 12, roll=-90)
    return save_f('SM_YF_Stock', m, ['Timber', 'Steel', 'Sack', 'Paper', 'Iron', 'DarkWood'])

FALL = {'floor': f_floor, 'walls': f_walls, 'glazing': f_glazing, 'roof': f_roof, 'doors': f_doors, 'chimney': f_chimney,
        'boiler': f_boiler, 'engine': f_engine, 'flywheel': f_flywheel, 'shaft': f_shaft, 'hangers': f_hangers,
        'press': f_press, 'gearA': lambda: gear('SM_YF_GearA', 46, 18, 10, ['Iron', 'PaintRed']), 'gearB': lambda: gear('SM_YF_GearB', 28, 11, 10, ['Iron', 'PaintRed']),
        'cutter': f_cutter, 'conveyor': f_conveyor, 'racks': f_racks, 'office': f_office,
        'entrance': f_entrance, 'handH': lambda: f_hand('SM_YF_HandH', 18, 3), 'handM': lambda: f_hand('SM_YF_HandM', 27, 2), 'lamps': f_lamps, 'pipes': f_pipes, 'stock': f_stock}

# where each piece stands in the hall (X, Y, Z in cm); pieces not listed sit at the origin
PLACE = {'SM_YF_Shaft': (0, SHAFT_Y, SHAFT_Z), 'SM_YF_Chimney': (-700, -HY - WT - 95, 0), 'SM_YF_Boiler': (-560, -250, 0),
         'SM_YF_Engine': (630, -250, 0), 'SM_YF_Flywheel': (760, -160, 135), 'SM_YF_Press': (-110, 40, 0),
         'SM_YF_GearA': (-202, 40, 100), 'SM_YF_GearB': (-202, 118, 100), 'SM_YF_Cutter': (-650, 80, 0),
         'SM_YF_Conveyor': (200, 160, 0), 'SM_YF_HandH': (HX - 12, CLOCK_Y, 330), 'SM_YF_HandM': (HX - 13, CLOCK_Y, 330)}
