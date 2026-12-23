# Export the keeper's room (YL_* actors of Lvl_KeeperRoom, not the shell proxy or the preview lights) to one binary glTF.
OUT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + 'YugureExport/keeper_room.glb'
acts = [a for a in EAS.get_all_level_actors() if a.get_actor_label().startswith('YL_') and isinstance(a, unreal.StaticMeshActor) and not a.get_actor_label().endswith('_Preview')]
o = unreal.GLTFExportOptions()
o.export_lights = False; o.export_cameras = False; o.export_lightmaps = False; o.export_level_sequences = False
o.export_animation_sequences = False; o.export_emissive_strength = True; o.export_vertex_colors = False
o.bake_material_inputs = unreal.GLTFMaterialBakeMode.DISABLED; o.export_proxy_materials = False; o.use_mesh_quantization = False
o.include_copyright_notice = False
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
msgs = unreal.GLTFExporter.export_to_gltf(world, OUT, o, set(acts))
{'out': OUT, 'actors': sorted(a.get_actor_label() for a in acts)}
