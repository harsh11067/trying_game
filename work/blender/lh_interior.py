# The tower made walkable (run inside Blender after lh_lib.py's scene exists, i.e. with the finished lighthouse
# scene loaded): the stair now comes from Unreal (work/unreal/tower_interior.py), so this only opens the shell.
#   cut()     once: the old ceiling under the lantern and the solid lantern floor come out of LH_Tower; the low
#             door in the lantern's parapet and everything in its bay up to the new door head come out of
#             LH_Lantern (faces deleted, so the baked occlusion of what remains still fits)
#   build()   LH_Topfloor: the shaft's inner wall carried up from the top of the masonry to the lantern floor, the
#             lantern floor as a slab with the ladder hatch (iron coaming, the lid standing open); LH_Doorway: a
#             full-height lantern door (jambs, head, threshold, the panelled and glazed leaf folded back inside);
#             LH_Glazing rebuilt round the doorway.
# Blender angles (from +X toward +Y about the tower axis): the house door 90, the lantern door 90, the hatch 0.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
DA, DW = math.radians(90), 0.25            # lantern door: centre angle, half-width (rad)
DH = DECK + 1.9                            # door head
H0, H1 = DECK + 0.95, DECK + 0.95 + 2.3    # glazing from H0 to H1 (lh_lantern.py)
HATCH = dict(r=1.05, a=0.0, rad=0.6, tan=0.78)
SLAB = 0.15

def ang(x, y): return math.atan2(y - TY, x - TX)
def dang(a, b): return math.atan2(math.sin(a - b), math.cos(a - b))

def cut():
    out = {}
    tw = bpy.data.objects['LH_Tower']
    if not tw.get('interior_cut'):
        bm = bmesh.new(); bm.from_mesh(tw.data); kill = []
        for f in bm.faces:
            zs = [v.co.z for v in f.verts]; rs = [math.hypot(v.co.x - TX, v.co.y - TY) for v in f.verts]
            if max(abs(z - ZT) for z in zs) < 0.006 and max(rs) <= RI(ZT) + 0.03: kill.append(f)          # the old ceiling
            elif max(abs(z - DECK) for z in zs) < 0.006 and max(rs) <= LR + 0.06: kill.append(f)        # the solid lantern floor
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(tw.data); bm.free(); tw.data.update()
        tw['interior_cut'] = 1; out['tower'] = len(kill)
    la = bpy.data.objects['LH_Lantern']
    if not la.get('interior_cut'):
        bm = bmesh.new(); bm.from_mesh(la.data); kill = []
        for f in bm.faces:
            c = f.calc_center_median(); r = math.hypot(c.x - TX, c.y - TY)
            if DECK - 0.02 < c.z < DH + 0.04 and LR - 0.3 < r < LR + 0.3 and abs(dang(ang(c.x, c.y), DA)) < DW: kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context='FACES'); bm.to_mesh(la.data); bm.free(); la.data.update()
        la['interior_cut'] = 1; out['lantern'] = len(kill)
    return out

def build():
    clear('LH_Topfloor'); clear('LH_Doorway'); clear('LH_Glazing')
    # --- the top floor: inner wall above the masonry, the lantern floor slab with the hatch
    tf = MB('LH_Topfloor')
    tf.cyl('Granite', (TX, TY, DECK - SLAB), LR + 0.05, SLAB, 48)       # a closed slab: the cut needs a solid
    o = tf.build(smooth_deg=20)
    rw = MB('LH_TopfloorWall')
    ri = RI(ZT) - 0.004
    rw.lathe('PlasterIn', [(ri, ZT - 0.03), (ri, DECK - SLAB)], 48, (TX, TY, 0), flip=True)
    rwo = rw.build(smooth_deg=20)
    hx, hy = TX + math.cos(HATCH['a']) * HATCH['r'], TY + math.sin(HATCH['a']) * HATCH['r']
    boolean_cut(o, [((hx, hy, DECK - SLAB / 2), (HATCH['rad'], HATCH['tan'], SLAB * 3), HATCH['a'])])
    me = o.data
    if 'LH_PlasterIn' not in [m.name for m in me.materials]: me.materials.append(M['PlasterIn'])
    pi = [m.name for m in me.materials].index('LH_PlasterIn')
    for p in me.polygons:
        if p.normal.z < -0.9 and p.center.z < DECK - SLAB + 0.01: p.material_index = pi      # the ceiling seen from the landing
    # the hatch: an iron coaming round the opening, the lid standing open against its outer edge
    hc = MB('LH_TopfloorIron')
    ca, sa = math.cos(HATCH['a']), math.sin(HATCH['a'])
    R2 = lambda dx, dy: (hx + ca * dx - sa * dy, hy + sa * dx + ca * dy)
    w, d = HATCH['rad'], HATCH['tan']
    for (dx, dy, sx, sy) in ((-w / 2 - 0.02, 0, 0.04, d + 0.08), (w / 2 + 0.02, 0, 0.04, d + 0.08), (0, -d / 2 - 0.02, w + 0.08, 0.04), (0, d / 2 + 0.02, w + 0.08, 0.04)):
        x, y = R2(dx, dy); hc.box('Iron', (x, y, DECK + 0.03), (sx, sy, 0.06), HATCH['a'])
    x, y = R2(w / 2 + 0.06, 0); hc.box('Iron', (x, y, DECK + 0.37), (0.025, d, 0.7), HATCH['a'])           # the lid, up
    for dy in (-0.25, 0.25):
        x, y = R2(w / 2 + 0.04, dy); hc.box('Brass', (x, y, DECK + 0.07), (0.05, 0.06, 0.06), HATCH['a'])  # hinges
    x, y = R2(w / 2 + 0.035, 0); hc.box('Brass', (x, y, DECK + 0.6), (0.03, 0.14, 0.03), HATCH['a'])         # the ring pull
    hio = hc.build(smooth_deg=30)
    # join the iron into the top floor object
    bpy.context.window.scene = scene()
    for x_ in scene().objects: x_.select_set(False)
    hio.select_set(True); rwo.select_set(True); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()
    # --- the lantern doorway
    dw = MB('LH_Doorway')
    for s in (-1, 1):
        a = DA + s * DW
        dw.box('White', (TX + math.cos(a) * (LR - 0.05), TY + math.sin(a) * (LR - 0.05), (DECK + DH) / 2), (0.2, 0.12, DH - DECK), a)
    dw.lathe('White', [(LR - 0.16, DH), (LR + 0.06, DH), (LR + 0.06, DH + 0.12), (LR - 0.16, DH + 0.12), (LR - 0.16, DH)], 6, (TX, TY, 0), a0=DA - DW - 0.03, a1=DA + DW + 0.03)
    dw.lathe('Granite', [(LR - 0.18, DECK + 0.025), (LR + 0.12, DECK + 0.025)], 6, (TX, TY, 0), a0=DA - DW, a1=DA + DW)   # threshold
    # the leaf, folded back inside against the parapet: a chord from the hinge (the +DW jamb) round toward 90+DW+0.53
    a0 = DA + DW + 0.02; a1 = a0 + 0.53; rr = LR - 0.16
    p0 = Vector((TX + math.cos(a0) * rr, TY + math.sin(a0) * rr, 0)); p1 = Vector((TX + math.cos(a1) * rr, TY + math.sin(a1) * rr, 0))
    mid = (p0 + p1) / 2; dirv = (p1 - p0); L = dirv.length; rot = math.atan2(dirv.y, dirv.x)
    nrm = Vector((-dirv.y, dirv.x, 0)).normalized()
    if nrm.dot(Vector((TX, TY, 0)) - mid) < 0: nrm = -nrm          # toward the axis
    mid = mid + nrm * 0.02
    hgt = DH - DECK - 0.04
    dw.box('Paint', (mid.x, mid.y, DECK + 0.02 + 0.45), (L, 0.04, 0.9), rot)                      # lower panels
    for fz in (DECK + 0.02 + 0.92, DECK + 0.02 + hgt - 0.04):
        dw.box('Paint', (mid.x, mid.y, fz), (L, 0.045, 0.07), rot)                                  # rails
    for t in (-0.5, 0.0, 0.5):
        q = mid + dirv.normalized() * (L / 2 - 0.035) * (t * 2 if t else 0)
        dw.box('Paint', (q.x, q.y, DECK + 0.02 + (0.92 + hgt) / 2), (0.06 if t else 0.03, 0.045, hgt - 0.92), rot)   # stiles, glazing bar
    dw.box('Glass', (mid.x, mid.y, DECK + 0.02 + (0.92 + hgt) / 2), (L - 0.07, 0.01, hgt - 0.96), rot)
    for t in (-0.3, 0.3):
        q = mid + dirv.normalized() * L * t + nrm * 0.03
        dw.box('Paint', (q.x, q.y, DECK + 0.47), (L * 0.32, 0.015, 0.7), rot)                       # raised panels
    q = mid - dirv.normalized() * (L / 2 - 0.08) + nrm * 0.035
    dw.box('Brass', (q.x, q.y, DECK + 0.98), (0.03, 0.04, 0.1), rot)                                 # latch
    dw.build(smooth_deg=30)
    # --- the glazing, now with the doorway: full ring above the door head, and below it everywhere but the bay
    gz = MB('LH_Glazing')
    gz.lathe('Glass', [(LR - 0.015, DH + 0.12), (LR - 0.015, H1)], 32, (TX, TY, 0))
    gz.lathe('Glass', [(LR - 0.015, H0), (LR - 0.015, DH + 0.12)], 30, (TX, TY, 0), a0=DA + DW, a1=DA - DW + TAU)
    gz.build(smooth_deg=5)
    return {n: len(bpy.data.objects[n].data.polygons) for n in ('LH_Topfloor', 'LH_Doorway', 'LH_Glazing')}
