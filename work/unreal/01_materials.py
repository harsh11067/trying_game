# master material + one instance per surface; names are what the game swaps for its own materials
def master(name, translucent=False):
    path = f'{ROOT}/Materials/{name}'
    if EAL.does_asset_exist(path): return unreal.load_asset(path)
    m = AT.create_asset(name, f'{ROOT}/Materials', unreal.Material, unreal.MaterialFactoryNew())
    if translucent:
        m.set_editor_property('blend_mode', unreal.BlendMode.BLEND_TRANSLUCENT)
        m.set_editor_property('translucency_lighting_mode', unreal.TranslucencyLightingMode.TLM_SURFACE)
    col = MEL.create_material_expression(m, unreal.MaterialExpressionVectorParameter, -600, -200)
    col.set_editor_property('parameter_name', 'Color'); col.set_editor_property('default_value', unreal.LinearColor(0.5, 0.5, 0.5, 1))
    rough = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -600, 0)
    rough.set_editor_property('parameter_name', 'Roughness'); rough.set_editor_property('default_value', 0.8)
    metal = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -600, 100)
    metal.set_editor_property('parameter_name', 'Metallic'); metal.set_editor_property('default_value', 0.0)
    glow = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -600, 200)
    glow.set_editor_property('parameter_name', 'Glow'); glow.set_editor_property('default_value', 0.0)
    mul = MEL.create_material_expression(m, unreal.MaterialExpressionMultiply, -300, 200)
    MEL.connect_material_expressions(col, 'RGB', mul, 'A'); MEL.connect_material_expressions(glow, '', mul, 'B')
    MEL.connect_material_property(col, 'RGB', unreal.MaterialProperty.MP_BASE_COLOR)
    MEL.connect_material_property(rough, '', unreal.MaterialProperty.MP_ROUGHNESS)
    MEL.connect_material_property(metal, '', unreal.MaterialProperty.MP_METALLIC)
    MEL.connect_material_property(mul, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    if translucent:
        op = MEL.create_material_expression(m, unreal.MaterialExpressionScalarParameter, -600, 300)
        op.set_editor_property('parameter_name', 'Opacity'); op.set_editor_property('default_value', 0.25)
        MEL.connect_material_property(op, '', unreal.MaterialProperty.MP_OPACITY)
    MEL.recompile_material(m)
    return m

base = master('M_YG_Base'); glass = master('M_YG_Glass', True)
SURF = {   # name: (hex, roughness, metallic, glow)
    'Wood': ('#8a6446', 0.75, 0, 0), 'DarkWood': ('#5a3f2c', 0.8, 0, 0), 'PaleWood': ('#b48a62', 0.7, 0, 0),
    'Linen': ('#efe6d6', 0.9, 0, 0), 'Quilt': ('#b5523b', 0.9, 0, 0), 'QuiltB': ('#7f9a7a', 0.9, 0, 0),
    'Wool': ('#d39b3a', 0.95, 0, 0), 'Upholstery': ('#4d6a55', 0.9, 0, 0),
    'RugA': ('#9c4a3a', 0.95, 0, 0), 'RugB': ('#d8c39a', 0.95, 0, 0), 'RugC': ('#4f6b5a', 0.95, 0, 0),
    'Brass': ('#c9a24a', 0.35, 1, 0), 'Iron': ('#2b2826', 0.6, 0.6, 0), 'Glow': ('#ffcf8a', 0.5, 0, 6),
    'Leaf': ('#4f7a3a', 0.7, 0, 0), 'Clay': ('#a85b3c', 0.85, 0, 0), 'Ceramic': ('#e9e2d3', 0.35, 0, 0),
    'Felt': ('#4a3426', 0.95, 0, 0), 'Blossom': ('#f39ab8', 0.8, 0, 0), 'Canvas': ('#d9b48a', 0.9, 0, 0),
    'Book1': ('#7a2f2f', 0.8, 0, 0), 'Book2': ('#2f4a6a', 0.8, 0, 0), 'Book3': ('#c2a35a', 0.8, 0, 0), 'Book4': ('#3d5a3a', 0.8, 0, 0),
    'Paper': ('#f3ead8', 0.9, 0, 0), 'Wax': ('#f4ecd6', 0.6, 0, 0), 'Bulb': ('#ffd9a0', 0.4, 0, 10), 'Rope': ('#a88b62', 0.95, 0, 0),
    # round two: the room's lining, the stove and the new pieces
    'Floor1': ('#7b5a3e', 0.7, 0, 0), 'Floor2': ('#87643f', 0.7, 0, 0), 'Floor3': ('#6d4f37', 0.72, 0, 0),
    'Board1': ('#9a7452', 0.8, 0, 0), 'Board2': ('#8c6848', 0.8, 0, 0), 'Board3': ('#a47d58', 0.8, 0, 0), 'Beam': ('#4f3727', 0.85, 0, 0),
    'Fire': ('#ff8a3a', 0.5, 0, 14), 'Char': ('#2a201b', 0.95, 0, 0), 'Bark': ('#4d3a2e', 0.95, 0, 0), 'Copper': ('#b87448', 0.35, 1, 0),
    'Stone': ('#8c8378', 0.85, 0, 0), 'Stone2': ('#7a7268', 0.85, 0, 0), 'Grout': ('#55504a', 0.95, 0, 0),
    'Curtain': ('#b8644a', 0.95, 0, 0), 'CurtainB': ('#e9dcc0', 0.95, 0, 0), 'Fleece': ('#efe7d9', 1.0, 0, 0), 'Wicker': ('#b8915a', 0.9, 0, 0),
    'Herb': ('#6f7d45', 0.9, 0, 0), 'Lavender': ('#8b76b5', 0.9, 0, 0), 'Jam': ('#8e2a30', 0.4, 0, 0), 'Honey': ('#d8952e', 0.35, 0, 0),
    # the lantern works (factory.py)
    'Brick': ('#9a5843', 0.9, 0, 0), 'BrickDark': ('#6c3d2f', 0.9, 0, 0), 'Concrete1': ('#8f8b84', 0.85, 0, 0), 'Concrete2': ('#85817a', 0.85, 0, 0),
    'PaintYellow': ('#d6a627', 0.6, 0, 0), 'Steel': ('#5e6468', 0.45, 1, 0), 'SteelDark': ('#363a3d', 0.5, 1, 0), 'Slate': ('#4a4f55', 0.7, 0, 0),
    'Timber': ('#7a5a3c', 0.8, 0, 0), 'PaintGreen': ('#3e6a5a', 0.5, 0, 0), 'PaintRed': ('#a63a2c', 0.5, 0, 0), 'Leather': ('#6b4528', 0.7, 0, 0),
    'Rubber': ('#262424', 0.9, 0, 0), 'LanternRed': ('#c8402e', 0.9, 0, 0), 'LanternCream': ('#f2e2c2', 0.9, 0, 0), 'LanternInk': ('#1e1a18', 0.7, 0, 0),
    'ClockFace': ('#f0e8d6', 0.6, 0, 0), 'Kawara': ('#555b63', 0.5, 0, 0), 'LanternLit': ('#e0512f', 0.8, 0, 2.0),
    'Noren': ('#28324a', 0.95, 0, 0), 'NorenCrest': ('#eee6d4', 0.95, 0, 0), 'Enamel': ('#2f5a52', 0.35, 0, 0), 'EnamelIn': ('#f1ece0', 0.4, 0, 0), 'Sack': ('#bfa98a', 0.95, 0, 0),
}
made = []
for k, (hx, r, mt, g) in SURF.items():
    name = f'MI_YG_{k}'; path = f'{ROOT}/Materials/{name}'
    inst = unreal.load_asset(path) if EAL.does_asset_exist(path) else AT.create_asset(name, f'{ROOT}/Materials', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
    MEL.set_material_instance_parent(inst, base)
    MEL.set_material_instance_vector_parameter_value(inst, 'Color', lin(hx))
    MEL.set_material_instance_scalar_parameter_value(inst, 'Roughness', r)
    MEL.set_material_instance_scalar_parameter_value(inst, 'Metallic', mt)
    MEL.set_material_instance_scalar_parameter_value(inst, 'Glow', g)
    made.append(name)
gname = 'MI_YG_Glass'; gpath = f'{ROOT}/Materials/{gname}'
gi = unreal.load_asset(gpath) if EAL.does_asset_exist(gpath) else AT.create_asset(gname, f'{ROOT}/Materials', unreal.MaterialInstanceConstant, unreal.MaterialInstanceConstantFactoryNew())
MEL.set_material_instance_parent(gi, glass)
MEL.set_material_instance_vector_parameter_value(gi, 'Color', lin('#dfe8ea')); MEL.set_material_instance_scalar_parameter_value(gi, 'Roughness', 0.08)
made.append(gname)
EAL.save_directory(f'{ROOT}/Materials', only_if_is_dirty=True, recursive=True)
{'made': len(made), 'list': made}
