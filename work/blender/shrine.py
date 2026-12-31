# The corner by the great cedar: a mossed granite lantern, a stone basin fed by a bamboo spout with a ladle across it, a low bamboo
# fence tied with palm rope, straw tassels and folded paper for the rope round the tree. In the game's own frame (y up); each thing
# stands on its own origin, on the ground, its front to +z. Run inside Blender after th_lib.py (see shrine_all at the bottom).
import math
from mathutils import Vector
SCENE_SH = 'YG_Shrine'
COL.update(Granite='#77756c', Water='#1b2826', Shuro='#2a211b', Paper='#e9e4d6')

def hexring(r, y, lift=0.0, sub=2, turn=0.0):
    """a hexagon with its corners raised by `lift` (a roof's edge), each side cut in `sub`"""
    P = []
    for k in range(6):
        a, b = TAU * k / 6 + turn, TAU * (k + 1) / 6 + turn; A, B = (r * math.cos(a), r * math.sin(a)), (r * math.cos(b), r * math.sin(b))
        for i in range(sub): f = i / sub; c = (2 * abs(f - 0.5)) ** 2.2; P.append((A[0] + (B[0] - A[0]) * f, y + lift * c, A[1] + (B[1] - A[1]) * f))
    return P

def lantern():
    t = Part('SH_Lantern', 11); S = 'RiverStone'; T = 0.0                                                       # a flat side to the front
    t.stone(S, (0, 0.02, 0), (0.44, 0.15, 0.4), seed=3, sub=3, rough=0.22)                                               # it stands on a stone as it was found
    t.lathe(S, [(0.0, 0.12), (0.2, 0.12), (0.215, 0.15), (0.2, 0.19), (0.155, 0.225), (0.128, 0.26), (0.119, 0.34), (0.116, 0.46), (0.128, 0.475), (0.137, 0.5), (0.137, 0.525), (0.128, 0.55), (0.115, 0.565), (0.114, 0.7), (0.12, 0.8), (0.135, 0.83), (0.0, 0.83)], seg=22, wob=0.05)
    rr = [(0.14, 0.82, 0), (0.2, 0.85, 0), (0.275, 0.9, 0.004), (0.3, 0.925, 0.006), (0.3, 0.965, 0.006), (0.272, 0.985, 0), (0.19, 0.99, 0)]; t.loft(S, [hexring(r, y, l, 3, T) for r, y, l in rr])   # the table the fire box stands on
    # the fire box: six posts, a window front and back, a full moon and lattice in the sides
    R0, y0, y1 = 0.178, 0.985, 1.25
    for k in range(6):
        a = TAU * k / 6 + T; c, s = math.cos(a), math.sin(a); t.loft(S, [[(c * (R0 + dx) - s * dz, y, s * (R0 + dx) + c * dz) for dx, dz in ((-0.026, -0.02), (0.008, -0.022), (0.008, 0.022), (-0.026, 0.02))] for y in (y0, y1)])
        b = a + TAU / 12; n = (math.cos(b), math.sin(b)); q = (-n[1], n[0]); d = R0 * math.cos(math.pi / 6); w = R0 * 0.5; pl = lambda x, y, z, n=n, q=q, d=d: (n[0] * (d + z) + q[0] * x, y, n[1] * (d + z) + q[1] * x)
        front = abs(n[1]) > 0.9; H = [[(-0.058, y0 + 0.05), (0.058, y0 + 0.05), (0.058, y1 - 0.055), (-0.058, y1 - 0.055)]] if front else [[(0.052 * math.cos(u), (y0 + y1) / 2 + 0.052 * math.sin(u)) for u in (TAU * i / 14 for i in range(14))]]
        t.slab(S, [(-w, y0), (w, y0), (w, y1), (-w, y1)], H, -0.024, 0.0, place=pl)
        if front:
            for x in (-0.02, 0.02): t.box('Hewn', (n[0] * (d - 0.012) + q[0] * x, (y0 + y1) / 2, n[1] * (d - 0.012) + q[1] * x), (0.007, 0.17, 0.007))
            t.box('Hewn', (n[0] * (d - 0.012), (y0 + y1) / 2, n[1] * (d - 0.012)), (0.116, 0.007, 0.007)); t.slab('Paper', [(-0.062, y0 + 0.045), (0.062, y0 + 0.045), (0.062, y1 - 0.05), (-0.062, y1 - 0.05)], [], -0.0225, -0.0215, place=pl)
    t.loft(S, [hexring(r, y, l, 4, T) for r, y, l in [(0.17, 1.235, 0), (0.33, 1.25, 0.03), (0.405, 1.262, 0.05), (0.41, 1.3, 0.055), (0.375, 1.318, 0.045), (0.29, 1.35, 0.022), (0.2, 1.4, 0.008), (0.13, 1.455, 0.002), (0.095, 1.49, 0)]])      # its roof, corners lifted
    t.lathe(S, [(0.0, 1.47), (0.098, 1.475), (0.112, 1.5), (0.1, 1.522), (0.066, 1.53), (0.06, 1.545), (0.082, 1.575), (0.088, 1.605), (0.078, 1.64), (0.05, 1.672), (0.02, 1.695), (0.0, 1.71)], seg=16, wob=0.04)
    return t.build(bevel=0.006, smooth=44, scn=SCENE_SH)

def basin():
    t = Part('SH_Basin', 5); S = 'RiverStone'; seg = 30; ph = 3.1
    # a boulder with a round bowl cut in its flat top
    def pts(r, y, amt):
        P = []
        for k in range(seg):
            a = TAU * k / seg; c, sn = math.cos(a), math.sin(a); n1 = noise.noise(Vector((c * 1.3 + ph, sn * 1.3, y * 2.2))) + 0.35 * noise.noise(Vector((c * 3.1, sn * 3.1 + ph, y * 5))); f = 1 + amt * n1 + 0.05 * amt / 0.3 * math.cos(2 * a); P.append((r * f * c, y + amt * 0.03 * noise.noise(Vector((c * 2, sn * 2, 7))), r * (0.92 if amt > 0.1 else 1) * f * sn))
        return P
    out = [(0.3, -0.08), (0.4, -0.02), (0.435, 0.08), (0.44, 0.2), (0.42, 0.32), (0.385, 0.4), (0.34, 0.44), (0.29, 0.452)]; R = [pts(r, y, 0.3) for r, y in out] + [pts(0.215, 0.455, 0.06), pts(0.198, 0.447, 0.02), pts(0.19, 0.42, 0.02), pts(0.178, 0.36, 0.01), pts(0.14, 0.31, 0.01), pts(0.07, 0.295, 0.01)]
    fs = t.loft(S, R)
    t.lathe('Water', [(0.0, 0.424), (0.06, 0.424), (0.13, 0.424), (0.196, 0.424)], seg=26)
    # the spout: an upright cane, a thinner one through it, the tip cut on the slant
    tx, tz, ty = 0.0, -0.4, 0.86; t.bamboo('BambooOld', (tx, -0.1, tz), (tx, ty + 0.14, tz), 0.047, seg=12, node=0.27); A, B = Vector((0, ty + 0.01, tz - 0.1)), Vector((0, ty - 0.1, -0.03)); t.bamboo('Bamboo', A, B, 0.025, seg=10, node=0.24)
    d = (B - A).normalized(); u = Vector((1, 0, 0)); q = d.cross(u); ring2 = lambda r, k: [B + (u * math.cos(a) + q * math.sin(a)) * r + d * (k + 0.028 * math.sin(a)) for a in (TAU * i / 10 for i in range(10))]
    t.loft('Bamboo', [ring2(0.0235, -0.01), ring2(0.0235, 0.022), ring2(0.018, 0.022), ring2(0.018, -0.03)], cap=False)
    for k in (-1, 1): t.lash((0, ty - 0.02 + k * 0.045, tz), (0, 1, 0), 0.05, turns=4, rope=0.0045, key='Shuro', tail=k < 0)
    # the ladle, face down on two canes laid over the bowl
    for z in (0.118, 0.165): t.bamboo('Bamboo', (-0.27, 0.468, z + 0.006), (0.27, 0.47, z - 0.006), 0.009, seg=7, node=0.14)
    c = Vector((0.085, 0.512, 0.142)); ax = Vector((-0.92, 0.05, 0.28)).normalized(); t.lathe('Bamboo', [(0.0, 0.0), (0.036, 0.0), (0.0375, 0.004), (0.037, 0.07), (0.033, 0.07), (0.032, 0.008), (0.0, 0.007)], c=c - ax * 0.035 + Vector((0, 0.004, 0)), axis=ax, seg=14)
    h0 = c + Vector((0, 0.028, 0)); t.plank('Bamboo', h0 + Vector((-0.03, 0.0, 0.0)), h0 + Vector((0.4, 0.035, -0.13)), 0.014, 0.006, n=5, bow=0.006)
    # stones set round it, one to stand on, pebbles where the water goes away
    for a, r, s in [(0.4, 0.6, 0.17), (1.1, 0.68, 0.13), (2.05, 0.66, 0.15), (2.75, 0.6, 0.19), (3.5, 0.62, 0.14), (5.75, 0.66, 0.16), (5.1, 0.66, 0.12), (4.35, 0.68, 0.2)]: t.stone(S, (r * math.cos(a), 0.02, r * math.sin(a)), (s, s * 0.62, s * 0.85), sub=3, rough=0.25)
    t.stone(S, (0.05, -0.015, 0.98), (0.33, 0.085, 0.24), seed=8, sub=3, rough=0.2)
    for k in range(64):
        a = math.pi * 0.5 + t.u(1.15); r = 0.5 + 0.3 * t.r.random(); s = 0.018 + 0.026 * t.r.random(); t.stone(S, (r * math.cos(a), 0.0, r * math.sin(a) * 0.95), (s, s * 0.6, s * 0.85), sub=1, rough=0.2)
    return t.build(bevel=0.0012, smooth=50, scn=SCENE_SH)

def fence():
    """one length of yotsume-gaki: canes before and behind three rails, tied in black palm rope; a charred post at its left end"""
    t = Part('SH_Fence', 9); L = 1.3; t.log('Charred', (0, -0.25, 0), (0, 0.8, 0), 0.044, 0.04, seg=12, n=5, wob=0.09); t.lathe('Charred', [(0.04, 0.79), (0.034, 0.812), (0.0, 0.818)], seg=12)
    for i, y in enumerate((0.16, 0.4, 0.64)): t.bamboo('BambooOld', (-0.02, y + t.u(0.006), 0.0), (L + 0.03, y + t.u(0.006), 0.0), 0.0155, seg=8, node=0.23)
    for k in range(5):
        x = 0.21 + k * 0.215; s = 1 if k % 2 else -1; h = 0.76 + t.u(0.025); t.bamboo('BambooOld', (x + t.u(0.006), -0.12, s * 0.028), (x + t.u(0.01), h, s * 0.028), 0.0125, seg=8, node=0.2)
        for y in (0.16, 0.4, 0.64):
            if (k + round(y * 10)) % 2 or y > 0.6: t.lash((x, y, s * 0.012), (1, 0, 0) if y > 0.6 else (0.7, 0.7, 0), 0.021, turns=2.2, rope=0.0033, key='Shuro', tail=y > 0.6)
    return t.build(bevel=0.0, smooth=50, scn=SCENE_SH)
def endpost():
    t = Part('SH_Post', 10); t.log('Charred', (0, -0.25, 0), (0, 0.8, 0), 0.044, 0.04, seg=12, n=5, wob=0.09); t.lathe('Charred', [(0.04, 0.79), (0.034, 0.812), (0.0, 0.818)], seg=12); return t.build(smooth=50, scn=SCENE_SH)

def tassel():
    """a bundle of straw, bound at its neck, hanging from (0,0,0)"""
    t = Part('SH_Tassel', 21); t.tube('Straw', [(0, 0.05, 0), (0, 0.0, 0), (0, -0.06, 0)], [0.012, 0.018, 0.026], 8, caps=True); t.lash((0, -0.05, 0), (0, 1, 0), 0.028, turns=4, rope=0.0045, key='Straw', tail=False)
    for k in range(54):
        a = t.r.random() * TAU; r0 = 0.024 * math.sqrt(t.r.random()); r1 = r0 * 2.3 + 0.02 * t.r.random(); L = 0.36 + 0.1 * t.r.random(); c, s = math.cos(a), math.sin(a)
        t.tube('Straw', [(r0 * c, -0.05, r0 * s), (r0 * 1.4 * c, -0.12, r0 * 1.4 * s), ((r0 + r1) * 0.55 * c, -L * 0.6, (r0 + r1) * 0.55 * s), (r1 * c + t.u(0.01), -L, r1 * s + t.u(0.01))], [0.0045, 0.0045, 0.004, 0.0022], 4)
    return t.build(smooth=60, scn=SCENE_SH)
def shide():
    """a strip of paper cut from both sides and folded over and over: four leaves stepping aside as they go down"""
    t = Part('SH_Shide', 22); w, h = 0.105, 0.135; x = 0.0
    for i in range(4):
        y = -0.03 - i * h * 0.86; z = 0.012 * (1 if i % 2 else -1); n = 5; row = lambda f: [(x - w / 2 + w * k / n, y - h * f - 0.012 * (k / n - 0.5), z + 0.02 * math.sin(math.pi * f) * (1 if i % 2 else -1) + 0.012 * f + 0.006 * math.cos(k * 1.2 + i)) for k in range(n + 1)]
        P = [[t.v(p) for p in row(f)] for f in (0, 0.34, 0.67, 1.0)]; t.tag([t.bm.faces.new([P[a][k], P[a][k + 1], P[a + 1][k + 1], P[a + 1][k]]) for a in range(3) for k in range(n)], 'Paper'); x += w * 0.5 * (1 if i % 2 == 0 else 1) * 0.8
    t.tube('Straw', [(0, 0.05, 0), (0, 0.0, 0), (0, -0.05, 0)], 0.004, 5); return t.build(smooth=30, scn=SCENE_SH)

SHRINE = ['SH_Lantern', 'SH_Basin', 'SH_Fence', 'SH_Post', 'SH_Tassel', 'SH_Shide']
def shrine_all():
    import io, contextlib
    global SCENE; D = r"C:\Users\kumar\yugure_blender\shrine"; os.makedirs(D, exist_ok=True); keep0, SCENE = SCENE, SCENE_SH
    try:
        for f in (lantern, basin, fence, endpost, tassel, shide): f()
        with using(SCENE_SH) as sc:
            print({n: tris(sc.objects[n]) for n in SHRINE}); print('blend', keep(D + r"\shrine.blend", SCENE_SH))
            for i, n in enumerate(SHRINE): sc.objects[n].location = G((i * 3.0, 0, 0))                                   # apart, so none shades another
            bpy.context.view_layer.update(); finish(SHRINE[:4], extra=[((3.0 * i, -0.03, 0), (2.6, 0.02, 2.6)) for i in range(4)], rays=18, dist=0.35, low=0.25); finish(SHRINE[4:], rays=12, dist=0.1, low=0.4)
            for n in SHRINE: sc.objects[n].location = (0, 0, 0)
        with contextlib.redirect_stdout(io.StringIO()): s = export(SHRINE, D + r"\shrine_raw.glb", SCENE_SH)
        print('glb', s)
    finally: SCENE = keep0
