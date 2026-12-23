# Put the furniture in the room. Positions are in the game's treehouse-local metres: lx (right), lz (toward the front
# wall and door), y (up from the floor); UE X = lx*100, Y = lz*100, Z = y*100. 'face' is the way the piece's front points.
LAYOUT = [
    ('SM_YG_Bed',            -1.86, 0.53, 0, (0, 1)),
    ('SM_YG_Nightstand',     -1.08, 0.75, 0, (0, 1)),
    ('SM_YG_Picture',        -2.39, 1.55, 0, (1, 0)),
    ('SM_YG_Chest',          -1.86, 2.95, 0, (0, 1)),
    ('SM_YG_PegRail',        -2.39, 3.35, 0, (1, 0)),
    ('SM_YG_Guitar',         -1.95, 3.49, 0, (0, -1)),
    ('SM_YG_Rug',             0.00, 2.35, 0, (0, 1)),
    ('SM_YG_Table',           1.20, 3.30, 0, (0, 1)),
    ('SM_YG_TableSet',        1.20, 3.30, 0, (0, 1)),
    ('SM_YG_Chair',           1.20, 2.52, 0, (0, 1)),
    ('SM_YG_Bookshelf',       2.27, 2.30, 0, (-1, 0)),
    ('SM_YG_Plant',           2.08, 3.50, 0, (0, 1)),
    ('SM_YG_Armchair',        1.65, 1.08, 0, (-0.55, 1)),
    ('SM_YG_BookStack',       2.20, 0.66, 0, (0, 1)),
    ('SM_YG_HangingLantern',  0.00, 2.00, 0, (0, 1)),
    ('SM_YG_FairyLights',     0.00, 3.76, 0, (0, 1)),
    # round two: the room's own lining and more pieces
    ('SM_YG_Floor',           0.00, 0.00, 0, (0, 1)),
    ('SM_YG_Walls',           0.00, 0.00, 0, (0, 1)),
    ('SM_YG_Ceiling',         0.00, 0.00, 0, (0, 1)),
    ('SM_YG_Trim',            0.00, 0.00, 0, (0, 1)),
    ('SM_YG_Hearth',          0.15, 0.49, 0, (0, 1)),
    ('SM_YG_Stove',           0.15, 0.78, 0, (0, 1)),
    ('SM_YG_LogBasket',      -0.55, 0.90, 0, (1, 0.15)),
    ('SM_YG_Curtains',        1.20, 3.81, 0, (0, -1)),
    ('SM_YG_WallShelf',       2.41, 3.35, 0, (-1, 0)),
    ('SM_YG_Sheepskin',      -0.95, 1.70, 0, (0.3, 1)),
    ('SM_YG_Herbs',           0.00, 3.20, 0, (0, 1)),
]
placed, missing = [], []
for a in EAS.get_all_level_actors():
    if a.get_actor_label().startswith('YG_Furn_'): EAS.destroy_actor(a)
for name, lx, lz, y, (dx, dz) in LAYOUT:
    path = f'{ROOT}/Meshes/{name}'
    if not EAL.does_asset_exist(path): missing.append(name); continue
    yaw = -math.degrees(math.atan2(dx, dz))
    a = EAS.spawn_actor_from_object(unreal.load_asset(path), unreal.Vector(lx * 100, lz * 100, y * 100), unreal.Rotator(roll=0, pitch=0, yaw=yaw))
    a.set_actor_label('YG_Furn_' + name[6:]); a.set_folder_path('Furniture'); placed.append(name[6:])
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
{'placed': placed, 'missing': missing}
