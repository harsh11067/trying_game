# The tower's own level (run after lib.py, 02_pieces.py, lighthouse_room.py and tower_interior.py): places the
# pieces at the origin (the tower axis on the floor), a proxy of Blender's masonry shell (a tapering tube with the
# doorway and the windows, the lantern floor with its hatch: for the occlusion bake and previews only, never
# exported) and preview lights. Refuses to switch if anything outside /Game/Yugure is unsaved; Lvl_IntroRoom is
# never touched.
LEVEL = f'{TROOT}/Lvl_Tower'
LES = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
was = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world().get_path_name().split('.')[0]
dirty = [p.get_path_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_map_packages()] + \
        [p.get_path_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_content_packages()]
dirty = [d for d in dirty if not d.startswith('/Game/Yugure')]
if dirty: raise RuntimeError(f'unsaved changes in {dirty}; not switching levels')
if was != LEVEL:
    if not EAL.does_asset_exist(LEVEL): LES.new_level(LEVEL)
    else: LES.load_level(LEVEL)
for a in EAS.get_all_level_actors():
    if a.get_actor_label().startswith('YT_'): EAS.destroy_actor(a)
# the shell proxy: outer and inner skins of the tapering shaft, closed top and bottom, openings cut
sh = unreal.DynamicMesh()
revolve(sh, 0, 0, 0, -5, [(0, 0), (255, 0), (205, 1460), (205, 1460 + 95), (0, 1460 + 95)], 48)
inner = unreal.DynamicMesh()
revolve(inner, 0, 0, 0, 0, [(0, 0), (190, 0), (157, 1455), (157, CEIL), (0, CEIL)], 48)
sh.apply_mesh_boolean(T(), inner, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())
cutm = unreal.DynamicMesh()
box(cutm, 0, 0, -200, 0, 100, 120, 200)                                     # the doorway from the house
for (wa, wz) in WIN:
    x, y, _ = P(wa, 200); box(cutm, 0, x, y, wz - 47.5, 50, 140, 95, yaw=wa + 90)
box(cutm, 0, HATCH[0], HATCH[1], CEIL - 10, 60, 78, 140)                    # the hatch
sh.apply_mesh_boolean(T(), cutm, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())
save_t('SM_YT_ShellProxy', sh, ['Plaster'] if EAL.does_asset_exist(f'{ROOT}/Materials/MI_YG_Plaster') else ['CurtainB'])
placed = []
for label in ('Stair', 'Dado', 'Landing', 'Watch', 'Ground'):
    sm = unreal.load_asset(f'{TROOT}/Meshes/SM_YT_{label}')
    if not sm: continue
    a = EAS.spawn_actor_from_object(sm, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YT_' + label); a.set_folder_path('Tower'); placed.append(label)
a = EAS.spawn_actor_from_object(unreal.load_asset(f'{TROOT}/Meshes/SM_YT_ShellProxy'), unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YT_Shell_Preview')
def spawn(cls, label, loc, rot=(0, 0, 0)):
    a = EAS.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=rot[0], pitch=rot[1], yaw=rot[2]))
    a.set_actor_label(label); a.set_folder_path('YT_Lighting'); return a
sun = spawn(unreal.DirectionalLight, 'YT_Sun_Preview', (0, 0, 2400), (0, -35, 40))
sun.light_component.set_intensity(6.0); sun.light_component.set_light_color(unreal.LinearColor(1.0, 0.85, 0.7, 1)); sun.light_component.set_editor_property('atmosphere_sun_light', True)
spawn(unreal.SkyAtmosphere, 'YT_Atmos_Preview', (0, 0, -100))
sky = spawn(unreal.SkyLight, 'YT_Sky_Preview', (0, 0, 2600)); sky.light_component.set_editor_property('real_time_capture', True)
def point(label, loc, intensity, radius, col):
    p = spawn(unreal.PointLight, label, loc); c = p.point_light_component
    c.set_intensity(intensity); c.set_attenuation_radius(radius); c.set_light_color(unreal.LinearColor(*col, 1)); c.set_editor_property('source_radius', 3)
point('YT_LampLow_Preview', (*P(-60, 150)[:2], 190), 30.0, 900, (1.0, 0.72, 0.45))
point('YT_LampMid_Preview', (*P(100, 120)[:2], 700), 30.0, 900, (1.0, 0.72, 0.45))
point('YT_LampTop_Preview', (*P(70, 110)[:2], WF + 120), 25.0, 700, (1.0, 0.72, 0.45))
ppv = spawn(unreal.PostProcessVolume, 'YT_PP_Preview', (0, 0, 700)); ppv.set_editor_property('unbound', True)
s = ppv.settings
s.set_editor_property('override_auto_exposure_method', True); s.set_editor_property('auto_exposure_method', unreal.AutoExposureMethod.AEM_MANUAL)
s.set_editor_property('override_auto_exposure_bias', True); s.set_editor_property('auto_exposure_bias', 11.0)
ppv.set_editor_property('settings', s)
LES.save_current_level()
{'was': was, 'level': LEVEL, 'placed': placed}
