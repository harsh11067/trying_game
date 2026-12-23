# Gallery railing, the lantern (parapet, helical glazing, copper dome, ventilator, vane) and the Fresnel lens.
exec(open(r"C:\Users\kumar\yugure_blender\lighthouse\lh_lib.py").read())
materials()
clear('LH_Lantern'); clear('LH_Gallery'); clear('LH_Lens'); clear('LH_Glazing')
ga = MB('LH_Gallery')
NP = 44; rp = GAL - 0.1
for k in range(NP):
    a = TAU * k / NP
    ga.cyl('Iron', (TX + math.cos(a) * rp, TY + math.sin(a) * rp, DECK), 0.022, 1.06, 6)
    if k % 4 == 0:   # stays down to the deck edge
        ga.tube('Iron', [(TX + math.cos(a) * rp, TY + math.sin(a) * rp, DECK + 0.62), (TX + math.cos(a) * (rp + 0.12), TY + math.sin(a) * (rp + 0.12), DECK)], 0.014, 5)
for zz, rr in ((1.06, 0.032), (0.64, 0.016), (0.24, 0.016)):
    ga.tube('Iron', [(TX + math.cos(TAU * k / 96) * rp, TY + math.sin(TAU * k / 96) * rp, DECK + zz) for k in range(96)], rr, 6, closed=True)
ga.build(smooth_deg=50)

la = MB('LH_Lantern')
H0 = DECK + 0.95; H1 = H0 + 2.3                 # glazing from H0 to H1
DA, DW = math.radians(90), 0.2                   # the gallery door faces the house
# parapet (painted iron) with the doorway, a moulded cap and a plinth band
la.lathe('White', [(LR, DECK), (LR, H0 - 0.08)], 48, (TX, TY, 0), a0=DA + DW, a1=DA - DW + TAU)
la.lathe('White', [(LR - 0.12, H0 - 0.08), (LR - 0.12, DECK)], 48, (TX, TY, 0), a0=DA + DW, a1=DA - DW + TAU, flip=True)
la.lathe('White', [(LR - 0.12, H0 - 0.08), (LR + 0.05, H0 - 0.08), (LR + 0.05, H0), (LR - 0.05, H0)], 48, (TX, TY, 0))
la.lathe('White', [(LR + 0.04, DECK), (LR + 0.04, DECK + 0.12), (LR, DECK + 0.16)], 48, (TX, TY, 0))
for s in (-1, 1):   # door jambs
    a = DA + s * DW
    la.box('White', (TX + math.cos(a) * (LR - 0.06), TY + math.sin(a) * (LR - 0.06), DECK + 0.45), (0.06, 0.16, 0.9), a)
# the door, ajar a little, panelled
a = DA; hx, hy = TX + math.cos(a + DW) * (LR - 0.06), TY + math.sin(a + DW) * (LR - 0.06)
la.box('Paint', (TX + math.cos(a) * (LR - 0.08), TY + math.sin(a) * (LR - 0.08), DECK + 0.44), (0.52, 0.05, 0.82), a + math.pi / 2)
la.box('Brass', (TX + math.cos(a - 0.12) * (LR - 0.03), TY + math.sin(a - 0.12) * (LR - 0.03), DECK + 0.45), (0.03, 0.03, 0.08))
# glazing bars: helical astragals both ways (a diamond lattice), rings at the sill, middle and head, 16 mullions
NB = 16
for dirn in (-1, 1):
    for k in range(NB):
        pts = []
        for i in range(13):
            t = i / 12; a = TAU * k / NB + dirn * t * TAU / NB * 2
            pts.append((TX + math.cos(a) * (LR - 0.01), TY + math.sin(a) * (LR - 0.01), H0 + t * (H1 - H0)))
        la.tube('Iron', pts, 0.016, 4)
for zz in (H0 + 0.02, H1 - 0.02):
    la.tube('Iron', [(TX + math.cos(TAU * k / 64) * (LR - 0.01), TY + math.sin(TAU * k / 64) * (LR - 0.01), zz) for k in range(64)], 0.035, 5, closed=True)
# cornice gutter and the copper dome
la.lathe('Copper', [(LR - 0.06, H1), (LR + 0.18, H1 + 0.04), (LR + 0.24, H1 + 0.14), (LR + 0.16, H1 + 0.2), (LR + 0.06, H1 + 0.22)], 48, (TX, TY, 0))
dome = []
for i in range(11):
    t = math.radians(90 * i / 10)
    dome.append((max(0.2, (LR + 0.06) * math.cos(t)), H1 + 0.22 + 1.3 * math.sin(t) ** 0.85))
dome.append((0.0, dome[-1][1]))
la.lathe('Copper', dome, 48, (TX, TY, 0))
la.lathe('Copper', [(LR - 0.08, H1 + 0.24), (LR - 0.08, H1)], 48, (TX, TY, 0), flip=True)     # dome lining seen from inside
# ribs on the dome
for k in range(16):
    a = TAU * k / 16
    la.tube('Copper', [(TX + math.cos(a) * (r + 0.015), TY + math.sin(a) * (r + 0.015), z) for r, z in dome[:-1]], 0.022, 4)
topz = dome[-1][1]
la.cyl('Copper', (TX, TY, topz - 0.02), 0.16, 0.18, 12)
la.sphere('Copper', (TX, TY, topz + 0.42), 0.27, 16, 10)
for k in range(8):   # vent holes round the ball
    a = TAU * k / 8
    la.sphere('Dark', (TX + math.cos(a) * 0.255, TY + math.sin(a) * 0.255, topz + 0.42), 0.05, 6, 4)
# lightning rod and wind vane with the cardinal arms
la.cyl('Iron', (TX, TY, topz + 0.66), 0.018, 1.25, 6)
la.box('Iron', (TX, TY, topz + 1.05), (0.7, 0.025, 0.025)); la.box('Iron', (TX, TY, topz + 1.05), (0.025, 0.7, 0.025))
for (dx, dy) in ((0.36, 0), (-0.36, 0), (0, 0.36), (0, -0.36)):
    la.box('Iron', (TX + dx, TY + dy, topz + 1.05), (0.06, 0.06, 0.06))
la.box('Iron', (TX + 0.12, TY, topz + 1.42), (0.75, 0.02, 0.05))
la.poly('Iron', [(TX + 0.5, TY, topz + 1.32), (TX + 0.62, TY, topz + 1.42), (TX + 0.5, TY, topz + 1.52)])
la.poly('Iron', [(TX - 0.32, TY, topz + 1.42), (TX - 0.18, TY, topz + 1.58), (TX - 0.1, TY, topz + 1.58), (TX - 0.2, TY, topz + 1.42), (TX - 0.1, TY, topz + 1.26), (TX - 0.18, TY, topz + 1.26)])
la.cyl('Brass', (TX, TY, topz + 1.85), 0.03, 0.12, 8)
la.build(smooth_deg=40)
# the glass on its own (transparent material, drawn after everything else)
gz = MB('LH_Glazing')
gz.lathe('Glass', [(LR - 0.015, H0), (LR - 0.015, H1)], 16, (TX, TY, 0))
gz.build(smooth_deg=5)

# ---- the optic: a second-order Fresnel lens on a cast-iron pedestal with its clockwork drum; it turns
# (built round its own axis; the object sits on the tower axis so the game can spin it)
le = MB('LH_Lens')
F = DECK + 2.0                                    # focal plane
le.lathe('Iron', [(0.42, DECK), (0.42, DECK + 0.06), (0.3, DECK + 0.12), (0.26, DECK + 0.5), (0.34, DECK + 0.56), (0.34, DECK + 0.78), (0.5, DECK + 0.8), (0.5, DECK + 0.86), (0.0, DECK + 0.86)], 24)
le.box('Brass', (0.0, -0.31, DECK + 0.32), (0.18, 0.04, 0.18))     # clockwork access plate
LRAD, L0, L1 = 0.58, F - 0.78, F + 0.78
le.lathe('Brass', [(0.5, DECK + 0.86), (LRAD + 0.05, L0 - 0.05), (LRAD + 0.05, L0)], 32)
# catadioptric prism rings above and below the central belt (sawtooth profiles)
for (za, zb, sgn) in ((F + 0.28, L1, 1), (L0, F - 0.28, -1)):
    n = 7
    for i in range(n):
        z0 = za + (zb - za) * i / n; z1 = za + (zb - za) * (i + 1) / n
        r0 = LRAD - 0.03 - 0.12 * abs((z0 - F)) ; r1 = LRAD - 0.03 - 0.12 * abs((z1 - F))
        le.lathe('Lens', [(r0, z0), (r0 + 0.07, (z0 * 0.35 + z1 * 0.65)), (r1, z1)], 32)
# the central belt: two bull's-eye panels facing opposite ways (the flash), refracting belt between them
le.lathe('Lens', [(LRAD - 0.02, F - 0.28), (LRAD + 0.02, F), (LRAD - 0.02, F + 0.28)], 32, a0=math.radians(35), a1=math.radians(145))
le.lathe('Lens', [(LRAD - 0.02, F - 0.28), (LRAD + 0.02, F), (LRAD - 0.02, F + 0.28)], 32, a0=math.radians(215), a1=math.radians(325))
for sx in (-1, 1):
    cx = sx * (LRAD + 0.02)
    for i, rr in enumerate((0.07, 0.14, 0.2, 0.26, 0.31)):
        pts = [(cx, math.cos(TAU * k / 28) * rr, F + math.sin(TAU * k / 28) * rr) for k in range(28)]
        le.tube('Lens', pts, 0.022 - i * 0.002, 6, closed=True)
    le.cyl('Lens', (cx, 0, F), 0.05, 0.05, 12, axis='X')
# brass frame: verticals, rings
for k in range(8):
    a = TAU * k / 8 + math.radians(22.5)
    le.tube('Brass', [(math.cos(a) * (LRAD + 0.04), math.sin(a) * (LRAD + 0.04), L0), (math.cos(a) * (LRAD + 0.06), math.sin(a) * (LRAD + 0.06), F), (math.cos(a) * (LRAD + 0.04), math.sin(a) * (LRAD + 0.04), L1)], 0.014, 5)
for zz in (L0, F - 0.3, F + 0.3, L1):
    le.tube('Brass', [(math.cos(TAU * k / 48) * (LRAD + 0.05), math.sin(TAU * k / 48) * (LRAD + 0.05), zz) for k in range(48)], 0.016, 5, closed=True)
le.lathe('Brass', [(LRAD + 0.05, L1), (0.25, L1 + 0.12), (0.12, L1 + 0.2), (0.0, L1 + 0.22)], 32)
# the burner and its mantle (glows)
le.cyl('Brass', (0, 0, L0), 0.05, F - L0 - 0.1, 10)
le.sphere('Lamp', (0, 0, F), 0.1, 14, 10, scale=(1, 1, 1.3))
lo = le.build(smooth_deg=50)
lo.location = (TX, TY, 0)
print('lantern ok')
