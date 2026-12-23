# The keeper's house, joined to the tower by a short passage.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
clear('LH_House'); clear('LH_Roof'); clear('LH_HouseGlass')
HX, HY = 0.0, 3.7
W, D, T = 8.6, 5.8, 0.4                       # outside length (x), depth (y), wall thickness
FZ, EZ = 0.45, 3.5                            # floor, eaves (wall head)
x0, x1, y0, y1 = HX - W / 2, HX + W / 2, HY - D / 2, HY + D / 2
wall = MB('LH_HouseWalls')
wall.box('Plaster', (HX, y0 + T / 2, (FZ + EZ) / 2), (W, T, EZ - FZ))
wall.box('Plaster', (HX, y1 - T / 2, (FZ + EZ) / 2), (W, T, EZ - FZ))
wall.box('Plaster', (x0 + T / 2, HY, (FZ + EZ) / 2), (T, D - 2 * T + 0.02, EZ - FZ))
wall.box('Plaster', (x1 - T / 2, HY, (FZ + EZ) / 2), (T, D - 2 * T + 0.02, EZ - FZ))
wo = wall.build(smooth_deg=10)
# openings: [centre x, centre y, width, height, sill z, which wall ('x+'...)]
WS, WH = 0.95, 1.35
OPEN = [
  ('door', x1 - T / 2, HY + 0.4, 1.0, 2.15, FZ, 'x'),      # front door on the east end, toward the steps
  ('door', HX, y0 + T / 2, 1.0, 2.1, FZ, 'y'),             # into the passage and the tower
  ('win', HX - 2.3, y1 - T / 2, WS, WH, 1.4, 'y'), ('win', HX + 2.0, y1 - T / 2, WS, WH, 1.4, 'y'),
  ('win', HX - 2.6, y0 + T / 2, WS, WH, 1.4, 'y'), ('win', HX + 2.6, y0 + T / 2, WS, WH, 1.4, 'y'),
  ('win', x0 + T / 2, HY - 1.0, WS, WH, 1.4, 'x'),
]
cut = []
for kind, cx, cy, w, h, z0, ax in OPEN:
    if ax == 'y': cut.append(((cx, cy, z0 + h / 2), (w, T + 0.6, h), 0.0))
    else: cut.append(((cx, cy, z0 + h / 2), (T + 0.6, w, h), 0.0))
boolean_cut(wo, cut)
# inside faces get the warm interior plaster
me = wo.data
if 'LH_PlasterIn' not in [m.name for m in me.materials]: me.materials.append(M['PlasterIn'])
pin = [m.name for m in me.materials].index('LH_PlasterIn')
for p in me.polygons:
    c = p.center; n = p.normal
    inside = (x0 + T - 0.01 < c.x < x1 - T + 0.01) and (y0 + T - 0.01 < c.y < y1 - T + 0.01)
    if inside and abs(n.z) < 0.5: p.material_index = pin
h = MB('LH_House')
# granite base course and quoins at the corners
h.box('Granite', (HX, HY, (FZ - 0.6) / 2), (W + 0.12, D + 0.12, FZ + 0.6))
for cx in (x0, x1):
    for cy in (y0, y1):
        for i in range(7):
            z = FZ + 0.22 + i * 0.44
            long_x = i % 2 == 0
            h.box('Granite', (cx + (0.13 if cx < HX else -0.13) * (1 if long_x else 0.2), cy + (0.13 if cy < HY else -0.13) * (0.2 if long_x else 1), z), (0.5 if long_x else 0.3, 0.3 if long_x else 0.5, 0.36))
# window and door joinery
for kind, cx, cy, w, hgt, z0, ax in OPEN:
    rot = 0.0 if ax == 'y' else math.pi / 2
    out = (1 if (cy > HY) else -1) if ax == 'y' else (1 if cx > HX else -1)
    def P(u, v, z):   # u along the wall, v outward from the wall's centre plane
        return (cx + u, cy + v * out, z) if ax == 'y' else (cx + v * out, cy + u, z)
    if kind == 'win':
        h.box('Granite', P(0, 0.12, z0 - 0.05), (w + 0.2, 0.32, 0.1), rot)                 # sill
        h.box('Granite', P(0, 0.06, z0 + hgt + 0.1), (w + 0.3, 0.3, 0.2), rot)             # lintel
        for u in (-w / 2 + 0.03, w / 2 - 0.03): h.box('Paint', P(u, -0.05, z0 + hgt / 2), (0.06, 0.1, hgt), rot)
        h.box('Paint', P(0, -0.05, z0 + 0.03), (w, 0.1, 0.06), rot); h.box('Paint', P(0, -0.05, z0 + hgt - 0.03), (w, 0.1, 0.06), rot)
        h.box('Paint', P(0, -0.02, z0 + hgt / 2), (w, 0.1, 0.05), rot)                    # meeting rail of the sashes
        h.box('Paint', P(0, -0.07, z0 + hgt * 0.25), (0.03, 0.05, hgt / 2), rot); h.box('Paint', P(0, -0.03, z0 + hgt * 0.75), (0.03, 0.05, hgt / 2), rot)
        h.box('Glass', P(0, -0.05, z0 + hgt / 2), (w - 0.06, 0.012, hgt - 0.06), rot)
        # shutters folded back against the wall, sea green
        for s in (-1, 1): h.box('Paint', P(s * (w / 2 + 0.27), 0.23, z0 + hgt / 2), (0.47, 0.04, hgt + 0.05), rot)
    else:
        h.box('Granite', P(0, 0.0, z0 + hgt + 0.1), (w + 0.4, T + 0.06, 0.2), rot)
        for u in (-w / 2 - 0.08, w / 2 + 0.08): h.box('Granite', P(u, 0.0, z0 + hgt / 2), (0.16, T + 0.06, hgt), rot)
        if cx > HX + 1:   # the front door: four panels, a brass knob, a fanlight above, two granite steps
            h.box('Paint', P(0, 0.05, z0 + hgt / 2), (w - 0.05, 0.05, hgt - 0.02), rot)
            for pu in (-0.22, 0.22):
                for pz in (0.55, 1.45): h.box('Wood', P(pu, 0.085, z0 + pz), (0.34, 0.02, 0.75), rot)
            h.box('Brass', P(0.36, 0.11, z0 + 1.0), (0.05, 0.05, 0.05), rot)
            for i, (dv, dz) in enumerate(((0.55, FZ - 0.15), (0.9, FZ - 0.32))):
                h.box('Granite', P(0, T / 2 + dv - 0.15, dz / 2 - 0.2), (w + 0.6, 0.36 + i * 0.36, dz + 0.4), rot)
            # canopy on two brackets
            hz = z0 + hgt + 0.35
            h.box('Tile', P(0, T / 2 + 0.45, hz + 0.08), (w + 0.9, 0.95, 0.08), rot)
            for u in (-w / 2 - 0.2, w / 2 + 0.2): h.box('Wood', P(u, T / 2 + 0.25, hz - 0.2), (0.08, 0.5, 0.08), rot)
# floor, ceiling and two beams inside
ix0, ix1, iy0, iy1 = x0 + T, x1 - T, y0 + T, y1 - T
h.box('Floor', (HX, HY, FZ - 0.03), (ix1 - ix0, iy1 - iy0, 0.06))
h.box('Wood', (HX, HY, EZ - 0.12), (ix1 - ix0, iy1 - iy0, 0.05))
for bx in (-1.4, 1.4): h.box('Wood', (HX + bx, HY, EZ - 0.25), (0.2, iy1 - iy0, 0.22))
for (cx, cy, sx, sy) in ((HX, iy0 + 0.02, ix1 - ix0, 0.03), (HX, iy1 - 0.02, ix1 - ix0, 0.03), (ix0 + 0.02, HY, 0.03, iy1 - iy0), (ix1 - 0.02, HY, 0.03, iy1 - iy0)):
    h.box('Wood', (cx, cy, FZ + 0.08), (sx, sy, 0.16))                                       # skirting
# the passage to the tower: plastered walls, a flagged floor, a lean-to roof
py0, py1 = TY + RB - 0.25, y0 + 0.05
for sx in (-1, 1): h.box('Plaster', (HX + sx * 0.8, (py0 + py1) / 2, (FZ + 2.9) / 2 - 0.1), (0.3, py1 - py0, 2.9 - FZ + 0.2))
h.box('Granite', (HX, (py0 + py1) / 2, FZ - 0.04), (1.4, py1 - py0, 0.08))
h.box('PlasterIn', (HX, (py0 + py1) / 2, 2.82), (1.4, py1 - py0, 0.06))
h.box('Tile', (HX, (py0 + py1) / 2 + 0.05, 3.05), (2.1, py1 - py0 + 0.2, 0.1), 0.0)
# chimney on the west end: brick stack with a granite cap and two pots
cxh, cyh = x0 + 0.55, HY + 1.2
h.box('Brick', (cxh, cyh, 4.0), (0.7, 0.9, 6.0))
h.box('Granite', (cxh, cyh, 7.05), (0.86, 1.06, 0.12))
for dy in (-0.2, 0.2): h.cyl('Brick', (cxh, cyh + dy, 7.1), 0.12, 0.35, 10, r2=0.09)
# gutters and downpipes
for yy in (y0 - 0.42, y1 + 0.42):
    h.cyl('Iron', (x0 - 0.45, yy, EZ - 0.02), 0.07, W + 0.9, 8, axis='X')
for (xx, yy, gy) in ((x1 - 0.25, y1 + 0.08, y1 + 0.42), (x0 + 0.25, y0 - 0.08, y0 - 0.42)):
    h.cyl('Iron', (xx, yy, 0.0), 0.045, EZ - 0.3, 8)
    h.tube('Iron', [(xx, yy, EZ - 0.3), (xx, (yy + gy) / 2, EZ - 0.12), (xx, gy, EZ - 0.05)], 0.045, 8)
h.build(smooth_deg=30)
# ---- hipped roof of grey kawara: tiles run up the slopes (UV v = metres up-slope, u = metres along the eaves)
ro = MB('LH_Roof')
O, RH = 0.48, 2.05
ex0, ex1, ey0, ey1, ez = x0 - O, x1 + O, y0 - O, y1 + O, EZ - 0.05
hw = (ey1 - ey0) / 2
rx0, rx1 = ex0 + hw, ex1 - hw
rz = ez + RH
def tri_uv(face, uvs):
    for l, uv in zip(face.loops, uvs): l[ro.uv].uv = uv
slope = math.hypot(hw, RH)
f = ro.poly('Tile', [(ex0, ey0, ez), (ex1, ey0, ez), (rx1, HY, rz), (rx0, HY, rz)]); tri_uv(f, [(0, 0), (ex1 - ex0, 0), (rx1 - ex0, slope), (rx0 - ex0, slope)])
f = ro.poly('Tile', [(ex1, ey1, ez), (ex0, ey1, ez), (rx0, HY, rz), (rx1, HY, rz)]); tri_uv(f, [(0, 0), (ex1 - ex0, 0), (ex1 - rx0, slope), (ex1 - rx1, slope)])
f = ro.poly('Tile', [(ex1, ey0, ez), (ex1, ey1, ez), (rx1, HY, rz)]); tri_uv(f, [(0, 0), (ey1 - ey0, 0), (hw, slope)])
f = ro.poly('Tile', [(ex0, ey1, ez), (ex0, ey0, ez), (rx0, HY, rz)]); tri_uv(f, [(0, 0), (ey1 - ey0, 0), (hw, slope)])
# soffit under the eaves, fascia boards
ro.poly('Wood', [(ex0, ey0, ez - 0.02), (rx0, HY, ez - 0.02), (rx1, HY, ez - 0.02), (ex1, ey0, ez - 0.02)])
ro.poly('Wood', [(ex1, ey1, ez - 0.02), (rx1, HY, ez - 0.02), (rx0, HY, ez - 0.02), (ex0, ey1, ez - 0.02)])
for (a, b) in (((ex0, ey0), (ex1, ey0)), ((ex1, ey0), (ex1, ey1)), ((ex1, ey1), (ex0, ey1)), ((ex0, ey1), (ex0, ey0))):
    cxm, cym = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ro.box('Wood', (cxm, cym, ez - 0.06), (abs(b[0] - a[0]) + 0.04 if a[1] == b[1] else 0.05, abs(b[1] - a[1]) + 0.04 if a[0] == b[0] else 0.05, 0.16))
# ridge and hip rolls, onigawara at the ridge ends
ro.tube('Tile', [(rx0 - 0.1, HY, rz + 0.06), (rx1 + 0.1, HY, rz + 0.06)], 0.13, 10)
for (cx, cy) in ((ex0, ey0), (ex1, ey0), (ex1, ey1), (ex0, ey1)):
    tx = rx0 if cx < HX else rx1
    ro.tube('Tile', [(cx, cy, ez + 0.06), (tx, HY, rz + 0.06)], 0.09, 8)
for tx in (rx0 - 0.12, rx1 + 0.12):
    ro.box('Tile', (tx, HY, rz + 0.2), (0.12, 0.42, 0.42))
ro.build(smooth_deg=30)
print('house ok')
