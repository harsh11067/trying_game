# render the lighthouse scene to a PNG (EEVEE) from a camera at P looking at L; the user's scene is restored after.
def snap(name, P, L, lens=35, res=(960, 720), sun=(math.radians(50), 0, math.radians(-140)), world=(0.5, 0.6, 0.75)):
    sc = scene()
    cam = bpy.data.objects.get('LH_SnapCam')
    if not cam:
        cam = bpy.data.objects.new('LH_SnapCam', bpy.data.cameras.new('LH_SnapCam')); sc.collection.objects.link(cam)
    sunO = bpy.data.objects.get('LH_SnapSun')
    if not sunO:
        sunO = bpy.data.objects.new('LH_SnapSun', bpy.data.lights.new('LH_SnapSun', 'SUN')); sc.collection.objects.link(sunO)
    sunO.data.energy = 3.5; sunO.rotation_euler = sun
    cam.data.lens = lens; cam.data.clip_end = 500
    cam.location = Vector(P)
    d = Vector(L) - Vector(P); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam
    if not sc.world:
        sc.world = bpy.data.worlds.new('LH_World')
    sc.world.use_nodes = True
    bg = next(n for n in sc.world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*world, 1); bg.inputs[1].default_value = 1.0
    try: sc.render.engine = 'BLENDER_EEVEE_NEXT'
    except TypeError:
        try: sc.render.engine = 'BLENDER_EEVEE'
        except TypeError: pass
    sc.render.resolution_x, sc.render.resolution_y = res; sc.render.resolution_percentage = 100
    sc.render.filepath = os.path.join(OUT, name + '.png')
    win = bpy.context.window; prev = win.scene; win.scene = sc
    try: bpy.ops.render.render(write_still=True, scene=sc.name)
    finally: win.scene = prev
    return sc.render.filepath
