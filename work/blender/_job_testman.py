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
# Test mannequin for the retargeter: Mixamo-named T-pose armature, rigidly skinned capsules.
import bmesh
def JOB(scene):
    B = {  # name: (head, tail, parent, radius)
      'Hips': ((0,0,0.95),(0,0,1.05),None,0.13),
      'Spine': ((0,0,1.05),(0,0,1.2),'Hips',0.13), 'Spine1': ((0,0,1.2),(0,0,1.32),'Spine',0.14), 'Spine2': ((0,0,1.32),(0,0,1.45),'Spine1',0.15),
      'Neck': ((0,0,1.45),(0,0,1.55),'Spine2',0.05), 'Head': ((0,0,1.55),(0,0,1.75),'Neck',0.1), 'HeadTop_End': ((0,0,1.75),(0,0,1.85),'Head',0.0),
    }
    for s, x in (('Left', 1), ('Right', -1)):
        B[s+'Shoulder'] = ((0.02*x,0,1.42),(0.18*x,0,1.42),'Spine2',0.05)
        B[s+'Arm'] = ((0.18*x,0,1.42),(0.46*x,0,1.42),s+'Shoulder',0.05)
        B[s+'ForeArm'] = ((0.46*x,0,1.42),(0.72*x,0,1.42),s+'Arm',0.04)
        B[s+'Hand'] = ((0.72*x,0,1.42),(0.88*x,0,1.42),s+'ForeArm',0.035)
        B[s+'UpLeg'] = ((0.1*x,0,0.95),(0.1*x,0,0.52),'Hips',0.075)
        B[s+'Leg'] = ((0.1*x,0,0.52),(0.1*x,0,0.1),s+'UpLeg',0.06)
        B[s+'Foot'] = ((0.1*x,0,0.1),(0.1*x,-0.14,0.03),s+'Leg',0.05)
        B[s+'ToeBase'] = ((0.1*x,-0.14,0.03),(0.1*x,-0.22,0.03),s+'Foot',0.04)
    ad = bpy.data.armatures.new('testman_arm'); arm = bpy.data.objects.new('testman', ad); scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, (h, t, p, r) in B.items():
        b = ad.edit_bones.new('mixamorig:' + n); b.head = h; b.tail = t; eb[n] = b
    for n, (h, t, p, r) in B.items():
        if p: eb[n].parent = eb[p]; eb[n].use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    me = bpy.data.meshes.new('testman_body'); ob = bpy.data.objects.new('testman_body', me); scene.collection.objects.link(ob)
    bm = bmesh.new(); groups = []
    import mathutils
    for n, (h, t, p, r) in B.items():
        if r <= 0: continue
        h = mathutils.Vector(h); t = mathutils.Vector(t); L = (t - h).length
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r, radius2=r * 0.85, depth=L)
        rot = mathutils.Vector((0, 0, 1)).rotation_difference((t - h).normalized()).to_matrix().to_4x4()
        mat = mathutils.Matrix.Translation((h + t) / 2) @ rot
        bmesh.ops.transform(bm, matrix=mat, verts=res['verts'])
        groups.append((n, [v.index for v in res['verts']]))
        bm.verts.index_update()
    bm.verts.ensure_lookup_table(); bm.verts.index_update()
    # create_cone returns new verts; recompute indices per group after all additions
    bm.to_mesh(me); bm.free()
    # assign groups by order of creation: re-derive from the cone vertex counts
    idx = 0
    for n, (h, t, p, r) in B.items():
        if r <= 0: continue
        g = ob.vertex_groups.new(name='mixamorig:' + n)
        cnt = 20  # 10 segments × 2 rings
        g.add(list(range(idx, idx + cnt)), 1.0, 'REPLACE'); idx += cnt
    ob.parent = arm; mod = ob.modifiers.new('Armature', 'ARMATURE'); mod.object = arm
    mat = bpy.data.materials.new('testman_mat'); mat.diffuse_color = (0.8, 0.5, 0.3, 1); me.materials.append(mat)
    print('verts', len(me.vertices), 'expected', idx)
    for o in scene.objects: o.select_set(o in (arm, ob))
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(EX, 'testman.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False, export_skins=True, export_yup=True)
    print('exported', path, os.path.getsize(path))
run_safe(JOB)
