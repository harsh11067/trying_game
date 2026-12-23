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
OUT = os.path.join(EX, "dio")
def bbox(objs):
    cs = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    return Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs))), Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
def mat_info(o):
    out = []
    for m in (o.data.materials if o.type == 'MESH' else []):
        if m and m.node_tree:
            ims = [n.image.name + ('(%dx%d)' % tuple(n.image.size)) for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
            out.append(f"{m.name}:{'/'.join(ims)}")
    return out
def JOB(scene):
    # ---------------- rocks: subdivide + displace the diorama boulders
    bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, 'dio_rocks.glb'))
    rocks = [o for o in scene.objects if o.type == 'MESH']
    tex = bpy.data.textures.new('rock_noise', 'CLOUDS'); tex.noise_scale = 0.55; tex.noise_depth = 3
    tex2 = bpy.data.textures.new('rock_noise2', 'VORONOI'); tex2.noise_scale = 0.35
    for i, o in enumerate(rocks):
        mn, mx = bbox([o]); size = (mx - mn).length
        select([o]); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
        m = o.modifiers.new('sub', 'SUBSURF'); m.levels = 2; m.render_levels = 2
        d = o.modifiers.new('disp', 'DISPLACE'); d.texture = tex; d.strength = 0.045 * size; d.mid_level = 0.5; d.texture_coords = 'LOCAL'
        d2 = o.modifiers.new('disp2', 'DISPLACE'); d2.texture = tex2; d2.strength = 0.025 * size; d2.mid_level = 0.6; d2.texture_coords = 'LOCAL'
        for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
        for p in o.data.polygons: p.use_smooth = True
        # re-rest on its lowest point
        zmin = min(v.co.z for v in o.data.vertices) if False else None
        print('rock', o.name, 'tris', tris(o))
    select(rocks)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'dio_rocks_hd.glb'), export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True, export_image_format='JPEG')
    for o in rocks: bpy.data.objects.remove(o, do_unlink=True)
    # ---------------- tree inventory (read-only)
    # 1. Дерево2.blend: append its objects into the temp scene (never open it as the main file)
    p = os.path.join(EX, 'tree2', 'tree2.blend')
    with bpy.data.libraries.load(p, link=False) as (src, dst):
        print('tree2 blend objects', len(src.objects), src.objects[:30])
        dst.objects = list(src.objects)
    objs = [o for o in dst.objects if o is not None]
    for o in objs:
        if o.name not in scene.collection.objects: scene.collection.objects.link(o)
    bpy.context.view_layer.update()
    print('== tree2')
    for o in objs:
        print(f"  {o.name:30s} {o.type:8s} tris={tris(o) if o.type=='MESH' else 0:7d} dims={tuple(round(v,2) for v in o.dimensions)} mods={[m.type for m in o.modifiers]} ps={len(o.particle_systems) if o.type=='MESH' else 0} mats={mat_info(o)}")
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    # 2. old tree fbx
    before = set(scene.objects)
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, 'oldtree', 'fsddfs1.fbx'))
    objs = [o for o in scene.objects if o not in before]
    print('== oldtree')
    for o in objs:
        print(f"  {o.name:30s} {o.type:8s} tris={tris(o) if o.type=='MESH' else 0:7d} dims={tuple(round(v,2) for v in o.dimensions)} scale={tuple(round(v,3) for v in o.scale)} mats={mat_info(o)}")
    mn, mx = bbox([o for o in objs if o.type == 'MESH']); print('  bbox', tuple(round(v, 2) for v in (mx - mn)))
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    # 3. ponderosa stand glb
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(EX, 'pond', 'ponderosa_stand_sketchfab.glb'))
    objs = [o for o in scene.objects if o not in before]
    print('== ponderosa', len(objs))
    tot = 0
    for o in objs:
        t = tris(o) if o.type == 'MESH' else 0; tot += t
        if o.type == 'MESH':
            mn, mx = bbox([o])
            print(f"  {o.name:30s} tris={t:7d} size={tuple(round(v,2) for v in (mx-mn))} at={tuple(round(v,1) for v in (mn+mx)/2)} parent={o.parent.name if o.parent else '-'} mats={mat_info(o)}")
    print('  total tris', tot)
    for o in objs: bpy.data.objects.remove(o, do_unlink=True)
    for lib in list(bpy.data.libraries):
        if 'tree2' in lib.filepath: bpy.data.libraries.remove(lib)
run_safe(JOB)
