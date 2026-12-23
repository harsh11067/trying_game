# --- safe-job preamble: run JOB() inside a throw-away scene and remove everything it created.
# Never touches the user's scene or saves the .blend.
import bpy, os, sys, math, traceback
EX = r"C:\Users\kumar\yugure_blender"
_KINDS = ['objects', 'meshes', 'materials', 'images', 'actions', 'armatures', 'textures', 'node_groups',
          'collections', 'cameras', 'lights', 'curves', 'worlds', 'shape_keys']
def _snap():
    return {k: set(getattr(bpy.data, k).keys()) for k in _KINDS}
def run_safe(job):
    win = bpy.context.window
    orig = win.scene
    before = _snap()
    tmp = bpy.data.scenes.new("yugure_tmp")
    win.scene = tmp
    try:
        job(tmp)
    except Exception:
        print("JOB ERROR\n" + traceback.format_exc())
    finally:
        try:
            if bpy.context.object and bpy.context.object.mode != 'OBJECT':
                bpy.ops.object.mode_set(mode='OBJECT')
        except Exception: pass
        win.scene = orig
        for o in list(tmp.objects):
            try: bpy.data.objects.remove(o, do_unlink=True)
            except Exception: pass
        bpy.data.scenes.remove(tmp)
        after = _snap()
        removed = 0
        for k in reversed(_KINDS):
            coll = getattr(bpy.data, k)
            for name in after[k] - before[k]:
                blk = coll.get(name)
                if blk is not None:
                    try: coll.remove(blk); removed += 1
                    except Exception: pass
        print(f"cleanup: removed {removed} new datablocks; scene restored to '{orig.name}' with {len(orig.objects)} objects")
def tris(o):
    me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    n = sum(len(p.vertices) - 2 for p in me.polygons)
    o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh_clear()
    return n
# --- end preamble
from mathutils import Vector, Matrix
import bmesh, random
OUT = os.path.join(EX, "trees")
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
def join(objs, name):
    for o in objs:
        o.data = o.data.copy()
    select(objs); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.active_object; o.name = name; return o
def decimate(o, target):
    t = tris(o)
    if t <= target: return t
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = target / t; m.use_collapse_triangulate = True
    select([o]); bpy.ops.object.modifier_apply(modifier=m.name); return tris(o)
def thin_cards(o, target, grow, seed=3):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
    # connected face islands
    seen = set(); islands = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; isl = []; seen.add(f.index)
        while st:
            a = st.pop(); isl.append(a)
            for e in a.edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); st.append(g)
        islands.append(isl)
    n_tris = sum(len(f.verts) - 2 for f in bm.faces)
    p = min(1.0, target / max(1, n_tris)); rnd = random.Random(seed)
    kill = []; kept = 0
    for isl in islands:
        if rnd.random() < p:
            kept += 1
            vs = {v for f in isl for v in f.verts}
            c = sum((v.co for v in vs), Vector()) / len(vs)
            for v in vs: v.co = c + (v.co - c) * grow
        else: kill += isl
    bmesh.ops.delete(bm, geom=kill, context='FACES')
    bm.to_mesh(o.data); bm.free()
    print('  thin', o.name, 'islands', len(islands), 'kept', kept, 'p', round(p, 3), '->', tris(o))
def mat(name, img, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = 0.85
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(os.path.join(EX, 'tree2', img), check_existing=True)
    nt.links.new(t.outputs['Color'], b.inputs['Base Color'])
    if alpha: nt.links.new(t.outputs['Alpha'], b.inputs['Alpha'])
    return m
def JOB(scene):
    p = os.path.join(EX, 'tree2', 'tree2.blend')
    with bpy.data.libraries.load(p, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n != 'Sun']
    objs = [o for o in dst.objects if o is not None and o.type == 'MESH']
    for o in objs: scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    def tex_of(o):
        for m in o.data.materials:
            if m and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image: return n.image.name
        return ''
    bark = [o for o in objs if 'brk' in tex_of(o)]
    leafy = [o for o in objs if 'lef' in tex_of(o)]
    print('bark', [o.name for o in bark]); print('leafy', [o.name for o in leafy])
    allb = [Vector(c) for o in objs for c in [o.matrix_world @ Vector(x) for x in o.bound_box]]
    zmin = min(v.z for v in allb); zmax = max(v.z for v in allb)
    print('tree height', round(zmax - zmin, 2), 'width', round(max(v.x for v in allb) - min(v.x for v in allb), 2))
    trunkish = [o for o in bark if o.name.startswith(('trunk', 'roots'))]
    twigs = [o for o in bark if o not in trunkish]
    t = join(trunkish, 'jt_trunk'); print('trunk', tris(t), '->', decimate(t, 2600))
    b = join(twigs, 'jt_branch'); print('branches', tris(b), '->', decimate(b, 3200))
    l = join(leafy, 'jt_leaf'); print('leaves', tris(l))
    thin_cards(l, 7000, 1.7)
    t.data.materials.clear(); t.data.materials.append(mat('jt_bark', 'JA13brk.png'))
    b.data.materials.clear(); b.data.materials.append(bpy.data.materials['jt_bark'])
    l.data.materials.clear(); l.data.materials.append(mat('jt_leaf', 'JA13lef.png', True))
    # base at origin
    vs = sorted((v.co for v in t.data.vertices), key=lambda v: v.z)[:40]
    base = Vector((sum(v.x for v in vs) / len(vs), sum(v.y for v in vs) / len(vs), zmin))
    for o in (t, b, l): o.data.transform(Matrix.Translation(-base)); o.location = (0, 0, 0)
    e = bpy.data.objects.new('walnut', None); scene.collection.objects.link(e)
    for o in (t, b, l): o.parent = e
    select([e, t, b, l])
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'walnut.glb'), export_format='GLB', use_selection=True,
        use_active_scene=True, export_apply=True, export_image_format='AUTO')
    print('exported walnut', tris(t) + tris(b) + tris(l))
    for lib in list(bpy.data.libraries):
        if 'tree2' in lib.filepath: bpy.data.libraries.remove(lib)
run_safe(JOB)
