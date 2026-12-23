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
from mathutils import Vector, kdtree
HEADLOCK = {'Moustache', 'yeux', 'Haut'}
def build(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, 'cowboy', 'source', 'Perso.fbx'))
    ob = next(o for o in scene.objects if o.type == 'MESH')
    ob.name = 'cowboy_body'
    print('missing', relink(ob))
    bpy.context.view_layer.objects.active = ob
    for o in scene.objects: o.select_set(o == ob)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data
    P = [v.co.copy() for v in me.vertices]
    # per-side leg centre from the shins
    def legx(sgn):
        xs = [p.x for p in P if 0.15 < p.z < 0.55 and p.x * sgn > 0.02]
        return sum(xs) / len(xs)
    lx = {1: legx(1), -1: legx(-1)}
    print('leg x', lx)
    J = {'Hips': (0, 0.01, 0.88), 'Spine': (0, 0.015, 0.98), 'Spine1': (0, 0.02, 1.10), 'Spine2': (0, 0.02, 1.22),
         'Neck': (0, 0.0, 1.41), 'Head': (0, -0.01, 1.49), 'HeadTop_End': (0, -0.02, 1.64)}
    B = {}  # name: (head, tail, parent)
    chain = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'HeadTop_End']
    for i, n in enumerate(chain[:-1]):
        B[n] = (J[n], J[chain[i + 1]], chain[i - 1] if i else None)
    for side, sg in (('Left', 1), ('Right', -1)):
        x = lx[sg]
        B[side + 'Shoulder'] = ((0.035 * sg, 0.02, 1.36), (0.175 * sg, 0.025, 1.335), 'Spine2')
        B[side + 'Arm'] = ((0.175 * sg, 0.025, 1.335), (0.45 * sg, 0.025, 1.335), side + 'Shoulder')
        B[side + 'ForeArm'] = ((0.45 * sg, 0.025, 1.335), (0.715 * sg, 0.01, 1.335), side + 'Arm')
        B[side + 'Hand'] = ((0.715 * sg, 0.01, 1.335), (0.87 * sg, -0.01, 1.335), side + 'ForeArm')
        B[side + 'UpLeg'] = ((x * 1.05, 0.01, 0.85), (x, -0.005, 0.465), 'Hips')
        B[side + 'Leg'] = ((x, -0.005, 0.465), (x, 0.03, 0.085), side + 'UpLeg')
        B[side + 'Foot'] = ((x, 0.03, 0.085), (x, -0.11, 0.025), side + 'Leg')
        B[side + 'ToeBase'] = ((x, -0.11, 0.025), (x, -0.19, 0.02), side + 'Foot')
    ad = bpy.data.armatures.new('cowboy_arm'); arm = bpy.data.objects.new('cowboy_rig', ad); scene.collection.objects.link(arm)
    for o in scene.objects: o.select_set(o == arm)
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    eb = {}
    for n, (h, t, p) in B.items():
        b = ad.edit_bones.new('mixamorig:' + n); b.head = h; b.tail = t; eb[n] = b
    for n, (h, t, p) in B.items():
        if p: eb[n].parent = eb[p]; eb[n].use_connect = False
        if 'Shoulder' in n or n == 'Hips': eb[n].use_deform = True
    bpy.ops.object.mode_set(mode='OBJECT')
    # region-gated distance weights (bone heat fails on this many-island mesh), then edge smoothing
    vm = [None] * len(me.vertices)
    for p in me.polygons:
        for vi in p.vertices:
            if vm[vi] is None: vm[vi] = ob.material_slots[p.material_index].material.name
    H = 'mixamorig:'
    seg = {n: (Vector(h), Vector(t)) for n, (h, t, par) in B.items()}
    def dseg(p, n):
        a, b = seg[n]; ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
        return (a + ab * t - p).length
    TORSO = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder']
    weights = []
    for i, p in enumerate(P):
        m = vm[i]
        side = 'Left' if p.x > 0 else 'Right'
        if m in HEADLOCK or (m is None and p.z > 1.38):
            weights.append({'Head': 1.0}); continue
        if abs(p.x) > 0.19 and p.z > 1.12:
            cand = [side + 'Shoulder', side + 'Arm', side + 'ForeArm', side + 'Hand'] + (['Spine2'] if abs(p.x) < 0.27 else [])
        elif p.z < 0.80 and m != 'Vestes':
            cand = [side + 'UpLeg', side + 'Leg', side + 'Foot', side + 'ToeBase'] + (['Hips'] if p.z > 0.68 else [])
        elif m == 'Vestes' and p.z < 0.86:
            cand = None
        else:
            cand = TORSO + ['LeftUpLeg', 'RightUpLeg'] + (['LeftArm', 'RightArm'] if p.z > 1.2 else [])
        if cand is None:
            # coat skirt: half follows the hips, the rest its own side's thigh, so strides don't tear it
            depth = min(1.0, max(0.0, (0.86 - p.z) / 0.22))
            hs = 0.3 + 0.3 * depth
            sx = max(-1.0, min(1.0, p.x / 0.12)); l = 0.5 + 0.5 * sx
            weights.append({'Hips': hs, 'LeftUpLeg': (1 - hs) * l, 'RightUpLeg': (1 - hs) * (1 - l)}); continue
        ws = sorted(((n, 1.0 / (dseg(p, n) ** 2 + 0.0004) ** 2) for n in cand), key=lambda kv: -kv[1])[:3]
        t = sum(v for k, v in ws)
        weights.append({k: v / t for k, v in ws})
    # smooth over mesh edges (3 passes), skipping head-locked verts
    nb = [[] for _ in P]
    for e in me.edges:
        a, b = e.vertices; nb[a].append(b); nb[b].append(a)
    for it in range(3):
        nw = []
        for i, w in enumerate(weights):
            if vm[i] in HEADLOCK or not nb[i]: nw.append(w); continue
            acc = dict((k, v * 2.0) for k, v in w.items()); tot = 2.0
            for j in nb[i]:
                for k, v in weights[j].items(): acc[k] = acc.get(k, 0) + v
                tot += 1
            top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]; s2 = sum(v for k, v in top)
            nw.append({k: v / s2 for k, v in top})
        weights = nw
    weights = [{H + k: v for k, v in w.items()} for w in weights]
    arm_mod = ob.modifiers.new('Armature', 'ARMATURE'); arm_mod.object = arm
    ob.parent = arm
    for g in list(ob.vertex_groups): ob.vertex_groups.remove(g)
    for n in B:
        ob.vertex_groups.new(name=H + n)
    gid = {g.name: g.index for g in ob.vertex_groups}
    for i, w in enumerate(weights):
        for k, v in w.items():
            if k in gid: ob.vertex_groups[gid[k]].add([i], v, 'REPLACE')
    print('weights written')
    return ob, arm
def pose_test(scene, arm, tag):
    pb = arm.pose.bones; H = 'mixamorig:'
    for b in pb: b.rotation_mode = 'XYZ'
    pb[H + 'LeftUpLeg'].rotation_euler = (math.radians(-35), 0, 0)
    pb[H + 'LeftLeg'].rotation_euler = (math.radians(45), 0, 0)
    pb[H + 'RightUpLeg'].rotation_euler = (math.radians(25), 0, 0)
    pb[H + 'LeftArm'].rotation_euler = (0, 0, math.radians(-70))
    pb[H + 'RightArm'].rotation_euler = (0, 0, math.radians(70))
    pb[H + 'RightForeArm'].rotation_euler = (0, math.radians(-60), 0)
    pb[H + 'Head'].rotation_euler = (0, math.radians(30), 0)
    bpy.context.view_layer.update()
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    try: scene.render.engine = 'BLENDER_WORKBENCH'
    except TypeError as e: print(e)
    scene.display.shading.light = 'STUDIO'; scene.display.shading.color_type = 'TEXTURE'
    scene.render.resolution_x = 700; scene.render.resolution_y = 900
    for nm, loc, rot in [('front', (0, -4.0, 0.85), (math.radians(90), 0, 0)), ('side', (4.0, -0.3, 0.85), (math.radians(90), 0, math.radians(90)))]:
        cam.location = loc; cam.rotation_euler = rot
        scene.render.filepath = os.path.join(EX, f'cowboy_{tag}_{nm}.png'); bpy.ops.render.render(write_still=True)
    for b in pb: b.rotation_euler = (0, 0, 0)
    bpy.context.view_layer.update()
    bpy.data.objects.remove(cam, do_unlink=True)
def export(scene, ob, arm):
    # web-sized textures: 2048 for face and coat colour, 1024 for the rest
    for img in bpy.data.images:
        if not img.filepath or 'cowboy' not in img.filepath.lower().replace('\\', '/'): continue
        big = ('Tête_BaseColor' in img.filepath or 'Vestes_BaseColor' in img.filepath or 'Cuir_BaseColor' in img.filepath)
        t = 2048 if big else 1024
        if img.size[0] > t: img.scale(t, t)
    for s in ob.material_slots:
        m = s.material
        if m and m.name == 'Moustache':
            try: m.blend_method = 'CLIP'
            except Exception: pass
    for o in scene.objects: o.select_set(o in (arm, ob))
    bpy.context.view_layer.objects.active = arm
    path = os.path.join(EX, 'cowboy.glb')
    kw = dict(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_animations=False, export_skins=True, export_yup=True, export_image_format='JPEG')
    try: bpy.ops.export_scene.gltf(**kw, export_jpeg_quality=86)
    except TypeError:
        try: bpy.ops.export_scene.gltf(**kw, export_image_quality=86)
        except TypeError: bpy.ops.export_scene.gltf(**kw)
    print('exported', path, os.path.getsize(path))
def JOB(scene):
    ob, arm = build(scene)
    pose_test(scene, arm, 'pose')
    export(scene, ob, arm)
run_safe(JOB)
