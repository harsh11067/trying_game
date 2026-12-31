# Building in Blender in the game's own frame (x right, y up, z toward the front), by the parts a carpenter would use.
# Used by treehouse.py and treehouse_room.py; everything goes to my own scenes, the user's scene is never touched.
import bpy, bmesh, math, os, random
from mathutils import Vector, Matrix, noise
TAU = math.pi * 2
HOME = r"C:\Users\kumar\yugure_blender\treehouse"
os.makedirs(HOME, exist_ok=True)
SCENE = 'YG_Treehouse'
def scene(name=None):
    n = name or SCENE; return bpy.data.scenes.get(n) or bpy.data.scenes.new(n)
def G(p): return Vector((p[0], -p[2], p[1]))                # game → Blender
def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]; return [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
COL = dict(Cedar='#7a6b5a', Deck='#80705c', Hewn='#5f4c38', Charred='#2c2724', Shake='#6d675e', Bamboo='#8f7f58', BambooOld='#77705c', Straw='#a88f5c', RiverStone='#7f7d76', Earth='#c8b48e', Iron='#2e2a27', Clay='#8a5138',
           Glaze='#35505c', Leaf='#4c6b34', Petal='#5b5fa8', PetalPale='#d9d6e6', Paper='#e9dcc0', Lacquer='#1d1613', Rope='#8a7350', PaleWood='#8d6c4c', Wood='#6b4a33', DarkWood='#4a3324', Linen='#d8d0be', Indigo='#2c3f5c', Brass='#9a7a3e',
           Persimmon='#b5531f', Bark='#4d3a2e', Quilt='#8a5a4a', QuiltBack='#33425a', Sashiko='#2c3f5c', Cushion='#7a3f33', Wax='#e8dfc8', Glow='#ffe2a8', Wicker='#80633f', Leather='#4d3524', Ink='#1b1815', Moss='#5a6b36', Wool='#8f8577', Water='#22302c', Copper='#8a5236')
def mat(key):
    m = bpy.data.materials.get('YG_' + key)
    if not m:
        m = bpy.data.materials.new('YG_' + key); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*srgb(COL[key]), 1); b.inputs['Roughness'].default_value = 0.8; m.diffuse_color = (*srgb(COL[key]), 1)
    return m
def clear(name, sc=None):
    for o in list(scene(sc).objects):
        if o.name == name or o.name.startswith(name + '.'):
            me = o.data; bpy.data.objects.remove(o, do_unlink=True)
            if me and me.users == 0 and isinstance(me, bpy.types.Mesh): bpy.data.meshes.remove(me)


class Part:
    """one object of the house; faces are grouped by what they are made of"""
    def __init__(self, name, seed=1):
        self.name = name; self.bm = bmesh.new(); self.uv = self.bm.loops.layers.uv.new('UVMap'); self.keys = []; self.r = random.Random(seed); self.sharp = self.bm.edges.layers.float.new('bevel_weight_edge')
    def tag(self, fs, key):
        if key not in self.keys: self.keys.append(key)
        i = self.keys.index(key)
        for f in fs: f.material_index = i
        return fs
    def v(self, p): return self.bm.verts.new(G(p))
    def u(self, k): return self.r.uniform(-k, k)
    def loft(self, key, rings, cap=True, closed=False):
        """skin a list of rings of points (each the same length, going round)"""
        R = [[self.v(p) for p in q] for q in rings]; n = len(R[0]); fs = []
        for a, b in zip(R, R[1:] + ([R[0]] if closed else [])):
            for k in range(n):
                k1 = (k + 1) % n
                try: fs.append(self.bm.faces.new([a[k], a[k1], b[k1], b[k]]))
                except ValueError: pass
        if cap and not closed:
            fs.append(self.bm.faces.new(R[0][::-1])); fs.append(self.bm.faces.new(R[-1]))
        if n == 4:                                                          # sawn timber: its arrises are eased (build), rope and poles are not
            for f in fs:
                for e in f.edges: e[self.sharp] = 1.0
        return self.tag(fs, key)
    # ---- timber
    def plank(self, key, a, b, w, t, up=(0, 1, 0), n=1, bow=0.0, wane=0.0, roll=0.0, cut0=0.0, cut1=0.0):
        """a sawn board from a to b: w wide, t thick, `up` its face. bow: how far it wanders; wane: uneven edges; cut: slanted ends"""
        A, B = Vector(a), Vector(b); d = (B - A).normalized(); L = (B - A).length; up = Vector(up); s = d.cross(up).normalized(); q = s.cross(d).normalized()
        if roll: m = Matrix.Rotation(roll, 3, d); s, q = m @ s, m @ q
        rings = []; ph = self.r.random() * 9
        for i in range(n + 1):
            f = i / n; p = A + d * L * f; off = bow * math.sin(math.pi * f) * (0.6 + 0.4 * math.sin(ph)); p = p + q * off + s * bow * 0.6 * math.sin(math.pi * f + ph) * math.sin(math.pi * f); ww = w * (1 + (self.u(wane) if wane else 0)) / 2; h = t / 2; k = (cut0 if i == 0 else cut1 if i == n else 0)
            rings.append([p + s * ww + q * h + d * k * h, p - s * ww + q * h + d * k * h, p - s * ww - q * h - d * k * h, p + s * ww - q * h - d * k * h])
        return self.loft(key, rings)
    def box(self, key, c, size, ry=0.0):
        x, y, z = c; w, h, d = size; cs, sn = math.cos(ry), math.sin(ry); e = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
        return self.loft(key, [[(x + a * cs + b * sn, yy, z - a * sn + b * cs) for a, b in e] for yy in (y - h / 2, y + h / 2)])
    def log(self, key, a, b, r0, r1=None, seg=10, n=4, wob=0.05, bend=0.0, up=(0, 1, 0), flat=1.0, caps=True):
        """a round pole, never quite round and never quite straight"""
        A, B = Vector(a), Vector(b); r1 = r0 if r1 is None else r1; d = (B - A).normalized(); U = Vector(up) if abs(d.dot(Vector(up))) < 0.95 else Vector((1, 0, 0)); s = d.cross(U).normalized(); q = s.cross(d).normalized(); ph = self.r.random() * 40; rings = []
        for i in range(n + 1):
            f = i / n; p = A.lerp(B, f) + q * bend * math.sin(math.pi * f) + s * bend * 0.35 * math.sin(math.pi * f * 1.7 + ph); r = r0 + (r1 - r0) * f
            rings.append([p + (s * math.cos(t) + q * math.sin(t) * flat) * r * (1 + wob * noise.noise(Vector((math.cos(t) * 1.6 + ph, math.sin(t) * 1.6, f * 5)))) for t in (TAU * k / seg for k in range(seg))])
        return self.loft(key, rings, cap=caps)
    def bamboo(self, key, a, b, r, seg=7, node=0.3):
        """a cane, with its joints"""
        A, B = Vector(a), Vector(b); L = (B - A).length; d = (B - A) / L; U = Vector((0, 1, 0)) if abs(d.y) < 0.95 else Vector((1, 0, 0)); s = d.cross(U).normalized(); q = s.cross(d).normalized(); at = [0.0]; x = node * self.r.uniform(0.3, 0.9)
        while x < L - 0.04: at += [x - 0.007, x, x + 0.007]; x += node * self.r.uniform(0.85, 1.12)
        at.append(L); rings = []
        for i, x in enumerate(at):
            k = 1.0 if i in (0, len(at) - 1) else (1.12 if (i - 1) % 3 == 1 else 0.985); rr = r * k * (1 - 0.12 * x / L); rings.append([A + d * x + (s * math.cos(t) + q * math.sin(t)) * rr for t in (TAU * j / seg for j in range(seg))])
        return self.loft(key, rings)
    def split_bamboo(self, key, a, b, r, seg=7, th=0.006, flip=1):
        """half a cane, open side up: a gutter"""
        A, B = Vector(a), Vector(b); d = (B - A).normalized(); s = d.cross(Vector((0, 1, 0))).normalized(); q = s.cross(d).normalized() * flip; ang = [math.pi + math.pi * k / seg for k in range(seg + 1)]
        return self.loft(key, [[p + (s * math.cos(t) + q * math.sin(t)) * r for t in ang] + [p + (s * math.cos(t) + q * math.sin(t)) * (r - th) for t in ang[::-1]] for p in (A, A.lerp(B, 0.5), B)])
    # ---- turned, tied and found
    def lathe(self, key, prof, c=(0, 0, 0), seg=20, axis=(0, 1, 0), wob=0.0, uv=None, a0=0.0, a1=TAU):
        """profile [(radius, height)…] about an axis through c"""
        ax = Vector(axis).normalized(); s = ax.cross(Vector((0, 0, 1)) if abs(ax.z) < 0.9 else Vector((1, 0, 0))).normalized(); q = ax.cross(s).normalized(); C = Vector(c); full = abs(a1 - a0 - TAU) < 1e-6; n = seg if full else seg + 1; R = []
        for r, h in prof: R.append([self.v(C + ax * h + (s * math.cos(t) + q * math.sin(t)) * max(r, 1e-5) * (1 + (wob * noise.noise(Vector((math.cos(t) * 2, math.sin(t) * 2, h * 6))) if wob else 0))) for t in (a0 + (a1 - a0) * k / seg for k in range(n))])
        fs = []; hs = [h for _, h in prof]; h0, h1 = min(hs), max(hs)
        for i in range(len(R) - 1):
            for k in range(seg):
                k1 = (k + 1) % n; q4 = [R[i][k], R[i][k1], R[i + 1][k1], R[i + 1][k]]
                try: f = self.bm.faces.new(q4)
                except ValueError: continue
                fs.append(f)
                for l, (u, w) in zip(f.loops, ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1))): l[self.uv].uv = (u / seg, (hs[w] - h0) / max(1e-6, h1 - h0))
        return self.tag(fs, key)
    def tube(self, key, path, r, seg=6, closed=False, caps=False):
        P = [Vector(p) for p in path]; rings = []; L = len(P); prev = None
        for i, p in enumerate(P):
            t = ((P[(i + 1) % L] - P[i - 1]) if closed else (P[min(i + 1, L - 1)] - P[max(i - 1, 0)])).normalized()
            if prev is None: a = Vector((0, 1, 0)) if abs(t.y) < 0.9 else Vector((1, 0, 0)); prev = t.cross(a).normalized()
            prev = (prev - t * prev.dot(t)).normalized(); o = t.cross(prev); rr = r[i] if isinstance(r, (list, tuple)) else r; rings.append([p + (prev * math.cos(a) + o * math.sin(a)) * rr for a in (TAU * k / seg for k in range(seg))])
        return self.loft(key, rings, cap=caps, closed=closed)
    def lash(self, c, axis, r, turns=4, rope=0.007, key='Straw', tail=True):
        """a rope wound round a pole and tied"""
        ax = Vector(axis).normalized(); s = ax.cross(Vector((0, 1, 0)) if abs(ax.y) < 0.9 else Vector((1, 0, 0))).normalized(); q = ax.cross(s); C = Vector(c); n = int(turns * 7); w = rope * 1.9 * turns; P = [C + ax * (w * (i / n - 0.5)) + (s * math.cos(TAU * turns * i / n) + q * math.sin(TAU * turns * i / n)) * (r + rope * 0.7) for i in range(n + 1)]
        if tail: P.append(P[-1] + s * 0.02 + Vector((0, -0.05, 0))); P.append(P[-1] + s * 0.012 + Vector((self.u(0.02), -0.05, self.u(0.02))))
        return self.tube(key, P, rope, 4)
    def stone(self, key, c, size, seed=None, sub=2, rough=0.16, flat=0.0):
        """a river stone: `size` its three half-axes; flat: how far its underside is ground off"""
        ph = Vector((self.r.random() * 50, self.r.random() * 50, 0)) if seed is None else Vector((seed * 3.7, seed * 1.3, 0)); a = self.r.random() * TAU; r = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=1.0); cs, sn = math.cos(a), math.sin(a)
        for v in r['verts']:
            p = v.co.copy(); k = 1 + rough * noise.noise(p * 0.8 + ph) + rough * 0.22 * noise.noise(p * 1.7 + ph); x, y, z = p.x * size[0] * k, p.z * size[1] * k, p.y * size[2] * k; y = max(y, -size[1] * (1 - flat)) if flat else y; v.co = G((c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs))
        fs = list({f for v in r['verts'] for f in v.link_faces})
        for f in fs: f.smooth = True
        self.face(fs, None, G(c))
        return self.tag(fs, key)
    def face(self, fs, out=None, centre=None):
        """which way these faces look: toward `out` (in the game's frame), or away from a centre"""
        self.facing = getattr(self, 'facing', None) or []; self.facing += [(f, G(out) if out is not None else f.calc_center_median() - centre) for f in fs]
    def slab(self, key, outline, holes, z0, z1, place=lambda x, y, z: (x, y, z)):
        """a flat wall: an outline [(x, y)…] with holes, from z0 to z1"""
        fs = []; loops = [outline] + holes
        for z in (z0, z1):
            es = []
            for L in loops: vs = [self.v(place(x, y, z)) for x, y in L]; es += [self.bm.edges.new((vs[i], vs[(i + 1) % len(vs)])) for i in range(len(vs))]
            r = bmesh.ops.triangle_fill(self.bm, use_beauty=True, use_dissolve=False, edges=es); fs += [g for g in r['geom'] if isinstance(g, bmesh.types.BMFace)]
        for L in loops:
            a = [self.v(place(x, y, z0)) for x, y in L]; b = [self.v(place(x, y, z1)) for x, y in L]
            for i in range(len(L)): j = (i + 1) % len(L); fs.append(self.bm.faces.new([a[i], a[j], b[j], b[i]]))
        bmesh.ops.remove_doubles(self.bm, verts=list({v for f in fs for v in f.verts}), dist=1e-5)     # one closed shell, so its normals can be told apart
        return self.tag([f for f in fs if f.is_valid], key)
    def build(self, origin=(0, 0, 0), bevel=0.0, smooth=38, segs=1, scn=None):
        """→ object with its origin at `origin`"""
        clear(self.name, scn); me = bpy.data.meshes.new(self.name); bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        for f, n in getattr(self, 'facing', ()):          # open sheets have no inside: they face the way they were meant to
            if f.is_valid and (f.normal_update() or f.normal).dot(n) < 0: f.normal_flip()
        for e in self.bm.edges:
            if e[self.sharp] and (len(e.link_faces) != 2 or e.calc_face_angle(0) < 0.7): e[self.sharp] = 0.0
        bmesh.ops.translate(self.bm, vec=-G(origin), verts=self.bm.verts); self.bm.to_mesh(me); self.bm.free()
        for k in self.keys: me.materials.append(mat(k))
        o = bpy.data.objects.new(self.name, me); o.location = G(origin); scene(scn).collection.objects.link(o); me.set_sharp_from_angle(angle=math.radians(smooth)); [setattr(p, 'use_smooth', True) for p in me.polygons]
        soft = {i for i, k in enumerate(self.keys) if k == 'RiverStone'}      # water-worn: no edge on them anywhere
        if soft:
            ev = {}
            for p in me.polygons:
                for e in p.edge_keys: ev.setdefault(e, []).append(p.material_index in soft)
            for e in me.edges:
                if all(ev.get(e.key, [False])): e.use_edge_sharp = False
        if bevel: b = o.modifiers.new('ease', 'BEVEL'); b.width = bevel; b.segments = segs; b.limit_method = 'WEIGHT'; b.harden_normals = True; b.use_clamp_overlap = True
        return o


def tris(o):
    dg = bpy.context.evaluated_depsgraph_get(); m = o.evaluated_get(dg).to_mesh(); m.calc_loop_triangles(); n = len(m.loop_triangles); o.evaluated_get(dg).to_mesh_clear(); return n
class using:
    """work in one of my scenes and give the user's back after"""
    def __init__(self, name=None): self.n = name
    def __enter__(self): self.w = bpy.context.window; self.prev = self.w.scene; self.w.scene = scene(self.n); return scene(self.n)
    def __exit__(self, *a): self.w.scene = self.prev
def export(names, path, scn=None):
    with using(scn) as sc:
        for o in sc.objects: o.select_set(False)
        for n in names: sc.objects[n].select_set(True)
        E = bpy.ops.export_scene.gltf.get_rna_type().properties; X = {'export_vertex_color': 'ACTIVE'} if 'export_vertex_color' in E and 'ACTIVE' in [i.identifier for i in E['export_vertex_color'].enum_items] else {}
        bpy.ops.export_scene.gltf(**X, filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True, export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True, export_animations=False)
    return os.path.getsize(path)
def keep(path, *names):
    """save my scenes as a .blend of their own, without touching the file the user has open"""
    bpy.data.libraries.write(path, {bpy.data.scenes[n] for n in names}, path_remap='ABSOLUTE', fake_user=True, compress=True); return os.path.getsize(path)
def finish(names, extra=(), rays=14, dist=0.75, low=0.3, soft=1.0):
    """bake how enclosed every corner is into a colour (call after keep(): it applies the modifiers). extra: boxes [(centre, size)] of
    walls and floors that are not in the scene but do shade it"""
    import numpy as np
    sc = scene(); dg = bpy.context.evaluated_depsgraph_get(); V = []; T = []; off = 0; new = {}
    for n in names:
        o = sc.objects[n]; me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); new[n] = me
    for n in names:
        o = sc.objects[n]; o.modifiers.clear(); o.data = new[n]; me = o.data; me.calc_loop_triangles(); M = o.matrix_world; V += [M @ v.co for v in me.vertices]; T += [tuple(i + off for i in t.vertices) for t in me.loop_triangles]; off += len(me.vertices)
    for c, s in extra:
        q = [G((c[0] + a * s[0] / 2, c[1] + b * s[1] / 2, c[2] + d * s[2] / 2)) for a in (-1, 1) for b in (-1, 1) for d in (-1, 1)]; V += q; T += [tuple(i + off for i in t) for t in ((0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3))]; off += 8
    from mathutils.bvhtree import BVHTree
    tree = BVHTree.FromPolygons(V, T); rnd = random.Random(5); D = []
    for k in range(rays): u, a = (k + 0.5) / rays, TAU * ((k * 0.61803) % 1); r = math.sqrt(u); D.append((r * math.cos(a), r * math.sin(a), math.sqrt(1 - u)))
    for n in names:
        o = sc.objects[n]; me = o.data; M = o.matrix_world; R = M.to_3x3(); nor = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', nor); nor = nor.reshape(-1, 3); vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi); done = {}; out = np.ones((len(me.loops), 4), np.float32)
        for li in range(len(vi)):
            q = nor[li]; key = (int(vi[li]), round(float(q[0]) * 4), round(float(q[1]) * 4), round(float(q[2]) * 4)); a = done.get(key)
            if a is None:
                N = (R @ Vector(q)).normalized(); s = N.orthogonal().normalized(); t = N.cross(s); p = M @ me.vertices[key[0]].co + N * 0.004; hit = 0.0
                for x, y, z in D:
                    h = tree.ray_cast(p, s * x + t * y + N * z, dist)[3]
                    if h is not None: hit += 1 - (h / dist) ** 0.8
                a = done[key] = low + (1 - low) * (1 - hit / rays) ** soft
            out[li, :3] = a
        for c in list(me.color_attributes): me.color_attributes.remove(c)
        c = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', out.ravel()); me.color_attributes.active_color = c; me.color_attributes.render_color_index = 0
