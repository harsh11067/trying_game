# Exports the tower's furnishings (YT_ actors, not the previews) and the ships (YS_, not the sea) from Lvl_Tower to
# Saved/YugureExport/tower_interior.glb and ships.glb (work/lh_pack.mjs then prunes and compresses them).
EXP = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + 'YugureExport/'
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
opts = unreal.GLTFExportOptions()
opts.export_lights = False; opts.export_cameras = False; opts.export_lightmaps = False; opts.export_level_sequences = False
opts.export_animation_sequences = False; opts.export_emissive_strength = True; opts.export_vertex_colors = False
opts.bake_material_inputs = unreal.GLTFMaterialBakeMode.DISABLED; opts.export_proxy_materials = False; opts.use_mesh_quantization = False
opts.include_copyright_notice = False
out = {}
for fname, pre in (('tower_interior.glb', 'YT_'), ('ships.glb', 'YS_')):
    acts = [a for a in EAS.get_all_level_actors() if isinstance(a, unreal.StaticMeshActor) and a.get_actor_label().startswith(pre) and not a.get_actor_label().endswith('_Preview')]
    saved = []
    if pre == 'YS_':                          # export each ship at the origin (the game places them)
        for a in acts: saved.append((a, a.get_actor_location())); a.set_actor_location(unreal.Vector(0, 0, 0), False, False)
    unreal.GLTFExporter.export_to_gltf(world, EXP + fname, opts, set(acts))
    for a, l in saved: a.set_actor_location(l, False, False)
    out[fname] = [True, sorted(a.get_actor_label() for a in acts)]
out
