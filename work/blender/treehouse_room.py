# What stands on the porch of the house in the tree, and the things in its one room that people touch (run inside Blender, after
# treehouse.py, same frame: x right, y up from the deck, z to the front). Soft things are cloth: sewn, filled, and let fall.
exec(open(r"C:\Users\kumar\yugure_blender\treehouse\th_lib.py").read())
from mathutils.bvhtree import BVHTree
DOOR = (-1.375, -0.425, 1.97); HZ1 = 3.9; F = 3.99
def T_(p, ry=0.0, rx=0.0, rz=0.0): return Matrix.Translation(Vector(p)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Rotation(rz, 4, 'Z')
class Placed(Part):
    """a part built about its own middle and then stood where it belongs"""
    def __init__(self, name, seed=1, M=None): super().__init__(name, seed); self.M = M or Matrix.Identity(4)
    def v(self, p): return self.bm.verts.new(G(self.M @ Vector(p)))
    def stone(self, key, c, *a, **k): return super().stone(key, self.M @ Vector(c), *a, **k)

# ---------------------------------------------------------------- soft things
def _obj(name, vs, fs, key, uv=None, scn=None):
    clear(name, scn); me = bpy.data.meshes.new(name); me.from_pydata([G(v) for v in vs], [], fs); me.materials.append(mat(key))
    if uv:
        u = me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for li in p.loop_indices: u.data[li].uv = uv[me.loops[li].vertex_index]
    o = bpy.data.objects.new(name, me); scene(scn).collection.objects.link(o); [setattr(p, 'use_smooth', True) for p in me.polygons]; return o
def _run(o, frames, solid=()):
    """let the solver run and keep what it comes to"""
    sc = scene(); sc.frame_start, sc.frame_end = 1, frames + 1; cs = []
    for s in solid: m = s.modifiers.new('hit', 'COLLISION'); s.collision.thickness_outer = 0.004; s.collision.cloth_friction = 12; cs.append((s, m))
    for m in o.modifiers:
        if m.type == 'CLOTH': m.point_cache.frame_start, m.point_cache.frame_end = 1, frames + 1
    for f in range(1, frames + 2): sc.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); n = o.name; k = [m for m in o.data.materials]; old = o.data; sc.frame_set(1); o.modifiers.clear(); o.data = me; bpy.data.meshes.remove(old)
    for s, m in cs: s.modifiers.remove(m)
    return o
def cushion(name, w, d, fill, key, at, ry=0.0, rx=0.0, seed=1, n=26, press=5.0, dent=None, pipe=None, floor=None, frames=30, soft=1.0, uvs=1.0):
    """two squares of cloth sewn round the edge and stuffed; dents where a head or a back has been"""
    r = random.Random(seed); nx = n; nz = max(8, int(n * d / w)); vs, uv, fs = [], [], []; ix = {}
    for s in (1, -1):
        for j in range(nz + 1):
            for i in range(nx + 1):
                edge = i in (0, nx) or j in (0, nz)
                if s < 0 and edge: ix[s, i, j] = ix[1, i, j]; continue
                u, q = i / nx * 2 - 1, j / nz * 2 - 1; puff = ((1 - abs(u) ** 3.4) * (1 - abs(q) ** 3.0)) ** 0.46; x, z = u * w / 2 * (1 - 0.055 * (1 - q * q) ** 1.5), q * d / 2 * (1 - 0.06 * (1 - u * u) ** 1.5); ix[s, i, j] = len(vs); vs.append((x, 0 if edge else s * fill * 0.5 * puff, z)); uv.append(((i / nx) * w * uvs, (j / nz) * d * uvs))
    for s in (1, -1):
        for j in range(nz):
            for i in range(nx): q = [ix[s, i, j], ix[s, i + 1, j], ix[s, i + 1, j + 1], ix[s, i, j + 1]]; fs.append(q[::-1] if s > 0 else q)
    o = _obj(name, vs, fs, key, uv); m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 6; s.mass = 0.25; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 6; s.bending_stiffness = 0.25 * soft; s.use_pressure = True; s.uniform_pressure_force = press * 0.28; s.shrink_min = s.shrink_max = -0.035; s.air_damping = 2.0; s.effector_weights.gravity = 0.0; m.collision_settings.use_collision = False
    _run(o, frames); me = o.data; Y = [v.co.z for v in me.vertices]; top = max(Y); k = fill / max(1e-4, (top - min(Y)))
    for v in me.vertices:
        x, z = v.co.x, -v.co.y; y = v.co.z * k; u, t = x / (w / 2), z / (d / 2)
        y += 0.004 * noise.noise(Vector((x * 9 + seed, z * 9, y * 6))) * min(1, abs(y) / 0.02)
        for dx, dz, rr, h in (dent or ()):
            if y > 0: y -= h * math.exp(-(((x - dx) / rr) ** 2 + ((z - dz) / (rr * 0.8)) ** 2)) * min(1, y / (fill * 0.3))
        if y < 0: y *= 0.55                                                   # it lies on something
        v.co.z = y
    M = T_(at, ry, rx); C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))); me.transform(C @ M @ C.inverted())
    if pipe:
        rim = [ix[1, i, 0] for i in range(nx + 1)] + [ix[1, nx, j] for j in range(1, nz + 1)] + [ix[1, i, nz] for i in range(nx - 1, -1, -1)] + [ix[1, 0, j] for j in range(nz - 1, 0, -1)]; P = [me.vertices[i].co.copy() for i in rim]; t = Part(name + '_seam', seed); t.tube(pipe, [(p.x, p.z, -p.y) for p in P], 0.0042, 5, closed=True); t.build(smooth=180)
    return o
def folded(t, key, c, w, d, layers, th=0.02, ry=0.0, seg=22):
    """a blanket folded over and over: one long strip that turns back at each side"""
    M = T_(c, ry); P = []; r = t.r
    for k in range(layers):
        y = (k + 0.5) * th; s = 1 if k % 2 == 0 else -1; q = d / 2 - r.uniform(0, 0.012)
        P += [(s * -q, y), (s * -q * 0.5, y + 0.002), (0, y + 0.003), (s * q * 0.6, y + 0.002), (s * q, y)]
        if k < layers - 1: P.append((s * (q + th * 0.55), y + th * 0.5))
    rings = []
    for i in range(seg + 1):
        x = (i / seg - 0.5) * w; e = 0.004 * math.sin(i * 1.3) + 0.003 * math.sin(i * 0.6 + 2); top = []; bot = []
        for j, (z, y) in enumerate(P):
            a = P[max(0, j - 1)]; b = P[min(len(P) - 1, j + 1)]; dz, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dz, dy) or 1; nz, ny = -dy / L, dz / L; h = th * 0.44; yy = y + e * (y / (layers * th)) + 0.004 * noise.noise(Vector((x * 7, z * 7, j * 0.2))); top.append(M @ Vector((x, yy + ny * h, z + nz * h))); bot.append(M @ Vector((x, yy - ny * h, z - nz * h)))
        rings.append(top + bot[::-1])
    t.loft(key, rings)


# ---------------------------------------------------------------- the porch
def lantern():
    # a folding paper lantern: split-cane hoops, oiled paper drawn in between them, black lacquer at top and bottom. Hangs from (0, 0, 0)
    t = Part('TP_Lantern', 3); H, R, n = 0.4, 0.165, 13; prof = []
    for i in range(n * 3 + 1): f = i / (n * 3); r = 0.093 + (R - 0.093) * math.sin(math.pi * min(1, max(0, f * 0.96 + 0.02))) ** 0.55; prof.append((r - (0.006 if i % 3 else 0), f * H))
    t.lathe('Paper', prof, (0, -0.63, 0), 28)
    for i in range(n + 1): r, h = prof[i * 3]; t.tube('Bamboo', [(math.cos(a) * r, -0.63 + h, math.sin(a) * r) for a in (TAU * k / 28 for k in range(28))], 0.0022, 4, closed=True)
    for y, s in ((-0.63, -1), (-0.23, 1)): t.lathe('Lacquer', [(0.078, 0), (0.1, 0), (0.104, s * 0.012), (0.1, s * 0.042), (0.09, s * 0.046), (0.078, s * 0.042), (0.078, 0)], (0, y, 0), 28)
    t.tube('Iron', [(-0.09, -0.21, 0), (-0.085, -0.12, 0), (0, -0.04, 0), (0.085, -0.12, 0), (0.09, -0.21, 0)], 0.0035, 6); t.tube('Rope', [(0, 0.0, 0), (0.003, -0.02, 0), (0, -0.045, 0)], 0.005, 6); t.tube('Rope', [(0, -0.67, 0), (0.003, -0.73, 0.002), (0, -0.78, 0)], 0.004, 5)
    for k in range(7): a = k * 0.9; t.tube('Rope', [(0, -0.77, 0), (math.cos(a) * 0.012, -0.82, math.sin(a) * 0.012), (math.cos(a) * 0.014, -0.87, math.sin(a) * 0.014)], 0.0016, 3)
    t.build(smooth=50)
    t = Part('TP_Bracket', 4); t.plank('Hewn', (0.35, 2.77, F + 0.02), (0.35, 2.83, F + 0.56), 0.05, 0.06, n=2); t.tube('Hewn', [(0.35, 2.52, F + 0.03), (0.35, 2.6, F + 0.22), (0.35, 2.78, F + 0.36)], [0.022, 0.02, 0.018], 7, caps=True); t.tube('Iron', [(0.35, 2.8, F + 0.46), (0.35, 2.76, F + 0.46), (0.35, 2.725, F + 0.475), (0.35, 2.73, F + 0.49)], 0.005, 6)
    # an iron wind bell under the right-hand eave, its paper slip apart so it can swing
    t.build(bevel=0.004)
    t = Part('TP_Bell', 5); t.lathe('Iron', [(0.004, 0.0), (0.02, -0.004), (0.036, -0.02), (0.042, -0.05), (0.046, -0.085), (0.053, -0.098), (0.049, -0.098), (0.041, -0.082), (0.036, -0.05), (0.0, -0.012)], (0, -0.16, 0), 18); t.tube('Rope', [(0, 0, 0), (0, -0.16, 0)], 0.002, 4); t.tube('Rope', [(0, -0.18, 0), (0, -0.36, 0)], 0.0014, 4); t.lathe('Iron', [(0, 0.004), (0.017, 0.002), (0.017, -0.002), (0, -0.004)], (0, -0.235, 0), 12)
    t.loft('Paper2', [[(-0.027, y, 0.0006 + 0.012 * math.sin((y + 0.36) * 14)), (0.027, y, 0.0006 + 0.012 * math.sin((y + 0.36) * 14 + 0.5)), (0.027, y, -0.0006 + 0.012 * math.sin((y + 0.36) * 14 + 0.5)), (-0.027, y, -0.0006 + 0.012 * math.sin((y + 0.36) * 14))] for y in (-0.36 - 0.03 * k for k in range(7))]); t.build(smooth=50)
def bench():
    # a slab with its bark edge left on, on splayed legs; a back of canes tied to two crooked uprights
    M = T_((2.9, 0, 5.6)); t = Placed('TP_Bench', 7, M); rings = []; n = 12
    for i in range(n + 1): x = (i / n - 0.5) * 1.86; a = 0.215 + 0.018 * math.sin(i * 1.1) + 0.01 * math.sin(i * 2.7); b = 0.2 + 0.02 * math.sin(i * 0.8 + 2); rings.append([(x, 0.515, a - 0.012), (x, 0.505, a), (x, 0.455, a - 0.035), (x, 0.447, -b + 0.04), (x, 0.5, -b), (x, 0.515, -b + 0.012)])
    t.loft('Deck', rings)
    for sx in (-1, 1):
        for sz in (-1, 1): t.log('Hewn', (sx * 0.8, 0.0, sz * 0.2), (sx * 0.68, 0.49, sz * 0.12), 0.034, 0.04, seg=8, n=3, wob=0.12, bend=0.008)
        t.log('Hewn', (sx * 0.77, 0.16, -0.18), (sx * 0.77, 0.16, 0.18), 0.02, seg=7, n=1); t.log('Hewn', (sx * 0.72, 0.46, -0.16), (sx * 0.74, 1.0, -0.31), 0.03, 0.022, seg=8, n=4, wob=0.15, bend=-0.012)
    t.log('Hewn', (-0.77, 0.17, 0), (0.77, 0.17, 0), 0.02, seg=7, n=3)
    for k, y in enumerate((0.66, 0.75, 0.84, 0.93)):
        z = -0.16 - (y - 0.46) * 0.28 + 0.045; t.bamboo('Bamboo', (-0.93, y, z), (0.93, y, z), 0.019)
        for sx in (-1, 1): p = M @ Vector((sx * 0.73, y, z - 0.018)); t.lash(tuple(Vector(p) - Vector((2.9, 0, 5.6))), (1, 0, 0), 0.034, 2, 0.004, tail=k == 0)
    t.build(bevel=0.004)
    # a shallow basket of peaches at the end of the seat
    c = (3.6, 0.515, 5.58); t = Part('TP_Basket', 8)
    for k in range(7): r = 0.12 + 0.045 * (k / 6) ** 0.7; t.tube('Wicker', [(c[0] + math.cos(a) * (r + 0.004 * math.sin(a * 12 + k * math.pi)), c[1] + 0.008 + k * 0.0115, c[2] + math.sin(a) * (r + 0.004 * math.sin(a * 12 + k * math.pi))) for a in (TAU * j / 40 for j in range(40))], 0.0062, 4, closed=True)
    t.lathe('Wicker', [(0, 0), (0.12, 0.002), (0.122, 0.012), (0, 0.01)], c, 20); t.tube('Wicker', [(c[0] + math.cos(a) * 0.17, c[1] + 0.09, c[2] + math.sin(a) * 0.17) for a in (TAU * j / 28 for j in range(28))], 0.0085, 6, closed=True)
    for k, (dx, dz, dy) in enumerate([(math.cos(a) * 0.088, math.sin(a) * 0.088, 0.055) for a in (0.3 + TAU * i / 6 for i in range(6))] + [(0, 0, 0.055), (0.035, 0.03, 0.115), (-0.04, -0.012, 0.113), (0.01, -0.05, 0.112)]):
        a0 = t.r.random() * TAU; rs = []; R = t.r.uniform(0.036, 0.042)
        for i in range(9): th = math.pi * i / 8; rs.append([(c[0] + dx + math.sin(th) * math.cos(a0 + p) * R * (1 - 0.1 * math.exp(-((p - math.pi) / 0.35) ** 2)), c[1] + dy + math.cos(th) * R * 0.94 - (0.007 * math.exp(-(th / 0.35) ** 2)), c[2] + dz + math.sin(th) * math.sin(a0 + p) * R * (1 - 0.1 * math.exp(-((p - math.pi) / 0.35) ** 2))) for p in (TAU * j / 14 for j in range(14))])
        t.loft('Peach', rs)
    t.build(smooth=60)
def pot():
    # morning glories up three canes and three hoops, in a blue-glazed pot; one origin so it can be moved as a whole
    t = Part('TP_Pot', 13); r = t.r; t.lathe('Glaze', [(0.0, 0.03), (0.125, 0.03), (0.13, 0.0), (0.15, 0.0), (0.155, 0.03), (0.19, 0.16), (0.205, 0.27), (0.222, 0.275), (0.226, 0.3), (0.215, 0.312), (0.198, 0.3), (0.192, 0.262), (0.0, 0.258)], seg=30, wob=0.02); t.lathe('Soil', [(0, 0.272), (0.12, 0.27), (0.192, 0.263)], seg=20)
    foot = [(math.cos(a) * 0.15, math.sin(a) * 0.15) for a in (0.4, 0.4 + TAU / 3, 0.4 + 2 * TAU / 3)]
    for x, z in foot: t.bamboo('Bamboo', (x, 0.2, z), (x * 0.86, 1.12 + t.u(0.03), z * 0.86), 0.0075, 6, 0.2)
    for y, R in ((0.5, 0.152), (0.78, 0.146), (1.04, 0.14)): t.tube('Bamboo', [(math.cos(a) * R, y + 0.004 * math.sin(a * 3), math.sin(a) * R) for a in (TAU * k / 26 for k in range(26))], 0.0042, 5, closed=True)
    vine = Part('TP_Vine', 14); r = vine.r; tips = []
    for k in range(4):
        P = []; a0 = k * 1.6 + 0.4
        for i in range(34): f = i / 33; a = a0 + f * (5.2 + k * 0.9) * (1 if k % 2 else -1); R = 0.05 + 0.105 * min(1, f * 5) + 0.012 * math.sin(f * 23 + k); P.append((math.cos(a) * R, 0.26 + f * (0.82 + 0.05 * k), math.sin(a) * R)); 
        vine.tube('Stem', P, [0.0042 - 0.0026 * i / 33 for i in range(34)], 5); tips.append(P)
        for i in range(3, 34, 1):
            if r.random() < 0.28: continue
            p = Vector(P[i]); out = Vector((p.x, 0, p.z)).normalized(); out = Matrix.Rotation(r.uniform(-0.9, 0.9), 3, 'Y') @ out; side = out.cross(Vector((0, 1, 0))); s = r.uniform(0.034, 0.062) * (1.1 - 0.35 * i / 33); dr = r.uniform(0.5, 1.15); d = (out * math.cos(dr) - Vector((0, 1, 0)) * math.sin(dr)).normalized(); up = side.cross(d); b = p + out * 0.022 + Vector((0, 0.012, 0))
            # a three-lobed heart, folded a little along its rib
            L = [(0, 0.0), (0.42, -0.2), (0.72, 0.08), (0.66, 0.42), (0.36, 0.5), (0.3, 0.82), (0, 1.15)]; mid = [b + d * s * y + up * s * 0.02 for y in (0.0, 0.25, 0.6, 1.15)]
            for sg in (-1, 1): vs = [vine.v(b + side * sg * x * s + d * y * s + up * (0.16 * x) * s) for x, y in L]; f = [vine.bm.faces.new(vs if sg > 0 else vs[::-1])]; vine.tag(f, 'Leaf')
            vine.tube('Stem', [p, p + out * 0.012 + Vector((0, 0.01, 0)), b], 0.0014, 3)
    vine.build(smooth=180)
    fl = Part('TP_Blooms', 15); r = fl.r; n = 0
    for k, P in enumerate(tips):
        for i in (9, 15, 21, 27, 31):
            if r.random() < 0.35 and n > 5: continue
            p = Vector(P[i]); out = Vector((p.x, 0, p.z)).normalized(); ax = (out + Vector((r.uniform(-.4, .4), r.uniform(0.05, 0.6), r.uniform(-.4, .4)))).normalized(); s = r.uniform(0.85, 1.15); key = 'PetalPale' if (k + i) % 4 == 0 else 'Petal'; n += 1; c = p + ax * 0.02
            fl.lathe('Throat', [(0.0025 * s, 0.0), (0.004 * s, 0.018 * s), (0.0065 * s, 0.032 * s)], c, 10, axis=ax); fl.lathe(key, [(0.0065 * s, 0.032 * s), (0.013 * s, 0.043 * s), (0.026 * s, 0.05 * s), (0.036 * s, 0.05 * s), (0.041 * s, 0.047 * s)], c, 15, axis=ax, wob=0.1)
    fl.build(smooth=180); t.build(smooth=45)
def stores():
    # split firewood against the left wall, a rain barrel under the gutter's fall, a pail, a broom, sandals, a straw hat
    t = Part('TP_Wood', 21); r = t.r; X0, X1 = -2.98, -2.63
    for z in (0.62, 3.6): t.log('Hewn', (-2.8, 0, z), (-2.8, 0.92, z), 0.03, 0.026, seg=8, n=2)
    for z0 in (0.72, 2.1, 3.42): t.log('Hewn', (X0 - 0.02, 0.04, z0), (X1 + 0.02, 0.04, z0), 0.035, seg=7, n=1)
    y = 0.075; row = 0
    while y < 0.74:
        h = 0.105; z = 0.68 + (row % 2) * 0.05
        while z < 3.52:
            w = r.uniform(0.09, 0.15); a = r.random() * TAU; hh = h * r.uniform(0.92, 1.12); n = r.choice((3, 3, 4, 5)); pts = [(math.cos(a + TAU * k / n + t.u(0.2)) * w * 0.52, math.sin(a + TAU * k / n + t.u(0.2)) * hh * 0.56) for k in range(n)]; cz, cy = z + w / 2, y + h / 2 + t.u(0.006); a0, a1 = X0 - r.uniform(0, 0.05), X1 - r.uniform(0, 0.02); b = r.randrange(n)
            fs = t.loft('Cut', [[(xx, cy + py, cz + pz) for pz, py in pts] for xx in (a0, a1)]); t.tag([f for f in fs[:n] if fs.index(f) == b or (n > 3 and fs.index(f) == (b + 1) % n)], 'Bark'); z += w * 0.98 + 0.006
        y += h * 0.93; row += 1
    t.build(smooth=30)
    t = Part('TP_Barrel', 22); c = (-3.5, 0, -0.32); H = 0.62; n = 18
    for k in range(n):
        a0, a1 = TAU * k / n + 0.006, TAU * (k + 1) / n - 0.006; rings = []
        for i in range(7): f = i / 6; R = 0.235 + 0.035 * math.sin(math.pi * f); y = 0.02 + f * H; rings.append([(c[0] + math.cos(a) * q, y, c[2] + math.sin(a) * q) for a, q in ((a0, R), (a1, R), (a1, R - 0.022), (a0, R - 0.022))])
        t.loft('Cedar', rings)
    for f, w in ((0.1, 0.03), (0.3, 0.03), (0.72, 0.03), (0.92, 0.03)): R = 0.235 + 0.035 * math.sin(math.pi * f) + 0.002; t.lathe('Bamboo', [(R, 0), (R + 0.007, 0.004), (R + 0.007, w - 0.004), (R, w)], (c[0], 0.02 + f * H - w / 2, c[2]), 36)
    t.lathe('Water', [(0, 0.55), (0.23, 0.55)], c, 24)
    # the rain rope: links of straw rope from the gutter's low end into the barrel
    P = [(-3.505 + 0.012 * math.sin(i * 1.1), 2.52 - i * 0.098, -0.3 + 0.012 * math.cos(i * 0.9)) for i in range(21)]; t.tube('Straw', P, 0.012, 6)
    for i in range(1, 20, 2): t.lash(P[i], (0, 1, 0), 0.012, 2, 0.006, tail=False)
    t.build(bevel=0.002, smooth=45)
    t = Part('TP_Pail', 23); c = (-3.02, 0, -0.62); n = 13
    for k in range(n): a0, a1 = TAU * k / n + 0.01, TAU * (k + 1) / n - 0.01; t.loft('PaleWood', [[(c[0] + math.cos(a) * q, y, c[2] + math.sin(a) * q) for a, q in ((a0, R), (a1, R), (a1, R - 0.014), (a0, R - 0.014))] for y, R in ((0.0, 0.118), (0.25 if k not in (0, 6) else 0.33, 0.14))])
    t.lathe('PaleWood', [(0, 0.02), (0.112, 0.02), (0.112, 0.035), (0, 0.035)], c, 20)
    for y, R in ((0.05, 0.124), (0.2, 0.1385)): t.lathe('Bamboo', [(R, 0), (R + 0.005, 0.003), (R + 0.005, 0.014), (R, 0.017)], (c[0], y, c[2]), 28)
    a = TAU * 0.5 / n; b = TAU * 6.5 / n; A, B = Vector((c[0] + math.cos(a) * 0.137, 0.3, c[2] + math.sin(a) * 0.137)), Vector((c[0] + math.cos(b) * 0.137, 0.3, c[2] + math.sin(b) * 0.137)); t.tube('Straw', [A.lerp(B, k / 12) + Vector((0, 0.13 * math.sin(math.pi * k / 12), 0)) for k in range(13)], 0.008, 6); t.build(bevel=0.002, smooth=45)
    t = Part('TP_Broom', 24); a, b = Vector((2.72, 0.42, 4.24)), Vector((2.56, 1.62, 4.02)); t.bamboo('BambooOld', a, b, 0.0125, 7)
    for k in range(46): an = k * 2.4; q = math.sqrt((k + 0.5) / 46); e = Vector((2.79 + math.cos(an) * 0.12 * q, 0.004 + 0.03 * r.random(), 4.33 + math.sin(an) * 0.07 * q)); s = a + Vector((math.cos(an) * 0.014 * q, 0.08, math.sin(an) * 0.014 * q)); m = s.lerp(e, 0.5) + Vector((math.cos(an) * 0.02 * q, 0.02, math.sin(an) * 0.014 * q)); t.tube('Twig', [s, m, e], [0.0028, 0.0022, 0.0009], 3)
    t.lash(a + Vector((0, 0.07, 0)), (b - a), 0.02, 4, 0.004); t.lash(a + Vector((0, 0.0, 0.004)), (b - a), 0.028, 3, 0.004); t.build(smooth=50)
    t = Part('TP_Sandals', 25)
    for k, (x, ry) in enumerate(((-0.2, 0.1), (-0.07, -0.14))):
        q = Placed('tmp', 1, T_((x, 0, 4.22 + 0.03 * k), ry)); q.bm.free(); q.bm, q.uv, q.keys, q.sharp = t.bm, t.uv, t.keys, t.sharp
        O = [(-0.045, -0.115), (0.045, -0.115), (0.052, -0.05), (0.053, 0.06), (0.043, 0.118), (-0.043, 0.118), (-0.053, 0.06), (-0.052, -0.05)]; q.loft('PaleWood', [[(px, y, pz) for px, pz in O] for y in (0.045, 0.062)])
        for z in (-0.05, 0.05): q.loft('PaleWood', [[(sx * 0.047, y, z + sz * 0.012) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y in (0.0, 0.046)])
        for s in (-1, 1): q.tube('Indigo', [(0, 0.064, 0.07), (s * 0.018, 0.09, 0.045), (s * 0.042, 0.088, 0.0), (s * 0.046, 0.062, -0.04)], [0.004, 0.007, 0.007, 0.005], 6)
    t.build(bevel=0.002, smooth=45)
    t = Part('TP_Hat', 26); c = (-1.94, 1.72, F + 0.02); ax = Vector((0, 0.12, 1)).normalized(); N = 22; prof = [q for i in range(N) for q in ((0.228 * (1 - i / N) + 0.002, 0.118 * (i / N) ** 0.93), (0.228 * (1 - (i + 0.72) / N) + 0.0045, 0.118 * ((i + 0.72) / N) ** 0.93 + 0.0012))] + [(0.004, 0.121)]; t.lathe('Straw', prof, c, 44, axis=ax); t.lathe('Straw', [(0.222, 0.0), (0.12, 0.05), (0.01, 0.104)], c, 24, axis=ax); ex = Vector((1, 0, 0)); ey = ax.cross(ex)
    on_hat = lambda f, a: Vector(c) + ax * (0.118 * f ** 0.93 + 0.0045) + (ex * math.cos(a) + ey * math.sin(a)) * (0.228 * (1 - f) + 0.002)      # f: 0 at the brim, 1 at the peak
    for k in range(10): t.tube('Twig', [on_hat(f, TAU * (k + 0.5) / 10) for f in (0, 0.2, 0.4, 0.6, 0.8, 0.97)], 0.0024, 4)
    for f in (0.32, 0.62): t.tube('Twig', [on_hat(f, TAU * k / 40) for k in range(40)], 0.0017, 4, closed=True)
    t.lathe('Indigo', [(0.026, -0.012), (0.018, 0.004), (0.0, 0.008)], tuple(Vector(c) + ax * 0.118), 14, axis=ax); t.tube('Bamboo', [tuple(Vector(c) + Vector((math.cos(a), 0, 0)) * 0.227 + ax.cross(Vector((1, 0, 0))) * math.sin(a) * 0.227) for a in (TAU * k / 40 for k in range(40))], 0.0035, 4, closed=True)
    t.tube('Indigo', [(-2.03, 1.68, F + 0.03), (-2.04, 1.45, F + 0.035), (-1.95, 1.33, F + 0.04), (-1.86, 1.45, F + 0.035), (-1.85, 1.68, F + 0.03)], 0.005, 5); t.build(smooth=60)
    # autumn: peeled persimmons on strings, drying under the eave against the earth wall
    t = Part('TP_Persimmons', 27); r = t.r; t.bamboo('BambooOld', (-2.36, 2.13, F + 0.1), (-1.52, 2.13, F + 0.1), 0.012)
    for z in (-2.34, -1.54): t.tube('Iron', [(z, 2.2, F + 0.02), (z, 2.19, F + 0.1), (z, 2.115, F + 0.105)], 0.004, 5)
    for k in range(5):
        x = -2.26 + k * 0.162; n = r.choice((6, 7, 7)); P = [(x + 0.004 * math.sin(i), 2.13 - i * 0.05, F + 0.1) for i in range(int(n * 2.6) + 1)]; t.tube('Straw', P, 0.0026, 4)
        for j in range(n):
            y = 2.13 - 0.12 - j * 0.122; s = 1 if j % 2 else -1; R = r.uniform(0.026, 0.032); c = (x + s * 0.026, y, F + 0.1 + t.u(0.008)); t.lathe('Persimmon', [(0, R * 1.25), (R * 0.45, R * 1.12), (R * 0.9, R * 0.62), (R, R * 0.05), (R * 0.82, -R * 0.65), (R * 0.42, -R * 1.12), (0, -R * 1.3)], c, 11, wob=0.22); t.lathe('Twig', [(0, 0.006), (0.004, 0.004), (0.014, 0.0), (0.017, -0.004)], (c[0], c[1] + R * 1.2, c[2]), 5)
    t.build(smooth=80)
def airing():
    # a quilt put out over the rail to air
    X = 5.2; z0, W = 0.55, 1.35; nx, ns = 46, 30; La, Lb = 0.72, 0.5; vs, uv, fs = [], [], []
    for i in range(nx + 1):
        for j in range(ns + 1):
            s = -La + (La + Lb + 0.17) * j / ns; u = i / nx; z = z0 + u * W; w = 0.055 + 0.004 * math.sin(u * 40)
            if s < 0: x, y, k = X - w, 0.985 + s, -s / La
            elif s < 0.17: a = math.pi * s / 0.17; x, y, k = X - math.cos(a) * w, 0.985 + math.sin(a) * w, 0
            else: x, y, k = X + w, 0.985 - (s - 0.17), (s - 0.17) / Lb
            f = 0.028 * k * math.sin(u * 15 + 1.2 * k + (0 if s < 0 else 2)) + 0.012 * k * math.sin(u * 34 + 2); x += f * (1 if s > 0.08 else -1) + (0.02 * k if s > 0 else -0.015 * k); z += 0.02 * k * math.sin(u * 7 + 1) + (u - 0.5) * -0.07 * k; y += 0.012 * k * math.sin(u * 9); vs.append((x, y, z)); uv.append((u, j / ns * 1.03))
    for i in range(nx):
        for j in range(ns): a = i * (ns + 1) + j; fs.append((a, a + 1, a + ns + 2, a + ns + 1))
    o = _obj('TP_Airing', vs, fs, 'Quilt', uv); o.data.materials.append(mat('QuiltBack')); m = o.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.014; m.offset = 0; m.material_offset = 1; m.material_offset_rim = 1


# ---------------------------------------------------------------- the room
def bed():
    # a carpenter's bed: chamfered posts, three boards at the head, pegged rails, a straw tick in ticking
    M = T_((-1.86, 0, 1.56)); t = Placed('TR_Bed', 51, M); W, L = 0.5, 1.02
    for sx in (-1, 1):
        for z, h in ((-L, 1.0), (L, 0.62)):
            x = sx * W; t.plank('DarkWood', (x, 0, z), (x, h - 0.05, z), 0.082, 0.082, up=(0, 0, 1), n=3, bow=0.002, wane=0.02); t.loft('DarkWood', [[(x + a * k, y, z + b * k) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for y, k in ((h - 0.05, 0.041), (h - 0.035, 0.034), (h - 0.022, 0.034), (h - 0.012, 0.041), (h + 0.01, 0.036), (h + 0.022, 0.012))])
        t.plank('DarkWood', (sx * (W + 0.0), 0.33, -L), (sx * (W + 0.0), 0.33, L), 0.034, 0.17, n=4, bow=0.003)
        for z in (-L, L): t.log('PaleWood', (sx * (W + 0.035), 0.33, z), (sx * (W + 0.056), 0.33, z), 0.011, seg=8, n=1)
    for k, (y, h) in enumerate(((0.52, 0.15), (0.69, 0.15))): t.plank('Wood', (-W, y, -L), (W, y, -L), 0.024, h, n=3, wane=0.01)
    t.slab('Wood', [(-W, 0.79), (W, 0.79)] + [(W * math.cos(a), 0.88 + 0.075 * math.sin(a) ** 0.8) for a in (math.pi * k / 16 for k in range(17))], [], -L - 0.012, -L + 0.012); t.plank('Wood', (-W, 0.41, L), (W, 0.41, L), 0.026, 0.24, n=3, wane=0.01); t.log('DarkWood', (-W, 0.56, L), (W, 0.56, L), 0.022, seg=10, n=3)
    for k in range(9): z = -0.9 + k * 0.225; t.plank('PaleWood', (-W, 0.27, z), (W, 0.27, z), 0.09, 0.018)
    t.build(bevel=0.004)
    # the tick: a soft, sagging box
    vs, fs = [], []; nx, nz, ny = 22, 44, 5; idx = {}
    def P(u, v, s): x = (u - 0.5) * 0.93; z = (v - 0.5) * 1.96; e = min(1, min(u, 1 - u) / 0.09); g = min(1, min(v, 1 - v) / 0.05); r = math.sqrt(max(0, 1 - (1 - e) ** 2)) * math.sqrt(max(0, 1 - (1 - g) ** 2)); h = 0.41 + s * (0.012 + 0.098 * r) + (0.012 * math.sin(u * 9 + v * 4) * math.sin(v * 17) - 0.026 * math.exp(-((u - 0.5) / 0.28) ** 2 - ((v - 0.45) / 0.35) ** 2)) * (1 if s > 0 else 0) * r; return (-1.86 + x, h, 1.56 + z)
    for s in (1, -1):
        for j in range(nz + 1):
            for i in range(nx + 1):
                if s < 0 and (i in (0, nx) or j in (0, nz)): idx[s, i, j] = idx[1, i, j]; continue
                idx[s, i, j] = len(vs); vs.append(P(i / nx, j / nz, s))
    for s in (1, -1):
        for j in range(nz):
            for i in range(nx): q = [idx[s, i, j], idx[s, i + 1, j], idx[s, i + 1, j + 1], idx[s, i, j + 1]]; fs.append(q[::-1] if s > 0 else q)
    tick = _obj('TR_Tick', vs, fs, 'Ticking', [((v[0] + 1.86) * 1.0, (v[2] - 1.56) * 1.0) for v in vs])
    # the quilt falls over it from a hand's breadth above, shorter than the bed so that the pillow end is turned down
    hw, z0, z1 = 0.7, 1.02, 2.55; nx, nz = 52, 60; vs = [(-1.86 + (i / nx - 0.5) * 2 * hw + 0.012 * math.sin(j * 0.4), 0.6 + 0.012 * math.sin(i * 0.5 + 1) * math.sin(j * 0.45), z0 + (z1 - z0) * j / nz) for j in range(nz + 1) for i in range(nx + 1)]; fs = [(a, a + nx + 1, a + nx + 2, a + 1) for j in range(nz) for i in range(nx) for a in (j * (nx + 1) + i,)]; uv = [(i / nx, 1.17 * j / nz) for j in range(nz + 1) for i in range(nx + 1)]
    q = _obj('TR_Quilt', vs, fs, 'Quilt', uv); m = q.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.quality = 7; s.mass = 0.4; s.tension_stiffness = s.compression_stiffness = 22; s.shear_stiffness = 9; s.bending_stiffness = 1.6; s.air_damping = 1.5; m.collision_settings.use_collision = True; m.collision_settings.distance_min = 0.009; m.collision_settings.use_self_collision = False
    box = Part('tmp_solid', 1)
    for sx in (-1, 1): box.box('Wood', (-1.86 + sx * 0.5, 0.21, 1.56), (0.05, 0.42, 2.0))
    box.box('Wood', (-1.86, 0.29, 2.585), (1.0, 0.58, 0.045)); solid = box.build(); _run(q, 60, [tick, solid]); clear('tmp_solid')
    for v in q.data.vertices:                                                # where someone has slept, and hands have smoothed it
        x, z = v.co.x + 1.86, -v.co.y; e = 1 - min(1, abs(x) / 0.46); v.co.z += (0.005 * noise.noise(Vector((x * 7, z * 5, 1))) + 0.007 * noise.noise(Vector((x * 2.5 + z * 3, z * 2, 7)))) * (0.4 + e)
        v.co.z += 0.012 * e
    m = q.modifiers.new('soft', 'SMOOTH'); m.factor = 0.4; m.iterations = 3; q.data.materials.append(mat('QuiltBack')); m = q.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.018; m.offset = 1; m.material_offset = 1; m.material_offset_rim = 1; m.use_quality_normals = True
    # the sheet folded back over its edge
    dg = bpy.context.evaluated_depsgraph_get(); ev = q.evaluated_get(dg); bvh = BVHTree.FromObject(q, dg); tk = BVHTree.FromObject(tick, dg); t = Part('TR_Sheet', 52); rings = []; n = 40
    for i in range(n + 1):
        x = -1.86 + (i / n - 0.5) * 1.17; row = []
        def top(z): h = bvh.ray_cast(G((x, 1.4, z)), Vector((0, 0, -1)))[0] or tk.ray_cast(G((x, 1.4, z)), Vector((0, 0, -1)))[0]; return h.z if h else 0.4
        rr = 0.004 * math.sin(i * 0.8) + 0.003 * math.sin(i * 1.7 + 1)
        zs = [1.29 + rr, 1.26, 1.2, 1.12, 1.06, 1.035]; up = [(x, max(top(z), top(z + 0.02), top(z - 0.02)) + 0.017 + 0.003 * noise.noise(Vector((x * 11, z * 11, 0))), z) for z in zs]; h = up[-1][1]; up += [(x, h - 0.002, 1.012), (x, h - 0.016, 1.004), (x, h - 0.03, 1.012)]; dn = [(p[0], p[1] - 0.005, p[2] + (0.003 if k > 5 else 0)) for k, p in enumerate(up)]; rings.append(up + dn[::-1])
    t.loft('Linen', rings); t.build(smooth=180)
    cushion('TR_Pillow', 0.66, 0.42, 0.16, 'Linen', (-1.86, 0.535, 0.80), ry=0.05, rx=0.1, seed=3, n=34, press=6.0, dent=[(0.02, 0.01, 0.15, 0.042), (-0.2, 0.06, 0.07, 0.008)], pipe='Linen')
    cushion('TR_Pillow2', 0.4, 0.38, 0.13, 'Sashiko', (-1.70, 0.74, 0.635), ry=-0.16, rx=1.16, seed=5, n=26, press=6.0, dent=[(0.0, 0.03, 0.13, 0.03)], pipe='Indigo', uvs=1.0)
    t = Part('TR_Blanket', 53); folded(t, 'Wool', (-1.87, 0.588, 2.33), 0.86, 0.3, 3, 0.022, ry=0.03); t.build(smooth=60)
def pull(t, x, y, z):
    """an iron ring on a leaf-shaped plate, facing +z"""
    t.slab('Iron', [(x + a, y + b) for a, b in ((-0.03, 0), (-0.02, 0.011), (0, 0.016), (0.02, 0.011), (0.03, 0), (0.02, -0.011), (0, -0.016), (-0.02, -0.011))], [], z, z + 0.003); t.tube('Iron', [(x + math.cos(a) * 0.024, y - 0.002 + (math.sin(a) * 0.024 if math.sin(a) < 0 else 0), z + 0.011) for a in (math.pi + math.pi * k / 10 for k in range(11))], 0.003, 5); [t.lathe('Iron', [(0, 0.014), (0.005, 0.012), (0.006, 0)], (x + s * 0.024, y, z), 8, axis=(0, 0, 1)) for s in (-1, 1)]
def chest(t, w, h, d, drawers, foot=0.05):
    """a tansu about the origin, its face to +z: a boarded carcase, iron at the corners, rows of drawers [(height, count)]"""
    t.box('DarkWood', (0, foot + 0.012, 0), (w, 0.024, d)); t.box('DarkWood', (0, h - 0.012, 0), (w + 0.012, 0.026, d + 0.012)); t.box('DarkWood', (0, h / 2 + foot / 2, -d / 2 + 0.01), (w - 0.02, h - foot - 0.04, 0.014))
    for s in (-1, 1): t.box('DarkWood', (s * (w / 2 - 0.01), (h + foot) / 2, 0), (0.02, h - foot - 0.04, d - 0.004)); [t.box('DarkWood', (s * (w / 2 - 0.035), foot / 2, zz), (0.05, foot, 0.045)) for zz in (-d / 2 + 0.03, d / 2 - 0.03)]
    y = h - 0.026; tot = sum(a for a, _ in drawers); H = h - foot - 0.052
    for hh, n in drawers:
        dh = H * hh / tot; ww = (w - 0.044) / n
        for k in range(n):
            x = -w / 2 + 0.022 + (k + 0.5) * ww; t.box('Wood', (x, y - dh / 2, d / 2 - 0.016), (ww - 0.007, dh - 0.008, 0.022)); pull(t, x, y - dh / 2 + 0.004, d / 2 - 0.005)
            if ww > 0.3: t.lathe('Iron', [(0, 0.004), (0.017, 0.003), (0.02, 0)], (x, y - dh / 2 + min(0.045, dh * 0.32), d / 2 - 0.005), 14, axis=(0, 0, 1))
        y -= dh
        if y > foot + 0.06: t.box('DarkWood', (0, y, d / 2 - 0.012), (w - 0.04, 0.008, 0.02))
    e = d / 2 + 0.001
    for sx in (-1, 1):      # corner irons, each with its rivets
        for y0, sy in ((foot + 0.0, 1), (h - 0.0, -1)):
            x = sx * (w / 2 + 0.0015); A = [(x, y0), (x - sx * 0.075, y0), (x - sx * 0.068, y0 + sy * 0.018), (x - sx * 0.022, y0 + sy * 0.022), (x - sx * 0.018, y0 + sy * 0.068), (x, y0 + sy * 0.075)]; t.slab('Iron', A, [], e + 0.004 if sy < 0 else e - 0.001, e + 0.0075 if sy < 0 else e + 0.0025)
            for a, b in ((0.058, 0.009), (0.012, 0.055), (0.012, 0.012)): t.lathe('Iron', [(0, 0.003), (0.003, 0.002), (0.0042, 0)], (x - sx * a, y0 + sy * b, e + (0.0075 if sy < 0 else 0.0025)), 6, axis=(0, 0, 1))
def furniture():
    t = Placed('TR_Chest', 61, T_((-1.86, 0, 2.95))); chest(t, 0.86, 0.48, 0.44, [(1.0, 2), (1.25, 1)]); t.build(bevel=0.0025)
    t = Part('TR_ChestTop', 62); folded(t, 'Indigo', (-2.02, 0.483, 2.93), 0.38, 0.3, 4, 0.018, ry=0.06); folded(t, 'Linen', (-2.015, 0.556, 2.935), 0.35, 0.27, 2, 0.016, ry=-0.03)
    # a tray with a pot of tea and two cups
    c = Vector((-1.6, 0.482, 2.95)); t.lathe('Lacquer', [(0, 0.004), (0.128, 0.004), (0.132, 0.02), (0.138, 0.02), (0.136, 0.0), (0, 0.0)], c, 32); p = c + Vector((-0.035, 0.005, -0.02)); t.lathe('Iron', [(0, 0.0), (0.042, 0.0), (0.062, 0.02), (0.066, 0.042), (0.055, 0.066), (0.034, 0.076), (0.032, 0.08), (0.02, 0.087), (0.006, 0.09), (0.008, 0.099), (0, 0.102)], p, 22, wob=0.02); t.tube('Iron', [p + Vector((0.058, 0.036, 0.0)), p + Vector((0.08, 0.05, 0.0)), p + Vector((0.092, 0.072, 0.0))], [0.011, 0.008, 0.006], 8); t.tube('Iron', [p + Vector((math.cos(a) * 0.05, 0.07 + math.sin(a) * 0.062, 0)) for a in (math.pi * k / 12 for k in range(13))], 0.0032, 6)
    for q in ((0.066, 0.052), (0.02, 0.082)): t.lathe('Ceramic', [(0, 0.004), (0.017, 0.0), (0.019, 0.005), (0.029, 0.018), (0.033, 0.045), (0.0305, 0.045), (0.026, 0.018), (0, 0.009)], c + Vector((q[0], 0.004, q[1])), 18)
    t.build(smooth=50)
    t = Placed('TR_Night', 63, T_((-1.08, 0, 0.75))); chest(t, 0.4, 0.55, 0.35, [(1, 1), (1.1, 1), (1.2, 1)], 0.06); t.build(bevel=0.0025)
    # a chamber candlestick with a good deal of candle run down it, a book left face down
    t = Part('TR_NightTop', 64); c = Vector((-1.12, 0.552, 0.72)); t.lathe('Brass', [(0, 0.003), (0.05, 0.003), (0.068, 0.016), (0.072, 0.016), (0.07, 0.011), (0.052, 0.0), (0, 0.0)], c, 28); t.lathe('Brass', [(0.021, 0.0), (0.017, 0.006), (0.017, 0.026), (0.022, 0.028), (0.0, 0.028)], c + Vector((0, 0.004, 0)), 18); t.tube('Brass', [c + Vector((0.066 + 0.02 - 0.02 * math.cos(a), 0.014 + 0.02 * math.sin(a), 0)) for a in (TAU * k / 14 for k in range(14))], 0.0032, 6, closed=True)
    t.lathe('Wax', [(0.0145, 0.0), (0.0142, 0.02), (0.0132, 0.075), (0.0125, 0.088), (0.0095, 0.09), (0.006, 0.084), (0, 0.082)], c + Vector((0, 0.03, 0)), 16, wob=0.08)
    for a, l in ((0.4, 0.05), (2.3, 0.075), (4.4, 0.035)): t.tube('Wax', [c + Vector((math.cos(a) * 0.0125, 0.116, math.sin(a) * 0.0125)), c + Vector((math.cos(a) * 0.0145, 0.116 - l * 0.6, math.sin(a) * 0.0145)), c + Vector((math.cos(a) * 0.0158, 0.116 - l, math.sin(a) * 0.0158))], [0.0022, 0.0028, 0.0044], 6, caps=True)
    t.tube('Ink', [c + Vector((0, 0.11, 0)), c + Vector((0.001, 0.126, 0))], 0.0009, 4); t.lathe('Glow', [(0, 0), (0.0042, 0.006), (0.0052, 0.012), (0.0034, 0.022), (0.0012, 0.032), (0, 0.037)], c + Vector((0.001, 0.121, 0)), 10)
    b = T_((-0.99, 0.552, 0.83), 0.5)
    for s in (-1, 1): R = []; [R.append([b @ Vector((s * x, y, z)) for x, y in ((0.0, 0.042), (0.02, 0.037), (0.055, 0.019), (0.1, 0.002), (0.101, 0.0), (0.054, 0.014), (0.02, 0.031), (0.0, 0.036))]) for z in (-0.07, 0.07)]; t.loft('Book2', R); R = [[b @ Vector((s * x, y, z)) for x, y in ((0.002, 0.035), (0.02, 0.03), (0.052, 0.013), (0.094, -0.0), (0.09, 0.0), (0.002, 0.0))] for z in (-0.065, 0.065)]; t.loft('Page', R)
    t.build(smooth=50)
    # the armchair: an oak frame with flat arms, slats under them, a back that leans on a bar; two worn cushions
    M = T_((1.65, 0, 1.08), math.atan2(-0.55, 1)); t = Placed('TR_Armchair', 65, M); W, D = 0.36, 0.36
    for sx in (-1, 1):
        for z, h in ((-D, 0.6), (D, 0.6)): t.plank('Oak', (sx * W, 0, z), (sx * W, h, z), 0.052, 0.052, up=(0, 0, 1), n=2, bow=0.001)
        rings = []
        for k in range(9): f = k / 8; z = -0.46 + f * 0.94; w = 0.052 + 0.014 * math.sin(math.pi * min(1, f * 1.15)); y = 0.614 + 0.012 * f; rings.append([(sx * W + w, y + 0.012, z), (sx * W - w, y + 0.012, z), (sx * W - w, y - 0.012, z), (sx * W + w, y - 0.012, z)])
        t.loft('Oak', rings); t.plank('Oak', (sx * W, 0.26, -D), (sx * W, 0.26, D), 0.022, 0.085); t.plank('Oak', (sx * W, 0.555, -D), (sx * W, 0.555, D), 0.02, 0.055)
        for k in range(6): z = -0.23 + k * 0.092; t.plank('Oak', (sx * W, 0.3, z), (sx * W, 0.53, z), 0.034, 0.012, up=(1, 0, 0))
    for z, y in ((D, 0.3), (-D, 0.25)): t.plank('Oak', (-W, y, z), (W, y, z), 0.022, 0.09)
    a, b = Vector((0, 0.3, -0.26)), Vector((0, 1.02, -0.5))
    for sx in (-1, 1): t.plank('Oak', a + Vector((sx * 0.285, 0, 0)), b + Vector((sx * 0.285, 0, 0)), 0.044, 0.026, up=(0, 0, 1), n=2)
    for k in range(5): f = 0.16 + k * 0.205; p = a.lerp(b, f); t.plank('Oak', p + Vector((-0.28, 0, 0)), p + Vector((0.28, 0, 0)), 0.05, 0.014, up=(0, 0.3, 1))
    t.log('Oak', (-W - 0.05, 0.7, -0.44), (W + 0.05, 0.7, -0.44), 0.013, seg=10, n=1)
    for k in range(6): z = -0.27 + k * 0.115; t.plank('Oak', (-W, 0.325, z), (W, 0.325, z), 0.05, 0.014)
    t.build(bevel=0.003)
    def on(p): return tuple(M @ Vector(p))
    ry = math.atan2(-0.55, 1); cushion('TR_Seat', 0.64, 0.68, 0.17, 'Cushion', on((0, 0.4, 0.035)), ry=ry, rx=-0.045, seed=8, n=30, press=2.5, dent=[(0.0, -0.03, 0.2, 0.03)], pipe='Cushion')
    o = cushion('TR_Back', 0.55, 0.62, 0.16, 'Cushion', (0, 0, 0), seed=9, n=28, press=2.5, dent=[(0.0, 0.06, 0.18, 0.026)], pipe='Cushion'); X = T_(on((0, 0.76, -0.325)), ry) @ T_((0, 0, 0), 0, math.pi / 2 - 0.32); C = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    for n in ('TR_Back', 'TR_Back_seam'): scene().objects[n].data.transform(C @ X @ C.inverted())
    # a blanket thrown over the arm
    vs, fs, uv = [], [], []; nx, ns = 26, 26
    for i in range(nx + 1):
        for j in range(ns + 1):
            u = i / nx; s = -0.3 + 0.86 * j / ns; z = -0.2 + u * 0.4
            if s < 0: x, y, k = 0.284, 0.652 + s, -s / 0.3
            elif s < 0.16: x, y, k = 0.284 + s, 0.652 + 0.006 * math.sin(math.pi * s / 0.16), 0
            else: x, y, k = 0.444, 0.652 - (s - 0.16), (s - 0.16) / 0.4
            x += (0.016 * k * math.sin(u * 17 + (0 if s < 0 else 2)) + 0.012 * k) * (1 if s > 0.06 else -1); z += 0.03 * k * math.sin(u * 5 + 1) - (u - 0.5) * 0.05 * k; vs.append(on((x, y, z))); uv.append((u * 0.4, j / ns * 0.86))
    for i in range(nx):
        for j in range(ns): a = i * (ns + 1) + j; fs.append((a, a + 1, a + ns + 2, a + ns + 1))
    o = _obj('TR_Throw', vs, fs, 'Wool', uv); m = o.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.008; m.offset = 0
def guitar():
    # a small parlour guitar, stood in the corner with its back to the wall
    M = T_((-1.98, 0.012, 3.44), math.pi + 0.32, -0.2); t = Placed('TR_Guitar', 71, M); hw = lambda y: (0.118 + 0.0) if y < 0 else 0
    def prof(f):                                                              # half width of the body, f 0 (tail) .. 1 (heel)
        return max(0.001, 0.152 * math.sin(math.pi * min(1, f / 0.62)) ** 0.62 * (1 - smooth(f, 0.3, 0.62)) + smooth(f, 0.3, 0.62) * (0.112 * math.sin(math.pi * min(1, max(0, (f - 0.24) / 0.76))) ** 0.5) + 0.012 * math.sin(math.pi * f))
    def smooth(x, a, b): k = min(1, max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k)
    B = 0.44; N = 30; out = [(prof(i / N), B * i / N) for i in range(N + 1)]; O = out + [(-x, y) for x, y in out[-2:0:-1]]; D = 0.092
    hole = [(math.cos(a) * 0.04, 0.285 + math.sin(a) * 0.04) for a in (TAU * k / 24 for k in range(24))]; t.slab('Spruce', O, [hole], D / 2 - 0.004, D / 2); t.slab('DarkWood', O, [], -D / 2, -D / 2 + 0.004)
    ring = [[(x, y, z) for x, y in O] for z in (-D / 2 + 0.003, D / 2 - 0.003)]; vs = [[t.v(p) for p in q] for q in ring]; t.tag([t.bm.faces.new([vs[0][i], vs[0][(i + 1) % len(O)], vs[1][(i + 1) % len(O)], vs[1][i]]) for i in range(len(O))], 'DarkWood')
    for z in (-D / 2, D / 2): t.tube('PaleWood', [(x, y, z) for x, y in O], 0.0028, 4, closed=True)
    for r in (0.047, 0.054): t.tube('Ink', [(math.cos(a) * r, 0.285 + math.sin(a) * r, D / 2 + 0.0003) for a in (TAU * k / 28 for k in range(28))], 0.001, 3, closed=True)
    t.slab('Ink', [(-0.034, 0.225), (0.034, 0.225), (0.034, 0.345), (-0.034, 0.345)], [], D / 2 - 0.03, D / 2 - 0.028); y1 = 0.79
    t.loft('Wood', [[(s * w, y, z) for s, z in ((-1, zf), (1, zf), (0.7, zf - th), (-0.7, zf - th))] for y, w, zf, th in ((B - 0.02, 0.0275, D / 2 + 0.002, 0.08), (B + 0.03, 0.0265, D / 2 + 0.002, 0.03), (y1, 0.022, D / 2 + 0.002, 0.02))]); t.box('Ink', (0, 0.56, D / 2 + 0.005), (0.047, 0.47, 0.006))
    for k in range(13): y = y1 - 0.0 - (1 - 2 ** (-k / 12)) * 0.63; t.box('Brass', (0, y, D / 2 + 0.009), (0.046, 0.0016, 0.0016))
    t.loft('Wood', [[(s * w, y, z) for s, z in ((-1, a), (1, a), (1, a - 0.015), (-1, a - 0.015))] for y, w, a in ((y1, 0.024, D / 2 + 0.003), (y1 + 0.02, 0.031, D / 2 - 0.002), (y1 + 0.145, 0.034, D / 2 - 0.03), (y1 + 0.155, 0.026, D / 2 - 0.032))]); t.box('PaleWood', (0, y1 + 0.002, D / 2 + 0.008), (0.045, 0.005, 0.009)); t.box('DarkWood', (0, 0.135, D / 2 + 0.004), (0.13, 0.022, 0.008)); t.box('PaleWood', (0, 0.139, D / 2 + 0.009), (0.062, 0.0025, 0.005))
    for k in range(6):
        x = (k - 2.5); t.tube('Brass' if k < 3 else 'Iron', [(x * 0.0102, 0.137, D / 2 + 0.0115), (x * 0.0068, y1 + 0.002, D / 2 + 0.0135), (x * 0.0075, y1 + 0.03 + 0.036 * (2.5 - abs(x)), D / 2 - 0.004)], 0.0007 if k > 2 else 0.0009, 3); s = -1 if k < 3 else 1; yy = y1 + 0.035 + (k % 3) * 0.042; t.tube('Iron', [(s * 0.03, yy, D / 2 - 0.018), (s * 0.048, yy, D / 2 - 0.018)], 0.0028, 6); t.lathe('PaleWood', [(0, -0.009), (0.006, -0.006), (0.0068, 0.0), (0.005, 0.007), (0, 0.009)], (s * 0.053, yy, D / 2 - 0.018), 8, axis=(0, 0, 1))
    t.build(bevel=0.0015, smooth=40)
def hanging():
    # a quilted work coat on the peg, let fall from its collar
    sc = scene(); w, h = 0.86, 0.82; nx, nz = 34, 34; P0 = Vector((-2.335, 1.6, 3.08)); vs = [(P0.x + 0.03 + 0.03 * math.sin(i * 0.9) * (0.3 + j / nz), P0.y - j / nz * h, P0.z + (i / nx - 0.5) * w * 0.5 + 0.02 * math.sin(j * 0.6)) for j in range(nz + 1) for i in range(nx + 1)]; fs = [(a, a + nx + 1, a + nx + 2, a + 1) for j in range(nz) for i in range(nx) for a in (j * (nx + 1) + i,)]; uv = [(i / nx * w, j / nz * h) for j in range(nz + 1) for i in range(nx + 1)]
    o = _obj('TR_Coat', vs, fs, 'Indigo', uv); g = o.vertex_groups.new(name='pin'); mid = nx // 2; g.add([mid - 3, mid - 2, mid - 1, mid, mid + 1, mid + 2, mid + 3], 1.0, 'REPLACE'); m = o.modifiers.new('cloth', 'CLOTH'); s = m.settings; s.vertex_group_mass = 'pin'; s.quality = 7; s.mass = 0.35; s.tension_stiffness = s.compression_stiffness = 16; s.shear_stiffness = 6; s.bending_stiffness = 0.7; s.air_damping = 1.5; m.collision_settings.distance_min = 0.006; m.collision_settings.use_self_collision = True; m.collision_settings.self_distance_min = 0.006
    b = Part('tmp_wall', 1); b.box('Wood', (-2.43, 1.0, 3.1), (0.06, 2.0, 1.6)); wall = b.build(); _run(o, 70, [wall]); clear('tmp_wall'); m = o.modifiers.new('thick', 'SOLIDIFY'); m.thickness = 0.006; m.offset = 0
def curtain():
    # hemp dyed with indigo, on a cane over the round window: gathered, tied back with cord, a plain hem
    WX, RY, RZ, R = 1.2, 2.25, 3.665, 0.017; t = Part('TR_Rod', 41); t.bamboo('BambooOld', (WX - 0.99, RY, RZ), (WX + 0.99, RY + 0.006, RZ), R, 9)
    for sx in (-1, 1): x = WX + sx * 0.93; t.plank('Hewn', (x, RY - 0.03, 3.82), (x, RY - 0.03, RZ - 0.035), 0.05, 0.035, n=2); t.lash((x, RY, RZ), (1, 0, 0), R, 3, 0.004, 'Rope')
    vs, fs, uv, ks = [], [], [], []; nu, nv, top = 64, 30, 5
    for sx in (-1, 1):
        b = len(vs); C = WX + sx * 0.74; r = random.Random(3 + sx); ph = [r.uniform(-0.5, 0.5) for _ in range(12)]; tie = 0.6
        for j in range(nv + top + 1):
            for i in range(nu + 1):
                u = i / nu; k = 9 * u; q = int(k); f = k - q; f = f * f * (3 - 2 * f); w = ph[q] * (1 - f) + ph[min(q + 1, 11)] * f
                if j < top: a = math.pi * (1 - j / top); x, y, z = C + (u - 0.5) * 0.36, RY + math.sin(a) * (R + 0.006) + 0.001, RZ - math.cos(a) * (R + 0.006); amp = 0.004; v = 0
                else: v = (j - top) / nv; g = math.exp(-((v - tie) / 0.13) ** 2); hw = 0.18 + 0.035 * v - 0.12 * g; amp = (0.006 + 0.026 * min(1, v / 0.16)) * (1 - 0.35 * g) + 0.012 * v; x, y, z = C + sx * (0.075 * math.exp(-((v - tie) / 0.3) ** 2)) + (u - 0.5) * 2 * hw, RY - 0.004 - v * 1.3 - 0.012 * math.sin(u * 7 + sx) * v, RZ + 0.004 + 0.02 * g
                s = math.sin(u * TAU * 5.5 + w * 2.2 + 0.7 * v); vs.append((x + 0.35 * amp * math.cos(u * TAU * 5.5 + w * 2.2), y, z + amp * s)); uv.append((u * 0.8, y))
        for j in range(nv + top):
            for i in range(nu): a = b + j * (nu + 1) + i; fs.append((a, a + nu + 1, a + nu + 2, a + 1)); ks.append(1 if j >= nv + top - 2 else 0)
        y = RY - 0.004 - tie * 1.3; t.tube('Rope', [(C + sx * 0.075 + math.cos(a) * 0.082, y + 0.01 * math.sin(a * 2 + sx), RZ + 0.024 + math.sin(a) * 0.045) for a in (TAU * k / 26 for k in range(26))], 0.0065, 5, closed=True); t.tube('Rope', [(C + sx * 0.12, y, RZ + 0.05), (C + sx * 0.18, y + 0.05, 3.74), (C + sx * 0.2, y + 0.07, 3.81)], 0.0055, 5)
    o = _obj('TR_Curtain', vs, fs, 'Indigo', uv); o.data.materials.append(mat('Linen')); [setattr(p, 'material_index', k) for p, k in zip(o.data.polygons, ks)]; t.build()

PORCH = ['TP_Lantern', 'TP_Bracket', 'TP_Bell', 'TP_Bench', 'TP_Basket', 'TP_Pot', 'TP_Vine', 'TP_Blooms', 'TP_Wood', 'TP_Barrel', 'TP_Pail', 'TP_Broom', 'TP_Sandals', 'TP_Hat', 'TP_Persimmons', 'TP_Airing']
ROOM = ['TR_Bed', 'TR_Tick', 'TR_Quilt', 'TR_Sheet', 'TR_Pillow', 'TR_Pillow_seam', 'TR_Pillow2', 'TR_Pillow2_seam', 'TR_Blanket', 'TR_Chest', 'TR_ChestTop', 'TR_Night', 'TR_NightTop', 'TR_Armchair', 'TR_Seat', 'TR_Seat_seam', 'TR_Back', 'TR_Back_seam', 'TR_Throw', 'TR_Guitar', 'TR_Coat', 'TR_Curtain', 'TR_Rod']
COL.update(Paper2='#cbbd9c', Peach='#d98a63', Soil='#2a2019', Stem='#5d6b36', Throat='#e4dfd2', Cut='#a07c52', Twig='#5a4a38', Ticking='#c9bfa8', Oak='#5a3d28', Page='#d9cba8', Spruce='#b0803f', Ceramic='#c3b699', Book2='#2f3d35')
def porch():
    with using(): lantern(); bench(); pot(); stores(); airing()
    return {n: tris(scene().objects[n]) for n in PORCH}
ROOM_WALLS = [((0,-0.05,2.15),(5,0.1,3.6)), ((-2.55,1.3,2.15),(0.2,2.6,3.6)), ((2.55,1.3,2.15),(0.2,2.6,3.6)), ((0,1.3,0.35),(5,2.6,0.2)), ((-1.95,1.3,3.9),(1.1,2.6,0.2)), ((0.1,1.3,3.9),(1.0,2.6,0.2)), ((2.1,1.3,3.9),(0.7,2.6,0.2))]
def room(*what):
    with using(): [f() for f in (what or (bed, furniture, guitar, hanging, curtain))]
    return {n: tris(scene().objects[n]) for n in ROOM if n in scene().objects}
