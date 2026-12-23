# The ships that pass the island, seen from the lighthouse gallery and through its telescope (run after lib.py,
# 02_pieces.py, lighthouse_room.py and tower_interior.py): a two-masted topsail schooner, a small coastal steamer
# and a fishing lugger with tan lug sails. Each is one mesh, origin on the waterline amidships, bow toward +X, Z
# up, cm. Hulls are lofted from stations (one vertex buffer each side); sails are flat panels (the game draws them
# double-sided). Seen from 0.5 to 2 km away: silhouettes first, then enough detail for the telescope.

def hull(m, L, B, fb, sheer_b, sheer_s, draft, mats, stern=0.0, entry=2.2, run=2.6, stripe=None, NS=28, NJ=9):
    """mats = (top, boot, deck, inner bulwark); stern = the transom's half-beam fraction (0: a pointed stern)"""
    TOP, BOOT, DECK, INB = mats
    def fu(u):
        if u >= 0: return max(0.0, 1 - u ** entry) ** 0.62
        return max(stern, (1 - (-u) ** run) ** 0.55) if u > -1 else stern
    zs = lambda u: fb + sheer_b * max(u, 0) ** 2 + sheer_s * max(-u, 0) ** 2
    zk = lambda u: -draft * (1 - 0.35 * max(u, 0) ** 3 - 0.2 * max(-u, 0) ** 4)
    us = [-1 + 2 * i / NS for i in range(NS + 1)]
    def sec(u, side):
        b = B / 2 * fu(u); out = []
        for j in range(NJ + 1):
            t = j / NJ
            out.append((u * L / 2, side * b * (1 - t ** 2.6), zs(u) + (zk(u) - zs(u)) * t))
        return out
    for side in (1, -1):
        rows = [sec(u, side) for u in us]
        by = {}
        for i in range(NS):
            for j in range(NJ):
                q = [rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]]
                zc = sum(p[2] for p in q) / 4; u = (us[i] + us[i + 1]) / 2
                k = BOOT if zc < 28 else TOP
                if stripe is not None and zs(u) - 30 < zc < zs(u) - 14: k = stripe
                if side > 0: q = q[::-1]                     # outward-facing (checked on the export: work/_wind.mjs)
                by.setdefault(k, []).append(q)
        for k, quads in by.items():
            vs, tris = [], []
            for q in quads:
                b0 = len(vs); vs.extend(unreal.Vector(*p) for p in q)
                tris.append(unreal.IntVector(b0, b0 + 1, b0 + 2)); tris.append(unreal.IntVector(b0, b0 + 2, b0 + 3))
            buf = unreal.GeometryScriptSimpleMeshBuffers(); buf.vertices = vs; buf.triangles = tris
            m.append_buffers_to_mesh(buf, k)
    # the deck, and the bulwarks (outside in the hull's colour, inside pale)
    lo, hi = [], []
    for u in us:
        b = B / 2 * fu(u) - 3; lo.append((u * L / 2, -b, zs(u) - 4)); hi.append((u * L / 2, b, zs(u) - 4))
    quad_strip(m, DECK, hi, lo)
    for side in (1, -1):
        a, b_, c, d = [], [], [], []
        for u in us:
            bb = B / 2 * fu(u)
            a.append((u * L / 2, side * bb, zs(u))); b_.append((u * L / 2, side * bb, zs(u) + 38))
            c.append((u * L / 2, side * (bb - 5), zs(u) - 4)); d.append((u * L / 2, side * (bb - 5), zs(u) + 38))
        if side > 0: quad_strip(m, TOP, b_, a); quad_strip(m, INB, c, d)
        else: quad_strip(m, TOP, a, b_); quad_strip(m, INB, d, c)
        quad_strip(m, INB, b_, d) if side > 0 else quad_strip(m, INB, d, b_)   # the cap rail
    if stern > 0:                                                    # the transom
        sb = sec(-1, 1); pts = [unreal.Vector(*p) for p in sb] + [unreal.Vector(p[0], -p[1], p[2]) for p in reversed(sb)]
        m.append_triangulated_polygon3d(O(TOP), T(), pts)
    return zs, fu

def sail(m, mat, pts):
    # a fan of triangles as a buffer: append_triangulated_polygon3d drops the material id (the sails came out in
    # slot 0, the hull's)
    buf = unreal.GeometryScriptSimpleMeshBuffers()
    buf.vertices = [unreal.Vector(*p) for p in pts]
    buf.triangles = [unreal.IntVector(0, k, k + 1) for k in range(1, len(pts) - 1)]
    m.append_buffers_to_mesh(buf, mat)

def line(m, mat, a, b, r=4.0): lean_cyl(m, mat, a, b, r, 4)

# ------------------------------------------------------------------ the schooner
def s_schooner():
    HB, BT, DK, WH, SL, WD, IR, VN = range(8)
    m = unreal.DynamicMesh(); L, B = 2400.0, 620.0
    zs, fu = hull(m, L, B, 150, 80, 45, 260, (HB, BT, DK, WH), stern=0.42, stripe=WH)
    dz = lambda x: zs(x / (L / 2))
    bow = (L / 2, 0, dz(L / 2) + 20)
    line(m, WD, bow, (L / 2 + 620, 0, dz(L / 2) + 160), 11)                                   # bowsprit
    masts = {'fore': (420.0, 2050.0), 'main': (-330.0, 2250.0)}
    heads = {}
    for k, (x, h) in masts.items():
        base = (x, 0, dz(x) - 4); top = (x - h * 0.05, 0, dz(x) + h)
        lean_cyl(m, VN, base, top, 15, 10)
        lean_cyl(m, VN, top, (top[0] - 30, 0, top[2] + 520), 7, 8)                            # topmast
        heads[k] = top
        for s in (-1, 1):                                                                     # shrouds
            for o in (-40, 40): line(m, IR, (x + o, s * B / 2 * fu(x / (L / 2)), dz(x) + 30), (top[0], s * 8, top[2] - 60))
    fx, fz = heads['fore'][0], dz(420)
    mx, mz = heads['main'][0], dz(-330)
    # mainsail on boom and gaff
    boom_end = (-1380.0, 0, mz + 170); gaff_throat = (-330 - 2250 * 0.05 * 0.72, 0, mz + 1620); gaff_peak = (-1180.0, 0, mz + 2060)
    line(m, VN, (-330, 0, mz + 150), boom_end, 10); line(m, VN, gaff_throat, gaff_peak, 8)
    sail(m, SL, [(-345, 0, mz + 160), boom_end, gaff_peak, gaff_throat])
    # foresail
    fb_end = (-250.0, 0, fz + 160); ft = (420 - 2050 * 0.05 * 0.7, 0, fz + 1450); fp = (-170.0, 0, fz + 1840)
    line(m, VN, (420, 0, fz + 140), fb_end, 9); line(m, VN, ft, fp, 7)
    sail(m, SL, [(405, 0, fz + 150), fb_end, fp, ft])
    # gaff topsails
    sail(m, SL, [gaff_throat, gaff_peak, (heads['main'][0] - 30, 0, heads['main'][2] + 480)])
    sail(m, SL, [ft, fp, (heads['fore'][0] - 30, 0, heads['fore'][2] + 460)])
    # jibs and staysail
    sprit = (L / 2 + 600, 0, dz(L / 2) + 155)
    sail(m, SL, [(L / 2 + 40, 0, dz(L / 2) + 60), (heads['fore'][0] + 10, 0, heads['fore'][2] - 80), (L / 2 - 120, 0, dz(L / 2) + 40)])
    sail(m, SL, [(L / 2 + 330, 0, dz(L / 2) + 110), (heads['fore'][0] + 20, 0, heads['fore'][2] + 200), (L / 2 + 60, 0, dz(L / 2) + 120)])
    sail(m, SL, [sprit, (heads['fore'][0] + 25, 0, heads['fore'][2] + 420), (L / 2 + 300, 0, dz(L / 2) + 150)])
    line(m, IR, sprit, (heads['fore'][0] + 25, 0, heads['fore'][2] + 460)); line(m, IR, (heads['fore'][0], 0, heads['fore'][2]), (heads['main'][0], 0, heads['main'][2] - 40))
    line(m, IR, (heads['main'][0] - 20, 0, heads['main'][2] + 300), (-L / 2 + 30, 0, dz(-L / 2) + 40))
    # deckhouse with a skylight, the wheel box, a boat on chocks
    add(m, part(lambda t: box(t, VN, -60, 0, dz(-60) - 4, 300, 230, 95), bev=3))
    add(m, part(lambda t: box(t, WH, -60, 0, dz(-60) + 91, 310, 240, 8), bev=2))
    add(m, part(lambda t: box(t, VN, -900, 0, dz(-900) - 4, 90, 110, 80), bev=2))
    t = unreal.DynamicMesh(); hull(t, 480, 150, 40, 12, 8, 35, (WH, WH, WD, WD), NS=10, NJ=4)
    m.append_mesh(t, T(150, 0, dz(150) + 30))
    return save_t('SM_YS_Schooner', m, ['HullBlack', 'Bootop', 'PaleWood', 'ShipWhite', 'Sail', 'Wood', 'Iron', 'Varnish'])

# ------------------------------------------------------------------ the coastal steamer
def s_steamer():
    HB, BT, DK, WH, FN, IR, BL, WN = range(8)
    m = unreal.DynamicMesh(); L, B = 3800.0, 720.0
    zs, fu = hull(m, L, B, 300, 130, 60, 340, (HB, BT, DK, WH), stern=0.5, entry=2.6, run=2.2)
    dz = lambda x: zs(x / (L / 2))
    # the midships house, the bridge above it with its windows, the wings
    x0 = 150.0; z0 = dz(x0) - 4
    add(m, part(lambda t: box(t, WH, x0, 0, z0, 1000, 520, 240), bev=4))
    add(m, part(lambda t: box(t, WH, x0 + 280, 0, z0 + 240, 360, 560, 210), bev=4))
    box(m, BL, x0 + 280 + 181, 0, z0 + 330, 2, 500, 70)                                       # the bridge windows
    for s in (-1, 1): box(m, BL, x0 + 280, s * 281, z0 + 330, 300, 2, 70)
    add(m, part(lambda t: box(t, WH, x0 + 280, 0, z0 + 450, 400, 760, 10), bev=2))          # bridge deck with wings
    for k in range(6): box(m, BL, x0 - 400 + k * 150, 261, z0 + 120, 60, 2, 50); box(m, BL, x0 - 400 + k * 150, -261, z0 + 120, 60, 2, 50)
    # the funnel: buff with a black top, a little raked
    fx = x0 - 200; ft = z0 + 240
    t = unreal.DynamicMesh(); cyl(t, 0, 0, 0, 0, 100, 560, 24); t.clear_material_i_ds(FN)
    m.append_mesh(t, T(fx, 0, ft, pitch=-6, s=(1.15, 0.85, 1)))
    t = unreal.DynamicMesh(); cyl(t, 0, 0, 0, 440, 103, 125, 24); t.clear_material_i_ds(BL)
    m.append_mesh(t, T(fx, 0, ft, pitch=-6, s=(1.15, 0.85, 1)))
    # ventilator cowls
    for (vx, vy) in ((x0 + 520, -170), (x0 + 520, 170), (fx - 300, 200)):
        cyl(m, WH, vx, vy, ft - 10, 22, 220, 10); ball(m, WH, vx + 15, vy, ft + 225, 34, s=(1, 1, 0.9))
    # masts with crosstrees, a derrick at the foremast
    for (mx, h) in ((1250.0, 1700.0), (-1150.0, 1500.0)):
        lean_cyl(m, IR, (mx, 0, dz(mx) - 4), (mx - 60, 0, dz(mx) + h), 12, 8)
        box(m, IR, mx - 50, 0, dz(mx) + h - 300, 14, 280, 10)
        for s in (-1, 1): line(m, IR, (mx, s * B / 2 * fu(mx / (L / 2)), dz(mx) + 30), (mx - 55, s * 6, dz(mx) + h - 280))
    line(m, IR, (L / 2 - 20, 0, dz(L / 2) + 30), (1250 - 60, 0, dz(1250) + 1680))
    line(m, IR, (1190, 0, dz(1250) + 1690), (-1150 - 60, 0, dz(-1150) + 1480))
    lean_cyl(m, IR, (1250, 0, dz(1250) + 150), (1700, 0, dz(1250) + 650), 8, 6)
    # lifeboats on their davits either side of the funnel
    for bx in (fx - 150, fx + 350):
        for s in (-1, 1):
            t = unreal.DynamicMesh(); hull(t, 560, 170, 50, 12, 10, 45, (WH, WH, WN, WN), NS=10, NJ=4)
            m.append_mesh(t, T(bx, s * 300, z0 + 300))
            for o in (-230, 230): line(m, IR, (bx + o, s * 300, z0 + 240), (bx + o, s * 300, z0 + 420), 5)
    # hatches fore and aft
    for hx in (850.0, -700.0): add(m, part(lambda t, hx=hx: box(t, WN, hx, 0, dz(hx) - 4, 360, 300, 70), bev=3))
    return save_t('SM_YS_Steamer', m, ['HullBlack', 'Bootop', 'PaleWood', 'ShipWhite', 'Funnel', 'Iron', 'Ink', 'Wood'])

# ------------------------------------------------------------------ the fishing lugger
def s_lugger():
    HL, BT, DK, IN, SL, WD, IR = range(7)
    m = unreal.DynamicMesh(); L, B = 1150.0, 390.0
    zs, fu = hull(m, L, B, 105, 55, 35, 160, (HL, BT, DK, IN), stern=0.0, entry=2.0, run=2.0)
    dz = lambda x: zs(x / (L / 2))
    for (x, h, top_lug, foot_lug) in ((390.0, 950.0, 300.0, 520.0), (-380.0, 700.0, 210.0, 380.0)):
        lean_cyl(m, WD, (x, 0, dz(x) - 4), (x - 25, 0, dz(x) + h), 10, 8)
        # a dipping lug: yard high and aslant, the foot out to the next spar
        yt = (x + 90, 0, dz(x) + h - 90); yp = (x - top_lug, 0, dz(x) + h + 120)
        line(m, WD, (x + 140, 0, dz(x) + h - 120), yp, 6)
        sail(m, SL, [(x + 120, 0, dz(x) + 60), (x - foot_lug, 0, dz(x) + 90), yp, (x + 140, 0, dz(x) + h - 120)])
    line(m, WD, (L / 2 - 20, 0, dz(L / 2) + 30), (L / 2 + 280, 0, dz(L / 2) + 60), 6)        # bumkin
    line(m, WD, (-L / 2 + 10, 0, dz(-L / 2) + 20), (-L / 2 - 240, 0, dz(-L / 2) + 40), 5)
    add(m, part(lambda t: box(t, WD, -40, 0, dz(-40) - 4, 160, 130, 45), bev=2))              # the fish hold hatch
    for k in range(4): cyl(m, IR, -200 + k * 40, 120, dz(-200) - 4, 14, 26, 8)               # baskets / buoys
    return save_t('SM_YS_Lugger', m, ['Varnish', 'Bootop', 'PaleWood', 'Tan', 'Tan', 'Wood', 'Iron'])

SALL = {'schooner': s_schooner, 'steamer': s_steamer, 'lugger': s_lugger}
