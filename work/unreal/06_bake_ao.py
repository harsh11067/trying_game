# Bake ambient occlusion for the exported room pieces with Geometry Script: each piece (on its UV1 xatlas unwrap)
# against the whole furnished room, so the floor darkens under the bed, corners and board grooves shade, the rug
# sinks in under the chair... Writes Radiance .hdr files (no extension) to Saved/YugureExport/ao/, converted to
# PNG for the game by work/unreal/ao_to_png.py. NAMES (actor labels without YG_Furn_) is set by the runner.
OUT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + 'YugureExport/ao'
RES = {'Floor': 2048, 'Walls': 2048, 'Ceiling': 1024, 'Hearth': 1024, 'Bed': 1024, 'Rug': 1024, 'Armchair': 1024, 'Trim': 1024,
       'Picture': 256, 'BookStack': 256, 'FairyLights': 256, 'HangingLantern': 256, 'Guitar': 256, 'Herbs': 512}
DIST = {'Floor': 70.0, 'Walls': 70.0, 'Ceiling': 60.0, 'Rug': 60.0}
# the factory level runs this with its own actor prefix, asset prefix and sizes (see work/unreal/factory_level.py)
PRE = globals().get('PRE', 'YG_Furn_'); APRE = globals().get('APRE', 'SM_YG_')
RES.update(globals().get('RES2', {})); DIST.update(globals().get('DIST2', {}))

def dm_from(sm):
    d = unreal.DynamicMesh()
    unreal.GeometryScript_AssetUtils.copy_mesh_from_static_mesh(sm, d, unreal.GeometryScriptCopyMeshFromAssetOptions(), unreal.GeometryScriptMeshReadLOD())
    return d

acts = {a.get_actor_label()[len(PRE):]: a for a in EAS.get_all_level_actors() if a.get_actor_label().startswith(PRE) and isinstance(a, unreal.StaticMeshActor) and not a.get_actor_label().endswith('_Preview')}
src = unreal.DynamicMesh(); meshes = {}
for k, a in acts.items():
    d = dm_from(a.static_mesh_component.static_mesh); meshes[k] = d
    src.append_mesh(d, a.get_actor_transform())
world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
done = {}
for k in NAMES:
    a = acts[k]; d = meshes[k]
    to = unreal.GeometryScriptBakeTargetMeshOptions(); to.target_uv_layer = 1
    bo = unreal.GeometryScriptBakeTextureOptions()
    bo.resolution = getattr(unreal.GeometryScriptBakeResolution, f'RESOLUTION{RES.get(k, 512)}')
    bo.projection_distance = 1.5; bo.projection_in_world_space = True; bo.gutter_size = 4
    bo.samples_per_pixel = unreal.GeometryScriptBakeSamplesPerPixel.SAMPLE4 if RES.get(k, 512) <= 512 else unreal.GeometryScriptBakeSamplesPerPixel.SAMPLE1
    bt = [unreal.GeometryScript_Bake.make_bake_type_ambient_occlusion(occlusion_rays=48, max_distance=DIST.get(k, 45.0), spread_angle=180.0, bias_angle=12.0)]
    texs = unreal.GeometryScript_Bake.bake_texture(d, a.get_actor_transform(), to, src, unreal.Transform(), unreal.GeometryScriptBakeSourceMeshOptions(), bt, bo)
    if texs:
        unreal.RenderingLibrary.export_texture2d(world, texs[0], OUT, APRE + k if not k.startswith('SM_') else k)
        done[k] = RES.get(k, 512)
    await asyncio.sleep(0)
{'baked': done, 'srcTris': src.get_triangle_count()}
