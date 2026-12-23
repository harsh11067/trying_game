# The small things in the lighthouse tower (run inside Blender): its own scene 'YG_TowerProps', one object per
# prop, each with its origin at its foot (wall pieces: at their back, centred), metres, Blender Z up (glTF turns
# Blender -Y into the game's +z: everything that faces or points somewhere faces Blender -Y).
#   TP_Telescope   the brass day-and-night glass on its wooden tripod, for the gallery (points -Y, eyepiece at 1.33)
#   TP_Lamp        a hurricane lamp (glass globe, the flame glows: material Lamp)
#   TP_OilCan      a red paraffin tin with handle and cap;  TP_Feeder  the brass oil feeder with its long spout
#   TP_Cask        a small paraffin cask;  TP_Bucket  a red fire bucket;  TP_Rope  a coil of rope
#   TP_Logbook     the open log with inkwell and pen;  TP_Clock  the wall clock;  TP_Barometer  a banjo barometer
#   TP_Binoculars  on the window sill;  TP_Notice  the tide table pinned to the wall
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
M['Leather'] = mat('LH_Leather', srgb('#4a2c1a'), 0.6)
M['Paper'] = mat('LH_Paper', srgb('#e8dcc0'), 0.9)
M['ClockFace'] = mat('LH_ClockFace', srgb('#efe6cf'), 0.5)
M['Ink'] = mat('LH_Ink', srgb('#1d2430'), 0.7)
M['Staves'] = mat('LH_Staves', srgb('#7b5532'), 0.85)
_lh_scene = scene
def scene():
    return bpy.data.scenes.get('YG_TowerProps') or bpy.data.scenes.new('YG_TowerProps')

def rotx(deg): return Matrix.Rotation(math.radians(deg), 4, 'X')

def telescope():
    clear('TP_Telescope'); t = MB('TP_Telescope')
    HZ = 1.12                                                       # tripod head
    for k in range(3):
        a = TAU * k / 3 + math.radians(90)
        foot = (math.cos(a) * 0.34, math.sin(a) * 0.34, 0.0); top = (math.cos(a) * 0.05, math.sin(a) * 0.05, HZ)   # narrow: the gallery is a metre wide
        t.tube('Wood', [foot, top], 0.019, 8)
        t.cyl('Brass', (foot[0], foot[1], 0.0), 0.022, 0.05, 8)     # brass shoes
        t.tube('Brass', [(top[0] * 0.8, top[1] * 0.8, HZ - 0.02), (top[0] * 1.6, top[1] * 1.6, HZ - 0.06)], 0.024, 8)
    for k in range(3):                                              # the spreader cords
        a = TAU * k / 3 + math.radians(90); b = a + TAU / 3
        p = lambda ang: (math.cos(ang) * 0.27, math.sin(ang) * 0.27, 0.44)
        t.tube('Rope', [p(a), p(b)], 0.004, 4)
    t.cyl('Brass', (0, 0, HZ - 0.01), 0.075, 0.035, 20)
    t.cyl('Brass', (0, 0, HZ + 0.02), 0.022, 0.1, 12)
    PZ = HZ + 0.21                                                  # the trunnions
    for s in (-1, 1):
        t.box('Brass', (s * 0.07, 0, HZ + 0.12 + 0.05), (0.014, 0.03, 0.12))
        t.cyl('Brass', (s * 0.062, 0, PZ), 0.014, 0.03, 10, axis='X')
    t.box('Brass', (0, 0, HZ + 0.125), (0.155, 0.03, 0.02))
    # the tube along -Y (the objective end), tilted up a little; built about the pivot
    tilt = math.radians(3.0)
    def ax(y, z=0.0):                                               # a point on the tube axis frame (y forward is -Y)
        return Vector((0, -math.cos(tilt) * y - math.sin(tilt) * z * 0, PZ + math.sin(tilt) * y + z))
    seg = [(0.62, 0.70, 0.066, 'Leather'), (0.50, 0.62, 0.060, 'Brass'), (0.47, 0.50, 0.066, 'Brass'), (0.12, 0.47, 0.053, 'Brass'),
           (-0.22, 0.12, 0.056, 'Leather'), (-0.25, -0.22, 0.060, 'Brass'), (-0.35, -0.25, 0.050, 'Brass'), (-0.55, -0.35, 0.038, 'Brass'),
           (-0.58, -0.55, 0.043, 'Brass'), (-0.72, -0.58, 0.030, 'Brass'), (-0.75, -0.72, 0.034, 'Brass'), (-0.82, -0.75, 0.020, 'Brass'), (-0.85, -0.82, 0.026, 'Dark')]
    TL = 0.65                                                       # a short day-and-night glass (it has to fit the gallery)
    seg = [(y0 * TL, y1 * TL, r, k) for (y0, y1, r, k) in seg]
    for (y0, y1, r, k) in seg:
        c = ax(y0); rot = Matrix.Rotation(-math.pi / 2 + 0 * tilt, 4, 'X') @ rotx(0)
        rot = Matrix.Rotation(math.pi / 2 - tilt, 4, "X")          # the cylinder's +Z laid along -Y, tilted
        t.cyl(k, tuple(c), r, y1 - y0, 20, rot=rot)
    t.cyl('Glass', tuple(ax(0.7 * TL)), 0.05, 0.004, 20, rot=Matrix.Rotation(math.pi / 2 - tilt, 4, "X"))
    # the finder on top
    t.cyl('Brass', tuple(ax(0.04, 0.085)), 0.012, 0.17, 10, rot=Matrix.Rotation(math.pi / 2 - tilt, 4, "X"))
    for y in (0.06, 0.18): t.box('Brass', tuple(ax(y, 0.068)), (0.01, 0.012, 0.03))
    return t.build(smooth_deg=40)

def lamp():
    clear('TP_Lamp'); t = MB('TP_Lamp')
    t.lathe('Red', [(0.0, 0.0), (0.085, 0.0), (0.095, 0.02), (0.09, 0.07), (0.06, 0.085), (0.0, 0.085)], 20)
    t.cyl('Brass', (0, 0, 0.085), 0.03, 0.03, 12)
    t.lathe('Glass', [(0.035, 0.1), (0.07, 0.16), (0.072, 0.2), (0.06, 0.25), (0.035, 0.27)], 20)
    t.sphere('Lamp', (0, 0, 0.165), 0.018, 10, 8, scale=(1, 1, 1.8))
    for k in range(4):
        a = TAU * k / 4 + 0.4
        t.tube('Red', [(math.cos(a) * 0.09, math.sin(a) * 0.09, 0.07), (math.cos(a) * 0.09, math.sin(a) * 0.09, 0.28)], 0.004, 4)
    for z in (0.15, 0.22): t.tube('Red', [(math.cos(TAU * k / 16) * 0.09, math.sin(TAU * k / 16) * 0.09, z) for k in range(16)], 0.004, 4, closed=True)
    t.lathe('Red', [(0.0, 0.33), (0.05, 0.31), (0.08, 0.28), (0.035, 0.27), (0.0, 0.27)], 20)
    t.cyl('Red', (0, 0, 0.33), 0.025, 0.025, 10)
    t.tube('Iron', [(math.cos(math.pi * k / 12) * 0.1, 0, 0.3 + math.sin(math.pi * k / 12) * 0.12) for k in range(13)], 0.004, 4)
    return t.build(smooth_deg=50)

def oilcan():
    clear('TP_OilCan'); t = MB('TP_OilCan')
    t.box('Red', (0, 0, 0.16), (0.2, 0.15, 0.32))
    t.box('Red', (0, 0, 0.322), (0.205, 0.155, 0.008))
    t.cyl('Brass', (0.06, 0, 0.32), 0.02, 0.03, 10)
    t.tube('Iron', [(-0.06, 0, 0.326), (-0.06, 0, 0.36), (0.02, 0, 0.36), (0.02, 0, 0.326)], 0.006, 5)
    for z in (0.04, 0.28): t.box('Red', (0, 0, z), (0.206, 0.156, 0.012))
    t.build(smooth_deg=30)
    clear('TP_Feeder'); f = MB('TP_Feeder')
    f.lathe('Brass', [(0.0, 0.0), (0.075, 0.0), (0.078, 0.015), (0.07, 0.11), (0.03, 0.15), (0.018, 0.17), (0.0, 0.17)], 20)
    f.tube('Brass', [(0.05, 0, 0.06), (0.16, 0, 0.16), (0.26, 0, 0.24)], 0.008, 6)
    f.tube('Brass', [(-0.07, 0, 0.04), (-0.13, 0, 0.09), (-0.07, 0, 0.13)], 0.007, 6)
    return f.build(smooth_deg=40)

def cask():
    clear('TP_Cask'); t = MB('TP_Cask')
    prof = [(0.0, 0.0), (0.2, 0.0)] + [(0.2 + 0.035 * math.sin(math.pi * i / 8), 0.5 * i / 8) for i in range(1, 8)] + [(0.2, 0.5), (0.0, 0.5)]
    t.lathe('Staves', prof, 24)
    for z in (0.06, 0.18, 0.32, 0.44):
        r = 0.2 + 0.035 * math.sin(math.pi * z / 0.5) + 0.004
        t.lathe('Iron', [(r, z - 0.015), (r, z + 0.015)], 24)
    t.cyl('Wood', (0.0, 0.08, 0.5), 0.025, 0.01, 10)
    return t.build(smooth_deg=40)

def bucket():
    clear('TP_Bucket'); t = MB('TP_Bucket')
    t.lathe('Red', [(0.0, 0.0), (0.1, 0.0), (0.14, 0.28), (0.145, 0.29), (0.135, 0.285), (0.095, 0.01), (0.0, 0.01)], 20)
    t.lathe('Granite', [(0.0, 0.2), (0.13, 0.2)], 20)               # sand in it
    t.tube('Rope', [(math.cos(math.pi * k / 12) * 0.14, 0, 0.29 + math.sin(math.pi * k / 12) * 0.1) for k in range(13)], 0.008, 5)
    return t.build(smooth_deg=40)

def rope():
    clear('TP_Rope'); t = MB('TP_Rope')
    for i in range(5):
        r = 0.2 - 0.018 * (i % 2); z = 0.022 + 0.04 * i
        t.tube('Rope', [(math.cos(TAU * k / 28) * r, math.sin(TAU * k / 28) * r, z) for k in range(28)], 0.022, 6, closed=True)
    t.tube('Rope', [(0.2, 0, 0.2), (0.24, 0.05, 0.1), (0.32, 0.12, 0.02)], 0.02, 6)
    return t.build(smooth_deg=50)

def logbook():
    clear('TP_Logbook'); t = MB('TP_Logbook')
    t.box('Leather', (0, 0, 0.006), (0.44, 0.3, 0.012))
    for s in (-1, 1):                                               # the open pages, a little bowed
        for k in range(4):
            x0 = s * (0.01 + 0.05 * k); x1 = s * (0.01 + 0.05 * (k + 1))
            z0 = 0.024 - 0.006 * (k / 4) ** 0.5; z1 = 0.024 - 0.006 * ((k + 1) / 4) ** 0.5
            t.poly('Paper', [(min(x0, x1), -0.14, z0 if s > 0 else z1), (max(x0, x1), -0.14, z1 if s > 0 else z0), (max(x0, x1), 0.14, z1 if s > 0 else z0), (min(x0, x1), 0.14, z0 if s > 0 else z1)])
        t.box('Paper', (s * 0.105, 0, 0.015), (0.2, 0.28, 0.008))
    for k in range(9):                                              # ruled entries
        t.box('Ink', (0.11, -0.11 + k * 0.025, 0.0248), (0.17, 0.003, 0.0004))
    t.cyl('Glass', (0.3, 0.06, 0.0), 0.035, 0.05, 12); t.cyl('Ink', (0.3, 0.06, 0.0), 0.03, 0.045, 12)
    t.cyl('Brass', (0.3, 0.06, 0.05), 0.02, 0.012, 10)
    t.tube('Dark', [(0.21, -0.05, 0.027), (0.28, 0.05, 0.03)], 0.004, 5)
    return t.build(smooth_deg=40)

def clock():
    clear('TP_Clock'); t = MB('TP_Clock')
    rot = Matrix.Rotation(math.pi / 2, 4, 'X')                      # the face looks -Y (out of the wall)
    t.cyl('Brass', (0, 0, 0), 0.16, 0.06, 32, rot=rot)
    t.cyl('ClockFace', (0, -0.061, 0), 0.135, 0.002, 32, rot=rot)
    t.lathe('Brass', [(0.135, 0.0), (0.16, 0.0)], 32, (0, -0.063, 0))
    for k in range(12):
        a = TAU * k / 12; L = 0.02 if k % 3 else 0.03
        t.box('Ink', (math.cos(a) * 0.115, -0.064, math.sin(a) * 0.115), (0.006 if k % 3 else 0.008, 0.001, L), -a + math.pi / 2)
    t.box('Ink', (0.0, -0.066, 0.035), (0.008, 0.002, 0.075))       # hands at ten past ten
    t.box('Ink', (0.04, -0.067, 0.01), (0.09, 0.002, 0.006))
    return t.build(smooth_deg=30)

def barometer():
    clear('TP_Barometer'); t = MB('TP_Barometer')
    rot = Matrix.Rotation(math.pi / 2, 4, 'X')
    t.box('Wood', (0, -0.012, 0.0), (0.09, 0.024, 0.6))
    t.cyl('Wood', (0, 0, -0.2), 0.13, 0.03, 28, rot=rot)
    t.cyl('ClockFace', (0, -0.031, -0.2), 0.105, 0.002, 28, rot=rot)
    t.lathe('Brass', [(0.105, 0.0), (0.118, 0.0)], 28, (0, -0.033, -0.2))
    t.cyl('Glass', (0, -0.02, 0.14), 0.012, 0.004, 10, rot=rot)
    t.box('Glass', (0, -0.025, 0.14), (0.016, 0.004, 0.2))
    t.box('Ink', (0.02, -0.036, -0.18), (0.006, 0.002, 0.08), 0.5)
    t.sphere('Wood', (0, -0.012, 0.32), 0.04, 12, 8)
    return t.build(smooth_deg=30)

def binoculars():
    clear('TP_Binoculars'); t = MB('TP_Binoculars')
    rot = Matrix.Rotation(math.pi / 2, 4, 'X')
    for s in (-1, 1):
        t.cyl('Leather', (s * 0.035, 0.03, 0.03), 0.028, 0.11, 14, rot=rot)
        t.cyl('Brass', (s * 0.035, 0.035, 0.03), 0.032, 0.03, 14, rot=rot)
        t.cyl('Brass', (s * 0.035, -0.08, 0.03), 0.017, 0.04, 10, rot=rot)
    t.box('Brass', (0, -0.02, 0.03), (0.04, 0.02, 0.012))
    return t.build(smooth_deg=40)

def notice():
    clear('TP_Notice'); t = MB('TP_Notice')
    t.box('Wood', (0, -0.006, 0), (0.36, 0.012, 0.48))
    t.box('Paper', (0, -0.013, 0), (0.32, 0.002, 0.44))
    for k in range(12): t.box('Ink', (-0.02 if k % 3 else -0.05, -0.0145, 0.17 - k * 0.028), (0.24 if k % 3 else 0.18, 0.001, 0.006))
    for x in (-0.15, 0.15): t.cyl('Brass', (x, -0.016, 0.2), 0.006, 0.004, 8, rot=rot)
    return t.build(smooth_deg=30)
rot = Matrix.Rotation(math.pi / 2, 4, 'X')

ALL = ['TP_Telescope', 'TP_Lamp', 'TP_OilCan', 'TP_Feeder', 'TP_Cask', 'TP_Bucket', 'TP_Rope', 'TP_Logbook', 'TP_Clock', 'TP_Barometer', 'TP_Binoculars', 'TP_Notice']
def build_all():
    for fn in (telescope, lamp, oilcan, cask, bucket, rope, logbook, clock, barometer, binoculars, notice): fn()
    sc = scene(); out = {}
    for i, n in enumerate(ALL):
        o = bpy.data.objects.get(n)
        if o: o.location = ((i % 6) * 1.2 - 3, (i // 6) * 1.4, 0); out[n] = len(o.data.polygons)
    return out

def export_props():
    sc = scene(); win = bpy.context.window; prev = win.scene; win.scene = sc
    try:
        for o in sc.objects: o.select_set(False)
        locs = {}
        for n in ALL:
            o = bpy.data.objects.get(n)
            if o: locs[n] = tuple(o.location); o.location = (0, 0, 0); o.select_set(True)
        path = os.path.join(OUT, 'tower_props.glb')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_active_scene=True, export_apply=True,
                                  export_materials='EXPORT', export_yup=True, export_cameras=False, export_lights=False, export_texcoords=True, export_normals=True)
        for n, l in locs.items(): bpy.data.objects[n].location = l
    finally:
        win.scene = prev
    return os.path.getsize(path)
