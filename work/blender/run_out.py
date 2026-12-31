# builds and exports the treehouse's outside and the lighthouse's doors. ONLY: 'tree', 'doors'. UG: ground heights from the game (deck-relative)
import bpy, os, io, contextlib, time
t0 = time.time(); D = r"C:\Users\kumar\yugure_blender\treehouse"; g = globals(); user = bpy.context.window.scene; ONLY = g.get('ONLY', ('tree', 'doors'))
for f in ('th_lib', 'treehouse_out', 'lh_doors'): exec(open(os.path.join(D, f + '.py'), encoding='utf-8').read(), g)
UH = g.get('UGRID'); 
def UG(x, z): 
    X0, Z0, S, H = UGRID; i = (x - X0) / S; k = (z - Z0) / S; a, b = int(i), int(k); f, q = i - a, k - b; v = lambda m, n: H[max(0, min(len(H) - 1, n))][max(0, min(len(H[0]) - 1, m))]; return (v(a, b) * (1 - f) + v(a + 1, b) * f) * (1 - q) + (v(a, b + 1) * (1 - f) + v(a + 1, b + 1) * f) * q
try:
    if 'tree' in ONLY:
        SCENE = 'YG_TreeOut'; print(outside()); print('blend', keep(D + r"\treehouse_out.blend", SCENE)); names = OUT
        with using(): finish([n for n in names if not n.startswith('TX_W')], rays=12, dist=0.5, low=0.3); finish(['TX_WVine', 'TX_WLeaves', 'TX_WBlooms'], rays=6, dist=0.3, low=0.45)
        with contextlib.redirect_stdout(io.StringIO()): n = export(names, D + r"\treehouse_out_raw.glb")
        print('tree', n)
    if 'doors' in ONLY:
        SCENE = 'YG_LhDoors'
        with using(): portal(); leaf(); front(); print({n: tris(scene().objects[n]) for n in DOORS})
        print('blend', keep(D + r"\lh_doors.blend", SCENE))
        for n in DOORS:       # each stands alone: shade them one at a time
            with using():
                for o in scene().objects: o.hide_set(o.name != n)
                finish([n], rays=14, dist=0.5, low=0.35)
        with using(): [o.hide_set(False) for o in scene().objects]
        with contextlib.redirect_stdout(io.StringIO()): n = export(DOORS, D + r"\lh_doors_raw.glb")
        print('doors', n)
finally: bpy.context.window.scene = user
print(round(time.time() - t0, 1), 's', bpy.context.window.scene.name)
