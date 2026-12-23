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
def JOB(scene):
    p = os.path.join(EX, 'cowboy', 'source', 'Perso.fbx')
    bpy.ops.import_scene.fbx(filepath=p)
    tot = 0
    for o in scene.objects:
        bb = [o.matrix_world @ __import__('mathutils').Vector(c) for c in o.bound_box] if o.type == 'MESH' else []
        t = tris(o) if o.type == 'MESH' else 0; tot += t
        mats = [s.material.name for s in o.material_slots if s.material] if o.type == 'MESH' else []
        imgs = []
        for s in (o.material_slots if o.type == 'MESH' else []):
            if s.material and s.material.use_nodes:
                imgs += [n.image.name for n in s.material.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
        zs = [v.z for v in bb]; xs = [v.x for v in bb]; ys = [v.y for v in bb]
        print(o.type, repr(o.name), 'tris', t, 'mats', mats, 'imgs', imgs[:6],
              'bb' if bb else '', (round(min(xs),3), round(max(xs),3), round(min(ys),3), round(max(ys),3), round(min(zs),3), round(max(zs),3)) if bb else '',
              'parent', o.parent.name if o.parent else None, 'mods', [m.type for m in getattr(o, 'modifiers', [])], 'vg', len(o.vertex_groups) if o.type == 'MESH' else '')
    print('TOTAL tris', tot)
run_safe(JOB)
