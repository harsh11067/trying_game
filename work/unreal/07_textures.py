# Detail textures for the room, rendered by Unreal: unlit material graphs (a Custom HLSL node fed the UVs) drawn into
# render targets and exported. All tile seamlessly (integer periods). The game multiplies the grain by each wood's
# colour, uses the normal maps for wood and cloth, and the quilt as the bed's patchwork. -> Saved/YugureExport/tex/
OUT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_saved_dir()) + 'YugureExport/tex'
LIB = r'''
struct YG {
  float h(float2 p) { p = frac(p * float2(123.34, 456.21)); p += dot(p, p + 45.32); return frac(p.x * p.y); }
  float vn(float2 p, float2 per) {
    float2 i = floor(p), f = frac(p), u = f * f * (3 - 2 * f);
    float a = h(fmod(i, per)), b = h(fmod(i + float2(1, 0), per)), c = h(fmod(i + float2(0, 1), per)), d = h(fmod(i + 1, per));
    return lerp(lerp(a, b, u.x), lerp(c, d, u.x), u.y);
  }
  float fbm(float2 p, float2 per) { float s = 0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * vn(p, per); p *= 2; per *= 2; a *= 0.5; } return s; }
  // wood: growth lines run along U (the board's length), 14 per tile, warped; fibres streak along U
  float wood(float2 uv) {
    float w = fbm(uv * float2(3, 6), float2(3, 6));
    float r = frac(uv.y * 14 + w * 2.2 + fbm(uv * float2(2, 40), float2(2, 40)) * 0.15);
    float ln = smoothstep(0.0, 0.16, r) * smoothstep(1.0, 0.5, r);
    float fib = fbm(uv * float2(6, 180), float2(6, 180));
    return 0.55 * ln + 0.35 * fib + 0.1 * w;
  }
  // brick in stretcher bond, 4 bricks a row and 12 courses a tile (22.5 x 7.5 cm modules when the tile is 0.9 m)
  float3 brickCell(float2 uv) {           // x, y: cm from the nearest joint (along, across); z: the brick's id hash
    float2 q = uv * float2(4, 12); float row = floor(q.y);
    q.x += fmod(row, 2) * 0.5;
    float2 c = floor(q), f = frac(q);
    float jx = min(f.x, 1 - f.x) * 22.5, jy = min(f.y, 1 - f.y) * 7.5;
    return float3(jx, jy, h(float2(fmod(c.x, 4), row) + 1.3));
  }
  float brickMortar(float2 uv) {
    float3 b = brickCell(uv);
    float e = min(b.x, b.y) + (fbm(uv * 64, float2(64, 64)) - 0.5) * 0.5;
    return 1 - smoothstep(0.3, 0.62, e);
  }
  float brickHeight(float2 uv) {
    float3 b = brickCell(uv);
    float e = min(b.x, b.y) + (fbm(uv * 64, float2(64, 64)) - 0.5) * 0.5;
    float body = smoothstep(0.3, 1.1, e);
    return body * (0.8 + 0.2 * fbm(uv * 40, float2(40, 40))) + 0.06 * fbm(uv * 200, float2(200, 200));
  }
  // cloth: a plain weave, 64 threads a tile, with a little fuzz
  float weave(float2 uv) {
    float2 q = uv * 64; float2 c = floor(q); float2 f = frac(q);
    float par = fmod(c.x + c.y, 2);
    float t = par < 0.5 ? sin(3.14159 * f.y) : sin(3.14159 * f.x);
    return t * 0.8 + 0.2 * fbm(uv * 128, float2(128, 128));
  }
};
YG g;
'''
TEXTURES = {
    'grain': (1024, LIB + r'''
float w = g.wood(UV);
float mott = g.fbm(UV * float2(2, 3), float2(2, 3));
float v = 0.72 + 0.26 * w - 0.10 * (mott - 0.5);
return float3(v * 1.02, v * 0.985, v * 0.95);
'''),
    'grain_n': (512, LIB + r'''
float e = 1.0 / 512;
float h0 = g.wood(UV), hu = g.wood(UV + float2(e, 0)), hv = g.wood(UV + float2(0, e));
float3 n = normalize(float3(-(hu - h0) * 6, -(hv - h0) * 6, 1));
return n * 0.5 + 0.5;
'''),
    'weave_n': (512, LIB + r'''
float e = 1.0 / 512;
float h0 = g.weave(UV), hu = g.weave(UV + float2(e, 0)), hv = g.weave(UV + float2(0, e));
float3 n = normalize(float3(-(hu - h0) * 2.2, -(hv - h0) * 2.2, 1));
return n * 0.5 + 0.5;
'''),
    'brick': (1024, LIB + r'''
float3 b = g.brickCell(UV);
float r1 = b.z, r2 = g.h(float2(b.z * 17.0, 3.7));
float3 b1 = float3(0.64, 0.31, 0.22), b2 = float3(0.55, 0.26, 0.20), b3 = float3(0.72, 0.42, 0.29), b4 = float3(0.43, 0.23, 0.20);
float3 bc = r1 < 0.45 ? lerp(b1, b2, r2) : (r1 < 0.8 ? lerp(b1, b3, r2) : lerp(b2, b4, r2));
bc *= 0.86 + 0.28 * g.fbm(UV * 48, float2(48, 48));
float fl = step(0.8, g.fbm(UV * 160, float2(160, 160)));
bc = lerp(bc, bc * 0.6, fl * 0.5);
float edge = min(b.x, b.y);
bc *= lerp(0.82, 1.0, smoothstep(0.4, 2.0, edge));
float3 mc = float3(0.70, 0.67, 0.61) * (0.82 + 0.25 * g.fbm(UV * 96, float2(96, 96)));
return lerp(bc, mc, g.brickMortar(UV));
'''),
    'brick_n': (1024, LIB + r'''
float e = 1.0 / 1024;
float h0 = g.brickHeight(UV), hu = g.brickHeight(UV + float2(e, 0)), hv = g.brickHeight(UV + float2(0, e));
float3 n = normalize(float3(-(hu - h0) * 3.5, -(hv - h0) * 3.5, 1));
return n * 0.5 + 0.5;
'''),
    'concrete': (1024, LIB + r'''
float a = g.fbm(UV * 3, float2(3, 3)), b = g.fbm(UV * 24, float2(24, 24)), c = g.fbm(UV * 180, float2(180, 180));
float stain = smoothstep(0.55, 0.75, g.fbm(UV * 5 + 3.1, float2(5, 5)));
float v = 0.9 + 0.18 * (a - 0.5) + 0.1 * (b - 0.5) + 0.12 * (c - 0.5) - 0.12 * stain;
float sp = step(0.86, c) * 0.08;
return float3(v - sp, v - sp, v * 0.985 - sp);
'''),
    'quilt': (1024, LIB + r'''
// a patchwork of 6 x 6 squares: plain, polka dot, stripes and gingham in warm cottage colours, hand stitched
float3 pal[8] = { float3(0.71,0.32,0.23), float3(0.94,0.89,0.78), float3(0.50,0.60,0.48), float3(0.83,0.61,0.23),
                  float3(0.79,0.50,0.48), float3(0.37,0.45,0.56), float3(0.61,0.29,0.23), float3(0.91,0.82,0.66) };
float2 q = UV * 6; float2 c = floor(q); float2 f = frac(q);
float r1 = g.h(c + 3.1), r2 = g.h(c + 7.7), r3 = g.h(c + 1.9);
float3 base = pal[(int)(r1 * 8)], alt = pal[(int)(r2 * 8)];
if (dot(base - alt, base - alt) < 0.02) alt = pal[((int)(r2 * 8) + 3) % 8];
int kind = (int)(r3 * 4);
float m = 0;
if (kind == 1) { float2 d = frac(f * 5) - 0.5; m = step(length(d), 0.18); }
else if (kind == 2) { m = step(0.5, frac(f.x * 6)); }
else if (kind == 3) { float2 s = step(0.5, frac(f * 6)); m = (s.x + s.y) * 0.5; }
float3 col = lerp(base, alt, m * 0.55);
float dx = min(f.x, 1 - f.x), dy = min(f.y, 1 - f.y), edge = min(dx, dy);
col *= lerp(0.72, 1.0, smoothstep(0.0, 0.035, edge));
float sx = (1 - smoothstep(0.006, 0.012, abs(dx - 0.06))) * step(0.5, frac(f.y * 18)) * step(0.05, dy);
float sy = (1 - smoothstep(0.006, 0.012, abs(dy - 0.06))) * step(0.5, frac(f.x * 18)) * step(0.05, dx);
col = lerp(col, float3(0.97, 0.93, 0.84), max(sx, sy) * 0.8);
col *= 0.9 + 0.12 * g.fbm(UV * 96, float2(96, 96));
return col;
'''),
}

def make_material(name, code):
    path = f'{ROOT}/Textures/M_YG_Tex_{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    m = AT.create_asset(f'M_YG_Tex_{name}', f'{ROOT}/Textures', unreal.Material, unreal.MaterialFactoryNew())
    m.set_editor_property('shading_model', unreal.MaterialShadingModel.MSM_UNLIT)
    uv = MEL.create_material_expression(m, unreal.MaterialExpressionTextureCoordinate, -700, 0)
    cu = MEL.create_material_expression(m, unreal.MaterialExpressionCustom, -350, 0)
    cu.set_editor_property('code', code)
    cu.set_editor_property('output_type', unreal.CustomMaterialOutputType.CMOT_FLOAT3)
    ci = unreal.CustomInput(); ci.set_editor_property('input_name', 'UV')
    cu.set_editor_property('inputs', [ci])
    MEL.connect_material_expressions(uv, '', cu, 'UV')
    MEL.connect_material_property(cu, '', unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    MEL.recompile_material(m)
    return m

world = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
done = {}
for name in NAMES:
    size, code = TEXTURES[name]
    mat = make_material(name, code)
    await asyncio.sleep(0)
    rt = unreal.RenderingLibrary.create_render_target2d(world, size, size, unreal.TextureRenderTargetFormat.RTF_RGBA8, unreal.LinearColor(0, 0, 0, 1))
    unreal.RenderingLibrary.draw_material_to_render_target(world, rt, mat)
    unreal.RenderingLibrary.export_render_target(world, rt, OUT, name)
    done[name] = size
    await asyncio.sleep(0)
done
