# The summit lookout on the ridge (run after lib.py, 02_pieces.py and factory.py): an azumaya, the open pavilion of
# Japanese hill paths — a dressed stone base with steps, four cedar posts on footing stones, benches on three sides
# (open to the south, where the lake and the valley lie), a hipped kawara roof with a finial, and a brass viewing
# scope on an iron post at the front edge. Frame: X east, Y south (toward the view), Z up, cm; floor top at Z 0.
SROOT = '/Game/Yugure/Summit'
def save_s(name, m, slots):
    finish(m)
    path = f'{SROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'bounds': bounds(m)}

P, EAVE, RISE, OV = 170.0, 255.0, 125.0, 95.0        # post offset, eave height, roof rise, eave overhang beyond the posts
def f_pavilion():
    ST, CE, CD, KW, BR, IR = range(6)
    rnd = random.Random(5); m = unreal.DynamicMesh()
    # stone base: rough footing below ground, dressed blocks on top, two steps down on the south
    # a raised terrace on the lumpy top: rough coursed masonry down to 1.7 m below the floor
    for z0 in (-170, -130, -90, -60):
        for s_ in range(4):
            for k in range(5):
                w = 440 / 5
                a = -220 + w * (k + 0.5) + (w / 2 if (z0 // 10) % 2 else 0) * 0
                L, along = (w - 2, True)
                xx, yy = [(a, -220 + 6), (220 - 6, a), (a, 220 - 6), (-220 + 6, a)][s_]
                add(m, part(lambda t, xx=xx, yy=yy, s_=s_, z0=z0: box(t, ST, xx, yy, z0, (w - 2) if s_ % 2 == 0 else 14, 14 if s_ % 2 == 0 else (w - 2), (40 if z0 != -60 else 30) - 1.5), bev=2, nz=1.5, freq=0.05, seed=int(xx * 3 + yy + z0)))
    box(m, ST, 0, 0, -170, 420, 420, 140)
    for i in range(5):
        for j in range(5):
            add(m, part(lambda t, i=i, j=j: box(t, ST, -176 + i * 88, -176 + j * 88, -30, 86.5, 86.5, 30 - rnd.uniform(0, 1.5)), bev=1.2))
    for k in range(5):                                  # five treads down the south face, 26 cm each
        top = -26 * (k + 1) + 2
        add(m, part(lambda t, k=k, top=top: box(t, ST, 0, 220 + 16 + k * 32, -175, 190, 32, 175 + top), bev=1.5))
    # timber floor boards over the stone, inside the posts
    for k in range(11):
        add(m, part(lambda t, k=k: box(t, CE, -P + 15 + k * ((2 * P - 30) / 10), 0, 0, 2 * P / 11 - 1.5, 2 * P + 20, 4), bev=0.4))
    for x in (-P, P):
        for y in (-P, P):
            add(m, part(lambda t, x=x, y=y: box(t, ST, x, y, 0, 34, 34, 16), bev=2))            # footing stone
            add(m, part(lambda t, x=x, y=y: box(t, CE, x, y, 16, 18, 18, EAVE - 16 - 24), bev=1.2))   # post
    # tie beams round the top of the posts, with bracket arms out to the eaves
    for s in (-1, 1):
        add(m, part(lambda t, s=s: box(t, CD, 0, s * P, EAVE - 34, 2 * P + 40, 16, 24), bev=1))
        add(m, part(lambda t, s=s: box(t, CD, s * P, 0, EAVE - 34, 16, 2 * P + 40, 24), bev=1))
    # benches with backrests on the north, east and west sides
    for side in ('N', 'E', 'W'):
        b = unreal.DynamicMesh()
        add(b, part(lambda t: box(t, CE, 0, 0, 42, 2 * P - 30, 38, 5), bev=0.8))
        for x in (-P + 50, 0, P - 50): box(b, CD, x, 0, 0, 8, 30, 42)
        add(b, part(lambda t: box(t, CE, 0, -20, 75, 2 * P - 30, 4, 16), bev=0.6))
        for x in (-P + 50, P - 50): box(b, CD, x, -21, 42, 6, 4, 50)
        yaw = {'N': 0, 'E': 90, 'W': -90}[side]
        off = {'N': (0, -P + 25), 'E': (P - 25, 0), 'W': (-P + 25, 0)}[side]
        m.append_mesh(b, T(off[0], off[1], 0, yaw=yaw))
    # hipped roof: a square pyramid slab (turned so its faces face the four ways), rafter ends below the eave
    R = (P + OV) * math.sqrt(2)
    t = unreal.DynamicMesh(); revolve(t, KW, 0, 0, 0, [(0, RISE - 4), (R, 0), (R, 10), (0, RISE + 8)], 4)
    m.append_mesh(t, T(0, 0, EAVE, yaw=45))
    for s in (-1, 1):
        for k in range(15):
            u = -P - OV + 18 + k * ((2 * (P + OV) - 36) / 14)
            box(m, CD, u, s * (P + OV - 30), EAVE - 6, 7, 60, 8); box(m, CD, s * (P + OV - 30), u, EAVE - 6, 60, 7, 8)
    # tile rolls down each face (clipped by the hips) and round hip ridges, built for the south face then turned
    E = P + OV; slope = math.degrees(math.atan2(RISE, E))
    face = unreal.DynamicMesh()
    for k in range(int(2 * E / 24)):
        x = -E + 12 + k * 24
        L = (E - abs(x)) / E * math.hypot(E, RISE)
        if L < 12: continue
        zt = EAVE + RISE * (1 - abs(x) / E) + 9
        cyl(face, KW, x, abs(x) - 2, zt, 5.5, L, 8, roll=90 + slope)
        cyl(face, KW, x, E - 1, EAVE + 9, 6.5, 2.5, 10, roll=90)          # round eave end
    for yaw in (0, 90, 180, 270): m.append_mesh(face, T(0, 0, 0, yaw=yaw))
    hip = math.degrees(math.atan2(RISE, E * math.sqrt(2)))
    for yaw in (45, 135, 225, 315):
        h = unreal.DynamicMesh(); cyl(h, KW, 0, 0, 0, 9, E * math.sqrt(2) * 1.0, 10, roll=90 + hip)
        m.append_mesh(h, T(0, 0, EAVE + RISE + 12, yaw=yaw))
    cyl(m, BR, 0, 0, EAVE + RISE + 6, 14, 14, 16); ball(m, BR, 0, 0, EAVE + RISE + 30, 13, s=(1, 1, 1.4))   # finial
    # the viewing scope at the front edge, turned to look out over the lake
    cyl(m, IR, 0, P + 30, 0, 4, 110, 10); cyl(m, IR, 0, P + 30, 108, 7, 6, 12)
    s = unreal.DynamicMesh(); cyl(s, BR, 0, -28, 0, 6.5, 60, 16, roll=90); cyl(s, BR, 0, 30, 0, 8.5, 10, 16, roll=90); cyl(s, IR, 0, -34, 0, 4, 8, 10, roll=90)
    m.append_mesh(s, T(0, P + 30, 124, pitch=0, roll=-8))
    return save_s('SM_YS_Pavilion', m, ['Stone', 'Timber', 'DarkWood', 'Kawara', 'Brass', 'Iron'])

def summit_level():
    LEVEL = f'{SROOT}/Lvl_Summit'
    LES = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    dirty = [p.get_path_name() for p in unreal.EditorLoadingAndSavingUtils.get_dirty_map_packages()]
    dirty = [d for d in dirty if not d.startswith('/Game/Yugure')]
    if dirty: raise RuntimeError(f'unsaved changes in {dirty}; not switching levels')
    cur = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world().get_path_name().split('.')[0]
    if cur != LEVEL:
        if not EAL.does_asset_exist(LEVEL): LES.new_level(LEVEL)
        else: LES.load_level(LEVEL)
    for a in EAS.get_all_level_actors():
        if a.get_actor_label().startswith('YS_'): EAS.destroy_actor(a)
    a = EAS.spawn_actor_from_object(unreal.load_asset(f'{SROOT}/Meshes/SM_YS_Pavilion'), unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YS_Pavilion')
    g = unreal.DynamicMesh(); box(g, 0, 0, 0, -20, 3000, 3000, 20); save_s('SM_YS_Ground', g, ['Concrete2'])
    a = EAS.spawn_actor_from_object(unreal.load_asset(f'{SROOT}/Meshes/SM_YS_Ground'), unreal.Vector(0, 0, -35), unreal.Rotator(0, 0, 0)); a.set_actor_label('YS_Ground_Preview')
    sun = EAS.spawn_actor_from_class(unreal.DirectionalLight, unreal.Vector(0, 0, 1000), unreal.Rotator(roll=0, pitch=-35, yaw=-120)); sun.set_actor_label('YS_Sun')
    sun.light_component.set_intensity(7.0); sun.light_component.set_editor_property('atmosphere_sun_light', True)
    EAS.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0, 0, 0), unreal.Rotator(0, 0, 0)).set_actor_label('YS_Atmosphere')
    sky = EAS.spawn_actor_from_class(unreal.SkyLight, unreal.Vector(0, 0, 600), unreal.Rotator(0, 0, 0)); sky.set_actor_label('YS_SkyLight'); sky.light_component.set_editor_property('real_time_capture', True)
    LES.save_current_level()
    return {'level': LEVEL}
