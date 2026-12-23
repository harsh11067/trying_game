def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "bear", "bear.fbx"), use_anim=True, automatic_bone_orientation=False)
    for o in scene.objects:
        info = f"{o.type:9s} {o.name:30s} dims={tuple(round(d,3) for d in o.dimensions)} scale={tuple(round(s,3) for s in o.scale)} rot={tuple(round(r,2) for r in o.rotation_euler)}"
        if o.type == 'MESH':
            info += f" tris={tris(o)} mats={[m.name for m in o.data.materials if m]} vgroups={len(o.vertex_groups)} uv={len(o.data.uv_layers)}"
        if o.type == 'ARMATURE':
            info += f" bones={len(o.data.bones)} roots={[b.name for b in o.data.bones if not b.parent][:3]}"
        print(info)
    print("actions:", [(a.name, tuple(round(x) for x in a.frame_range)) for a in bpy.data.actions])
    for m in bpy.data.materials:
        if m.node_tree:
            imgs = [n.image.name for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image]
            print("mat", m.name, imgs)
    for im in bpy.data.images:
        print("img", im.name, im.size[:], im.filepath)
    arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
    if arm:
        print("bone names:", [b.name for b in arm.data.bones][:80])
run_safe(JOB)
