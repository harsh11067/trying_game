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
    D = os.path.join(EX, 'motions')
    files = sorted(f for f in os.listdir(D) if f.lower().endswith('.fbx'))
    for i, f in enumerate(files):
        before = set(bpy.data.objects.keys()); acts0 = set(bpy.data.actions.keys())
        bpy.ops.import_scene.fbx(filepath=os.path.join(D, f), automatic_bone_orientation=False)
        new = [bpy.data.objects[n] for n in set(bpy.data.objects.keys()) - before]
        arm = next((o for o in new if o.type == 'ARMATURE'), None)
        acts = [bpy.data.actions[n] for n in set(bpy.data.actions.keys()) - acts0]
        if i == 0:
            for o in new:
                if o.type == 'MESH':
                    print('MESH', o.name, 'verts', len(o.data.vertices), 'mats', [s.material.name for s in o.material_slots if s.material], 'dims', tuple(round(x, 3) for x in o.dimensions), 'scale', tuple(round(x, 3) for x in o.scale))
            print('BONES', len(arm.data.bones), [b.name for b in arm.data.bones])
            print('ARM scale', tuple(round(x, 3) for x in arm.scale), 'rot', tuple(round(x, 3) for x in arm.rotation_euler))
        for a in acts:
            fr = a.frame_range
            hip = next((c for c in a.fcurves if 'Hips' in c.data_path and c.data_path.endswith('location')), None)
            mv = None
            if hip:
                ks = [c for c in a.fcurves if 'Hips' in c.data_path and c.data_path.endswith('location')]
                d = [c.evaluate(fr[1]) - c.evaluate(fr[0]) for c in sorted(ks, key=lambda c: c.array_index)]
                mv = tuple(round(x, 1) for x in d)
            print(f'CLIP {f!r:42} frames {int(fr[0])}-{int(fr[1])} fps {scene.render.fps} hipsΔ {mv}')
        for o in new: bpy.data.objects.remove(o, do_unlink=True)
run_safe(JOB)
