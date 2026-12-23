# Lighthouse build helpers (run inside Blender). Everything lives in its own scene 'YG_Lighthouse'; the user's
# scene is never touched. Blender is Z-up; glTF export turns Blender (x, y, z) into (x, z, -y), so Blender -Y is the
# lighthouse's local +z in the game (seaward). Units: metres; z = 0 is the levelled terrace.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix
OUT = r"C:\Users\kumar\yugure_blender\lighthouse"
os.makedirs(OUT, exist_ok=True)
TAU = math.pi * 2
# shared dimensions: tower axis, floor inside, top of the shaft, gallery deck, lantern
TX, TY = 0.0, -3.2
Z0, ZT = 0.45, 15.0
DECK = ZT + 0.95
RB, RT = 2.42, 1.92                          # shaft outer radius at the foot and the top
R = lambda z: RB - (RB - RT) * (z - Z0) / (ZT - Z0)
RI = lambda z: R(z) - (0.52 - 0.17 * (z - Z0) / (ZT - Z0))
GAL = 2.78                                   # gallery deck radius
LR = 1.62                                    # lantern radius

def scene():
    sc = bpy.data.scenes.get('YG_Lighthouse') or bpy.data.scenes.new('YG_Lighthouse')
    return sc

def clear(prefix):
    sc = scene()
    for o in list(sc.objects):
        if o.name.startswith(prefix):
            me = o.data if o.type == 'MESH' else None
            bpy.data.objects.remove(o, do_unlink=True)
            if me and me.users == 0: bpy.data.meshes.remove(me)

def mat(name, col, rough=0.8, metal=0.0, emit=None, estr=4.0, alpha=None):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = estr
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        try: m.surface_render_method = 'BLENDED'
        except Exception: pass
    return m

def srgb(h):
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)

M = {}
def materials():
    M['White'] = mat('LH_White', srgb('#e9e6dc'), 0.85)
    M['Granite'] = mat('LH_Granite', srgb('#8e8a82'), 0.9)
    M['GraniteDark'] = mat('LH_GraniteDark', srgb('#6c6963'), 0.92)
    M['Iron'] = mat('LH_Iron', srgb('#1d1f20'), 0.55, 0.6)
    M['Copper'] = mat('LH_Copper', srgb('#4f8a76'), 0.6, 0.35)
    M['Glass'] = mat('LH_Glass', srgb('#c9d7da'), 0.05, 0.0, alpha=0.25)
    M['Brass'] = mat('LH_Brass', srgb('#b08a46'), 0.35, 0.9)
    M['Lens'] = mat('LH_Lens', srgb('#dfe9e6'), 0.02, 0.0, alpha=0.45)
    M['Lamp'] = mat('LH_Lamp', srgb('#fff1cf'), 0.5, 0.0, emit=srgb('#ffd890'), estr=10)
    M['Plaster'] = mat('LH_Plaster', srgb('#e4dfd2'), 0.9)
    M['PlasterIn'] = mat('LH_PlasterIn', srgb('#d9cfbb'), 0.9)
    M['Tile'] = mat('LH_Tile', srgb('#4b4f55'), 0.5, 0.1)
    M['Paint'] = mat('LH_Paint', srgb('#2f4a3e'), 0.6)          # window frames, doors: a deep sea green
    M['Wood'] = mat('LH_Wood', srgb('#7a5a3c'), 0.75)
    M['Floor'] = mat('LH_Floor', srgb('#8a6a48'), 0.7)
    M['Brick'] = mat('LH_Brick', srgb('#8a4e3a'), 0.9)
    M['Dark'] = mat('LH_Dark', srgb('#0d0e10'), 0.9)
    M['Red'] = mat('LH_Red', srgb('#a3372b'), 0.6)
    M['Rope'] = mat('LH_Rope', srgb('#b49a6c'), 0.95)
    return M

class MB:
    """collect geometry into one bmesh with material slots"""
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new(); self.slots = []
        self.uv = self.bm.loops.layers.uv.new('UVMap')
    def mi(self, key):
        if key not in self.slots: self.slots.append(key)
        return self.slots.index(key)
    def _tag(self, faces, key):
        i = self.mi(key)
        for f in faces: f.material_index = i
    def add_geom(self, res, key):
        faces = [g for g in res if isinstance(g, bmesh.types.BMFace)]
        self._tag(faces, key); return faces
    def box(self, key, c, size, rot=0.0):
        mtx = Matrix.Translation(Vector(c)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Diagonal((*size, 1))
        r = bmesh.ops.create_cube(self.bm, size=1.0, matrix=mtx)
        faces = list({f for v in r['verts'] for f in v.link_faces})
        self._tag(faces, key); return faces
    def cyl(self, key, c, r1, h, seg=16, r2=None, caps=True, axis='Z', rot=None):
        mtx = Matrix.Translation(Vector(c))
        if axis == 'X': mtx = mtx @ Matrix.Rotation(math.pi / 2, 4, 'Y')
        elif axis == 'Y': mtx = mtx @ Matrix.Rotation(math.pi / 2, 4, 'X')
        if rot is not None: mtx = Matrix.Translation(Vector(c)) @ rot
        mtx = mtx @ Matrix.Translation((0, 0, h / 2))
        r = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r1 if r2 is None else r2, depth=h, matrix=mtx)
        faces = list({f for v in r['verts'] for f in v.link_faces})
        self._tag(faces, key); return faces
    def sphere(self, key, c, r, seg=12, rings=8, scale=(1, 1, 1)):
        mtx = Matrix.Translation(Vector(c)) @ Matrix.Diagonal((*scale, 1))
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=r, matrix=mtx)
        faces = list({f for v in res['verts'] for f in v.link_faces})
        self._tag(faces, key); return faces
    def lathe(self, key, prof, seg, c=(0, 0, 0), a0=0.0, a1=TAU, closed=None, flip=False):
        """surface of revolution through profile [(r, z)...] around a vertical axis at c"""
        full = abs(a1 - a0 - TAU) < 1e-6
        n = seg if full else seg + 1
        rings = []
        for (r, z) in prof:
            ring = []
            for k in range(n):
                a = a0 + (a1 - a0) * k / seg
                ring.append(self.bm.verts.new((c[0] + math.cos(a) * r, c[1] + math.sin(a) * r, c[2] + z)))
            rings.append(ring)
        faces = []
        for i in range(len(rings) - 1):
            A, B = rings[i], rings[i + 1]
            for k in range(seg):
                k1 = (k + 1) % n
                q = [A[k], A[k1], B[k1], B[k]]
                if flip: q.reverse()
                if len({v.co.to_tuple(5) for v in q}) < 3: continue
                try: faces.append(self.bm.faces.new(q))
                except ValueError: pass
        self._tag(faces, key); return faces
    def poly(self, key, pts):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs); self._tag([f], key); return f
    def tube(self, key, path, r, seg=6, closed=False):
        """a round bar along a polyline of 3D points"""
        pts = [Vector(p) for p in path]
        rings = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if closed: t = (pts[(i + 1) % len(pts)] - pts[i - 1]).normalized()
            up = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            u = t.cross(up).normalized(); v = t.cross(u).normalized()
            rings.append([self.bm.verts.new(p + (u * math.cos(a) + v * math.sin(a)) * r) for a in [TAU * k / seg for k in range(seg)]])
        faces = []
        L = len(rings) if closed else len(rings) - 1
        for i in range(L):
            A, B = rings[i], rings[(i + 1) % len(rings)]
            for k in range(seg):
                try: faces.append(self.bm.faces.new([A[k], A[(k + 1) % seg], B[(k + 1) % seg], B[k]]))
                except ValueError: pass
        self._tag(faces, key); return faces
    def build(self, parent=None, smooth_deg=40):
        me = bpy.data.meshes.new(self.name)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        self.bm.to_mesh(me); self.bm.free()
        for k in self.slots: me.materials.append(M[k])
        o = bpy.data.objects.new(self.name, me)
        scene().collection.objects.link(o)
        try:
            me.set_sharp_from_angle(angle=math.radians(smooth_deg))
        except Exception:
            for p in me.polygons: p.use_smooth = True
        if parent: o.parent = parent
        return o

def boolean_cut(obj, cutters):
    """cut openings: cutters are (center, size, rotZ) boxes; the reveal faces take the object's first material"""
    cb = MB(obj.name + '_cut')
    for c, s, r in cutters: cb.box(obj.data.materials[0].name.replace('LH_', '') if False else list(M.keys())[0], c, s, r)
    cut = cb.build()
    cut.data.materials.clear(); cut.data.materials.append(obj.data.materials[0])
    mod = obj.modifiers.new('cut', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'
    bpy.context.window.scene = scene()
    for o in scene().objects: o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    me = cut.data; bpy.data.objects.remove(cut, do_unlink=True); bpy.data.meshes.remove(me)
