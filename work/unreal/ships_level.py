# Puts the ships in the tower's level for previews and the export (away from the tower, on a flat sea plane that
# is not exported): run after lib.py, tower_interior.py and ships.py, with Lvl_Tower open.
for a in EAS.get_all_level_actors():
    if a.get_actor_label().startswith('YS_'): EAS.destroy_actor(a)
placed = []
for i, k in enumerate(('Schooner', 'Steamer', 'Lugger')):
    sm = unreal.load_asset(f'{TROOT}/Meshes/SM_YS_{k}')
    a = EAS.spawn_actor_from_object(sm, unreal.Vector(8000.0, -6000.0 + i * 3000.0, 0.0), unreal.Rotator(0, 0, 0))
    a.set_actor_label('YS_' + k); a.set_folder_path('Ships'); placed.append(k)
sea = unreal.DynamicMesh(); box(sea, 0, 0, 0, -30, 30000, 30000, 5)
save_t('SM_YS_SeaProxy', sea, ['SeaPaint'] if EAS else ['Slate'])
a = EAS.spawn_actor_from_object(unreal.load_asset(f'{TROOT}/Meshes/SM_YS_SeaProxy'), unreal.Vector(8000.0, -3000.0, 0.0), unreal.Rotator(0, 0, 0)); a.set_actor_label('YS_Sea_Preview')
unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).save_current_level()
placed
