# Everything for the house in the tree, in one go (inside Blender): build, save the .blend, shade, export. BUILD: 'ext', 'room' or both.
#   BUILD = ('ext',); exec(open(r"C:\\Users\\kumar\\yugure_blender\\treehouse\\treehouse_all.py").read(), globals())
import io, contextlib, time
t0 = time.time(); D = r"C:\Users\kumar\yugure_blender\treehouse"; EXT = ['TH_Deck', 'TH_Frame', 'TH_Rails', 'TH_Stairs', 'TH_House', 'TH_Door', 'TH_Roof', 'TH_RoofTop']; BUILD = globals().get('BUILD', ('ext', 'room')); WHAT = globals().get('WHAT', ())
if 'ext' in BUILD: exec(open(D + r"\treehouse.py").read(), globals()); print('house', run()[1])
exec(open(D + r"\treehouse_room.py").read(), globals()); sc = scene()
if 'ext' in BUILD:
    porch()
    for n, p in (('TP_Pot', (-2.9, 0, 4.4)), ('TP_Vine', (-2.9, 0, 4.4)), ('TP_Blooms', (-2.9, 0, 4.4)), ('TP_Lantern', (0.35, 2.735, 4.45)), ('TP_Bell', (2.7, 2.62, 4.72)), ('TH_Door', (-1.35, 0, 4.0))): sc.objects[n].location = G(p)
if 'room' in BUILD: room(*[globals()[f] for f in WHAT])
print('blend', keep(D + r"\treehouse.blend", 'YG_Treehouse'))
with using():
    if 'ext' in BUILD: finish([n for n in EXT + PORCH if n != 'TP_Persimmons'], rays=12, dist=0.9, low=0.3); finish(['TP_Persimmons'], rays=12, dist=0.3, low=0.4)      # hat and persimmons take turns on that wall
    if 'room' in BUILD: finish([n for n in ROOM if n in sc.objects], ROOM_WALLS, rays=16, dist=0.6, low=0.22)
with contextlib.redirect_stdout(io.StringIO()): out = [export(EXT + PORCH, D + r"\treehouse_ext_raw.glb") if 'ext' in BUILD else 0, export([n for n in ROOM if n in sc.objects], D + r"\treehouse_room_raw.glb") if 'room' in BUILD else 0]
print(out, round(time.time() - t0, 1), 's')
