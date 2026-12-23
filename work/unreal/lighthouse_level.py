# The keeper's room's own level (run after lib.py, 02_pieces.py and lighthouse_room.py): places the furniture, a
# proxy of the Blender house's walls and ceiling (for the occlusion bake and the preview only, never exported) and
# preview lights. Refuses to switch if anything outside /Game/Yugure is unsaved; Lvl_IntroRoom is never touched.
LEVEL = f'{LROOT}/Lvl_KeeperRoom'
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
    if a.get_actor_label().startswith('YL_'): EAS.destroy_actor(a)
# the house shell as built in Blender: walls 40 cm, openings, ceiling, beams, chimney breast
sh = unreal.DynamicMesh()
for (cx, cy, w, d) in ((0, -270, 860, 40), (0, 270, 860, 40), (-410, 0, 40, 500), (410, 0, 40, 500)): box(sh, 0, cx, cy, -10, w, d, 310)
OPEN = [(0, 270, 100, 60, 0, 210), (-260, 270, 95, 60, 95, 135), (260, 270, 95, 60, 95, 135), (-230, -270, 95, 60, 95, 135), (200, -270, 95, 60, 95, 135),
        (-410, 100, 60, 95, 95, 135), (410, -40, 60, 100, 0, 215)]
cutm = unreal.DynamicMesh()
for (cx, cy, w, d, z0, h) in OPEN: box(cutm, 0, cx, cy, z0, w, d, h)
sh.apply_mesh_boolean(T(), cutm, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, unreal.GeometryScriptMeshBooleanOptions())
box(sh, 0, 0, 0, 290.5, 860, 580, 10)
for x in (-140, 140): box(sh, 1, x, 0, 269, 20, 500, 22)
box(sh, 0, -365, -120, -10, 50, 90, 310)
save_l('SM_YL_ShellProxy', sh, ['Plaster', 'Beam'] if EAL.does_asset_exist(f'{ROOT}/Materials/MI_YG_Plaster') else ['CurtainB', 'Beam'])
placed = []
for label, (mesh, x, y, z, yaw) in LPLACE.items():
    sm = unreal.load_asset(f'{LROOT}/Meshes/{mesh}')
    if not sm: continue
    a = EAS.spawn_actor_from_object(sm, unreal.Vector(x, y, z), unreal.Rotator(0, 0, yaw)); a.set_actor_label('YL_' + label); a.set_folder_path('KeeperRoom'); placed.append(label)
a = EAS.spawn_actor_from_object(unreal.load_asset(f'{LROOT}/Meshes/SM_YL_ShellProxy'), unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YL_Shell_Preview')
def spawn(cls, label, loc, rot=(0, 0, 0)):
    a = EAS.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=rot[0], pitch=rot[1], yaw=rot[2]))
    a.set_actor_label(label); a.set_folder_path('YL_Lighting'); return a
sun = spawn(unreal.DirectionalLight, 'YL_Sun_Preview', (0, 0, 900), (0, -18, 100))
sun.light_component.set_intensity(6.0); sun.light_component.set_light_color(unreal.LinearColor(1.0, 0.74, 0.5, 1)); sun.light_component.set_editor_property('atmosphere_sun_light', True)
spawn(unreal.SkyAtmosphere, 'YL_Atmos_Preview', (0, 0, 0))
sky = spawn(unreal.SkyLight, 'YL_Sky_Preview', (0, 0, 600)); sky.light_component.set_editor_property('real_time_capture', True)
def point(label, loc, intensity, radius, col):
    p = spawn(unreal.PointLight, label, loc); c = p.point_light_component
    c.set_intensity(intensity); c.set_attenuation_radius(radius); c.set_light_color(unreal.LinearColor(*col, 1)); c.set_editor_property('source_radius', 3)
point('YL_Lamp_Preview', (140, 32, 196), 40.0, 900, (1.0, 0.72, 0.45))
point('YL_DeskLamp_Preview', (-262, 224, 100), 12.0, 400, (1.0, 0.7, 0.42))
point('YL_Fire_Preview', (-240, -120, 50), 18.0, 500, (1.0, 0.45, 0.16))
ppv = spawn(unreal.PostProcessVolume, 'YL_PP_Preview', (0, 0, 150)); ppv.set_editor_property('unbound', True)
s = ppv.settings
s.set_editor_property('override_auto_exposure_method', True); s.set_editor_property('auto_exposure_method', unreal.AutoExposureMethod.AEM_MANUAL)
s.set_editor_property('override_auto_exposure_bias', True); s.set_editor_property('auto_exposure_bias', 11.0)
ppv.set_editor_property('settings', s)
LES.save_current_level()
{'was': was, 'level': LEVEL, 'placed': placed}
