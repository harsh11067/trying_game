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
from mathutils import Vector
import bmesh
OUT = os.path.join(EX, "dio")
def bbox(o):
    cs = [o.matrix_world @ v.co for v in o.data.vertices]
    mn = Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs)))
    mx = Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
    return mn, mx
def dup(scene, name, newname):
    o = scene.objects[name]; c = o.copy(); c.data = o.data.copy(); c.name = newname
    scene.collection.objects.link(c); return c
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
def apply_all(o):
    select([o]); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
def rebase(o, base):
    # move mesh so `base` (world) becomes the origin
    apply_all(o)
    o.data.transform(__import__('mathutils').Matrix.Translation(-base)); o.location = (0, 0, 0)
def separate(o):
    select([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    return [x for x in bpy.context.selected_objects]
def export(objs, fname, fmt='JPEG'):
    select(objs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, fname), export_format='GLB', use_selection=True,
        use_active_scene=True, export_apply=True, export_image_format=fmt, export_yup=True)
    print('exported', fname, sum(tris(o) for o in objs), 'tris')
def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "dio", "dio.fbx"))
    # ---------- bucket
    b = dup(scene, 'bucket', 'bucket'); mn, mx = bbox(b)
    rebase(b, Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))); export([b], 'dio_bucket.glb')
    # ---------- camp: table + food + lunch box + two log-stump stools
    t = dup(scene, 'Camping_table', 'table'); f = dup(scene, 'food', 'food'); l = dup(scene, 'lunches_box', 'lunch')
    mn, mx = bbox(t); base = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    for o in (t, f, l): rebase(o, base)
    print('table size', tuple(round(v, 2) for v in (mx - mn)))
    bark = bpy.data.images.get('T_tree_bark_C_512.jpg')
    mb = bpy.data.materials.new('stump_bark'); mb.use_nodes = True
    pb = next(n for n in mb.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    tx = mb.node_tree.nodes.new('ShaderNodeTexImage'); tx.image = bark
    mb.node_tree.links.new(tx.outputs['Color'], pb.inputs['Base Color']); pb.inputs['Roughness'].default_value = 0.95
    mt = bpy.data.materials.new('stump_top'); mt.use_nodes = True
    pt = next(n for n in mt.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    pt.inputs['Base Color'].default_value = (0.42, 0.30, 0.19, 1); pt.inputs['Roughness'].default_value = 0.9
    stools = []
    for i, (px, py, r, h) in enumerate([(1.15, 0.35, 0.21, 0.40), (-1.1, -0.45, 0.19, 0.37)]):
        bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=r, depth=h, location=(px, py, h / 2))
        s = bpy.context.active_object; s.name = f'stool{i}'
        s.data.materials.append(mb); s.data.materials.append(mt)
        # caps get the end-grain material; wobble the rim a little so it reads as a sawn log
        for p in s.data.polygons:
            if abs(p.normal.z) > 0.9: p.material_index = 1
        for v in s.data.vertices:
            a = math.atan2(v.co.y, v.co.x)
            k = 1 + 0.05 * math.sin(a * 3 + i) + 0.03 * math.sin(a * 7)
            v.co.x *= k; v.co.y *= k
            if v.co.z > 0: v.co.z += 0.015 * math.sin(a * 2 + i)
        for p in s.data.polygons: p.use_smooth = abs(p.normal.z) < 0.9
        apply_all(s); stools.append(s)
    export([t, f, l] + stools, 'dio_camp.glb')
    # ---------- rocks: pick a few distinct boulders from the riverbed mesh
    r = dup(scene, 'rock', 'rockall'); parts = separate(r)
    def sz(o): mn, mx = bbox(o); return mx - mn
    parts.sort(key=lambda o: -(lambda s: s.x * s.y * s.z)(sz(o)))
    want = []
    picks = {'rock_big': 0, 'rock_slab': 1, 'rock_mid': 2}
    smalls = [o for o in parts if 0.7 < sz(o).x < 1.5 and len(o.data.polygons) >= 20]
    for nm, i in picks.items(): parts[i].name = nm; want.append(parts[i])
    if smalls: smalls[0].name = 'rock_small'; want.append(smalls[0])
    for o in want:
        mn, mx = bbox(o); rebase(o, Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)))
        for p in o.data.polygons: p.use_smooth = True
        print('rock', o.name, tuple(round(v, 2) for v in sz(o)), len(o.data.polygons), 'faces')
    export(want, 'dio_rocks.glb')
    # ---------- flowers: one card cluster per atlas cell
    fl = dup(scene, 'flowers', 'flall'); parts = separate(fl)
    groups = {}
    for o in parts:
        uvl = o.data.uv_layers.active.data
        us = [d.uv.x for d in uvl]; vs = [d.uv.y for d in uvl]
        key = (round(min(us), 2), round(max(us), 2), round(min(vs), 2), round(max(vs), 2))
        groups.setdefault(key, []).append(o)
    print('flower uv groups', len(groups))
    keep = []
    for k, os_ in sorted(groups.items(), key=lambda kv: -len(kv[1])):
        os_.sort(key=lambda o: sz(o).z)
        o = os_[len(os_) // 2]
        o.name = 'fl_%d' % len(keep)
        mn, mx = bbox(o); rebase(o, Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z)))
        print('  ', o.name, 'uv', k, 'n', len(os_), 'size', tuple(round(v, 2) for v in sz(o)), 'faces', len(o.data.polygons))
        keep.append(o)
        if len(keep) >= 14: break
    export(keep, 'dio_flowers.glb', fmt='AUTO')
run_safe(JOB)
