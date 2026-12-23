# The tower: a granite plinth; a tapering whitewashed masonry shaft (walls 0.55 m at the foot, 0.4 m at the top)
# with four small windows climbing with the stair and the doorway from the keeper's house; a string course; a
# corbelled granite cornice carrying the gallery deck; inside, a cast-iron spiral stair round a newel column.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
clear('LH_Tower'); clear('LH_Stair')
tw = MB('LH_Tower')
# plinth: two granite courses with a weathered chamfer
tw.lathe('Granite', [(RB + 0.42, -0.6), (RB + 0.42, 0.42), (RB + 0.35, 0.47), (RB + 0.33, 0.72), (RB + 0.25, 0.86), (R(0.86) - 0.02, 0.86)], 48, (TX, TY, 0))
# the shaft as one closed solid (outer up, inner down) so openings can be cut through it
shaft = MB('LH_TowerShaft')
prof = [(R(Z0), Z0), (R(ZT), ZT), (RI(ZT), ZT), (RI(Z0), Z0), (R(Z0), Z0)]
shaft.lathe('White', prof, 64, (TX, TY, 0))
so = shaft.build(smooth_deg=30)
cut = []
WIN = [(math.radians(200), 3.1), (math.radians(320), 6.0), (math.radians(80), 8.9), (math.radians(200), 11.8), (math.radians(320), 14.1)]
for a, zc in WIN:
    rr = R(zc) - 0.25
    cut.append(((TX + math.cos(a) * rr, TY + math.sin(a) * rr, zc), (0.5, 1.6, 0.95), a + math.pi / 2))
DOOR_A = math.radians(90)
cut.append(((TX, TY + R(1.4) - 0.3, Z0 + 1.0), (1.0, 1.8, 2.0), 0.0))
boolean_cut(so, cut)
# window dressing: granite sills and lintels, sea-green frames with four panes, dark glass seen from outside
for a, zc in WIN:
    rr = R(zc); ca, sa = math.cos(a), math.sin(a)
    tw.box('Granite', (TX + ca * (rr + 0.02), TY + sa * (rr + 0.02), zc - 0.52), (0.66, 0.2, 0.09), a + math.pi / 2)
    tw.box('Granite', (TX + ca * (rr + 0.0), TY + sa * (rr + 0.0), zc + 0.52), (0.7, 0.16, 0.12), a + math.pi / 2)
    fr = rr - 0.22
    for dx in (-0.235, 0.235):
        tw.box('Paint', (TX + ca * fr - sa * dx, TY + sa * fr + ca * dx, zc), (0.05, 0.08, 0.95), a + math.pi / 2)
    for dz in (-0.455, 0.0, 0.455):
        tw.box('Paint', (TX + ca * fr, TY + sa * fr, zc + dz), (0.47, 0.08, 0.045), a + math.pi / 2)
    tw.box('Paint', (TX + ca * fr, TY + sa * fr, zc), (0.035, 0.08, 0.92), a + math.pi / 2)
    tw.box('Glass', (TX + ca * fr, TY + sa * fr, zc), (0.47, 0.012, 0.92), a + math.pi / 2)
# door frame (granite surround) on the house side
dy = TY + R(1.4)
tw.box('Granite', (TX - 0.58, dy - 0.15, Z0 + 1.05), (0.16, 0.5, 2.1))
tw.box('Granite', (TX + 0.58, dy - 0.15, Z0 + 1.05), (0.16, 0.5, 2.1))
tw.box('Granite', (TX, dy - 0.15, Z0 + 2.12), (1.32, 0.5, 0.2))
# string course half way up, a thin band of granite
zs = 7.4
tw.lathe('Granite', [(R(zs - 0.1) - 0.01, zs - 0.1), (R(zs) + 0.07, zs - 0.04), (R(zs) + 0.07, zs + 0.1), (R(zs + 0.12) - 0.01, zs + 0.14)], 64, (TX, TY, 0))
# corbelled cornice and the gallery deck
tw.lathe('Granite', [(R(ZT) - 0.02, ZT - 0.3), (R(ZT) + 0.06, ZT - 0.18), (R(ZT) + 0.06, ZT - 0.02), (RT + 0.2, ZT + 0.12), (RT + 0.28, ZT + 0.3), (GAL - 0.3, ZT + 0.42),
                     (GAL - 0.24, ZT + 0.62), (GAL - 0.04, ZT + 0.72), (GAL, ZT + 0.84), (GAL, DECK), (LR + 0.05, DECK)], 64, (TX, TY, 0))
for k in range(28):
    a = TAU * k / 28; ca, sa = math.cos(a), math.sin(a)
    tw.box('Granite', (TX + ca * (RT + 0.38), TY + sa * (RT + 0.38), ZT + 0.33), (0.62, 0.16, 0.3), a)
tw.lathe('Granite', [(LR + 0.05, DECK), (0.0, DECK)], 32, (TX, TY, 0))     # lantern floor
tw.lathe('Granite', [(0.0, Z0), (RI(Z0) + 0.01, Z0)], 32, (TX, TY, 0))  # flagstones inside
tw.lathe('PlasterIn', [(RI(ZT) + 0.01, ZT), (0.0, ZT)], 32, (TX, TY, 0), flip=True)   # the ceiling under the lantern floor
to = tw.build(smooth_deg=35)
# join the cut shaft into the tower object
for o in scene().objects: o.select_set(False)
bpy.context.window.scene = scene()
so.select_set(True); to.select_set(True); bpy.context.view_layer.objects.active = to
bpy.ops.object.join()
# the spiral stair: 66 cast-iron treads, 16 to a turn, round a newel; a handrail at the outer edge
st = MB('LH_Stair')
N, PER = 84, 16
rise = (DECK - Z0) / N
st.cyl('Iron', (TX, TY, Z0), 0.13, ZT - Z0, 12)
rail = []
for i in range(N):
    a = TAU * i / PER + math.radians(110)
    z = Z0 + rise * (i + 1)
    ca, sa = math.cos(a), math.sin(a)
    if z > ZT - 0.1: continue                     # the last few go up through the hatch into the lantern
    L = RI(z) - 0.16
    st.box('Iron', (TX + ca * (0.13 + L / 2), TY + sa * (0.13 + L / 2), z - 0.03), (L, 0.5, 0.05), a)
    st.box('Iron', (TX + ca * (0.13 + L / 2), TY + sa * (0.13 + L / 2), z - 0.075), (L - 0.1, 0.06, 0.06), a)     # riser rib
    if i % 2 == 0: st.cyl('Iron', (TX + ca * (L + 0.05), TY + sa * (L + 0.05), z), 0.016, 0.9, 6)
for i in range(N * 3 + 1):
    t = i / 3; a = TAU * t / PER + math.radians(110); z = Z0 + rise * (t + 1)
    if z > ZT - 0.2: break
    rail.append((TX + math.cos(a) * (RI(z) - 0.11), TY + math.sin(a) * (RI(z) - 0.11), z + 0.9))
st.tube('Brass', rail, 0.025, 6)
st.build(smooth_deg=30)
print('tower ok', len(to.data.polygons), 'faces')
