def JOB(scene):
    bpy.ops.import_scene.fbx(filepath=os.path.join(EX, "hb", "hb.fbx"), use_anim=True)
    arm = next(o for o in scene.objects if o.type == 'ARMATURE')
    act = arm.animation_data.action
    pb = arm.pose.bones['Shldr_L.9']; root = arm.pose.bones['Root.2']
    vals = []; rootz = []
    for f in range(1, 660, 1):
        scene.frame_set(f)
        m = arm.matrix_world @ pb.matrix
        vals.append(round(m.to_euler()[1], 2))
        rm = arm.matrix_world @ root.matrix
        rootz.append(tuple(round(v * 1000, 1) for v in rm.translation))
    print('fps', scene.render.fps, 'range', act.frame_range[:])
    print('wing', vals[:120])
    print('wing2', vals[300:420])
    print('root', rootz[::40])
run_safe(JOB)
