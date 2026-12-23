# shared helpers for the treehouse-interior scripts (prepended to each script run in the Unreal editor)
import unreal, math
ROOT = '/Game/Yugure/Treehouse'
EAS = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
EAL = unreal.EditorAssetLibrary
AT = unreal.AssetToolsHelpers.get_asset_tools()
MEL = unreal.MaterialEditingLibrary

def lin(hexs):
    h = hexs.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    f = lambda v: v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return unreal.LinearColor(f(c[0]), f(c[1]), f(c[2]), 1.0)

def T(x=0, y=0, z=0, roll=0, pitch=0, yaw=0, s=(1, 1, 1)):
    if not isinstance(s, (tuple, list)): s = (s, s, s)
    return unreal.Transform(location=unreal.Vector(x, y, z), rotation=unreal.Rotator(roll=roll, pitch=pitch, yaw=yaw), scale=unreal.Vector(*s))

def O(mat=0):
    o = unreal.GeometryScriptPrimitiveOptions(); o.material_id = mat
    o.polygroup_mode = unreal.GeometryScriptPrimitivePolygroupMode.PER_FACE
    return o

def mi(name):
    return unreal.load_asset(f'{ROOT}/Materials/{name}')

GS = unreal.GeometryScript_MeshQueries if hasattr(unreal, 'GeometryScript_MeshQueries') else None
V2 = lambda pts: [unreal.Vector2D(float(a), float(b)) for a, b in pts]

def bounds(m):
    b = unreal.GeometryScript_MeshQueries.get_mesh_bounding_box(m)
    return [round(v, 1) for v in (b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z)]

def box(m, mat, cx, cy, z0, w, d, h, roll=0, pitch=0, yaw=0, steps=(0, 0, 0)):
    m.append_box(O(mat), T(cx, cy, z0, roll, pitch, yaw), w, d, h, steps[0], steps[1], steps[2], unreal.GeometryScriptPrimitiveOriginMode.BASE)

def cyl(m, mat, cx, cy, z0, r, h, n=16, roll=0, pitch=0, yaw=0):
    m.append_cylinder(O(mat), T(cx, cy, z0, roll, pitch, yaw), r, h, n, 0, True, unreal.GeometryScriptPrimitiveOriginMode.BASE)

def ball(m, mat, cx, cy, cz, r, s=(1, 1, 1), roll=0, pitch=0, yaw=0, steps=4):
    m.append_sphere_box(O(mat), T(cx, cy, cz, roll, pitch, yaw, s), r, steps, steps, steps, unreal.GeometryScriptPrimitiveOriginMode.CENTER)

def revolve(m, mat, cx, cy, z0, prof, n=20, s=(1, 1, 1)):
    ro = unreal.GeometryScriptRevolveOptions(); ro.revolve_degrees = 360; ro.hard_normals = False
    m.append_revolve_polygon(O(mat), T(cx, cy, z0, s=s), V2(prof), ro, 0.0, n)

def extrude(m, mat, pts, h, xf):
    m.append_simple_extrude_polygon(O(mat), xf, V2(pts), h, 0, True, unreal.GeometryScriptPrimitiveOriginMode.BASE)

def sub(m, mat, m2fn, xf=None):
    # build a small mesh with m2fn and append it with a transform (for compound pieces that need their own frame)
    t = unreal.DynamicMesh(); m2fn(t); m.append_mesh(t, xf or T())

def bevel(m, dist, sub=1):
    o = unreal.GeometryScriptMeshBevelOptions(); o.bevel_distance = dist; o.subdivisions = sub; o.infer_material_id = True
    m.apply_mesh_polygroup_bevel(o)

def noise(m, mag, freq=0.05, seed=1):
    o = unreal.GeometryScriptPerlinNoiseOptions(); L = o.base_layer; L.magnitude = mag; L.frequency = freq; L.random_seed = seed; o.base_layer = L
    o.apply_along_normal = True
    m.apply_perlin_noise_to_mesh2(unreal.GeometryScriptMeshSelection(), o)

def normals(m, angle=35.0):
    so = unreal.GeometryScriptSplitNormalsOptions(); so.split_by_opening_angle = True; so.opening_angle_deg = angle
    m.compute_split_normals(so, unreal.GeometryScriptCalculateNormalsOptions())

def finish(m, angle=35.0):
    # primitives arrive with their own normals and soft parts set theirs in part(); only the UVs are made here:
    # UV0 a box projection in metres (tiling detail textures), UV1 a unique xatlas unwrap (baked ambient occlusion)
    m.set_mesh_u_vs_from_box_projection(0, T(s=(100, 100, 100)), unreal.GeometryScriptMeshSelection(), 2)
    m.set_num_uv_sets(2)
    m.auto_generate_x_atlas_mesh_u_vs(1, unreal.GeometryScriptXAtlasOptions())

def save_mesh(name, m, slots, angle=35.0):
    finish(m, angle)
    path = f'{ROOT}/Meshes/{name}'
    if EAL.does_asset_exist(path): EAL.delete_asset(path)
    o = unreal.GeometryScriptCreateNewStaticMeshAssetOptions(); o.enable_nanite = False; o.enable_collision = False; o.enable_recompute_normals = False
    sm, outcome = unreal.GeometryScript_NewAssetUtils.create_new_static_mesh_asset_from_mesh(m, path, o)
    for i, s in enumerate(slots): sm.set_material(i, mi(f'MI_YG_{s}'))
    EAL.save_asset(path, only_if_is_dirty=False)
    return {'name': name, 'tris': m.get_triangle_count(), 'slots': len(sm.static_materials), 'bounds': bounds(m)}

def torus(m, mat, xf, R, r, major=24, minor=6):
    # append_torus ignores the material id in its options, so build it apart and stamp the id on
    t = unreal.DynamicMesh(); ro = unreal.GeometryScriptRevolveOptions()
    t.append_torus(O(0), xf, ro, R, r, major, minor, unreal.GeometryScriptPrimitiveOriginMode.CENTER)
    t.clear_material_i_ds(mat); m.append_mesh(t, T())

_revolve_raw = revolve
def revolve(m, mat, cx, cy, z0, prof, n=20, s=(1, 1, 1)):
    t = unreal.DynamicMesh(); _revolve_raw(t, 0, cx, cy, z0, prof, n, s); t.clear_material_i_ds(mat); m.append_mesh(t, T())
