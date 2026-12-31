# quick looks at a scene of mine, in the game's frame: shots([(name, eye, target, fov)]) → png files
def shots(L, scn=None, w=960, h=600, sun=(0.5, 0.75, 0.55), out=HOME, gray=False):
    sc = scene(scn); cam = bpy.data.objects.get('YG_cam') or bpy.data.objects.new('YG_cam', bpy.data.cameras.new('YG_cam')); 
    if cam.name not in sc.objects: sc.collection.objects.link(cam)
    S = bpy.data.objects.get('YG_sun') or bpy.data.objects.new('YG_sun', bpy.data.lights.new('YG_sun', 'SUN'))
    if S.name not in sc.objects: sc.collection.objects.link(S)
    S.data.energy = 3.2; S.data.angle = 0.03; S.rotation_euler = G(sun).to_track_quat('Z', 'Y').to_euler(); W = sc.world or bpy.data.worlds.new('YG_world'); sc.world = W; W.use_nodes = True
    bg = next((n for n in W.node_tree.nodes if n.type == 'BACKGROUND'), None); bg.inputs[0].default_value = (0.42, 0.5, 0.62, 1); bg.inputs[1].default_value = 0.8
    sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = w, h; sc.render.image_settings.file_format = 'PNG'; done = []
    for e in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
        try: sc.render.engine = e; break
        except TypeError: pass
    try: sc.eevee.taa_render_samples = 24
    except Exception: pass
    with using(scn):
        for n, a, b, f in L:
            cam.location = G(a); cam.rotation_euler = (G(b) - G(a)).to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(f); cam.data.clip_start = 0.02; sc.render.filepath = os.path.join(out, n + '.png'); bpy.ops.render.render(write_still=True, scene=sc.name); done.append(n)
    return done
