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
def JOB(scene):
    bpy.ops.import_scene.gltf(filepath=os.path.join(EX, 'pond', 'ponderosa_stand_sketchfab.glb'))
    me = {}
    for o in scene.objects:
        if o.type != 'MESH': continue
        d = o.data
        if d.name in me: me[d.name][1] += 1; continue
        n = sum(len(p.vertices) - 2 for p in d.polygons)
        zs = [v.co.z for v in d.vertices]; ys = [v.co.y for v in d.vertices]; xs = [v.co.x for v in d.vertices]
        me[d.name] = [n, 1, [m.name[:40] for m in d.materials if m], (round(max(xs) - min(xs), 2), round(max(ys) - min(ys), 2), round(max(zs) - min(zs), 2)), tuple(round(s, 3) for s in o.matrix_world.to_scale())]
    for k, v in sorted(me.items()): print(f"{k:45s} tris={v[0]:6d} users={v[1]:3d} size={v[3]} wscale={v[4]} mats={v[2]}")
    print('images', [(i.name, tuple(i.size)) for i in bpy.data.images])
run_safe(JOB)
