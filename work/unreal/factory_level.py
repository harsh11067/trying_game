# The lantern works' own preview level (run after lib.py, 02_pieces.py and factory.py). Leaves the user's level alone:
# it refuses to switch if anything is unsaved, and the runner switches back to the level that was open.
LEVEL = f'{FROOT}/Lvl_Factory'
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
    if a.get_actor_label().startswith('YF_'): EAS.destroy_actor(a)
NAMES = ['Floor', 'Walls', 'Glazing', 'Roof', 'Doors', 'Chimney', 'Boiler', 'Engine', 'Flywheel', 'Shaft', 'Hangers', 'Press', 'GearA', 'GearB',
         'Cutter', 'Conveyor', 'Racks', 'Office', 'HandH', 'HandM', 'Lamps', 'Pipes', 'Stock', 'Entrance']
placed = []
for n in NAMES:
    sm = unreal.load_asset(f'{FROOT}/Meshes/SM_YF_{n}')
    x, y, z = PLACE.get(f'SM_YF_{n}', (0, 0, 0))
    a = EAS.spawn_actor_from_object(sm, unreal.Vector(x, y, z), unreal.Rotator(0, 0, 0)); a.set_actor_label('YF_' + n); a.set_folder_path('Factory'); placed.append(n)
def spawn(cls, label, loc, rot=(0, 0, 0)):
    a = EAS.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=rot[0], pitch=rot[1], yaw=rot[2]))
    a.set_actor_label(label); a.set_folder_path('YF_Lighting'); return a
g = unreal.DynamicMesh(); box(g, 0, 0, 0, -20, 8000, 8000, 20)        # ground outside
save_f('SM_YF_Ground', g, ['Grass'] if EAL.does_asset_exist(f'{ROOT}/Materials/MI_YG_Grass') else ['Concrete2'])
a = EAS.spawn_actor_from_object(unreal.load_asset(f'{FROOT}/Meshes/SM_YF_Ground'), unreal.Vector(0, 0, -8), unreal.Rotator(0, 0, 0)); a.set_actor_label('YF_Ground_Preview')
sun = spawn(unreal.DirectionalLight, 'YF_Sun', (0, 0, 1500), (0, -22, -125))
sc = sun.light_component; sc.set_intensity(7.0); sc.set_light_color(unreal.LinearColor(1.0, 0.78, 0.55, 1)); sc.set_editor_property('atmosphere_sun_light', True)
spawn(unreal.SkyAtmosphere, 'YF_Atmosphere', (0, 0, 0))
sky = spawn(unreal.SkyLight, 'YF_SkyLight', (0, 0, 900)); sky.light_component.set_editor_property('real_time_capture', True); sky.light_component.set_intensity(1.0)
fog = spawn(unreal.ExponentialHeightFog, 'YF_Fog', (0, 0, -200)); fog.component.set_editor_property('fog_density', 0.01)
def point(label, loc, intensity, radius, col=(1.0, 0.7, 0.42)):
    p = spawn(unreal.PointLight, label, loc); c = p.point_light_component
    c.set_intensity(intensity); c.set_attenuation_radius(radius); c.set_light_color(unreal.LinearColor(col[0], col[1], col[2], 1)); c.set_editor_property('source_radius', 4)
    return p
for i, (x, y) in enumerate(LAMPS): point(f'YF_Lamp{i}', (x, y, 318), 60.0, 900)
bx, by, _ = PLACE['SM_YF_Boiler']; point('YF_FireGlow', (bx + 260, by, 60), 40.0, 500, (1.0, 0.45, 0.15))
ppv = spawn(unreal.PostProcessVolume, 'YF_PostProcess', (0, 0, 200)); ppv.set_editor_property('unbound', True)
s = ppv.settings
s.set_editor_property('override_auto_exposure_method', True); s.set_editor_property('auto_exposure_method', unreal.AutoExposureMethod.AEM_MANUAL)
s.set_editor_property('override_auto_exposure_bias', True); s.set_editor_property('auto_exposure_bias', 11.5)
s.set_editor_property('override_bloom_intensity', True); s.set_editor_property('bloom_intensity', 0.7)
s.set_editor_property('override_vignette_intensity', True); s.set_editor_property('vignette_intensity', 0.4)
ppv.set_editor_property('settings', s)
LES.save_current_level()
{'was': was, 'level': LEVEL, 'placed': placed}
