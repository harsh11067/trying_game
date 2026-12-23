# Grandma's house (the khata): from the diorama scene YG_Grandma to a house you can walk into. Run inside Blender.
# Copies everything into its own scene YG_Khata, turned square to the axes with the origin on the floor in the middle of
# the house (Blender X along the front, -Y the front, Z up), cuts real openings for the two doors and five casements,
# then adds the thickness of the walls, a floor, a beamed ceiling, a partition with an archway and a whitewashed clay
# stove; hangs the doors on their own hinges, and writes ambient occlusion into the shell's vertex colours.
import bpy, bmesh, math, json, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
HOME = __import__('os').path.expanduser('~').replace('\\', '/')
OUT = HOME + '/yugure_blender/grandma/khata_raw.glb'
src = bpy.data.scenes['YG_Grandma']
old = bpy.data.scenes.get('YG_Khata')
if old:
    for o in list(old.objects): bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.scenes.remove(old)
S = bpy.data.scenes.new('YG_Khata')
A = Vector((-8.55, 0, 0)); ANG = math.radians(6.606)
HX, HY, FL = 6.3, 3.37, 1.5                       # half the footprint, the floor's height in the diorama
T = Matrix.Translation((-HX, -HY, -FL)) @ Matrix.Rotation(-ANG, 4, 'Z') @ Matrix.Translation(-A)
SKIP = ('Ground_Plane', 'Water_Foam')
parts = {}
for o in src.objects:
    if o.type != 'MESH' or o.name in SKIP: continue
    c = bpy.data.objects.new('K_' + o.name, o.data.copy()); c.data.transform(T @ o.matrix_world); S.collection.objects.link(c)
    parts[o.name] = c

# ---------------------------------------------------------------- the openings
#          wall, along0, along1, z0, z1
OPEN = [('F', -1.92, -1.00, 0.02, 2.15, 'door'), ('F', -5.21, -3.47, 1.08, 2.10, 'win'), ('F', 1.25, 2.14, 1.10, 2.13, 'win'), ('F', 4.01, 4.89, 1.10, 2.13, 'win'),
        ('E', 0.39, 1.32, 0.02, 2.08, 'door'), ('E', -2.25, -1.36, 1.08, 2.10, 'win')]
house = parts['House.001']; me = house.data; bm = bmesh.new(); bm.from_mesh(me)
mats = [m.name for m in me.materials]
SHEET = {i for i, n in enumerate(mats) if n in ('T_TileHouseWalls_C', 'T_TileHousePlanks_C', 'T_DecalMural1_C', 'T_DecalMural2_C', 'pasted__tileableWallPlanks4')}
def on_wall(f, w):
    if w == 'F': return all(abs(v.co.y + HY) < 0.09 for v in f.verts)
    return all(abs(v.co.x - HX) < 0.12 for v in f.verts)
gone = 0
for w, a0, a1, z0, z1, kind in OPEN:
    ax = Vector((1, 0, 0)) if w == 'F' else Vector((0, 1, 0))
    P = (lambda a, z: Vector((a, -HY, z))) if w == 'F' else (lambda a, z: Vector((HX, a, z)))
    for co, no in ((P(a0, 0), ax), (P(a1, 0), ax), (P(0, z0), Vector((0, 0, 1))), (P(0, z1), Vector((0, 0, 1)))):
        fs = [f for f in bm.faces if f.material_index in SHEET and on_wall(f, w)]
        g = list({e for f in fs for e in f.edges} | {v for f in fs for v in f.verts}) + fs
        bmesh.ops.bisect_plane(bm, geom=g, plane_co=co, plane_no=no, dist=1e-4)
    k = 0 if w == 'F' else 1; dead = []
    for f in bm.faces:
        if f.material_index in SHEET and on_wall(f, w):
            c = f.calc_center_median()
            if a0 < c[k] < a1 and z0 < c.z < z1: dead.append(f)
    gone += len(dead); bmesh.ops.delete(bm, geom=dead, context='FACES')
# the opaque panes of the casements, and the painted door leaves (hung again below)
leaf = {}
dead = []
for f in bm.faces:
    c = f.calc_center_median(); n = mats[f.material_index]
    if n in ('T_Unique_C', 'pasted__trim4') and f.calc_area() > 0.055 and 1.05 < c.z < 2.15 and (abs(c.y + HY) < 0.1 and abs(f.normal.y) > 0.9 or abs(c.x - HX) < 0.1 and abs(f.normal.x) > 0.9) and not (n == 'T_Unique_C' and f.calc_area() > 0.4): dead.append(f)
    if n == 'T_Trim3_C' and f.calc_area() > 1.2 and c.z < 1.5 and (on_wall(f, 'F') or on_wall(f, 'E')) and max(v.co.z for v in f.verts) > 1.9:
        leaf['F' if abs(c.y + HY) < 0.1 else 'E'] = ([v.co.copy() for v in f.verts], [l[bm.loops.layers.uv[0]].uv.copy() for l in f.loops]); dead.append(f)
print('cut', gone, 'panes+leaves', len(dead), list(leaf))
bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(me); bm.free()

# ---------------------------------------------------------------- materials for what is new
def mat(name, col=(0.8, 0.8, 0.8, 1), img=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = col; b.inputs['Roughness'].default_value = 0.9
    return m
M = {n: mat('KH_' + n) for n in ('Plaster', 'Floor', 'Ceiling', 'Beam', 'Clay', 'Soot', 'Glass', 'Brick')}
mural = bpy.data.materials['T_DecalMural1_C']
class Mesh:
    def __init__(s, name): s.n = name; s.v = []; s.f = []; s.uv = []; s.m = []; s.mats = []
    def quad(s, p, uv, m):
        if m not in s.mats: s.mats.append(m)
        i = len(s.v); s.v += [tuple(q) for q in p]; s.f.append(tuple(range(i, i + len(p)))); s.uv += uv; s.m.append(s.mats.index(m))
    # a rectangle from o spanned by a (length la) and b (length lb), cut into cells for the vertex shading
    def rect(s, o, a, b, m, cell=0.3, uvs=1.0, off=(0, 0)):
        o, a, b = Vector(o), Vector(a), Vector(b); la, lb = a.length, b.length; nu, nv = max(1, round(la / cell)), max(1, round(lb / cell))
        for i in range(nu):
            for j in range(nv):
                q = [(i / nu, j / nv), ((i + 1) / nu, j / nv), ((i + 1) / nu, (j + 1) / nv), (i / nu, (j + 1) / nv)]
                s.quad([o + a * x + b * y for x, y in q], [((off[0] + x * la) * uvs, (off[1] + y * lb) * uvs) for x, y in q], m)
    def box(s, c, h, m, cell=0.4, skip=''):
        x, y, z = c; a, b, d = h
        F = {'d': ((x - a, y + b, z - d), (2 * a, 0, 0), (0, -2 * b, 0)), 'u': ((x - a, y - b, z + d), (2 * a, 0, 0), (0, 2 * b, 0)), 'f': ((x - a, y - b, z - d), (2 * a, 0, 0), (0, 0, 2 * d)),
             'b': ((x + a, y + b, z - d), (-2 * a, 0, 0), (0, 0, 2 * d)), 'l': ((x - a, y + b, z - d), (0, -2 * b, 0), (0, 0, 2 * d)), 'r': ((x + a, y - b, z - d), (0, 2 * b, 0), (0, 0, 2 * d))}
        for k, (o, u, v) in F.items():
            if k not in skip: s.rect(o, u, v, m, cell, 1.0, (x * 0.37 + z, y * 0.73))
    def build(s):
        me = bpy.data.meshes.new(s.n); me.from_pydata(s.v, [], s.f)
        for m in s.mats: me.materials.append(m)
        me.polygons.foreach_set('material_index', s.m); l = me.uv_layers.new(name='map1'); l.data.foreach_set('uv', [c for u in s.uv for c in u]); me.update()
        o = bpy.data.objects.new(s.n, me); S.collection.objects.link(o); return o

W, CEIL, Z0 = 0.32, 2.82, 0.05                    # wall thickness, ceiling height, the floorboards' top
IX, IY = HX - W, HY - W
sh = Mesh('KH_Shell')
def wall(P, along, length, holes, m, z1=CEIL):
    # a wall in the plane P(a, z), a from 0 to length, facing the room, holes [(a0, a1, z0, z1)]
    xs = sorted({0, length, *[h[0] for h in holes], *[h[1] for h in holes]}); zs = sorted({Z0, z1, *[h[2] for h in holes], *[h[3] for h in holes]})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            cx, cz = (xs[i] + xs[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
            if any(h[0] < cx < h[1] and h[2] < cz < h[3] for h in holes): continue
            o = P(xs[i], zs[j]); sh.rect(o, P(xs[i + 1], zs[j]) - o, P(xs[i], zs[j + 1]) - o, m, 0.28, 1.0, (xs[i], zs[j]))
pl = M['Plaster']
fr = [(a0, a1, max(Z0, z0), z1) for w, a0, a1, z0, z1, k in OPEN if w == 'F']; ea = [(a0, a1, max(Z0, z0), z1) for w, a0, a1, z0, z1, k in OPEN if w == 'E']
wall(lambda a, z: Vector((IX - a, -IY, z)), 0, 2 * IX, [(IX - h[1], IX - h[0], h[2], h[3]) for h in fr], pl)            # front (faces +y)
wall(lambda a, z: Vector((-IX + a, IY, z)), 0, 2 * IX, [], pl)                                                            # back
wall(lambda a, z: Vector((-IX, -IY + a, z)), 0, 2 * IY, [], pl)                                                           # west
wall(lambda a, z: Vector((IX, IY - a, z)), 0, 2 * IY, [(IY - h[1], IY - h[0], h[2], h[3]) for h in ea], pl)             # east
# the reveals, splayed a little so more light comes in; wooden sills under the windows
for w, a0, a1, z0, z1, kind in OPEN:
    z0 = max(z0, Z0); Q = (lambda a, d, z: Vector((a, -HY + d, z))) if w == 'F' else (lambda a, d, z: Vector((HX - d, a, z)))
    for s0, s1, mm in ((Q(a0, 0.02, z0), Q(a0, 0.02, z1), pl), (Q(a1, 0.02, z1), Q(a1, 0.02, z0), pl), (Q(a0, 0.02, z1), Q(a1, 0.02, z1), pl), (Q(a1, 0.02, z0), Q(a0, 0.02, z0), M['Beam'])):
        o = s0; e = s1 - s0; d = Q(0, W, 0) - Q(0, 0.02, 0); sh.rect(o, d, e, mm, 0.3)
    if kind == 'win':
        c = Q((a0 + a1) / 2, W + 0.02, z0 + 0.012); h = ((a1 - a0) / 2 + 0.08, 0.07, 0.022) if w == 'F' else (0.07, (a1 - a0) / 2 + 0.08, 0.022); sh.box(c, h, M['Beam'], 1)
        g = Mesh('KH_Glass_%s_%d' % (w, round((a0 + a1) * 50))); o = Q(a0, 0.03, z0); g.quad([Q(a0, 0.03, z0), Q(a1, 0.03, z0), Q(a1, 0.03, z1), Q(a0, 0.03, z1)], [(0, 0), (1, 0), (1, 1), (0, 1)], M['Glass']); g.build()
sh.rect((-IX, -IY, Z0), (2 * IX, 0, 0), (0, 2 * IY, 0), M['Floor'], 0.28, 0.5)
sh.rect((-IX, IY, CEIL), (2 * IX, 0, 0), (0, -2 * IY, 0), M['Ceiling'], 0.4, 0.6)
sh.box((0, 0, CEIL - 0.13), (IX, 0.13, 0.12), M['Beam'], 0.5)                                # the great beam, and joists across it
for k in range(9): sh.box((-IX + 0.7 + k * (2 * IX - 1.4) / 8, 0, CEIL - 0.045), (0.07, IY, 0.055), M['Beam'], 0.6)
# skirting painted clay red, all round but the doorways
for x0, x1 in ((-IX, -1.95), (-0.97, IX)): sh.box(((x0 + x1) / 2, -IY + 0.012, 0.16), ((x1 - x0) / 2, 0.012, 0.11), M['Clay'], 0.4, 'b')
sh.box((0, IY - 0.012, 0.16), (IX, 0.012, 0.11), M['Clay'], 0.4); sh.box((-IX + 0.012, 0, 0.16), (0.012, IY, 0.11), M['Clay'], 0.4)
for y0, y1 in ((-IY, 0.36), (1.35, IY)): sh.box((IX - 0.012, (y0 + y1) / 2, 0.16), (0.012, (y1 - y0) / 2, 0.11), M['Clay'], 0.4)
# the partition, with an archway through to the bedroom
PX, PT, AY0, AY1, AZ = -2.95, 0.09, -1.95, -0.85, 1.72
R = (AY1 - AY0) / 2; N = 10; ym = (AY0 + AY1) / 2
arch = [(AY0, Z0)] + [(ym - R * math.cos(math.pi * i / N), AZ + R * 0.8 * math.sin(math.pi * i / N)) for i in range(N + 1)] + [(AY1, Z0)]
for sg in (1, -1):
    x = PX + sg * PT
    def face(p, uv=None):
        q = [(x, y, z) for y, z in (p if sg > 0 else p[::-1])]; sh.quad(q, [(c[1], c[2]) for c in q], pl)
    def grid(y0, y1, z0, z1):
        nu, nv = max(1, round((y1 - y0) / 0.28)), max(1, round((z1 - z0) / 0.28))
        for i in range(nu):
            for j in range(nv):
                a, b, c, d = y0 + (y1 - y0) * i / nu, y0 + (y1 - y0) * (i + 1) / nu, z0 + (z1 - z0) * j / nv, z0 + (z1 - z0) * (j + 1) / nv; face([(a, c), (b, c), (b, d), (a, d)])
    TOPZ = AZ + R * 0.8 + 0.12
    grid(-IY, AY0, Z0, TOPZ); grid(AY1, IY, Z0, TOPZ); grid(-IY, IY, TOPZ, CEIL)
    for i in range(1, N + 1): (y0, za), (y1, zb) = arch[i], arch[i + 1]; face([(y0, za), (y1, zb), (y1, TOPZ), (y0, TOPZ)])
for i in range(len(arch) - 1):
    (y0, z0), (y1, z1) = arch[i], arch[i + 1]; q = [(PX - PT, y0, z0), (PX - PT, y1, z1), (PX + PT, y1, z1), (PX + PT, y0, z0)][::-1]; sh.quad(q, [(c[0], c[1] + c[2]) for c in q], pl)

# ---------------------------------------------------------------- the stove (pich): a hearth block with an arched mouth
# to the room, the warm sleeping shelf over it against the back wall, the flue up through the ceiling
X0, X1, Y0, Y1 = -2.86, -0.75, 0.95, IY           # its footprint in the corner behind the partition
def bevelbox(name, x0, x1, y0, y1, z0, z1, m, r=0.05):
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1)
    for v in b.verts: v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    bmesh.ops.bevel(b, geom=b.edges[:], offset=r, segments=3, affect='EDGES', profile=0.5)
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
body = bevelbox('st', X0, X1, Y0 + 0.45, Y1, 0, 1.62, pl, 0.06); hearth = bevelbox('sh', X0, X1, Y0, Y1, 0, 0.82, pl, 0.05)
def prism(name, pts, y0, y1, m):
    b = bmesh.new(); f0 = [b.verts.new((x, y0, z)) for x, z in pts]; f1 = [b.verts.new((x, y1, z)) for x, z in pts]; b.faces.new(f0); b.faces.new(f1[::-1])
    for i in range(len(pts)): b.faces.new((f0[i], f1[i], f1[(i + 1) % len(pts)], f0[(i + 1) % len(pts)]))
    bmesh.ops.recalc_face_normals(b, faces=b.faces); me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); me.materials.append(m); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); return o
def archpts(cx, w, z0, zs, n=12): return [(cx - w, z0)] + [(cx - w * math.cos(math.pi * i / n), zs + w * 0.85 * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(cx + w, z0)]
mouth = prism('cut', archpts(-1.75, 0.34, 0.86, 1.02), Y0 + 0.2, Y0 + 1.35, M['Soot']); wood = prism('cut2', archpts(-1.75, 0.36, 0.1, 0.32), Y0 - 0.2, Y0 + 0.9, M['Soot'])
bpy.context.window.scene = S
def cut(o, by):
    m = o.modifiers.new('b', 'BOOLEAN'); m.object = by; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
    try: m.material_mode = 'TRANSFER'
    except Exception: pass
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
cut(body, mouth); cut(hearth, wood)
for o in (mouth, wood): bpy.data.objects.remove(o, do_unlink=True)
hood = bevelbox('hd', X0 + 0.32, X1 - 0.32, Y0 + 0.1, Y0 + 0.62, 1.5, 1.95, pl, 0.06)      # the smoke hood over the hearth, drawn in to the flue
for v in hood.data.vertices:
    if v.co.z > 1.7: v.co.x = -1.8 + (v.co.x + 1.8) * 0.55; v.co.y = Y0 + 0.55 + (v.co.y - Y0 - 0.55) * 0.6
flue = bevelbox('fl', -2.13, -1.47, Y0 + 0.28, Y0 + 0.86, 1.6, CEIL + 0.05, pl, 0.04)
step = bevelbox('sp', X1 - 0.02, X1 + 0.36, 1.75, Y1, 0, 0.44, pl, 0.04)                    # the bench beside it, to climb up by
arches = prism('ar', archpts(-1.75, 0.41, 0.84, 1.02)[::1] + archpts(-1.75, 0.345, 0.84, 1.02)[::-1], Y0 + 0.425, Y0 + 0.46, M['Clay'])
arches2 = prism('ar2', archpts(-1.75, 0.43, 0.06, 0.32) + archpts(-1.75, 0.365, 0.06, 0.32)[::-1], Y0 - 0.02, Y0 + 0.02, M['Clay'])
plate = bevelbox('ht', X0 + 0.02, X1 - 0.0, Y0 - 0.025, Y0 + 0.47, 0.815, 0.85, M['Brick'], 0.012)
stove = [body, hearth, hood, flue, step, arches, arches2, plate]
for o in stove:                                    # box-mapped, a metre to a tile
    me = o.data
    l = me.uv_layers.get('map1') or me.uv_layers.new(name='map1')
    for p in me.polygons:
        n = p.normal; k = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices: c = me.vertices[me.loops[li].vertex_index].co; l.data[li].uv = (c.y, c.z) if k == 0 else (c.x, c.z) if k == 1 else (c.x, c.y)
    for p in me.polygons: p.use_smooth = False
# flowers painted on it, from the house's own mural (the shutters' panels: a rose spray)
muf = [(p, [me.uv_layers[0].data[i].uv.copy() for i in p.loop_indices], [me.vertices[v].co.copy() for v in p.vertices]) for me in [house.data] for p in me.polygons if me.materials[p.material_index].name == 'T_DecalMural1_C' and p.area > 1.0]
print('mural panels', len(muf), [round(q[0].area, 1) for q in muf[:8]])
pa = Mesh('KH_Mural')
if muf:
    p, uv, co = max(muf, key=lambda q: q[0].area); us = [u.x for u in uv]; vs = [u.y for u in uv]; u0, u1, v0, v1 = min(us), max(us), min(vs), max(vs)
    q4 = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]; asp = (u1 - u0) / max(1e-6, v1 - v0)
    def paint(o, a, b): o, a, b = Vector(o), Vector(a), Vector(b); pa.quad([o, o + a, o + a + b, o + b], q4, mural)
    paint((X1 + 0.004, 1.5, 0.5), (0, 1.5, 0), (0, 0, 1.02)); paint((X0 + 0.02, -1.0 + Y0 + 1.448, 0.0), (0.0, 0, 0), (0, 0, 0))
    paint((IX - 0.004, -0.2 + 3.0, 1.0), (0, -1.3, 0), (0, 0, 0.88))
    paint((3.2 - 0.62, -IY + 0.004, 1.02), (0.0, 0, 0), (0, 0, 0))
for i in range(len(pa.f) - 1, -1, -1): pass
pa.build()

# ---------------------------------------------------------------- the doors, each on its own hinge (origin at the hinge line)
def door(name, w, lf):
    co, uv = lf; k = 0 if w == 'F' else 1; b = bmesh.new(); la = b.loops.layers.uv.new('map1'); off = Vector((0, 0.05, 0)) if w == 'F' else Vector((-0.05, 0, 0))
    def face(p, u):
        f = b.faces.new([b.verts.new(q) for q in p])
        for l, t in zip(f.loops, u): l[la].uv = t
    c0 = [c - off * 0.2 for c in co]; c1 = [c + off for c in co]; face(c0, uv); face(c1[::-1], uv[::-1]); n = len(co)
    for i in range(n): j = (i + 1) % n; face([c0[j], c0[i], c1[i], c1[j]], [uv[j], uv[i], uv[i] + (uv[i] - uv[j]) * 0, uv[j]])
    h = min(c[k] for c in co); org = Vector((h, co[0].y, 0)) if w == 'F' else Vector((co[0].x, h, 0))
    for v in b.verts: v.co -= org
    me = bpy.data.meshes.new(name); b.to_mesh(me); b.free(); me.materials.append(bpy.data.materials['T_Trim3_C']); o = bpy.data.objects.new(name, me); o.location = org; S.collection.objects.link(o)
    print(name, 'hinge', [round(v, 3) for v in org], 'width', round(max(c[k] for c in co) - h, 3))
door('KH_DoorFront', 'F', leaf['F']); door('KH_DoorTerrace', 'E', leaf['E'])

# ---------------------------------------------------------------- shading: the sky's share seen from each vertex of the room
shell = sh.build()
def join(name, obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]; bpy.ops.object.join(); obs[0].name = name; obs[0].data.name = name; return obs[0]
st = join('KH_Stove', stove)
b = bmesh.new(); b.from_mesh(st.data); bmesh.ops.triangulate(b, faces=[f for f in b.faces if len(f.verts) > 4])
long = [e for e in b.edges if e.calc_length() > 0.5]; bmesh.ops.subdivide_edges(b, edges=long, cuts=2, use_grid_fill=True); b.to_mesh(st.data); b.free()
V, F = [], []
for o in (shell, st):
    i = len(V); V += [v.co for v in o.data.vertices]; F += [tuple(i + v for v in p.vertices) for p in o.data.polygons]
FURN = json.load(open(HOME + '/yugure_blender/grandma/furniture.json')) if __import__('os').path.exists(HOME + '/yugure_blender/grandma/furniture.json') else []
for x, y, z, hx, hy, hz in FURN:                 # the bigger furniture, as boxes, so the floor and walls darken round it
    i = len(V); V += [Vector((x + a * hx, y + b_ * hy, z + c * hz)) for a in (-1, 1) for b_ in (-1, 1) for c in (-1, 1)]; F += [tuple(i + k for k in q) for q in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3))]
tree = BVHTree.FromPolygons(V, F); random.seed(3)
dirs = []
for i in range(56): z = 1 - (i + 0.5) / 56 * 1.0; r = math.sqrt(1 - z * z); a = i * 2.39996; dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
for o in (shell, st):
    me = o.data; col = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    for p in me.polygons:
        n = p.normal; q = n.to_track_quat('Z', 'Y')
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co; c = c + (p.center - c) * 0.06 + n * 0.012; t = 0
            for d in dirs:
                h = tree.ray_cast(c, q @ d, 1.6); t += (1 if h[0] is None else min(1, (h[3] / 1.6)) ** 0.8) * d.z
            k = min(1, t / sum(d.z for d in dirs) * 1.12) ** 1.15; col.data[li].color = (k, k, k, 1)

# ---------------------------------------------------------------- group what is left by what it is, and write it out
def grp(name, keys): 
    obs = [parts.pop(k) for k in list(parts) if keys(k)]
    if obs: return join(name, obs)
boat = grp('KH_Boat', lambda k: k in ('polySurface251.001', 'Paddle')); grp('KH_BoatShed', lambda k: k == 'polySurface252'); grp('KH_House', lambda k: k == 'House.001'); grp('KH_Tower', lambda k: k == 'Tower.001')
grp('KH_Stork', lambda k: k == 'Bird_and_Nest'); grp('KH_Cart', lambda k: k in ('Chumak_Viz',)); grp('KH_Things', lambda k: k in ('Table.001', 'Bench', 'Bread', 'Oksroshka', 'Borscht', 'Borscht_2', 'Banosh', 'Scythe', 'Axe_and_Log') or k.startswith('fish_'))
grp('KH_Sacks', lambda k: k.startswith('Sack')); grp('KH_WillowTrunk', lambda k: k == 'pasted__pCube55')
def matof(k): return parts[k].data.materials[0].name if parts[k].data.materials and parts[k].data.materials[0] else ''
def used(k): o = parts[k]; return {o.data.materials[p.material_index].name for p in o.data.polygons if o.data.materials[p.material_index]}
grp('KH_WillowLeaves', lambda k: any('Willow' in m for m in used(k))); grp('KH_Plants', lambda k: any('Plants' in m for m in used(k)))
print('left', [(k, matof(k), len(parts[k].data.polygons)) for k in parts][:30])
for k in list(parts): bpy.data.objects.remove(parts.pop(k), do_unlink=True)
for o in S.objects:                               # only the materials that are used
    me = o.data; us = sorted({p.material_index for p in me.polygons}); mm = [me.materials[i] for i in us]; ix = [us.index(p.material_index) for p in me.polygons]; me.materials.clear()
    for m in mm: me.materials.append(m)
    me.polygons.foreach_set('material_index', ix)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_active_scene=True, export_apply=True, export_yup=True, export_image_format='AUTO', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
print([(o.name, len(o.data.polygons), [round(v, 1) for v in o.dimensions]) for o in S.objects])
# the ground of the diorama in the same frame, half a metre apart (the terrain is shaped to it in layout.js)
g = src.objects['Ground_Plane']; t = BVHTree.FromPolygons([T @ g.matrix_world @ v.co for v in g.data.vertices], [tuple(p.vertices) for p in g.data.polygons])
H = []
for j in range(28):
    row = []
    for i in range(28):
        r = t.ray_cast(Vector((-8.5 + i, 8.5 - 1 - j + 0, 50)), Vector((0, 0, -1))); row.append(round(r[0].z, 2) if r[0] else None)
    H.append(row)
json.dump(H, open(HOME + '/yugure_blender/grandma/ground.json', 'w'))
