def JOB(scene):
    import time
    t0 = time.time()
    bpy.ops.wm.obj_import(filepath=os.path.join(EX, 'barn', 'barn.obj'))
    obs = [o for o in scene.objects if o.type == 'MESH']
    print('import', round(time.time() - t0, 1), 's', [(o.name, len(o.data.polygons), tuple(round(d, 2) for d in o.dimensions)) for o in obs])
    # one object
    if len(obs) > 1:
        with bpy.context.temp_override(active_object=obs[0], object=obs[0], selected_objects=obs, selected_editable_objects=obs):
            bpy.ops.object.join()
    ob = obs[0]
    me = ob.data
    before = sum(len(p.vertices) - 2 for p in me.polygons)
    # merge split verts first so the collapse can work across UV islands' geometry
    dec = ob.modifiers.new('dec', 'DECIMATE'); dec.ratio = min(1.0, 7600 / max(1, before)); dec.use_collapse_triangulate = True
    with bpy.context.temp_override(object=ob, active_object=ob):
        bpy.ops.object.modifier_apply(modifier='dec')
    after = sum(len(p.vertices) - 2 for p in me.polygons)
    print('tris', before, '->', after, 'in', round(time.time() - t0, 1), 's')
    # material: diffuse + normal at 2K
    mat = bpy.data.materials.new('barn'); mat.use_nodes = True
    nt = mat.node_tree; bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    ci = nt.nodes.new('ShaderNodeTexImage'); ci.image = bpy.data.images.load(os.path.join(EX, 'barn', 'diffuse.jpg'))
    ni = nt.nodes.new('ShaderNodeTexImage'); ni.image = bpy.data.images.load(os.path.join(EX, 'barn', 'normal.jpg')); ni.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(ci.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(ni.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    bsdf.inputs['Roughness'].default_value = 0.9
    print('tex sizes', ci.image.size[:], ni.image.size[:])
    if ci.image.size[0] > 2048: ci.image.scale(2048, 2048)
    if ni.image.size[0] > 1024: ni.image.scale(1024, 1024)
    me.materials.clear(); me.materials.append(mat)
    # sit on the ground, centred
    bb = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    mn = Vector((min(v.x for v in bb), min(v.y for v in bb), min(v.z for v in bb))); mx = Vector((max(v.x for v in bb), max(v.y for v in bb), max(v.z for v in bb)))
    print('bbox', tuple(round(v, 2) for v in mn), tuple(round(v, 2) for v in mx))
    for o in scene.objects: o.select_set(o == ob)
    path = os.path.join(EX, 'barn', 'barn.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True, export_image_format='JPEG')
    print('exported', os.path.getsize(path), round(time.time() - t0, 1), 's')
from mathutils import Vector
run_safe(JOB)
