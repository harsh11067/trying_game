# The two macaws: sdpm's "Parrot" (CC-BY) for the body, with this project's own skeleton, markings and feathers. The wings are laid
# feather by feather in the game (src/actors/parrots.js); here is one feather of the right shape. Scene YG_Macaw, out: macaw_raw.glb
import bpy, math, bmesh
from mathutils import Vector, Matrix, noise
user = bpy.context.window.scene; R = 'C:/Users/kumar/yugure_blender/new2/'; K = .075; sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
C = bpy.data.scenes.get('YG_Macaw') or bpy.data.scenes.new('YG_Macaw')
try:
    for o in list(C.objects): bpy.data.objects.remove(o)
    bpy.context.window.scene = C; B = bpy.data.objects['node_id30']; o = B.copy(); o.data = B.data.copy(); o.name = 'Macaw'; o.data.name = 'Macaw'; o.parent = None; C.collection.objects.link(o); o.hide_viewport = o.hide_render = False; me = o.data; me.transform(B.matrix_world); o.matrix_world = Matrix.Identity(4); me.transform(Matrix.Translation((0, .255, 0)))
    for m in list(o.modifiers): o.modifiers.remove(m)
    # which piece each corner belongs to: body, folded wing, tail
    def islands(me):
        n = len(me.vertices); P = list(range(n)); key = {}
        def f(a):
            while P[a] != a: P[a] = P[P[a]]; a = P[a]
            return a
        for v in me.vertices:
            k = tuple(round(c * 400) for c in v.co)
            if k in key: P[f(v.index)] = f(key[k])
            else: key[k] = v.index
        for p in me.polygons:
            a = f(p.vertices[0])
            for b in p.vertices[1:]: P[f(b)] = a
        G = {}
        for v in me.vertices: G.setdefault(f(v.index), []).append(v.index)
        return list(G.values())
    part = {}
    for q in islands(me):
        c = [me.vertices[i].co for i in q]; x0, x1 = min(p.x for p in c), max(p.x for p in c); y0, y1 = min(p.y for p in c), max(p.y for p in c)
        k = 'body' if len(q) > 5000 or x1 - x0 < .6 else ('wing' if (y0 > -.1 and y1 > .8 and x1 > -.9) or (y1 < .1 and y0 < -.8 and x1 > -.9) or (x1 > -.45 and x1 < -.35 and len(q) > 600) else 'tail')
        if len(q) in range(250, 2000): print(len(q), k, round(x0, 2), round(x1, 2), round(y0, 2), round(y1, 2))
        for i in q: part[i] = k
    a = me.attributes.new('part', 'INT', 'POINT'); a.data.foreach_set('value', [{'body': 0, 'wing': 1, 'tail': 2}[part[v.index]] for v in me.vertices])
    for x in C.objects: x.select_set(x == o)
    bpy.context.view_layer.objects.active = o; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .3; bpy.ops.object.modifier_apply(modifier='d'); me = o.data; part = [x.value for x in me.attributes['part'].data]; V = [v.co.copy() for v in me.vertices]; N = [v.normal.copy() for v in me.vertices]
    foot = [v for i, v in enumerate(V) if part[i] == 0 and v.x > -1.7 and v.x < 1.2 and v.z < .1 and abs(v.y) > .15]; zf = sorted(v.z for v in foot)[len(foot) // 2]; xf = sum(v.x for v in foot) / len(foot); print('feet', len(foot), 'z', min(v.z for v in foot), zf, 'x', xf, 'tris', len(me.polygons)); O = Vector((xf, 0, min(v.z for v in foot) + .1))
    # bones, in the sculpt's own units: where things turn
    BN = {'Root': (None, (-.5, 0, 1.2)), 'Spine': ('Root', (-.5, 0, 1.2)), 'Neck': ('Spine', (.95, 0, 2.3)), 'Head': ('Neck', (1.5, 0, 2.95)), 'Tail': ('Spine', (-1.9, 0, .95)), 'WingL': ('Spine', (.55, .8, 2.25)), 'WingR': ('Spine', (.55, -.8, 2.25)), 'FootL': ('Spine', (-.55, .5, .55)), 'FootR': ('Spine', (-.55, -.5, .55))}
    n = Vector((.65, 0, .76)).normalized(); W = {b: {} for b in BN}
    for i, v in enumerate(V):
        if part[i] == 1: W['WingL' if v.y > 0 else 'WingR'][i] = 1; continue
        p = (v - Vector((1.5, 0, 2.9))).dot(n); h = sm(-.25, .4, p); nk = sm(-1.15, -.25, p) * (1 - h); tl = (sm(-1.3, -2.6, v.x) if part[i] == 2 else sm(-1.9, -3.0, v.x)) * (1 - h - nk); ft = (sm(.62, .2, v.z) if part[i] == 0 and -1.75 < v.x < 1.3 and abs(v.y) > .12 else 0) * (1 - tl)
        for b, w in (('Head', h), ('Neck', nk), ('Tail', tl), ('FootL' if v.y > 0 else 'FootR', ft), ('Spine', max(0, 1 - h - nk - tl - ft))):
            if w > 1e-3: W[b][i] = w
    # blue and gold: what colour every spot is on the other bird. a: how much of it is feather
    BL, TE, GO, GR, BK = (.014, .095, .29), (.03, .165, .33), (.74, .30, .022), (.10, .30, .05), (.012, .014, .012); mix = lambda a, b, t: tuple(x + (y - x) * t for x, y in zip(a, b)); col = []
    for i, v in enumerate(V):
        nn = N[i]; j = noise.noise(v * 2.3) * .12
        if part[i] == 1: c = mix(TE, BL, sm(.3, -2.5, v.x))
        elif part[i] == 2: c = mix(BL, GO, sm(.1, -.45, nn.z + .55 * nn.x * 0 + j) * sm(-1.2, -2.2, v.x))
        else:
            under = sm(.18, -.22, nn.z * .88 - nn.x * .42 + j + .0) ; side = sm(.02, .42, nn.z + .1 + j); c = mix(GO, BL, side * (1 - .6 * under)); p = (v - Vector((1.5, 0, 2.9))).dot(n)
            if p > -.9: c = mix(c, mix(GO, TE, sm(-.15, .25, nn.z * .8 - nn.x * .45 + j)), sm(-.9, -.1, p))       # gold reaches up the sides of the neck
            if p > .2: c = mix(c, GR, sm(1.5, 2.35, v.x) * sm(.15, .6, nn.z)); c = mix(c, BK, sm(.0, .25, p) * sm(-.35, -.75, nn.z) * sm(1.1, 1.5, v.x))      # a green forehead; a black bib under the bill
        col.append((*c, 1))
    for x in list(me.color_attributes): me.color_attributes.remove(x)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); ca.data.foreach_set('color', [x for c in col for x in c]); me.attributes.remove(me.attributes['part']); me.color_attributes.active_color = me.color_attributes['Col']
    # into the game's frame: it looks along -Y here (+Z there), stands on the origin, metres
    T = Matrix.Scale(K, 4) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Translation(-O); me.transform(T)
    for p in me.polygons: p.use_smooth = True
    ad = bpy.data.armatures.new('MacawBones'); arm = bpy.data.objects.new('MacawRig', ad); C.collection.objects.link(arm); bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    for b, (pa, at) in BN.items(): e = ad.edit_bones.new(b); e.head = T @ Vector(at); e.tail = e.head + Vector((0, 0, .05)); e.roll = 0; e.parent = ad.edit_bones[pa] if pa else None
    bpy.ops.object.mode_set(mode='OBJECT'); o.vertex_groups.clear()
    for b, w in W.items():
        g = o.vertex_groups.new(name=b)
        for i, x in w.items(): g.add([i], x, 'REPLACE')
    o.parent = arm; x = o.modifiers.new('a', 'ARMATURE'); x.object = arm
    m = bpy.data.materials.get('macaw_body') or bpy.data.materials.new('macaw_body'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); a = nt.nodes.new('ShaderNodeOutputMaterial'); e = nt.nodes.new('ShaderNodeBsdfPrincipled'); t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(R + 'scarlet_c.jpg', check_existing=True); nt.links.new(t.outputs[0], e.inputs['Base Color']); nt.links.new(e.outputs[0], a.inputs[0]); e.inputs['Roughness'].default_value = .65; me.materials.clear(); me.materials.append(m)
    # ---- one flight feather, a metre long: quill at the origin, along +Y here; narrow vane in front, wide one behind, bowed down its length
    bm = bmesh.new(); uv = bm.loops.layers.uv.new('UVMap'); L = [0, .05, .13, .26, .42, .58, .73, .85, .94, .985, 1.0]; rows = []
    for l in L:
        w = .5 * (sm(0, .2, l) * .95 + .05) * math.sqrt(max(0, 1 - sm(.62, 1.02, l) ** 1.7)) if l < 1 else 0.012; z = -.06 * l * l; r = []
        for s in (-1, -.5, 0, .5, 1): ww = (.36 if s < 0 else .64); r.append((bm.verts.new((s * w * ww * 2 * .17 / .5, l - .05 * abs(s) * (l > .8), z - .018 * s * s * w * 2 + (.004 if s == 0 else 0))), (s * .5 + .5, l)))
        rows.append(r)
    for p, q in zip(rows, rows[1:]):
        for i in range(4):
            f = bm.faces.new([p[i][0], p[i + 1][0], q[i + 1][0], q[i][0]])
            for lo, c in zip(f.loops, (p[i][1], p[i + 1][1], q[i + 1][1], q[i][1])): lo[uv].uv = c
    fm = bpy.data.meshes.new('Feather'); bm.to_mesh(fm); bm.free(); fo = bpy.data.objects.new('Feather', fm); C.collection.objects.link(fo); [setattr(p, 'use_smooth', True) for p in fm.polygons]; fo.location = (0, 0, 0)
    fmt = bpy.data.materials.get('macaw_feather') or bpy.data.materials.new('macaw_feather'); fm.materials.append(fmt)
    for x in C.objects: x.select_set(x in (o, arm, fo))
    bpy.ops.export_scene.gltf(filepath=R + 'macaw_raw.glb', use_selection=True, export_format='GLB', use_active_scene=True, export_yup=True, export_vertex_color='ACTIVE', export_animations=False, export_all_influences=False)
    bpy.data.libraries.write(R + 'macaw.blend', {C}, fake_user=True, compress=True); import os; print('out', os.path.getsize(R + 'macaw_raw.glb'), {b: [round(c, 3) for c in (T @ Vector(at))] for b, (_, at) in BN.items()})
    print('bb', [(round(min(v.co[i] for v in me.vertices), 3), round(max(v.co[i] for v in me.vertices), 3)) for i in range(3)])
finally: bpy.context.window.scene = user
