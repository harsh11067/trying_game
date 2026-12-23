# Preview level: the game's outer treehouse shell (walls, door, round window, roof), lit for a warm evening. The room's
# lining and furniture inside it are exported; the game builds its own outer shell.
LEVEL = f'{ROOT}/Lvl_TreehouseInterior'
LES = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
if not EAL.does_asset_exist(LEVEL): LES.new_level(LEVEL)
else: LES.load_level(LEVEL)
for a in EAS.get_all_level_actors():
    if a.get_actor_label().startswith('YG_'): EAS.destroy_actor(a)

def shell():
    m = unreal.DynamicMesh(); W, DW, GLS, BARK = range(4)
    box(m, W, 0, 215, -11, 500, 350, 11)                              # floor
    for x in (-245.5, 245.5): box(m, W, x, 215, 0, 9, 350, 300)        # side walls up to the roof line
    pent = [(-250, 0), (250, 0), (250, 299), (0, 410), (-250, 299)]
    t = unreal.DynamicMesh(); extrude(t, W, pent, 9, T(0, 49, 0, roll=-90)); m.append_mesh(t, T())   # back wall Y 40..49
    f = unreal.DynamicMesh(); extrude(f, W, pent, 9, T(0, 390, 0, roll=-90))                        # front wall Y 381..390
    bo = unreal.GeometryScriptMeshBooleanOptions()
    door = unreal.DynamicMesh(); box(door, W, -90, 385, -5, 95, 30, 200)
    f.apply_mesh_boolean(T(), door, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, bo)
    win = unreal.DynamicMesh(); cyl(win, W, 120, 370, 155, 55, 40, 32, roll=-90 if False else 90)
    f.apply_mesh_boolean(T(), win, T(), unreal.GeometryScriptBooleanOperation.SUBTRACT, bo)
    m.append_mesh(f, T())
    cyl(m, GLS, 120, 385.5, 155, 55, 1, 32, roll=90)
    box(m, DW, 120, 385.5, 101, 4, 4, 108); box(m, DW, 120, 385.5, 153, 108, 4, 4)
    L = math.hypot(250, 111); a = math.degrees(math.atan2(111, 250))
    for s in (-1, 1):
        box(m, W, s * 125, 215, 354.5 - 2, L + 8, 380, 4, pitch=-s * a)
    # (beams, rafters and the inner boards are the exported lining now; the game hides the limb inside the room)
    return save_mesh('SM_YG_RoomShell', m, ['Wood', 'DarkWood', 'Glass', 'Felt'], angle=40)

r = shell()
sm = unreal.load_asset(f'{ROOT}/Meshes/SM_YG_RoomShell')
a = EAS.spawn_actor_from_object(sm, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YG_Shell'); a.set_folder_path('Shell')

def spawn(cls, label, loc, rot=(0, 0, 0)):
    a = EAS.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=rot[0], pitch=rot[1], yaw=rot[2]))
    a.set_actor_label(label); a.set_folder_path('Lighting'); return a

sun = spawn(unreal.DirectionalLight, 'YG_Sun', (0, 0, 800), (0, -14, -100))
sc = sun.light_component; sc.set_intensity(8.0); sc.set_light_color(unreal.LinearColor(1.0, 0.72, 0.48, 1)); sc.set_editor_property('atmosphere_sun_light', True)
spawn(unreal.SkyAtmosphere, 'YG_Atmosphere', (0, 0, 0))
sky = spawn(unreal.SkyLight, 'YG_SkyLight', (0, 0, 600)); sky.light_component.set_editor_property('real_time_capture', True); sky.light_component.set_intensity(1.0)
fog = spawn(unreal.ExponentialHeightFog, 'YG_Fog', (0, 0, -200)); fog.component.set_editor_property('fog_density', 0.01)
def point(label, loc, intensity, radius, col=(1.0, 0.62, 0.3)):
    p = spawn(unreal.PointLight, label, loc); c = p.point_light_component
    c.set_intensity(intensity); c.set_attenuation_radius(radius); c.set_light_color(unreal.LinearColor(col[0], col[1], col[2], 1)); c.set_editor_property('source_radius', 3)
    return p
point('YG_LanternLight', (0, 200, 214), 80.0, 900)
point('YG_TableLampLight', (108, 339, 90), 40.0, 500)
point('YG_CandleLight', (-117, 70, 70), 10.0, 300)
point('YG_FireLight', (15, 100, 32), 40.0, 600, (1.0, 0.45, 0.15))
ppv = spawn(unreal.PostProcessVolume, 'YG_PostProcess', (0, 200, 150)); ppv.set_editor_property('unbound', True)
s = ppv.settings
s.set_editor_property('override_auto_exposure_method', True); s.set_editor_property('auto_exposure_method', unreal.AutoExposureMethod.AEM_MANUAL)
s.set_editor_property('override_auto_exposure_bias', True); s.set_editor_property('auto_exposure_bias', 12.6)
s.set_editor_property('override_bloom_intensity', True); s.set_editor_property('bloom_intensity', 0.8)
s.set_editor_property('override_vignette_intensity', True); s.set_editor_property('vignette_intensity', 0.45)
ppv.set_editor_property('settings', s)
LES.save_current_level()
{'level': LEVEL, 'shell': r}
