# builds, keeps and exports the horses' corner and the miller's things (stable.py)
import bpy, os, io, contextlib
D = r"C:\Users\kumar\yugure_blender\treehouse"; g = globals(); user = bpy.context.window.scene
for f in ('th_lib', 'stable'): exec(open(os.path.join(D, f + '.py'), encoding='utf-8').read(), g)
SCENE = 'YG_Stable'
try:
    with using(): print(stable())
    print('blend', keep(D + r"\stable.blend", SCENE))
    with using():
        for n in NAMES:
            for o in scene().objects: o.hide_set(o.name != n)
            finish([n], rays=12, dist=0.45, low=0.32, extra=[((0, -0.3, 0), (6, 0.6, 6))])
        for o in scene().objects: o.hide_set(False)
    with contextlib.redirect_stdout(io.StringIO()): n = export(NAMES, D + r"\stable_raw.glb")
    print('glb', n)
finally: bpy.context.window.scene = user
