def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "hb", "hb.fbx"), use_anim=True)
    arm = next(o for o in scene.objects if o.type == 'ARMATURE')
    mesh = next(o for o in scene.objects if o.type == 'MESH')
    act = arm.animation_data.action; act.name = 'Hover'
    # clean material: base colour with alpha-cut feathers + normal map
    mat = bpy.data.materials.new('hummingbird'); mat.use_nodes = True
    nt = mat.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    col = nt.nodes.new('ShaderNodeTexImage'); col.image = bpy.data.images.load(os.path.join(EX, 'hb', 'pngout.png'))
    nrm = nt.nodes.new('ShaderNodeTexImage'); nrm.image = bpy.data.images.load(os.path.join(EX, 'hb', 'pngout_noesisdupname_002.png'))
    nrm.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(col.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(col.outputs['Alpha'], bsdf.inputs['Alpha'])
    nt.links.new(nrm.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.45
    try: mat.blend_method = 'CLIP'
    except Exception: pass
    try: mat.surface_render_method = 'DITHERED'
    except Exception: pass
    mesh.data.materials.clear(); mesh.data.materials.append(mat)
    for im in (col.image, nrm.image):
        im.scale(512, 512) if im is col.image else im.scale(256, 256)
    before = tris(mesh)
    dec = mesh.modifiers.new('dec', 'DECIMATE'); dec.ratio = 0.32
    with bpy.context.temp_override(object=mesh, active_object=mesh):
        while mesh.modifiers.find('dec') > 0: bpy.ops.object.modifier_move_up(modifier='dec')
        bpy.ops.object.modifier_apply(modifier='dec')
    print('tris', before, '->', tris(mesh))
    for o in scene.objects: o.select_set(o in (arm, mesh))
    path = os.path.join(EX, 'hb', 'hummingbird.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_animations=True,
        export_apply=True, export_skins=True, export_animation_mode='ACTIONS', export_force_sampling=True, export_image_format='WEBP')
    print('size', os.path.getsize(path))
run_safe(JOB)
