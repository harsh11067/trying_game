# The soft and small things of the houses (run inside Blender): its own scene 'YG_HomeProps', metres, Z up, front facing -Y (the
# game's +z). Each object has its origin where it hangs or stands.
#   HP_Clock / HP_Pendulum / HP_HandH / HP_HandM   an eight-day wall clock: hexagonal dial case over a glazed drop box
#   HP_Sheet HP_TowelA HP_TowelB HP_Case           washing, let fall as cloth from its pegs (Blender's cloth solver)
#   HP_Pegs                                        one clothes peg
#   HP_Rug                                         a woven rug with a worn, rucked edge and knotted fringes (UV 0..1 over the weave)
#   HP_Fleece                                      a sheepskin's outline as a gently rumpled hide; UV.x = 0 at the edge .. 1 inside
#   HP_Board                                       a paper-maker's drying board with two sheets of washi curling off it
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
import random
OUTH = r"C:\Users\kumar\yugure_blender\home"
materials()
for k, c, r in (('DarkWood', '#4a3324', 0.6), ('PaleWood', '#8d6c4c', 0.7), ('ClockFace', '#e9dfc6', 0.5), ('Ink', '#1d1a18', 0.7), ('Linen', '#e6dfcf', 0.95), ('Indigo', '#2c3f5c', 0.95), ('Weave', '#a08060', 0.95), ('Fleece', '#e4dac6', 1.0), ('Paper', '#d8ccb0', 0.9)): M[k] = mat('LH_' + k, srgb(c), r)
def scene(): return bpy.data.scenes.get('YG_HomeProps') or bpy.data.scenes.new('YG_HomeProps')

def clock():
    for n in ('HP_Clock', 'HP_Pendulum', 'HP_HandH', 'HP_HandM'): clear(n)
    t = MB('HP_Clock'); R0, CZ = 0.155, 0.0
    def ring(key, r0, r1, y0, y1, seg=8, ph=math.pi / 8):            # an octagonal moulding round the dial
        P = [[t.bm.verts.new((math.cos(TAU * k / seg + ph) * r, y, CZ + math.sin(TAU * k / seg + ph) * r)) for k in range(seg)] for r, y in ((r1, y0), (r1, y1 + 0.012), (r1 - 0.012, y1), (r0 + 0.012, y1 + 0.004), (r0, y1 + 0.014), (r0, y0))]
        fs = []
        for a, b in zip(P, P[1:]):
            for k in range(seg): fs.append(t.bm.faces.new([a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]]))
        t._tag(fs, key)
    ring('DarkWood', 0.118, R0, 0.0, -0.085)
    t.cyl('ClockFace', (0, -0.06, CZ), 0.121, 0.004, 40, axis='Y'); t.lathe('Brass', [(0.112, -0.004), (0.121, 0.0), (0.121, 0.008), (0.115, 0.01), (0.110, 0.004)], 40)
    bmesh.ops.transform(t.bm, matrix=Matrix.Translation((0, -0.068, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'X'), verts=list({v for f in t.bm.faces if f.material_index == t.mi('Brass') for v in f.verts}))
    for i in range(60):
        a = TAU * i / 60; big = i % 5 == 0; r = 0.1 if big else 0.104; s = (0.006 if i % 15 == 0 else 0.0038, 0.0012, 0.017) if big else (0.0013, 0.0012, 0.006)
        m = Matrix.Translation((math.sin(a) * r, -0.0652, math.cos(a) * r)) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Diagonal((*s, 1)); q = bmesh.ops.create_cube(t.bm, size=1, matrix=m); t._tag(list({f for v in q['verts'] for f in v.link_faces}), 'Ink')
    # the drop box: sides, back, sill with a turned knob; its front open for the pendulum to be seen
    w, z0, z1 = 0.19, -0.42, -0.13
    t.box('DarkWood', (0, -0.006, (z0 + z1) / 2), (w, 0.012, z1 - z0))
    for s in (-1, 1): t.box('DarkWood', (s * (w / 2 - 0.007), -0.04, (z0 + z1) / 2), (0.014, 0.08, z1 - z0)); t.box('DarkWood', (s * (w / 2 - 0.016), -0.082, (z0 + z1) / 2), (0.024, 0.012, z1 - z0))
    t.box('DarkWood', (0, -0.042, z0), (w + 0.02, 0.092, 0.016)); t.box('DarkWood', (0, -0.04, z0 - 0.016), (w - 0.02, 0.076, 0.016)); t.box('DarkWood', (0, -0.082, z0 + 0.018), (w, 0.012, 0.024)); t.box('DarkWood', (0, -0.082, z1 - 0.012), (w, 0.012, 0.03))
    for s in (-1, 1): t.sphere('DarkWood', (s * 0.1, -0.03, -0.15), 0.028, 14, 10, scale=(1, 0.8, 1.2)); t.sphere('DarkWood', (s * 0.085, -0.04, z0 - 0.03), 0.013, 12, 8)
    t.cyl('Brass', (0, -0.002, 0.165), 0.018, 0.004, 16, axis='Y')
    o = t.build(smooth_deg=35)
    b = o.modifiers.new('b', 'BEVEL'); b.width = 0.0022; b.segments = 2; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(50)
    t = MB('HP_Pendulum'); t.cyl('Brass', (0, 0, -0.33), 0.0022, 0.33, 8); t.sphere('Brass', (0, 0, -0.335), 0.034, 28, 14, scale=(1, 0.26, 1)); t.cyl('Brass', (0, 0, -0.385), 0.003, 0.03, 8); t.build(smooth_deg=60)
    def hand(n, L, w):
        t = MB(n); p = [(-w, 0, -0.018), (w, 0, -0.018), (w * 0.8, 0, L * 0.5), (w * 1.7, 0, L * 0.68), (0, 0, L), (-w * 1.7, 0, L * 0.68), (-w * 0.8, 0, L * 0.5)]; a = [t.bm.verts.new((x, 0, z)) for x, y, z in p]; b = [t.bm.verts.new((x, -0.0016, z)) for x, y, z in p]
        fs = [t.bm.faces.new(b), t.bm.faces.new(a[::-1])] + [t.bm.faces.new([a[i], a[(i + 1) % 7], b[(i + 1) % 7], b[i]]) for i in range(7)]; t._tag(fs, 'Ink'); t.cyl('Ink', (0, 0, 0), 0.007, 0.003, 14, axis='Y'); t.build(smooth_deg=30)
    hand('HP_HandH', 0.062, 0.0032); hand('HP_HandM', 0.094, 0.0022)

def cloth(name, w, h, key, pins, seed, stiff=6.0, nx=None):
    """a hemmed cloth let fall from its pegs: `pins` are fractions along the top edge, gathered a little so it hangs in folds"""
    clear(name); clear('tmp_' + name); sc = scene(); rnd = random.Random(seed); nx = nx or max(14, int(w / 0.032)); nz = max(16, int(h / 0.032)); me = bpy.data.meshes.new('tmp_' + name)
    vs, fs = [], []; gather = 0.9
    for j in range(nz + 1):
        for i in range(nx + 1): u, v = i / nx, j / nz; vs.append(((u - 0.5) * w * (gather if j == 0 else gather), 0.02 * math.sin(u * 17 + seed) + 0.012 * math.sin(u * 31 + seed * 2) + rnd.uniform(-1, 1) * 0.0015, -v * h))
    for j in range(nz):
        for i in range(nx): a = j * (nx + 1) + i; fs.append((a, a + nx + 1, a + nx + 2, a + 1))
    me.from_pydata(vs, [], fs); uv = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li in p.loop_indices: k = me.loops[li].vertex_index; uv.data[li].uv = ((k % (nx + 1)) / nx, 1 - (k // (nx + 1)) / nz)
    o = bpy.data.objects.new('tmp_' + name, me); sc.collection.objects.link(o); g = o.vertex_groups.new(name='pin'); g.add([min(nx, max(0, round(p * nx))) + d for p in pins for d in (0,)], 1.0, 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.vertex_group_mass = 'pin'; s.quality = 7; s.mass = 0.22; s.tension_stiffness = s.compression_stiffness = 14; s.shear_stiffness = 5; s.bending_stiffness = stiff * 0.05; s.tension_damping = 6; s.air_damping = 2.5; m.point_cache.frame_start = 1; m.point_cache.frame_end = 90
    for f in range(1, 91): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); ev = o.evaluated_get(dg); m2 = bpy.data.meshes.new_from_object(ev); m2.name = name; sc.frame_set(1)
    r = bpy.data.objects.new(name, m2); sc.collection.objects.link(r); m2.materials.clear(); m2.materials.append(M[key]); [setattr(p, 'use_smooth', True) for p in m2.polygons]; bpy.data.objects.remove(o, do_unlink=True)
    z = [v.co.z for v in m2.vertices]; y = [v.co.y for v in m2.vertices]; return name, round(min(z), 3), round(max(z), 3), round(min(y), 3), round(max(y), 3)

def pegs():
    clear('HP_Pegs'); t = MB('HP_Pegs')
    for s in (-1, 1): t.box('PaleWood', (0, s * 0.006, -0.012), (0.011, 0.007, 0.075))
    t.cyl('Iron', (-0.008, 0, -0.004), 0.004, 0.016, 8, axis='X'); t.build(smooth_deg=30)

def rug(L=1.95, W=1.22):
    clear('HP_Rug'); rnd = random.Random(4); t = MB('HP_Rug'); nx, ny = 64, 40; G = []
    def H(x, y):
        e = min(L / 2 - abs(x), W / 2 - abs(y)); r = 0.006 + 0.004 * math.sin(x * 5.3 + 1) * math.sin(y * 4.1) + 0.014 * max(0, 1 - abs(x - 0.42 + y * 0.25) / 0.07) ** 2 * (0.5 + 0.5 * math.sin(y * 2.2 + 1))      # one ruck where feet have pushed it
        return r + (0.012 * math.exp(-e / 0.03) if x > 0.5 and y > 0.2 else 0)
    for j in range(ny + 1): G.append([t.bm.verts.new((x := (i / nx - 0.5) * L + 0.006 * math.sin(j * 0.7), y := (j / ny - 0.5) * W + 0.008 * math.sin(i * 0.33), H(x, y))) for i in range(nx + 1)])
    fs = []
    for j in range(ny):
        for i in range(nx):
            f = t.bm.faces.new([G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]]); fs.append(f)
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[t.uv].uv = (b / ny, a / nx)
    t._tag(fs, 'Weave')
    # the turned edge, and the fringe: knots, then loose ends lying any way they like
    edge = [G[0][i] for i in range(nx + 1)] + [G[j][nx] for j in range(1, ny + 1)] + [G[ny][i] for i in range(nx - 1, -1, -1)] + [G[j][0] for j in range(ny - 1, 0, -1)]; low = [t.bm.verts.new((v.co.x, v.co.y, 0.0)) for v in edge]
    ef = [t.bm.faces.new([edge[i], low[i], low[(i + 1) % len(edge)], edge[(i + 1) % len(edge)]]) for i in range(len(edge))]; t._tag(ef, 'Rope')
    for s in (-1, 1):
        for k in range(46):
            y = (k + 0.5) / 46 * W - W / 2; x = s * L / 2; a = rnd.uniform(-0.5, 0.5); n = 0.055 + rnd.random() * 0.03; t.sphere('Rope', (x + s * 0.004, y, 0.006), 0.0055, 6, 5)
            for d in (-0.25, 0.2): t.tube('Rope', [(x, y, 0.006), (x + s * n * 0.5, y + math.sin(a + d) * 0.012, 0.005), (x + s * n, y + math.sin(a + d) * n * 0.55, 0.0025)], 0.0022, 4)
    t.build(smooth_deg=70)

def fleece():
    clear('HP_Fleece'); t = MB('HP_Fleece'); N, RN = 120, 14
    def rad(a):                                                         # nose at +X, tail at -X, four legs
        r = 0.44 + 0.13 * math.cos(2 * a) - 0.03 * math.cos(a)
        for c, w, h in ((0.72, 0.17, 0.17), (-0.72, 0.17, 0.17), (2.45, 0.19, 0.16), (-2.45, 0.19, 0.16), (0, 0.22, 0.1), (math.pi, 0.16, 0.05)):
            d = (a - c + math.pi) % TAU - math.pi; r += h * math.exp(-(d / w) ** 2)
        return r + 0.012 * math.sin(a * 9 + 1) + 0.007 * math.sin(a * 17)
    P = []
    for j in range(RN + 1):
        q = (j / RN) ** 0.8 if j else 0; ring = []
        for k in range(N if j else 1): a = TAU * k / N; r = rad(a) * q; x, y = math.cos(a) * r, math.sin(a) * r; ring.append((t.bm.verts.new((x, y, 0.004 + 0.006 * math.sin(x * 7 + 1) * math.sin(y * 8) + 0.006 * q ** 4)), 1 - q, a))
        P.append(ring)
    fs = []
    def face(vs):
        f = t.bm.faces.new([v[0] for v in vs]); fs.append(f)
        for l, v in zip(f.loops, vs): l[t.uv].uv = (v[1], v[2] / TAU)
    for k in range(N): face([P[0][0], P[1][k], P[1][(k + 1) % N]])
    for j in range(1, RN):
        for k in range(N): face([P[j][k], P[j + 1][k], P[j + 1][(k + 1) % N], P[j][(k + 1) % N]])
    t._tag(fs, 'Fleece'); t.build(smooth_deg=180)

def board():
    clear('HP_Board'); t = MB('HP_Board'); H, W = 1.95, 0.46
    for i in range(3): t.box('PaleWood', ((i - 1) * W / 3, 0, H / 2), (W / 3 - 0.0015, 0.024, H))
    for z in (0.16, H - 0.16): t.box('Wood', (0, 0.02, z), (W + 0.02, 0.02, 0.055))
    for n, (z, seed) in enumerate(((1.42, 1.0), (0.6, 2.4))):            # washi, brushed on wet; dry corners lift away
        nx, nz, w, h = 14, 22, 0.4, 0.7; G = [[t.bm.verts.new(((i / nx - 0.5) * w, -0.0135 - 0.0006 * math.sin(i * 1.3 + j * 0.9 + seed) - 0.05 * max(0, (i / nx if seed > 2 else 1 - i / nx) + (1 - j / nz) - 1.62) ** 1.5, z + (j / nz - 0.5) * h)) for i in range(nx + 1)] for j in range(nz + 1)]; fs = []
        for j in range(nz):
            for i in range(nx):
                f = t.bm.faces.new([G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]]); fs.append(f)
                for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))): l[t.uv].uv = (a / nx * w, b / nz * h + n)
        t._tag(fs, 'Paper')
    o = t.build(smooth_deg=35)

ALL = ['HP_Clock', 'HP_Pendulum', 'HP_HandH', 'HP_HandM', 'HP_Sheet', 'HP_TowelA', 'HP_TowelB', 'HP_Case', 'HP_Pegs', 'HP_Rug', 'HP_Fleece', 'HP_Board']
def run():
    win = bpy.context.window; prev = win.scene; sc = scene(); win.scene = sc; out = []
    try:
        clock(); pegs(); rug(); fleece(); board()
        out.append(cloth('HP_Sheet', 1.15, 0.98, 'Linen', (0, 0.33, 0.68, 1), 3)); out.append(cloth('HP_TowelA', 0.36, 0.86, 'Indigo', (0, 1), 5, 4)); out.append(cloth('HP_TowelB', 0.36, 0.8, 'Linen', (0.03, 0.97), 8, 4)); out.append(cloth('HP_Case', 0.5, 0.66, 'Linen', (0, 0.5, 1), 11, 5))
        for o in sc.objects: o.select_set(False)
        for n in ALL: bpy.data.objects[n].location = (0, 0, 0); bpy.data.objects[n].select_set(True)
        path = os.path.join(OUTH, 'home_props.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True, export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True, export_animations=False)
        out.append(os.path.getsize(path)); out.append({n: len(bpy.data.objects[n].data.polygons) for n in ALL})
    finally: win.scene = prev
    return out
