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
OUT = os.path.join(EX, "trees"); os.makedirs(OUT, exist_ok=True)
def bbox(objs):
    cs = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    return Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs))), Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
def unparent_apply(o):
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
    select([o]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def decimate(o, target):
    t = tris(o)
    if t <= target: return t
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = target / t; m.use_collapse_triangulate = True
    select([o]); bpy.ops.object.modifier_apply(modifier=m.name)
    return tris(o)
def export(objs, fname):
    sel = []
    for o in objs:
        sel.append(o); sel += [c for c in o.children_recursive]
    select(sel)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname), export_format='GLB', use_selection=True,
        use_active_scene=True, export_apply=True, export_image_format='AUTO')
    print('exported', fname, sum(tris(o) for o in sel if o.type == 'MESH'), 'tris')
def JOB(scene):
    # ===================== ponderosa: one tree of each of the 3 variants in the stand
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(EX, 'pond', 'ponderosa_stand_sketchfab.glb'))
    objs = [o for o in scene.objects if o not in before]
    meshes = [o for o in objs if o.type == 'MESH']
    pairs = [('FlorasynthTree_branches_far', 'FlorasynthTree_foliage_far', 1800),
             ('FlorasynthTree.001_branches_far', 'FlorasynthTree.001_foliage_far', 1800),
             ('FlorasynthTree.002_branches_far', 'FlorasynthTree.002_foliage_far', 1800),
             ('Ponderosa Pine seedling.046_branches', 'Ponderosa Pine seedling.046_foliage', 1100),
             ('Ponderosa Pine seedling.044_branches', 'Ponderosa Pine seedling.044_foliage', 650)]
    roots = []
    for i, (bn, ln, target) in enumerate(pairs):
        b = next(o for o in meshes if o.data.name == bn)
        mn, mx = bbox([b]); c = (mn + mx) / 2
        cands = [o for o in meshes if o.data.name == ln]
        l = min(cands, key=lambda o: (lambda a2, b2: ((a2 + b2) / 2 - c).xy.length)(*bbox([o])))
        for o in (b, l):
            o.data = o.data.copy(); unparent_apply(o)
        mn, mx = bbox([b])
        vs = sorted((v.co for v in b.data.vertices), key=lambda v: v.z)[: max(8, len(b.data.vertices) // 40)]
        base = Vector((sum(v.x for v in vs) / len(vs), sum(v.y for v in vs) / len(vs), mn.z))
        for o in (b, l):
            o.data.transform(Matrix.Translation(-base)); o.location = (0, 0, 0)
        b.name = f'pond{i}_bark'; l.name = f'pond{i}_leaf'
        t0 = tris(b); tb = decimate(b, target)
        e = bpy.data.objects.new(f'pond{i}', None); scene.collection.objects.link(e)
        b.parent = e; l.parent = e
        mn, mx = bbox([b, l])
        low = [v.co for v in b.data.vertices if v.co.z < 1.0]
        r = max(Vector((v.x, v.y)).length for v in low) if low else 0
        print('pond', i, bn, t0, '-> bark', tb, 'leaf', tris(l), 'size', tuple(round(v, 2) for v in (mx - mn)), 'trunk r', round(r, 2))
        roots.append(e)
    export(roots, 'ponderosa.glb')
    for o in [x for x in scene.objects]: bpy.data.objects.remove(o, do_unlink=True)
    # ===================== big old tree (fbx): sculpted trunk + leaf-branch cards
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, 'oldtree', 'fsddfs1.fbx'))
    objs = list(scene.objects)
    trunk = next(o for o in objs if o.type == 'MESH' and o.name.startswith('Mesh_0') and 'Plane' not in o.name)
    cards = [o for o in objs if o.type == 'MESH' and o is not trunk]
    for o in [trunk] + cards: unparent_apply(o)
    select(cards); bpy.ops.object.join(); leaves = bpy.context.active_object; leaves.name = 'old_leaf'
    trunk.name = 'old_trunk'
    mn, mx = bbox([trunk, leaves]); h = mx.z - mn.z
    vs = sorted((v.co for v in trunk.data.vertices), key=lambda v: v.z)[: max(8, len(trunk.data.vertices) // 50)]
    base = Vector((sum(v.x for v in vs) / len(vs), sum(v.y for v in vs) / len(vs), mn.z))
    k = 14.0 / h
    for o in (trunk, leaves):
        o.data.transform(Matrix.Scale(k, 4) @ Matrix.Translation(-base)); o.location = (0, 0, 0)
    print('old tree raw height', round(h, 3), 'scale', round(k, 2), 'trunk tris', tris(trunk), 'leaf tris', tris(leaves))
    # materials: rebuild the trunk with the real colour (Image_0) and normal (Image_2) maps
    def img(name):
        p = os.path.join(EX, 'oldtree', name); return bpy.data.images.load(p, check_existing=True)
    mt = bpy.data.materials.new('old_bark'); mt.use_nodes = True; nt = mt.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value = 0.92
    tc = nt.nodes.new('ShaderNodeTexImage'); tc.image = img('Image_0.jpg'); nt.links.new(tc.outputs['Color'], bs.inputs['Base Color'])
    tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img('Image_2.jpg'); tn.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    trunk.data.materials.clear(); trunk.data.materials.append(mt)
    ml = bpy.data.materials.new('old_leaf'); ml.use_nodes = True; nt = ml.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); bs.inputs['Roughness'].default_value = 0.8
    tl = nt.nodes.new('ShaderNodeTexImage'); tl.image = img('Autumn_Leaf_Branch_Cutout.png')
    nt.links.new(tl.outputs['Color'], bs.inputs['Base Color']); nt.links.new(tl.outputs['Alpha'], bs.inputs['Alpha'])
    leaves.data.materials.clear(); leaves.data.materials.append(ml)
    tt = decimate(trunk, 4200)
    e = bpy.data.objects.new('oldtree', None); scene.collection.objects.link(e); trunk.parent = e; leaves.parent = e
    mn, mx = bbox([trunk, leaves]); print('old tree -> trunk', tt, 'leaf', tris(leaves), 'size', tuple(round(v, 2) for v in (mx - mn)))
    # trunk radius near the ground for the collider
    low = [v.co for v in trunk.data.vertices if v.co.z < 1.2]
    if low: print('trunk r@1m', round(max(Vector((v.x, v.y)).length for v in low), 2))
    export([e], 'oldtree.glb')
run_safe(JOB)
