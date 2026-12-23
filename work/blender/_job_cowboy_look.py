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
import mathutils, statistics as st
TEX = os.path.join(EX, 'cowboy', 'textures')
KEY = {'Moustache': 'h_Beard'}
def relink(ob):
    files = set(os.listdir(TEX)); miss = []
    for s in ob.material_slots:
        m = s.material
        if not (m and m.use_nodes): continue
        key = KEY.get(m.name, m.name)
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                ch = os.path.splitext(n.image.name)[0].split('_')[-1]
                f = f'{key}_{ch}.png'
                if f not in files and ch == 'Diffuse' and f'{key}_BaseColor.png' in files: f = f'{key}_BaseColor.png'
                if f in files: n.image.filepath = os.path.join(TEX, f); n.image.reload()
                else: miss.append((m.name, n.image.name))
    return miss
def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, 'cowboy', 'source', 'Perso.fbx'))
    ob = next(o for o in scene.objects if o.type == 'MESH')
    print('missing', relink(ob))
    me = ob.data; W = ob.matrix_world
    P = [W @ v.co for v in me.vertices]
    # material of each vertex (first face that uses it)
    vm = [None] * len(P)
    for p in me.polygons:
        for vi in p.vertices:
            if vm[vi] is None: vm[vi] = ob.material_slots[p.material_index].material.name
    print('loose verts', sum(1 for x in vm if x is None))
    for mname in sorted(set(x for x in vm if x)):
        pts = [P[i] for i in range(len(P)) if vm[i] == mname]
        zs = [p.z for p in pts]; xs = [p.x for p in pts]; ys = [p.y for p in pts]
        print('MAT', mname, len(pts), 'x', round(min(xs),3), round(max(xs),3), 'y', round(min(ys),3), round(max(ys),3), 'z', round(min(zs),3), round(max(zs),3))
    arm = [p for p in P if abs(p.x) > 0.35]
    print('arm z mean', round(st.mean(p.z for p in arm),3), 'y mean', round(st.mean(p.y for p in arm),3))
    for z0 in [0.05, 0.1, 0.2, 0.3, 0.45, 0.6, 0.75, 0.85, 0.95, 1.05, 1.2, 1.35, 1.45, 1.55]:
        sl = [p for p in P if abs(p.z - z0) < 0.015 and abs(p.x) < 0.33]
        if not sl: continue
        L = [p.x for p in sl if p.x > 0.01]; R = [p.x for p in sl if p.x < -0.01]
        print('slice z', z0, 'n', len(sl), 'x', round(min(p.x for p in sl),3), round(max(p.x for p in sl),3), 'y', round(min(p.y for p in sl),3), round(max(p.y for p in sl),3),
              'gapAtCenter', not any(abs(p.x) < 0.02 for p in sl), 'Lmean', round(st.mean(L),3) if L else None)
    for x0 in [0.2, 0.3, 0.4, 0.5, 0.6, 0.65, 0.7, 0.75, 0.8, 0.85]:
        sl = [p for p in P if abs(p.x - x0) < 0.01]
        if sl: print('armslice x', x0, 'z', round(min(p.z for p in sl),3), round(max(p.z for p in sl),3), 'y', round(min(p.y for p in sl),3), round(max(p.y for p in sl),3))
    # preview renders
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.lens = 50
    try: scene.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as e: print(e)
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'TEXTURE'
    scene.render.resolution_x = 900; scene.render.resolution_y = 900
    for nm, loc, rot in [('front', (0, -4.2, 0.85), (math.radians(90), 0, 0)), ('side', (4.2, 0, 0.85), (math.radians(90), 0, math.radians(90))), ('face', (0, -1.0, 1.5), (math.radians(90), 0, 0))]:
        cam.location = loc; cam.rotation_euler = rot
        scene.render.filepath = os.path.join(EX, f'cowboy_{nm}.png')
        bpy.ops.render.render(write_still=True)
    print('rendered')
run_safe(JOB)
