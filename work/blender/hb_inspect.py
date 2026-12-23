def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "hb", "hb.fbx"), use_anim=True)
    for o in scene.objects:
        info = f"{o.type:9s} {o.name:28s} dims={tuple(round(d,3) for d in o.dimensions)} parent={o.parent.name if o.parent else None}"
        if o.type == 'MESH':
            info += f" tris={tris(o)} mats={[m.name for m in o.data.materials if m]} vg={len(o.vertex_groups)} mods={[m.type for m in o.modifiers]} sk={bool(o.data.shape_keys)}"
        if o.type == 'ARMATURE':
            info += f" bones={len(o.data.bones)}"
        print(info)
    print("actions:", [(a.name, tuple(round(x) for x in a.frame_range), len(a.fcurves) if hasattr(a,'fcurves') else '?') for a in bpy.data.actions])
    for m in bpy.data.materials:
        if m.node_tree:
            print("mat", m.name, [(n.image.name, n.image.size[:]) for n in m.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image], m.blend_method if hasattr(m,'blend_method') else '')
    arm = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
    if arm: print("bones:", [b.name for b in arm.data.bones][:60])
run_safe(JOB)
