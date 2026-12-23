# The inside of the lighthouse tower (run after lib.py, 02_pieces.py and lighthouse_room.py, whose helpers it uses).
# The masonry shell is Blender's (work/blender/lh_tower.py, opened up by lh_interior.py); this is everything big
# that stands in it: the cast-iron spiral stair round its newel (which doubles as the tube the clockwork weight
# runs down), the brass wall rail, the sea-green dado that climbs with the stair, the top landing (the watch room)
# with its balustrade and the iron ladder up through the hatch into the lantern, the keeper's fold-down desk and
# stool, a wall cupboard, and on the ground floor the workbench and the oil rack. The small things (cans, lamps,
# the logbook, the clock, the telescope…) are Blender's (work/blender/tower_props.py).
# Frame: the tower axis, the floor inside (game local y 0.45) at Z = 0, cm. X = game local lx * 100, Y = game
# local (lz - 3.2) * 100 (Y toward the sea). Angles are Unreal's, measured from +X toward +Y; a Blender angle a is
# Unreal -a. The doorway from the house is at -90, the lantern door at -90, the hatch at 0, the top window at 40.
TROOT = '/Game/Yugure/Tower'
N, PER, RISE = 71, 16, 18.0                 # treads, treads to a turn, rise (cm)
U0, DU = -119.0, -22.5                      # the first tread's centre angle, the turn per tread
NEWEL = 12.0
WF = RISE * N                               # the landing, level with the last tread: 1278
CEIL = 1535.0                               # underside of the lantern floor
RI = lambda z: 190.0 - 33.0 * z / 1455.0    # the shaft's inner radius at height z (it tapers)
WIN = [(160.0, 265.0), (40.0, 555.0), (-80.0, 845.0), (160.0, 1135.0), (40.0, 1365.0)]   # (angle, centre z): 50 x 95 openings
LAND0, LAND1 = 94.75, -15.25                # the landing sector (from the stair's arrival round to the balustrade)
HATCH = (105.0, 0.0)                        # hatch centre (x, y); 60 across (x) by 78 (y)

def U(s): return U0 + DU * s                # angle at stair position s (tread units: tread i spans i-0.5 .. i+0.5)
def Z(s): return RISE * (s + 1)             # the stair's pitch line (a tread's top at its centre)
def P(a, r, z=0.0):
    t = math.radians(a); return (r * math.cos(t), r * math.sin(t), z)
def V(a, r, z=0.0): return unreal.Vector(*P(a, r, z))
def near_window(a, z0, z1, pad=10.0):
    for (wa, wz) in WIN:
        if abs((a - wa + 180) % 360 - 180) < 9.5 and z1 > wz - 48 - pad and z0 < wz + 48 + pad: return True
    return False

TNEW = {'Sail': ('#e8dfc8', 0.9, 0, 0), 'HullBlack': ('#1d1f24', 0.6, 0, 0), 'Funnel': ('#c79a3e', 0.6, 0, 0), 'ShipWhite': ('#e9e5da', 0.7, 0, 0),
        'Bootop': ('#8a2a22', 0.7, 0, 0), 'Tan': ('#8a4a2a', 0.95, 0, 0), 'Varnish': ('#7a4a22', 0.45, 0, 0)}
def tmats():
    base = unreal.load_asset(f'{ROOT}/Materials/M_YG_Base')
    for k, (hx, r, mt, g) in TNEW.items():
        name = f'MI_YG_{k}'; path = f'{ROOT}/Materials/{name}'
        if EAL.does_asset_exist(path): continue
        inst = AT.create_asset(name, f'{ROOT}/Materials', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
        MEL.set_material_instance_parent(inst, base)
        MEL.set_material_instance_vector_parameter_value(inst, 'Color', lin(hx))
        MEL.set_material_instance_scalar_parameter_value(inst, 'Roughness', r)
        MEL.set_material_instance_scalar_parameter_value(inst, 'Metallic', mt)
        MEL.set_material_instance_scalar_parameter_value(inst, 'Glow', g)
        EAL.save_asset(path, only_if_is_dirty=False)

def save_t(name, m, slots):
    # meshes built from raw buffers (the ship hulls, quad_strip bands) arrive without normals: compute them, split at
    # sharp edges (without this they lit as if they faced up)
    unreal.GeometryScript_Normals.compute_split_normals(m, unreal.GeometryScriptSplitNormalsOptions(), unreal.GeometryScriptCalculateNormalsOptions())
    finish(m)
    path = f'{TROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'bounds': bounds(m)}

def bar(m, mat, a, b, r, n=6): lean_cyl(m, mat, a, b, r, n)

def quad_strip(m, mat, lo, hi):
    """a ribbon through two matching rows of points (lists of (x, y, z)), as one buffer"""
    vs, tris = [], []
    for k in range(len(lo)):
        vs.append(unreal.Vector(*lo[k])); vs.append(unreal.Vector(*hi[k]))
    for k in range(len(lo) - 1):
        a, b, c, d = 2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 3
        tris.append(unreal.IntVector(a, c, b)); tris.append(unreal.IntVector(b, c, d))
    buf = unreal.GeometryScriptSimpleMeshBuffers(); buf.vertices = vs; buf.triangles = tris
    m.append_buffers_to_mesh(buf, mat)

def helix_path(s0, s1, step, rfn, zfn):
    pts = []
    s = s0
    while s <= s1 + 1e-6:
        pts.append(s); s += step
    tf = []
    for k, s in enumerate(pts):
        p = P(U(s), rfn(s), zfn(s))
        sa, sb = pts[max(0, k - 1)], pts[min(len(pts) - 1, k + 1)]
        pa, pb = P(U(sa), rfn(sa), zfn(sa)), P(U(sb), rfn(sb), zfn(sb))
        tx = unreal.Vector(pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2])
        tf.append(unreal.Transform(location=unreal.Vector(*p), rotation=unreal.MathLibrary.make_rot_from_xz(tx, unreal.Vector(0, 0, 1)), scale=unreal.Vector(1, 1, 1)))
    return tf

def circle2(r, n=8): return [unreal.Vector2D(math.cos(t) * r, math.sin(t) * r) for t in [k * math.pi * 2 / n for k in range(n)]]

# ------------------------------------------------------------------ the spiral stair, its rail and the dado
def t_stair():
    IR, BR = 0, 1
    m = unreal.DynamicMesh()
    for i in range(N):
        zt = Z(i); ro = RI(zt) - 2.5
        a_front, a_back = U(i - 0.5 - 0.08), U(i + 0.5)
        pts = [P(a_front, NEWEL)[:2], P(a_back, NEWEL)[:2]]
        for k in range(7):
            a = a_back + (a_front - a_back) * k / 6
            pts.append(P(a, ro)[:2])
        extrude(m, IR, pts, 4.5, T(0, 0, zt - 4.5))
        bar(m, IR, P(a_front, NEWEL + 2, zt - 1.4), P(a_front, ro - 1.5, zt - 1.4), 1.7)                 # nosing bead
        for f in (0.3, 0.55, 0.8):                                                                      # raised ribs (grip)
            a = a_back + (a_front - a_back) * f
            bar(m, IR, P(a, NEWEL + 8, zt + 0.2), P(a, ro - 6, zt + 0.2), 0.7, 4)
        bar(m, IR, P(U(i), NEWEL, max(3.0, zt - 34)), P(U(i), ro * 0.66, zt - 4.5), 1.9)                # cast bracket
        bar(m, IR, P(U(i), ro * 0.66, zt - 4.5), P(U(i), ro - 3, zt - 4.5), 1.2)
    # the newel: a cast base, the tube up to the lantern floor, brass collars each half turn
    revolve(m, IR, 0, 0, 0, [(0, 0), (22, 0), (22, 4), (18, 8), (15, 16), (NEWEL, 22), (0, 22)], 18)
    cyl(m, IR, 0, 0, 0, NEWEL, CEIL, 18)
    for i in range(0, N, 8): cyl(m, BR, 0, 0, Z(i) + 30, NEWEL + 1.4, 3.5, 18)
    revolve(m, IR, 0, 0, CEIL - 10, [(0, 0), (NEWEL, 0), (NEWEL + 10, 8), (NEWEL + 14, 10), (0, 10)], 18)
    # the brass wall rail on iron brackets, 92 above the pitch line, from the first tread to the landing
    rr = lambda s: RI(Z(s) + 92) - 7.0
    m.append_sweep_polygon(O(BR), T(), circle2(2.6, 10), helix_path(-0.5, N - 0.5, 0.25, rr, lambda s: Z(s) + 92), False, True, 1.0, 1.0, 0.0, 1.0)
    for i in range(0, N, 2):
        z = Z(i) + 92
        if near_window(U(i), z - 20, z + 10): continue
        bar(m, IR, P(U(i), RI(z) + 0.5, z - 6), P(U(i), rr(i), z - 1.5), 1.1, 5)
    return save_t('SM_YT_Stair', m, ['Iron', 'Brass'])

def t_dado():
    G, K = 0, 1
    m = unreal.DynamicMesh()
    def band(s0, s1, lo_fn, hi_fn, rad_off, mat):
        lo, hi, s, run = [], [], s0, []
        while s <= s1 + 1e-6:
            a = U(s); z0, z1 = lo_fn(s), hi_fn(s); r = RI((z0 + z1) / 2) - rad_off
            if near_window(a, z0, z1, 4.0):
                if len(lo) > 1: quad_strip(m, mat, lo, hi)
                lo, hi = [], []
            else:
                lo.append(P(a, r, z0)); hi.append(P(a, r, z1))
            s += 0.125
        if len(lo) > 1: quad_strip(m, mat, lo, hi)
    band(-0.5, N - 0.5, lambda s: max(0.0, Z(s) - 30), lambda s: Z(s) + 80, 0.6, G)
    band(-0.5, N - 0.5, lambda s: Z(s) + 80, lambda s: Z(s) + 83, 0.9, K)
    # the ground floor's dado where the first turn's band rides above it (round from the turn's middle to the door)
    s0 = (95.0 + 30) / RISE - 1
    sd = (-434.0 - U0) / DU
    band(s0, sd, lambda s: 0.0, lambda s: 95.0, 0.6, G)
    band(s0, sd, lambda s: 95.0, lambda s: 98.0, 0.9, K)
    return save_t('SM_YT_Dado', m, ['PaintGreen', 'Ink'])

# ------------------------------------------------------------------ the landing at the top: the watch room's floor
def t_landing():
    IR, BR, WD, RG = 0, 1, 2, 3
    m = unreal.DynamicMesh(); ro = RI(WF) - 1.0
    pts = [P(LAND0, NEWEL)[:2], P(LAND1, NEWEL)[:2]]                                # counter-clockwise, like the treads
    for k in range(13): pts.append(P(LAND1 + (LAND0 - LAND1) * k / 12, ro)[:2])
    extrude(m, IR, pts, 5.0, T(0, 0, WF - 5))
    for a in (LAND0 - 4, 40.0, LAND1 + 3):                                         # joists underneath
        bar(m, IR, P(a, NEWEL, WF - 9), P(a, ro - 2, WF - 9), 3.0, 4)
    bar(m, IR, P(LAND1 + 0.8, NEWEL, WF + 1.5), P(LAND1 + 0.8, ro - 1, WF + 1.5), 1.6, 5)   # the edge bead
    # the balustrade along the far edge (the drop onto the stair's last turn)
    eg = LAND1 + 2.5
    for r in (32.0, 82.0, 132.0):
        bar(m, IR, P(eg, r, WF), P(eg, r, WF + 95), 1.7)
        revolve(m, BR, *P(eg, r)[:2], WF + 95, [(0, 0), (2.6, 0), (2.8, 2), (0, 4)], 10)
    bar(m, BR, P(eg, NEWEL, WF + 97), P(eg, ro, WF + 97), 2.4, 10)
    for zz in (34.0, 64.0): bar(m, IR, P(eg, NEWEL, WF + zz), P(eg, ro, WF + zz), 1.2)
    # a rag rug in front of the desk
    rg = unreal.DynamicMesh(); ball(rg, 0, 0, 0, 0, 40, s=(1.5, 1.0, 0.03), steps=6)
    rg.clear_material_i_ds(RG); m.append_mesh(rg, T(*P(62.0, 95.0, WF + 0.6), yaw=152))
    # the ladder: iron, steep, from the landing up through the hatch; its stringers run on as hand-holds
    hx = HATCH[0]; foot_y, top_y, top_z = 34.0, -39.0, CEIL + 15.0
    for x in (hx - 25, hx + 25):
        bar(m, IR, (x, foot_y, WF), (x, top_y, top_z), 2.2)
        bar(m, IR, (x, top_y, top_z), (x, top_y + 2, top_z + 78), 2.2)
    bar(m, IR, (hx - 25, top_y + 2, top_z + 78), (hx + 25, top_y + 2, top_z + 78), 2.2)
    for k in range(1, 11):
        f = k / 10.6; y = foot_y + (top_y - foot_y) * f; z = WF + (top_z - WF) * f
        bar(m, IR, (hx - 25, y, z), (hx + 25, y, z), 1.5)
    return save_t('SM_YT_Landing', m, ['Iron', 'Brass', 'Wood', 'RugC'])

# ------------------------------------------------------------------ the keeper's fold-down desk, stool and cupboard
def t_watch():
    WD, DW, IR, PG, BR = 0, 1, 2, 3, 4
    m = unreal.DynamicMesh()
    def at(a, r): return P(a, r)
    # desk: a flap on iron brackets against the wall, pigeonholes above (centred at 70 deg)
    a = 70.0; rw = RI(WF + 76); cx, cy, _ = at(a, rw - 22); yaw = a + 90
    t = unreal.DynamicMesh()
    add(t, part(lambda q: box(q, WD, 0, 0, 74, 68, 42, 3.5), bev=0.6))
    box(t, DW, 0, 19, 64, 66, 3, 10)                                   # the apron along the wall
    for x in (-26, 26):
        bar(t, IR, (x, 19, 40), (x, -10, 73), 1.3); bar(t, IR, (x, 19, 40), (x, 19, 73), 1.3)
    box(t, DW, 0, 17, 112, 64, 14, 2.5); box(t, DW, 0, 17, 150, 64, 14, 2.5)          # pigeonholes
    for x in (-31, -10, 10, 31): box(t, DW, x, 17, 112, 2, 14, 40)
    box(t, DW, 0, 23.5, 112, 64, 1.5, 40)
    m.append_mesh(t, T(cx, cy, WF, yaw=yaw - 180))
    # the stool: round seat, three splayed legs, a rung
    sx, sy, _ = at(a, rw - 40)                      # tucked in under the flap: the landing is narrow, he has to get past
    s = unreal.DynamicMesh()
    add(s, part(lambda q: cyl(q, WD, 0, 0, 44, 17, 4, 20), bev=0.8))
    for k in range(3):
        b = math.radians(k * 120 + 20)
        bar(s, WD, (math.cos(b) * 19, math.sin(b) * 19, 0), (math.cos(b) * 11, math.sin(b) * 11, 44), 1.7)
        bar(s, WD, (math.cos(b) * 16, math.sin(b) * 16, 14), (math.cos(b + 2.094) * 16, math.sin(b + 2.094) * 16, 14), 0.9)
    m.append_mesh(s, T(sx, sy, WF, yaw=15))
    # the wall cupboard (sea-green, panelled doors, brass knobs) at 87 deg, above head-height of the stair's arrival
    a2 = 87.0; rw2 = RI(WF + 150); qx, qy, _ = at(a2, rw2 - 13)
    c = unreal.DynamicMesh()
    add(c, part(lambda q: box(q, PG, 0, 0, 118, 52, 24, 78), bev=0.8))
    for x in (-12.6, 12.6):
        add(c, part(lambda q, x=x: box(q, PG, x, -12.6, 124, 23, 1.6, 66), bev=0.4))
        bar(c, BR, (x - math.copysign(8, x), -14.5, 157), (x - math.copysign(8, x), -16.5, 157), 1.3)
    add(c, part(lambda q: box(q, DW, 0, 0, 196, 58, 28, 4), bev=0.6))
    m.append_mesh(c, T(qx, qy, WF, yaw=a2 + 90 - 180))
    return save_t('SM_YT_Watch', m, ['PaleWood', 'Wood', 'Iron', 'PaintGreen', 'Brass'])

# ------------------------------------------------------------------ ground floor: workbench and oil rack
def t_ground():
    WD, DW, IR, PG = 0, 1, 2, 3
    m = unreal.DynamicMesh()
    # the workbench against the wall at -40: thick top, four legs, a shelf, a back board, the vice
    a = -40.0; rw = RI(85); cx, cy, _ = P(a, rw - 27)
    w = unreal.DynamicMesh()
    add(w, part(lambda q: box(q, WD, 0, 0, 80, 104, 50, 6), bev=0.8, nz=0.15, freq=0.1))
    for x in (-46, 46):
        for y in (-20, 20): add(w, part(lambda q, x=x, y=y: box(q, DW, x, y, 0, 7, 7, 80), bev=0.5))
    add(w, part(lambda q: box(q, DW, 0, 0, 16, 96, 44, 3), bev=0.4))
    add(w, part(lambda q: box(q, DW, 0, 24, 86, 104, 3, 52), bev=0.4))
    for x in (-40, -25, -10, 20, 34): cyl(w, IR, x, 20, 116, 0.8, 5, 6, pitch=90)     # tool pegs
    box(w, IR, 52, -20, 80, 10, 14, 8); box(w, IR, 52, -30, 86, 10, 6, 10); box(w, IR, 52, -10, 86, 10, 6, 10)
    bar(w, IR, (40, -26, 91), (66, -26, 91), 1.1)                                        # the vice and its bar
    m.append_mesh(w, T(cx, cy, 0, yaw=a + 90 - 180))
    # the oil rack at 5: an iron frame painted sea-green, three slatted shelves
    a2 = 5.0; rw2 = RI(75); qx, qy, _ = P(a2, rw2 - 20)
    r = unreal.DynamicMesh()
    for x in (-38, 38):
        for y in (-15, 15): box(r, PG, x, y, 0, 3, 3, 150)
    for z in (8.0, 62.0, 116.0):
        for y in (-12, -4, 4, 12): box(r, DW, 0, y, z, 78, 6, 2.5)
        box(r, PG, 0, -15, z - 4, 78, 2, 4); box(r, PG, 0, 15, z - 4, 78, 2, 4)
    m.append_mesh(r, T(qx, qy, 0, yaw=a2 + 90 - 180))
    return save_t('SM_YT_Ground', m, ['Wood', 'DarkWood', 'Iron', 'PaintGreen'])

TALL = {'stair': t_stair, 'dado': t_dado, 'landing': t_landing, 'watch': t_watch, 'ground': t_ground}
