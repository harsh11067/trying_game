from mathutils import Vector
def parts(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    seen = set(); out = []
    for v in bm.verts:
        if v.index in seen: continue
        stack = [v]; comp = []; seen.add(v.index)
        while stack:
            a = stack.pop(); comp.append(a)
            for e in a.link_edges:
                b = e.other_vert(a)
                if b.index not in seen: seen.add(b.index); stack.append(b)
        cs = [o.matrix_world @ a.co for a in comp]
        mn = Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs)))
        mx = Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
        nf = len({f.index for a in comp for f in a.link_faces})
        out.append((mx - mn, (mn + mx) / 2, nf, len(comp)))
    bm.free(); return out
def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "dio", "dio.fbx"))
    for name in ['rock', 'flowers', 'Camping_table', 'bridge_mesh']:
        o = scene.objects[name]
        ps = parts(o)
        ps.sort(key=lambda p: -p[0].x * p[0].y * max(p[0].z, .05))
        print(name, 'parts', len(ps))
        for s, c, nf, nv in ps[:14]:
            print('   size', tuple(round(v, 2) for v in s), 'at', tuple(round(v, 2) for v in c), 'faces', nf)
    for m in bpy.data.materials:
        if not m.node_tree: continue
        b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not b: continue
        info = []
        for sock in ['Base Color', 'Alpha', 'Normal', 'Roughness']:
            s = b.inputs.get(sock)
            if s and s.is_linked:
                fn = s.links[0].from_node
                info.append(f"{sock}<-{fn.type}:{getattr(getattr(fn,'image',None),'name','')}")
        print('MAT', m.name, m.blend_method if hasattr(m,'blend_method') else '', info)
run_safe(JOB)
