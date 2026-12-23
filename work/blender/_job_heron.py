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
import bmesh
from mathutils import Vector, Matrix, Euler

# ---------------------------------------------------------------- original grey heron (Ardea cinerea-like)
# Blender coords: Z up, the bird faces -Y (exports to +Z forward in glTF / three.js). Units: metres.
SK = [  # (name, pos, radius)
    ('tail', (0, 0.33, 0.585), 0.030), ('rump', (0, 0.20, 0.625), 0.086), ('belly', (0, 0.06, 0.645), 0.108),
    ('chest', (0, -0.06, 0.680), 0.094), ('nb', (0, -0.11, 0.735), 0.052), ('n1', (0, -0.14, 0.800), 0.033),
    ('n2', (0, -0.13, 0.880), 0.027), ('n3', (0, -0.095, 0.950), 0.025), ('n4', (0, -0.092, 1.008), 0.026),
    ('hb', (0, -0.112, 1.043), 0.029), ('hf', (0, -0.160, 1.050), 0.024), ('bb', (0, -0.186, 1.048), 0.013),
    ('bm', (0, -0.250, 1.040), 0.0078), ('bt', (0, -0.325, 1.031), 0.0012),
    ('cr1', (0, -0.075, 1.062), 0.004), ('cr2', (0, 0.035, 1.072), 0.0016),
]
EDGES = [('tail', 'rump'), ('rump', 'belly'), ('belly', 'chest'), ('chest', 'nb'), ('nb', 'n1'), ('n1', 'n2'), ('n2', 'n3'),
         ('n3', 'n4'), ('n4', 'hb'), ('hb', 'hf'), ('hf', 'bb'), ('bb', 'bm'), ('bm', 'bt'), ('hb', 'cr1'), ('cr1', 'cr2')]
for s, x in (('L', 1), ('R', -1)):
    SK += [(f'hip{s}', (0.045 * x, 0.05, 0.62), 0.030), (f'knee{s}', (0.050 * x, 0.01, 0.52), 0.022),
           (f'heel{s}', (0.050 * x, 0.05, 0.27), 0.0105), (f'foot{s}', (0.050 * x, 0.0, 0.026), 0.0085),
           (f'tm{s}', (0.050 * x, -0.085, 0.008), 0.0042), (f'ti{s}', (0.018 * x, -0.068, 0.008), 0.0038),
           (f'to{s}', (0.088 * x, -0.062, 0.008), 0.0038), (f'tb{s}', (0.050 * x, 0.072, 0.008), 0.0036)]
    EDGES += [('belly', f'hip{s}'), (f'hip{s}', f'knee{s}'), (f'knee{s}', f'heel{s}'), (f'heel{s}', f'foot{s}'),
              (f'foot{s}', f'tm{s}'), (f'foot{s}', f'ti{s}'), (f'foot{s}', f'to{s}'), (f'foot{s}', f'tb{s}')]

BONES = [  # name, head, tail, parent
    ('root', (0, 0, 0), (0, 0, 0.12), None),
    ('body', (0, 0.12, 0.62), (0, -0.06, 0.67), 'root'),
    ('tail', (0, 0.15, 0.62), (0, 0.31, 0.60), 'body'),
    ('neck1', (0, -0.10, 0.72), (0, -0.14, 0.81), 'body'),
    ('neck2', (0, -0.14, 0.81), (0, -0.12, 0.90), 'neck1'),
    ('neck3', (0, -0.12, 0.90), (0, -0.095, 1.005), 'neck2'),
    ('head', (0, -0.095, 1.005), (0, -0.33, 1.03), 'neck3'),
]
for s, x in (('L', 1), ('R', -1)):
    BONES += [(f'thigh{s}', (0.045 * x, 0.05, 0.62), (0.05 * x, 0.01, 0.52), 'body'),
              (f'shin{s}', (0.05 * x, 0.01, 0.52), (0.05 * x, 0.05, 0.27), f'thigh{s}'),
              (f'tars{s}', (0.05 * x, 0.05, 0.27), (0.05 * x, 0.0, 0.026), f'shin{s}'),
              (f'toes{s}', (0.05 * x, 0.0, 0.026), (0.05 * x, -0.085, 0.008), f'tars{s}'),
              (f'wing1{s}', (0.06 * x, 0.0, 0.69), (0.30 * x, -0.03, 0.69), 'body'),
              (f'wing2{s}', (0.30 * x, -0.03, 0.69), (0.45 * x, -0.045, 0.69), f'wing1{s}'),
              (f'wing3{s}', (0.45 * x, -0.045, 0.69), (0.86 * x, 0.05, 0.69), f'wing2{s}')]

def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.dot(ab))))
    return (p - (a + ab * t)).length

def colour_body(p, n):
    x, y, z = p; ax = abs(x)
    grey = (0.20, 0.23, 0.26); pale = (0.52, 0.53, 0.54); white = (0.86, 0.86, 0.84); black = (0.02, 0.02, 0.025)
    yellow = (0.80, 0.52, 0.08); leg = (0.36, 0.28, 0.13)
    if z < 0.50: return leg
    if y < -0.183 and z > 0.99: return yellow                      # bill
    if z > 1.035 and y > -0.10: return black                        # crest plume
    if z > 0.99:                                                    # head
        if abs(ax - 0.022) < 0.009 and -0.16 < y < -0.10 and abs(z - 1.052) < 0.008: return (0.95, 0.85, 0.25)  # eye
        if z > 1.046 and ax > 0.008 and y > -0.15: return black      # eye-stripe to crest
        return white
    if z > 0.73:                                                    # neck: white, grey nape, black streaks down the front
        if n[1] < -0.55 and ax < 0.014 and math.sin(z * 140) > 0.1: return (0.12, 0.12, 0.13)
        return white if n[1] < 0.1 else (0.48, 0.50, 0.52)
    if ax > 0.07 and y < 0.0 and z > 0.66: return black              # black shoulder patch
    if y > 0.26: return (0.12, 0.13, 0.15)                           # tail / wing tips
    if ax > 0.04 and y > 0.10 and n[2] > -0.1: return (0.14, 0.15, 0.17)  # folded primaries
    return grey if n[2] > -0.35 else pale

def JOB(scene):
    col = scene.collection
    # --- body mesh from a skin skeleton
    me = bpy.data.meshes.new('heron_body'); ob = bpy.data.objects.new('heron_body', me); col.objects.link(ob)
    idx = {name: i for i, (name, _, _) in enumerate(SK)}
    me.from_pydata([v for _, v, _ in SK], [(idx[a], idx[b]) for a, b in EDGES], [])
    skin = ob.modifiers.new('skin', 'SKIN'); skin.branch_smoothing = 0.6
    for i, (_, _, r) in enumerate(SK):
        sv = me.skin_vertices[0].data[i]; sv.radius = (r, r * (1.15 if SK[i][0] in ('rump', 'belly', 'chest') else 1.0))
    me.skin_vertices[0].data[idx['belly']].use_root = True
    sub = ob.modifiers.new('sub', 'SUBSURF'); sub.levels = 1; sub.render_levels = 1
    bpy.context.view_layer.objects.active = ob
    with bpy.context.temp_override(object=ob, active_object=ob):
        bpy.ops.object.modifier_apply(modifier='skin'); bpy.ops.object.modifier_apply(modifier='sub')
    # flatten the body a touch side-to-side and deepen it — herons are narrow birds
    for v in me.vertices:
        if 0.55 < v.co.z < 0.74 and v.co.y > -0.12: v.co.x *= 0.86
    print('body tris', sum(len(p.vertices) - 2 for p in me.polygons))

    # --- wings: feathered panels, spread in the rest pose
    wings = []
    for s, sx in (('L', 1), ('R', -1)):
        bm = bmesh.new()
        span = [0.06, 0.18, 0.30, 0.40, 0.48, 0.60, 0.72, 0.86]
        def LE(x): return Vector((x, -0.02 - 0.05 * min(1, x / 0.45) + 0.12 * max(0, (x - 0.45) / 0.41) ** 1.6, 0.69 + 0.015 * math.sin(min(1, x / 0.5) * 3.1)))
        def TE(x): return Vector((x, 0.16 + 0.05 * min(1, x / 0.3) - 0.10 * max(0, (x - 0.55) / 0.31) ** 1.2, 0.682))
        rows = []
        for x in span:
            a, b = LE(x), TE(x)
            rows.append([bm.verts.new(a.lerp(b, t)) for t in (0.0, 0.45, 0.72, 1.0)])
        for i in range(len(span) - 1):
            for j in range(3):
                bm.faces.new((rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1]))
        # five separated primaries fanning off the hand
        for k in range(5):
            base = 0.62 + k * 0.05; ang = -0.25 + k * 0.16
            root = Vector((base, LE(base).y + 0.03, 0.688))
            d = Vector((math.cos(ang), math.sin(ang), 0)); w = Vector((-d.y, d.x, 0)) * 0.018
            L = 0.14 + 0.02 * k
            q = [bm.verts.new(root - w), bm.verts.new(root + w), bm.verts.new(root + d * L + w * 0.5), bm.verts.new(root + d * L - w * 0.5)]
            bm.faces.new(q)
        for v in bm.verts: v.co.x *= sx
        if sx < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
        wm = bpy.data.meshes.new(f'wing{s}'); bm.to_mesh(wm); bm.free()
        wo = bpy.data.objects.new(f'wing{s}', wm); col.objects.link(wo)
        so = wo.modifiers.new('solid', 'SOLIDIFY'); so.thickness = 0.006; so.offset = 0
        with bpy.context.temp_override(object=wo, active_object=wo):
            bpy.ops.object.modifier_apply(modifier='solid')
        wings.append((s, sx, wo))

    # --- armature
    ad = bpy.data.armatures.new('heron_rig'); arm = bpy.data.objects.new('heron', ad); col.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for name, h, t, par in BONES:
        eb = ad.edit_bones.new(name); eb.head = h; eb.tail = t; eb.roll = 0
        if par: eb.parent = ad.edit_bones[par]
    bpy.ops.object.mode_set(mode='OBJECT')
    segs = {b.name: (arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local) for b in ad.bones}

    # --- weights: body/legs by nearest bone segments, wings by span
    def weight(obj, cands_fn):
        for b in ad.bones: obj.vertex_groups.new(name=b.name)
        for v in obj.data.vertices:
            p = obj.matrix_world @ v.co
            c = cands_fn(p)
            ds = sorted((seg_dist(p, *segs[n]), n) for n in c)[:2]
            ws = [1 / (d + 0.004) ** 3 for d, _ in ds]; tot = sum(ws)
            for (d, n), w in zip(ds, ws): obj.vertex_groups[n].add([v.index], w / tot, 'REPLACE')
    core = ['body', 'tail', 'neck1', 'neck2', 'neck3', 'head']
    def body_c(p):
        if p.z < 0.585 and abs(p.x) > 0.012:
            s = 'L' if p.x > 0 else 'R'
            return [f'thigh{s}', f'shin{s}', f'tars{s}', f'toes{s}'] + (['body'] if p.z > 0.5 else [])
        return core
    weight(ob, body_c)
    for s, sx, wo in wings:
        weight(wo, lambda p, s=s: [f'wing1{s}', f'wing2{s}', f'wing3{s}'])

    # --- colours (one material, vertex colours)
    bpy.ops.object.select_all(action='DESELECT')
    for s, sx, wo in wings: wo.select_set(True)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    for o in [ob] + [w for _, _, w in wings]:
        ca = o.data.color_attributes.new('Col', 'BYTE_COLOR', 'POINT')
        o.data.update()
        for v in o.data.vertices:
            p = o.matrix_world @ v.co
            if o is ob: c = colour_body(p, v.normal)
            else:
                ax = abs(p.x); y = p.y
                te = 0.16 + 0.05 * min(1, ax / 0.3) - 0.10 * max(0, (ax - 0.55) / 0.31) ** 1.2
                frac = (y + 0.05) / max(0.05, te + 0.05)
                c = (0.03, 0.03, 0.04) if (ax > 0.56 or frac > 0.62) else (0.20, 0.23, 0.26) if frac > 0.15 else (0.28, 0.31, 0.34)
                if ax < 0.2 and frac < 0.3: c = (0.30, 0.33, 0.36)
            ca.data[v.index].color = (*c, 1.0)
    with bpy.context.temp_override(object=ob, active_object=ob, selected_objects=[ob] + [w for _, _, w in wings], selected_editable_objects=[ob] + [w for _, _, w in wings]):
        bpy.ops.object.join()
    for p in ob.data.polygons: p.use_smooth = True
    mat = bpy.data.materials.new('heron'); mat.use_nodes = True
    nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    cnode = nt.nodes.new('ShaderNodeVertexColor'); cnode.layer_name = 'Col'
    nt.links.new(cnode.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.8
    ob.data.materials.clear(); ob.data.materials.append(mat)
    ob.parent = arm
    am = ob.modifiers.new('arm', 'ARMATURE'); am.object = arm
    print('heron tris', sum(len(p.vertices) - 2 for p in ob.data.polygons), 'verts', len(ob.data.vertices))

    # --- animation clips (30 fps)
    scene.render.fps = 30
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    pbs = arm.pose.bones
    for pb in pbs: pb.rotation_mode = 'XYZ'
    def clear():
        for pb in pbs: pb.location = (0, 0, 0); pb.rotation_euler = (0, 0, 0); pb.scale = (1, 1, 1)
    def key(f, **kw):
        for spec, val in kw.items():
            bone, prop = spec.rsplit('__', 1)
            pb = pbs[bone]
            if prop in ('rx', 'ry', 'rz'):
                e = pb.rotation_euler; e['xyz'.index(prop[1])] = val; pb.keyframe_insert('rotation_euler', index='xyz'.index(prop[1]), frame=f)
            elif prop == 's':
                pb.scale = (val, val, val); pb.keyframe_insert('scale', frame=f)
            elif prop in ('lx', 'ly', 'lz'):
                pb.location['xyz'.index(prop[1])] = val; pb.keyframe_insert('location', index='xyz'.index(prop[1]), frame=f)
    def new_action(name):
        clear()
        if arm.animation_data is None: arm.animation_data_create()
        act = bpy.data.actions.new(name); act.use_fake_user = True
        arm.animation_data.action = act
        return act
    folded = dict(wing1L__s=0.05, wing1R__s=0.05)

    # Stand: breathing, slight neck settle, tail flick
    new_action('Stand')
    for f, k in ((1, 0), (40, 1), (80, 0), (120, 0)):
        key(f, **folded, body__rx=0.02 * k, thighL__rx=-0.02 * k, thighR__rx=-0.02 * k, neck1__rx=-0.04 * k, neck2__rx=0.05 * k, neck3__rx=-0.02 * k, head__rx=0.01 * k, tail__rx=0.0)
    key(100, tail__rx=0.12); key(104, tail__rx=-0.05); key(110, tail__rx=0.0)

    # Stalk: slow high-stepping walk, neck low and forward, 2 s cycle
    new_action('Stalk')
    cyc = 60
    def leg(s, f, th, sh, ta, to):
        key(f, **{f'thigh{s}__rx': th, f'shin{s}__rx': sh, f'tars{s}__rx': ta, f'toes{s}__rx': to})
    for i in range(0, cyc + 1, 5):
        ph = i / cyc
        for s, off in (('L', 0.0), ('R', 0.5)):
            p = (ph + off) % 1.0
            if p < 0.6:   # stance: leg sweeps back
                k = p / 0.6; th = 0.28 - 0.56 * k; sh = 0.0; ta = 0.0; to = 0.0
            else:         # swing: heel folds, foot lifts and reaches forward
                k = (p - 0.6) / 0.4; th = -0.28 + 0.56 * k + 0.25 * math.sin(k * math.pi)
                sh = -0.55 * math.sin(k * math.pi); ta = 1.1 * math.sin(k * math.pi); to = 0.7 * math.sin(k * math.pi)
            leg(s, i + 1, th, sh, ta, to)
        key(i + 1, **folded, body__rx=0.10 + 0.015 * math.sin(ph * 4 * math.pi), neck1__rx=0.55, neck2__rx=-0.35 + 0.05 * math.sin(ph * 4 * math.pi),
            neck3__rx=-0.05, head__rx=0.10, body__lz=-0.015 * abs(math.sin(ph * 2 * math.pi)))

    # Strike: coil back, stab down into the water, hold, recover
    new_action('Strike')
    poses = [(1, (0.55, -0.35, -0.05, 0.10)), (10, (0.35, -0.90, 0.55, 0.10)), (14, (1.55, 0.25, -0.15, 0.55)),
             (22, (1.60, 0.30, -0.15, 0.60)), (34, (0.70, -0.45, 0.10, 0.15)), (44, (0.55, -0.35, -0.05, 0.10))]
    for f, (a, b, c, d) in poses:
        ex = 0.38 if 12 <= f <= 24 else 0.0
        key(f, **folded, body__rx=0.10 + ex, thighL__rx=-0.10 - ex, thighR__rx=-0.10 - ex, neck1__rx=a, neck2__rx=b, neck3__rx=c, head__rx=d)

    # Fly: deep slow wingbeats, neck tucked into an S, legs trailing
    new_action('Fly')
    cyc = 16
    for i in range(cyc + 1):
        ph = i / cyc; w = math.cos(ph * 2 * math.pi)
        key(i + 1, wing1L__s=1.0, wing1R__s=1.0,
            wing1L__rx=0.50 * w - 0.08, wing1R__rx=0.50 * w - 0.08,
            wing2L__rx=0.18 * math.cos(ph * 2 * math.pi - 0.7), wing2R__rx=0.18 * math.cos(ph * 2 * math.pi - 0.7),
            wing3L__rx=0.28 * math.cos(ph * 2 * math.pi - 1.3), wing3R__rx=0.28 * math.cos(ph * 2 * math.pi - 1.3),
            body__rx=-0.04 * w, neck1__rx=-1.15, neck2__rx=2.35, neck3__rx=-0.75, head__rx=-0.50,
            thighL__rx=1.25, thighR__rx=1.25, shinL__rx=0.25, shinR__rx=0.25, tarsL__rx=-0.25, tarsR__rx=-0.25)

    # Glide: wings held out and slightly bowed down
    new_action('Glide')
    for f in (1, 30):
        key(f, wing1L__s=1.0, wing1R__s=1.0, wing1L__rx=-0.08, wing1R__rx=-0.08, wing2L__rx=-0.05, wing2R__rx=-0.05,
            wing3L__rx=-0.12, wing3R__rx=-0.12, neck1__rx=-1.15, neck2__rx=2.35, neck3__rx=-0.75, head__rx=-0.50,
            thighL__rx=1.25, thighR__rx=1.25, shinL__rx=0.25, shinR__rx=0.25, tarsL__rx=-0.25, tarsR__rx=-0.25)
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.animation_data.action = bpy.data.actions['Stand']
    print('actions', [a.name for a in bpy.data.actions if a.use_fake_user and a.name in ('Stand', 'Stalk', 'Strike', 'Fly', 'Glide')])

    # --- export
    for o in scene.objects: o.select_set(o in (arm, ob))
    path = os.path.join(EX, 'heron.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True,
        export_apply=False, export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_yup=True)
    print('exported', path, os.path.getsize(path))
run_safe(JOB)
