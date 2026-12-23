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
    for lib in list(bpy.data.libraries):
        if 'tree2' in lib.filepath: bpy.data.libraries.remove(lib)
run_safe(JOB)
