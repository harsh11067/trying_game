# Finish the lighthouse, in stages short enough that Blender keeps answering between them:
#   prep()        backup of the lighthouse scene, snapshot camera and sun removed, metre-scale box UVs (UVMap)
#   normals()     faces wound inward on open surfaces turned out (one BVH of the whole lighthouse, built once)
#   bake(names)   a lightmap UV set (UVAO) and a Cycles ambient-occlusion bake per piece, saved as ao_<piece>.png
#   export()      one GLB of the exported pieces and a .blend of the lighthouse scene
# Use: exec(open(r"...\lh_finish.py").read()); then call the stage.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
import time
from mathutils.bvhtree import BVHTree
sc = scene()
AO = {'LH_Tower': 1024, 'LH_Stair': 512, 'LH_Gallery': 256, 'LH_Lantern': 512, 'LH_HouseWalls': 1024, 'LH_House': 1024, 'LH_Roof': 512, 'LH_Site': 1024}
EXPORT = ['LH_Tower', 'LH_Stair', 'LH_Gallery', 'LH_Lantern', 'LH_Glazing', 'LH_Lens', 'LH_HouseWalls', 'LH_House', 'LH_Roof', 'LH_Site', 'LH_Flag', 'LH_Laundry', 'LH_Step']

class in_scene:
    """the lighthouse scene in the window while a stage runs, the user's scene back afterwards"""
    def __enter__(self):
        self.user = bpy.context.window.scene; bpy.context.window.scene = sc
    def __exit__(self, *a):
        bpy.context.window.scene = self.user

def box_uv(o):
    me = o.data
    uv = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        ls = [uv.data[li].uv for li in p.loop_indices]
        if any(abs(u.x) > 1e-6 or abs(u.y) > 1e-6 for u in ls): continue      # keeps hand-set UVs (the roof tiles)
        n = p.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = ((co.y, co.z) if ax == 0 else (co.x, co.z) if ax == 1 else (co.x, co.y))

def prep():
    bpy.data.libraries.write(os.path.join(OUT, 'lighthouse_before_finish.blend'), {sc}, fake_user=True)
    for n in ('LH_SnapCam', 'LH_SnapSun'):
        x = bpy.data.objects.get(n)
        if x: bpy.data.objects.remove(x, do_unlink=True)
    for n in EXPORT:
        o = bpy.data.objects.get(n)
        if o: box_uv(o)
    return {n: [m.type for m in bpy.data.objects[n].modifiers] for n in EXPORT if bpy.data.objects.get(n) and bpy.data.objects[n].modifiers}

def lh_tree():
    deps = bpy.context.evaluated_depsgraph_get(); verts, polys = [], []
    for o in sc.objects:
        if o.type != 'MESH': continue
        oe = o.evaluated_get(deps); me = oe.to_mesh(); mw = o.matrix_world; b = len(verts)
        verts.extend(mw @ v.co for v in me.vertices)
        polys.extend([b + i for i in p.vertices] for p in me.polygons)
        oe.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys)

def fix_normals(o, tree, K=14, dist=4.0):
    """flip faces whose front is enclosed while their back is clearly open (open surfaces the builder wound inward)"""
    import random
    rnd = random.Random(3); me = o.data; mw = o.matrix_world; m3 = mw.to_3x3(); sel = []
    dirs = []
    for i in range(K):
        u1, u2 = (i + 0.5) / K, rnd.random(); r, ph = math.sqrt(u1), TAU * u2
        dirs.append((r * math.cos(ph), r * math.sin(ph), math.sqrt(max(0.0, 1 - u1))))
    for p in me.polygons:
        if p.area < 0.002: continue
        c = mw @ p.center; n = (m3 @ p.normal).normalized()
        t = n.orthogonal().normalized(); b = n.cross(t); esc = [0, 0]
        for side, sg in ((0, 1), (1, -1)):
            nn = n * sg; o0 = c + nn * 0.004
            for (x, y, z) in dirs:
                if tree.ray_cast(o0, (t * x + b * y + nn * z).normalized(), dist)[0] is None: esc[side] += 1
        if esc[0] < 0.3 * K and esc[1] > 0.7 * K: sel.append(p.index)
    if sel:
        import bmesh as _bm
        bm = _bm.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
        _bm.ops.reverse_faces(bm, faces=[bm.faces[i] for i in sel]); bm.to_mesh(me); bm.free(); me.update()
    return len(sel)

def normals():
    t0 = time.time(); tree = lh_tree(); out = {}
    for n in AO:
        o = bpy.data.objects.get(n)
        if o: out[n] = fix_normals(o, tree)
    return out, round(time.time() - t0, 1)

def ao_uv(o):
    me = o.data
    if 'UVAO' in me.uv_layers: me.uv_layers.remove(me.uv_layers['UVAO'])
    me.uv_layers.active = me.uv_layers.new(name='UVAO')
    for x in sc.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0, scale_to_bounds=True)
    bpy.ops.object.mode_set(mode='OBJECT')

def bake(names, samples=96):
    log = {}
    with in_scene():
        sc.render.engine = 'CYCLES'; sc.cycles.samples = samples
        try: sc.cycles.device = 'GPU'
        except Exception: pass
        if not sc.world: sc.world = bpy.data.worlds.new('LH_World')
        sc.world.light_settings.distance = 1.2
        sc.render.bake.margin = 6
        for n in names:
            o = bpy.data.objects.get(n); res = AO[n]
            if not o: continue
            t0 = time.time(); ao_uv(o)
            img = bpy.data.images.get('AO_' + n) or bpy.data.images.new('AO_' + n, res, res, alpha=False)
            img.scale(res, res); img.colorspace_settings.name = 'Non-Color'
            for m in o.data.materials:
                nt = m.node_tree
                nd = nt.nodes.get('AO_BAKE') or nt.nodes.new('ShaderNodeTexImage'); nd.name = 'AO_BAKE'
                nd.image = img; nt.nodes.active = nd
            for x in sc.objects: x.select_set(False)
            o.select_set(True); bpy.context.view_layer.objects.active = o
            bpy.ops.object.bake(type='AO', use_clear=True, margin=6)
            img.filepath_raw = os.path.join(OUT, 'ao_' + n + '.png'); img.file_format = 'PNG'; img.save()
            o.data.uv_layers.active = o.data.uv_layers['UVMap']; o.data.uv_layers['UVMap'].active_render = True
            log[n] = round(time.time() - t0, 1)
    return log

def export():
    for m in bpy.data.materials:      # the bake nodes come out again so the export carries plain materials
        if m.name.startswith('LH_') and m.node_tree and m.node_tree.nodes.get('AO_BAKE'):
            m.node_tree.nodes.remove(m.node_tree.nodes['AO_BAKE'])
    with in_scene():
        for x in sc.objects: x.select_set(False)
        for n in EXPORT:
            o = bpy.data.objects.get(n)
            if o: o.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'lighthouse.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True,
                                  export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True)
    bpy.data.libraries.write(os.path.join(OUT, 'lighthouse.blend'), {sc}, fake_user=True)
    return os.path.getsize(os.path.join(OUT, 'lighthouse.glb'))
