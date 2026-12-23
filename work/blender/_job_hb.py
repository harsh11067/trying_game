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
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "hb", "hb.fbx"), use_anim=True)
    for o in scene.objects:
        info = f"{o.type:9s} {o.name:28s} dims={tuple(round(d,3) for d in o.dimensions)} parent={o.parent.name if o.parent else None}"
        if o.type == 'MESH':
            info += f" tris={tris(o)} mats={[m.name for m in o.data.materials if m]} vg={len(o.vertex_groups)} mods={[m.type for m in o.modifiers]} sk={bool(o.data.shape_keys)}"
        if o.type == 'ARMATURE':
            info += f" bones={len(o.data.bones)}"
        print(info)
    print("actions:", [(a.name, tuple(round(x) for x in a.frame_range), len(a.fcurves) if hasattr(a,'fcurves') else '?') for a in bpy.data.actions])
    for m in bpy.data.materials:
        if m.node_tree:
            print("mat", m.name, [(n.image.name, n.image.size[:]) for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image], m.blend_method if hasattr(m,'blend_method') else '')
    arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
    if arm: print("bones:", [b.name for b in arm.data.bones][:60])
run_safe(JOB)
