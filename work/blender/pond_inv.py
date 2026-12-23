from mathutils import Vector
def JOB(scene):
    bpy.ops.import_scene.gltf(filepath=os.path.join(EX, 'pond', 'ponderosa_stand_sketchfab.glb'))
    me = {}
    for o in scene.objects:
        if o.type != 'MESH': continue
        d = o.data
        if d.name in me: me[d.name][1] += 1; continue
        n = sum(len(p.vertices) - 2 for p in d.polygons)
        zs = [v.co.z for v in d.vertices]; ys = [v.co.y for v in d.vertices]; xs = [v.co.x for v in d.vertices]
        me[d.name] = [n, 1, [m.name[:40] for m in d.materials if m], (round(max(xs) - min(xs), 2), round(max(ys) - min(ys), 2), round(max(zs) - min(zs), 2)), tuple(round(s, 3) for s in o.matrix_world.to_scale())]
    for k, v in sorted(me.items()): print(f"{k:45s} tris={v[0]:6d} users={v[1]:3d} size={v[3]} wscale={v[4]} mats={v[2]}")
    print('images', [(i.name, tuple(i.size)) for i in bpy.data.images])
run_safe(JOB)
