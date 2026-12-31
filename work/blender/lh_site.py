# The terrace round the lighthouse: dry-stone wall, flagstaff, oil store, fog bell, Stevenson screen, bench, rain
# barrel, washing line, flagstones, lifebuoy; and one granite stair tread (LH_Step) the game repeats down the steps.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
import random
random.seed(7)
clear('LH_Site'); clear('LH_Step'); clear('LH_Flag'); clear('LH_Laundry')
st = MB('LH_Site')
GAP, GW, WR = math.radians(15.3), math.radians(11), 8.8          # the gate faces where the mountain path's steps arrive
# dry-stone wall: two courses of irregular stones, a coping of stones set on edge
a = GAP + GW
while a < GAP - GW + TAU:
    for course, (z, hgt) in enumerate(((0.16, 0.32), (0.46, 0.28))):
        L = random.uniform(0.35, 0.65); aa = a + (L / WR) * (0.5 if course else 0.0)
        r = WR + random.uniform(-0.04, 0.04)
        st.box('Granite' if random.random() < 0.6 else 'GraniteDark', (math.cos(aa) * r, math.sin(aa) * r, z + random.uniform(-0.02, 0.02)),
               (random.uniform(0.42, 0.55), L, hgt * random.uniform(0.85, 1.05)), aa + random.uniform(-0.08, 0.08))
    a += random.uniform(0.38, 0.6) / WR
a = GAP + GW
while a < GAP - GW + TAU:
    st.box('GraniteDark', (math.cos(a) * WR, math.sin(a) * WR, 0.72), (0.5, 0.16, 0.2), a + math.pi / 2 + random.uniform(-0.1, 0.1))
    a += 0.2 / WR
for s_ in (-1, 1):   # gate piers at the top of the steps
    aa = GAP + s_ * (GW - 0.02)
    st.box('Granite', (math.cos(aa) * WR, math.sin(aa) * WR, 0.5), (0.6, 0.6, 1.0), aa)
    st.box('Granite', (math.cos(aa) * WR, math.sin(aa) * WR, 1.05), (0.7, 0.7, 0.12), aa)
# flagstaff: a white mast with a yard and a gaff, halyards
fx, fy = -5.6, -2.6
st.cyl('Granite', (fx, fy, 0), 0.4, 0.3, 10)
st.cyl('White', (fx, fy, 0.3), 0.09, 7.6, 10, r2=0.045)
st.sphere('White', (fx, fy, 7.95), 0.07, 8, 6)
st.cyl('White', (fx - 1.1, fy, 5.6), 0.035, 2.2, 6, axis='X')
st.tube('White', [(fx, fy, 5.2), (fx + 0.15, fy + 0.9, 5.7)], 0.03, 5)
for dx in (-1.05, 1.05): st.tube('Rope', [(fx + dx, fy, 5.6), (fx + dx * 0.2, fy, 0.9)], 0.006, 4)
st.tube('Rope', [(fx + 0.06, fy, 7.85), (fx + 0.06, fy, 1.0)], 0.006, 4)
st.cyl('Iron', (fx + 0.09, fy, 1.0), 0.03, 0.12, 6, axis='Y')
# oil store: a little granite house with an iron door and a tiled gable roof (lamp oil was kept away from the tower)
ox, oy = 5.1, -4.3
st.box('Granite', (ox, oy, 1.0), (2.0, 1.7, 2.0))
st.box('Iron', (ox + 1.005, oy, 0.85), (0.02, 0.8, 1.6))
st.box('Granite', (ox + 1.02, oy, 1.72), (0.06, 1.0, 0.12))
for s_ in (-1, 1):
    st.poly('Tile', [(ox - 1.2, oy + s_ * 1.05, 2.0), (ox + 1.2, oy + s_ * 1.05, 2.0), (ox + 1.2, oy, 2.75), (ox - 1.2, oy, 2.75)][::s_])
    st.poly('Granite', [(ox + s_ * 1.0, oy - 0.85, 2.0), (ox + s_ * 1.0, oy + 0.85, 2.0), (ox + s_ * 1.0, oy, 2.62)][::s_])
st.tube('Tile', [(ox - 1.25, oy, 2.78), (ox + 1.25, oy, 2.78)], 0.08, 8)
# fog bell on a timber frame
bx, by = -4.1, -6.5
for dx in (-0.7, 0.7): st.box('Wood', (bx + dx, by, 1.2), (0.16, 0.16, 2.4))
st.box('Wood', (bx, by, 2.45), (1.75, 0.2, 0.18))
st.lathe('Brass', [(0.0, 2.3), (0.1, 2.28), (0.16, 2.2), (0.22, 1.95), (0.3, 1.75), (0.36, 1.66), (0.34, 1.64), (0.0, 1.64)], 24, (bx, by, 0))
st.sphere('Iron', (bx, by, 1.7), 0.06, 8, 6)
st.tube('Rope', [(bx, by, 1.72), (bx + 0.25, by + 0.1, 1.2), (bx + 0.3, by + 0.12, 0.9)], 0.01, 4)
# Stevenson screen: a louvred white box on legs for the keeper's weather readings
sx, sy = -6.7, 1.7
for (dx, dy) in ((-0.3, -0.2), (0.3, -0.2), (-0.3, 0.2), (0.3, 0.2)): st.box('White', (sx + dx, sy + dy, 0.6), (0.06, 0.06, 1.2))
st.box('White', (sx, sy, 1.5), (0.7, 0.5, 0.62))
for i in range(6): st.box('Dark', (sx, sy - 0.252, 1.26 + i * 0.09), (0.62, 0.01, 0.02))
st.box('White', (sx, sy, 1.86), (0.84, 0.64, 0.06), 0.0)
# bench in front of the house, facing back over the island
for dx in (-0.75, 0.75):
    st.box('Iron', (0.4 + dx, 7.62, 0.22), (0.05, 0.42, 0.44)); st.box('Iron', (0.4 + dx, 7.4, 0.62), (0.05, 0.05, 0.5))
st.box('Wood', (0.4, 7.62, 0.46), (1.8, 0.4, 0.05)); st.box('Wood', (0.4, 7.4, 0.78), (1.8, 0.05, 0.22))
# rain barrel under the downpipe
st.lathe('Wood', [(0.0, 0.0), (0.3, 0.0), (0.35, 0.45), (0.3, 0.9), (0.0, 0.9)], 18, (4.25, 6.9, 0))
for z in (0.12, 0.78): st.lathe('Iron', [(0.315, z), (0.325, z + 0.04)], 18, (4.25, 6.9, 0))
st.lathe('Dark', [(0.29, 0.84), (0.0, 0.84)], 18, (4.25, 6.9, 0))
# washing line between two posts
for (px, py) in ((-6.9, 3.9), (-5.2, 6.55)): st.cyl('Wood', (px, py, 0), 0.05, 1.9, 6)
st.tube('Rope', [(-6.9 + t * 1.7, 3.9 + t * 2.65, 1.85 - math.sin(t * math.pi) * 0.12) for t in [i / 12 for i in range(13)]], 0.006, 4)
# flagstones from the top of the steps to the door
for i, t in enumerate([j / 3 for j in range(4)]):
    px, py = 6.75 + (5.6 - 6.75) * t, 5.35 + (4.2 - 5.35) * t
    st.box('GraniteDark' if i % 2 else 'Granite', (px + random.uniform(-0.1, 0.1), py + random.uniform(-0.1, 0.1), 0.02), (random.uniform(0.6, 0.8), random.uniform(0.5, 0.7), 0.06), random.uniform(-0.3, 0.3))
# lifebuoy on the front wall
for k in range(8):
    a0 = TAU * k / 8
    st.tube('Red' if k % 2 == 0 else 'White', [(-1.6 + math.cos(a0 + TAU * j / 64) * 0.27, 6.66, 2.25 + math.sin(a0 + TAU * j / 64) * 0.27) for j in range(9)], 0.07, 8)
st.build(smooth_deg=35)
# the pennant (its own object so the game can make it stream in the wind)
fl = MB('LH_Flag')
NU, NV = 10, 3
vs = [[fl.bm.verts.new((fx + 0.1 + u * 1.6 / NU, fy, 7.7 - v * (0.5 - 0.42 * u / NU) / NV - (0.5 - (0.5 - 0.42 * u / NU)) / 2)) for u in range(NU + 1)] for v in range(NV + 1)]
for v in range(NV):
    for u in range(NU):
        f = fl.bm.faces.new([vs[v][u], vs[v][u + 1], vs[v + 1][u + 1], vs[v + 1][u]])
        f.material_index = fl.mi('Red' if v != 1 else 'White')
fl.build(smooth_deg=80)
# laundry on the line: a shirt and a towel
la = MB('LH_Laundry')
for (t, w, h, key) in ((0.32, 0.5, 0.7, 'White'), (0.62, 0.45, 0.55, 'Rope')):
    px, py = -6.9 + t * 1.7, 3.9 + t * 2.65
    zt = 1.85 - math.sin(t * math.pi) * 0.12
    ux, uy = 1.7 / 3.15, 2.65 / 3.15
    la.poly(key, [(px - ux * w / 2, py - uy * w / 2, zt), (px + ux * w / 2, py + uy * w / 2, zt), (px + ux * w / 2, py + uy * w / 2, zt - h), (px - ux * w / 2, py - uy * w / 2, zt - h)])
la.build(smooth_deg=80)
# one granite stair tread (the game lays them down the last stretch of the path)
sp = MB('LH_Step')
sp.box('Granite', (0, 0, -0.1), (1.5, 0.44, 0.3))
sp.box('GraniteDark', (0, -0.21, 0.04), (1.46, 0.06, 0.04))
sp.build(smooth_deg=20)
print('site ok')
