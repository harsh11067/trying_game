KEEP = {'Stand_Idle_01': 'Idle', 'Stand_Eating_01': 'Eating', 'Walk': 'Walk', 'Trot': 'Trot', 'Run': 'Gallop',
        'StandHind_Idle_01': 'StandHind', 'Trans_Stand_to_StandHind': 'RiseHind', 'Trans_StandHind_to_Stand': 'DropHind'}
def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "bear", "bear.fbx"), use_anim=True)
    arm = next(o for o in scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in scene.objects if o.type == 'MESH')
    # drop the helper empties
    for o in list(scene.objects):
        if o.type == 'EMPTY' and o.name.endswith('_end'):
            bpy.data.objects.remove(o, do_unlink=True)
    # keep only the clips the game uses, with short names
    for a in list(bpy.data.actions):
        if not a.name.startswith('RigRoot|'):
            continue
        short = a.name.split('|')[1]
        if short in KEEP:
            a.name = KEEP[short]; a.use_fake_user = True
        else:
            bpy.data.actions.remove(a)
    print('actions kept:', sorted(a.name for a in bpy.data.actions if a.name in KEEP.values()))
    # decimate the skinned mesh (vertex groups survive the collapse)
    before = tris(mesh)
    dec = mesh.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.72; dec.use_collapse_triangulate = True
    # move the decimate above the armature modifier
    while mesh.modifiers.find('dec') > 0:
        bpy.ops.object.modifier_move_up({'object': mesh}, modifier='dec') if False else None
        with bpy.context.temp_override(object=mesh, active_object=mesh):
            bpy.ops.object.modifier_move_up(modifier='dec')
    with bpy.context.temp_override(object=mesh, active_object=mesh, selected_objects=[mesh]):
        bpy.ops.object.modifier_apply(modifier='dec')
    print('tris', before, '->', tris(mesh))
    # textures to 1K
    for im in bpy.data.images:
        if im.size[0] > 1024:
            im.scale(1024, 1024); print('scaled', im.name)
    for m in mesh.data.materials:
        if m and m.node_tree:
            b = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if b:
                b.inputs['Roughness'].default_value = 0.85
                if 'Metallic' in b.inputs: b.inputs['Metallic'].default_value = 0.0
    # rest the armature on its first idle frame and export
    arm.animation_data.action = bpy.data.actions.get('Idle')
    for o in scene.objects: o.select_set(False)
    arm.select_set(True); mesh.select_set(True)
    for o in scene.objects:
        if o.type == 'EMPTY' and (arm.parent == o or mesh.parent == o): o.select_set(True)
    out = os.path.join(EX, "bear", "bear_anim.glb")
    kw = dict(filepath=out, export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True, export_apply=True,
              export_skins=True, export_yup=True, export_texcoords=True, export_normals=True)
    for extra in (dict(export_animation_mode='ACTIONS', export_force_sampling=True, export_image_format='WEBP'),
                  dict(export_animation_mode='ACTIONS', export_force_sampling=True), {}):
        try:
            bpy.ops.export_scene.gltf(**kw, **extra); print('exported with', list(extra)); break
        except TypeError as e:
            print('retry export:', e)
    print('size', os.path.getsize(out))
run_safe(JOB)
