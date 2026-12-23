# Export the placed furniture (not the preview shell or lights) to one binary glTF in the project's Saved folder.
OUT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + 'YugureExport/treehouse_interior.glb'
acts = [a for a in EAS.get_all_level_actors() if a.get_actor_label().startswith('YG_Furn_')]
o = unreal.GLTFExportOptions()
o.export_lights = False; o.export_cameras = False; o.export_lightmaps = False; o.export_level_sequences = False
o.export_animation_sequences = False; o.export_emissive_strength = True; o.export_vertex_colors = False
o.bake_material_inputs = unreal.GLTFMaterialBakeMode.DISABLED; o.export_proxy_materials = False; o.use_mesh_quantization = False
o.include_copyright_notice = False
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
msgs = unreal.GLTFExporter.export_to_gltf(world, OUT, o, set(acts))
info = {'out': OUT, 'actors': len(acts)}
if msgs:
    for k in ('suggestions', 'warnings', 'errors'):
        try: info[k] = [str(x)[:160] for x in list(getattr(msgs, k))[:12]]
        except Exception as e: info[k] = 'n/a'
info
