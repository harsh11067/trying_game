def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "dio", "dio.fbx"))
    rows = []
    for o in scene.objects:
        if o.type != 'MESH': continue
        bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
        mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb)))
        mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
        mats = []
        for m in o.data.materials:
            if m and m.node_tree:
                ims = [n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
                mats.append(f"{m.name}:{'/'.join(ims)}")
            elif m: mats.append(m.name)
        rows.append(f"{o.name:34s} tris={tris(o):6d} size={tuple(round(v,2) for v in (mx-mn))} at={tuple(round(v,2) for v in (mn+mx)/2)} parent={o.parent.name if o.parent else '-'} mats={mats}")
    print('\n'.join(sorted(rows)))
    print('objects', len(rows), 'scale_hint', [ (o.name, tuple(round(s,3) for s in o.scale)) for o in scene.objects if o.parent is None][:6])
from mathutils import Vector
run_safe(JOB)
