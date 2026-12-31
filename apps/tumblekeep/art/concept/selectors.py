# Concept pictures of five ways to choose a trap, in the Sleeping giants look (../../STYLE.md). A look reference, not game models. 1 unit = 3 cm.
#   blender --background --factory-startup --python apps/tumblekeep/art/concept/selectors.py -- <output folder> <1..5>      (PCT=50 is half size)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import openvdb
OUT, WHICH = sys.argv[sys.argv.index('--') + 1:][:2]
reset()
MOSS = (0.045, 0.11, 0.018); R = random.Random(5); pi = math.pi
giant = mat('giant', (0.30, 0.29, 0.26), 0.9, noise=(0.17, 0.17, 0.155), bump=0.8, bscale=5)
mossy = mat('mossy', (0.27, 0.26, 0.235), 0.9, noise=(0.17, 0.17, 0.155), bump=0.8, bscale=5, moss=MOSS, mossy=0.30)
basalt = mat('basalt', (0.10, 0.105, 0.11), 0.75, noise=(0.17, 0.165, 0.155), bump=0.5, bscale=6)
ground = mat('ground', (0.04, 0.09, 0.015), 1, noise=(0.10, 0.12, 0.03), bump=1, bscale=6)
slab = mat('slab', (0.50, 0.46, 0.38), 0.85, noise=(0.36, 0.33, 0.28), bump=0.5, bscale=6)
kerb = mat('kerb', (0.33, 0.31, 0.28), 0.9, noise=(0.22, 0.21, 0.19), bump=0.6, bscale=6)
pale = mat('pale', (0.42, 0.40, 0.35), 0.85, noise=(0.31, 0.29, 0.25), bump=0.5, bscale=6)
wood = mat('wood', (0.16, 0.085, 0.04), 0.45, noise=(0.11, 0.055, 0.025), bscale=1)
bark = mat('bark', (0.08, 0.045, 0.02), 1); pine = mat('pine', (0.018, 0.06, 0.022), 1, noise=(0.04, 0.10, 0.03), bscale=3)
bone = mat('bone', (0.75, 0.68, 0.52), 0.6, noise=(0.6, 0.5, 0.36)); dark = mat('dark', (0.015, 0.014, 0.013), 1); carved = mat('carved', (0.07, 0.066, 0.06), 1)
rune = mat('rune', ORANGE, 0.5, emit=ORANGE, es=1.6); gold = mat('gold', (0.90, 0.46, 0.05), 0.4, 0.2, emit=(1.0, 0.45, 0.03), es=0.28); water = mat('water', (0.10, 0.16, 0.15), 0.06)
white = mat('white', (0.9, 0.9, 0.88), 0.6, emit=(1, 1, 0.96), es=0.75)
link = bpy.context.scene.collection.objects.link

class Sdf:
    """smooth unions of ellipsoids and capsules on a grid, turned into one mesh"""
    def __init__(s, lo, hi, h=0.03): s.h, s.lo = h, np.array(lo, float); s.ax = [np.arange(a, b, h, np.float32) for a, b in zip(lo, hi)]; s.X = np.meshgrid(*s.ax, indexing='ij'); s.F = np.full(s.X[0].shape, 9, np.float32)
    def join(s, d, k, cut):
        c = s.F
        if cut: h = np.clip(.5 - .5 * (c + d) / k, 0, 1); s.F = c * (1 - h) - d * h + k * h * (1 - h)
        else: h = np.clip(.5 + .5 * (c - d) / k, 0, 1); s.F = c * (1 - h) + d * h - k * h * (1 - h)
    def ell(s, c, r, k=.1, cut=False):
        p = [x - q for x, q in zip(s.X, c)]; a = np.sqrt(sum((q / e) ** 2 for q, e in zip(p, r))); b = np.sqrt(sum((q / e ** 2) ** 2 for q, e in zip(p, r))); s.join(a * (a - 1) / np.maximum(b, 1e-6), k, cut); return s
    def cap(s, a, b, ra, rb=None, k=.08, cut=False):
        rb = ra if rb is None else rb; a, b = np.array(a, float), np.array(b, float); ba = b - a; h = np.clip(sum((x - q) * e for x, q, e in zip(s.X, a, ba)) / max(ba @ ba, 1e-9), 0, 1)
        s.join(np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip(s.X, a, ba))) - (ra + (rb - ra) * h), k, cut); return s
    def done(s, m, name, rough=.03):
        g = openvdb.FloatGrid(9.0); g.copyFromArray(s.F.astype(np.float32)); v, q = g.convertToQuads(0.0); v = v * s.h + s.lo
        me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); link(o)
        for sc, st in ((.5, rough), (.14, rough * .4)):
            tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = st; d.mid_level = .5
        return o

# ---- the traps, small, each about 1.4 units across, built round (0, 0, 0)
def ring(s, r, z, m, w=.035, h=.03, n=40):
    V = [(rr * math.cos(2 * pi * i / n), rr * math.sin(2 * pi * i / n), z + hh) for rr, hh in ((r - w, 0), (r - w, h), (r + w, h), (r + w, 0)) for i in range(n)]
    s.add(V, [(j * n + i, ((j + 1) % 4) * n + i, ((j + 1) % 4) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(4) for i in range(n)], m)
def boulder(s, p, r):
    s.ball(p, r, kerb, 32, 18)
    for ax in (Vector((1, .3, .5)), Vector((-.4, 1, .3))):
        q = ax.normalized().to_track_quat('Z', 'Y'); n = 36; V = [Vector(p) + q @ Vector((r * a * math.cos(2 * pi * i / n), r * a * math.sin(2 * pi * i / n), r * h)) for a, h in ((1, -.08), (1.03, -.08), (1.03, .08), (1, .08)) for i in range(n)]
        s.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], rune, True)
def road():                                                                                             # the falling road: slabs that drop out behind the boulder
    s = Soup('road'); L = .29
    for i in range(5):
        dz, tilt, roll = ((0, 0, 0), (0, 0, 0), (-.02, -.06, .03), (-.17, -.42, .16), (-.40, .75, -.4))[4 - i]; F = Matrix.Rotation(tilt, 3, 'Y') @ Matrix.Rotation(roll, 3, 'X'); c = Vector(((i - 2) * L, 0, .52 + dz))
        for a, b in ((-.3, .04), (.04, .3)): s.box(c + F @ Vector((0, (a + b) / 2, 0)), (L - .02, b - a - .015, .09), F, slab, .004)
        for sd in (-1, 1): s.box(c + F @ Vector((0, sd * .355, .06)), (L - .02, .1, .24), F, kerb, .006); s.box(c + F @ Vector((0, sd * .355, .185)), (L - .01, .035, .018), F, rune)
    for x, y, h in ((.58, -.2, .46), (.58, .2, .46), (.36, 0, .46), (.3, -.34, .3), (.78, 0, .38), (-.62, .22, .2), (-.5, -.2, .13), (-.3, .3, .1)): s.cyl((x, y, 0), (x, y, h), .16, basalt, 6, None, False)
    boulder(s, (.50, 0, .72), .155); return [s.done(.012, 2)]
def mouth():                                                                                            # swallowed: a giant's face in the ground, its mouth wide open
    g = Sdf((-1, -1.1, -.4), (1, 1.1, 1.3), .02); g.ell((0, 0, .02), (.72, .84, .42), .1); g.ell((0, -.30, .22), (.56, .46, .28), .12); E = [(.44 * math.cos(2 * pi * i / 22), -.30 + .33 * math.sin(2 * pi * i / 22), .47) for i in range(23)]
    for a, b in zip(E, E[1:]): g.cap(a, b, .085, .085, .025)
    g.ell((0, -.30, .52), (.375, .265, .5), .02, True); g.cap((0, .55, .40), (0, .22, .60), .09, .14, .07)
    for x in (-1, 1): g.ell((x * .13, .20, .54), (.085, .08, .07), .04); g.ell((x * .33, .44, .37), (.17, .12, .09), .04); g.cap((x * .12, .62, .43), (x * .52, .60, .33), .07, .06, .05)
    M = Matrix.Rotation(math.radians(30), 4, 'X'); o = g.done(giant, 'mouth', .02); s = Soup('teeth')
    for i, x in enumerate((-.24, -.12, 0, .12, .24)): s.box((x, -.075 - .28 * x * x * 4, .44), (.108, .07, .17), None, bone, .004, .9)
    for x in (-.18, -.06, .06, .18): s.box((x, -.525 + .28 * x * x * 4, .44), (.105, .07, .13), None, bone, .004, .9)
    s.cyl((0, -.30, .20), (0, -.30, .30), .37, dark, 30); u = s.done(.014, 2)
    for q in (o, u): q.data.transform(M); q.data.transform(Matrix.Translation((0, .1, .14)))
    return [o, u]
def chisel():                                                                                           # the chisel, and the boulder in three
    s = Soup('chisel')
    for x in (-1, 1): s.box((x * .56, .06, .58), (.17, .22, 1.16), None, kerb, .01, .86)
    s.box((0, .06, 1.2), (1.42, .27, .17), None, kerb, .012); s.box((0, .06, 1.0), (.27, .2, .26), None, pale, .006)
    V = [(x * .24, .06 + y * .13, .9) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [(x * .24, .06 + y * .012, .36) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    s.add(V, [(3, 2, 1, 0), (4, 5, 6, 7), (4, 0, 1, 5), (5, 1, 2, 6), (6, 2, 3, 7), (7, 3, 0, 4)][::1], pale); s.box((0, .06, .84), (.56, .32, .05), None, rune)
    for p, r in (((-.27, -.22, .16), .155), ((.27, -.20, .16), .155), ((.02, -.50, .16), .155)): boulder(s, p, r)
    for i in range(12): a = R.uniform(0, 6.3); d = R.uniform(.1, .62); s.box((d * math.cos(a), d * math.sin(a) - .12, .02), (.05, .04, .04), Matrix.Rotation(a, 3, 'Z'), kerb, .01)
    return [s.done(.012, 2)]
def nose():
    g = Sdf((-1, -1, -.1), (1, 1, 1.2), .024); g.ell((0, .1, .03), (.72, .62, .28), .1); g.cap((0, .48, .30), (0, -.12, .62), .13, .19, .1); g.ell((0, -.2, .56), (.22, .21, .21), .08)
    for x in (-1, 1): g.ell((x * .22, -.12, .46), (.15, .17, .15), .06); g.ell((x * .13, -.36, .42), (.075, .13, .085), .02, True)
    return [g.done(giant, 'nose', .02)]
def mushroom():
    g = Sdf((-1, -1, -.1), (1, 1, 1.3), .026); g.cap((0, 0, 0), (0, 0, .4), .2, .15, .05); g.ell((0, 0, .66), (.56, .56, .42), .05); o = g.done(bone, 'puff', .03); s = Soup('spots')
    for i in range(26): t = i * 2.4; e = .15 + 1.05 * i / 26; s.ball((.55 * math.sin(e) * math.cos(t), .55 * math.sin(e) * math.sin(t), .67 + .41 * math.cos(e)), .055, bark, 8, 6, (1, 1, .6))
    for a in (0.6, 2.9, 4.4): s.cyl((.5 * math.cos(a), .5 * math.sin(a), 0), (.5 * math.cos(a), .5 * math.sin(a), .16), .045, bone, 10); s.ball((.5 * math.cos(a), .5 * math.sin(a), .22), .12, bone, 12, 8, (1, 1, .75))
    return [o, s.done()]
def beast():
    g = Sdf((-1, -1, -.1), (1, 1, 1.2), .026); g.ell((0, .05, .50), (.42, .44, .40), .05); g.ell((0, -.32, .44), (.23, .18, .19), .08)
    for x in (-1, 1):
        for y in (-.18, .28): g.cap((x * .27, y, .3), (x * .34, y - .04, .07), .12, .10, .05)
        g.cap((x * .15, -.28, .62), (x * .24, -.22, .80), .05, .03, .04)
    o = g.done(mossy, 'beast', .05); s = Soup('eyes')
    for x in (-1, 1): s.ball((x * .1, -.475, .50), .042, rune, 12, 8)
    return [o, s.done()]
def flag(s, r=.42, h=.12, p=(0, 0, 0)):
    p = Vector(p); s.cyl(p, p + Vector((0, 0, h)), r, slab, 28, r * .95, False); q = Soup('x'); ring(q, r * .74, h - .005, rune, .028, .02); s.add([p + Vector(v) for v in q.v], q.f, rune)
    for x0, y0, x1, y1 in ((-.13, -.2, -.13, .2), (.13, -.2, .13, .2), (-.13, 0, .13, 0)): k = r / .42; s.box(p + Vector(((x0 + x1) / 2 * k, (y0 + y1) / 2 * k, h + .004)), ((abs(x1 - x0) + .035) * k, (abs(y1 - y0) + .035) * k, .02), None, rune)
def b_round(): s = Soup('b'); flag(s); return [s.done(.012, 2)]
def b_bar(): s = Soup('b'); s.box((0, 0, .06), (1.12, .34, .12), None, slab, .006); s.box((0, 0, .125), (.94, .045, .02), None, rune); [s.box((x, 0, .125), (.04, .2, .02), None, rune) for x in (-.47, .47)]; return [s.done(.02, 2)]
def b_slide(): s = Soup('b'); [s.box((0, y, .05), (1.24, .09, .12), None, kerb, .006) for y in (-.27, .27)]; [s.box((x, 0, .05), (.09, .62, .12), None, kerb, .006) for x in (-.6, .6)]; s.box((0, 0, .01), (1.16, .5, .03), None, carved); flag(s, .22, .12, (.26, 0, .02)); return [s.done(.012, 2)]
def fixed(): s = Soup('f'); s.box((0, 0, .42), (.5, .26, .84), None, kerb, .02, .8); [s.box((0, -.125 + .02 * i, .35 + .18 * i), (.2, .03, .035), None, rune) for i in (0, 1)]; return [s.done(.03, 2)]
ITEM, made = dict(road=road, mouth=mouth, chisel=chisel, nose=nose, mushroom=mushroom, beast=beast, b_round=b_round, b_bar=b_bar, b_slide=b_slide, fixed=fixed), {}
def put(name, p, rot=0, sc=1.0, tray=True):
    if name not in made: made[name] = ITEM[name](); [bpy.context.scene.collection.objects.unlink(o) for o in made[name]]
    M = Matrix.Translation(Vector(p) + Vector((0, 0, .1 * sc if tray else 0))) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(sc, 4)
    for o in made[name]: c = o.copy(); link(c); c.matrix_world = M
    if tray: s = Soup('tray'); s.cyl((0, 0, 0), (0, 0, .1), .86, kerb, 10, .82, False); o = s.done(.02, 2); o.matrix_world = Matrix.Translation(Vector(p)) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Scale(sc, 4)

# ---- small signs for a trap or a button: strokes on a 1 x 1 square
SIGN = dict(road=((-.45, .1, -.1, .1), (.0, .02, .16, -.12), (.24, -.2, .3, -.42), (-.45, -.12, -.2, -.12)), chisel=((-.2, .45, .2, .45), (-.2, .45, 0, -.1), (.2, .45, 0, -.1), (-.35, -.35, -.15, -.35), (.15, -.35, .35, -.35)),
            nose=((0, .45, -.25, -.15), (-.25, -.15, .15, -.2), (.25, -.05, .45, .05), (.25, -.25, .45, -.35)), mushroom=((-.4, .05, .4, .05), (-.4, .05, -.2, .38), (.4, .05, .2, .38), (-.2, .38, .2, .38), (0, .05, 0, -.4)),
            mouth=((-.42, .05, -.2, .3), (-.2, .3, .2, .3), (.2, .3, .42, .05), (.42, .05, .2, -.25), (.2, -.25, -.2, -.25), (-.2, -.25, -.42, .05), (-.1, .3, 0, .12), (0, .12, .1, .3)), beast=((-.3, -.3, -.3, .1), (.3, -.3, .3, .1), (-.3, .1, .3, .1), (-.3, .1, -.42, .38), (.3, .1, .42, .38), (-.1, -.1, -.1, -.14), (.1, -.1, .1, -.14)),
            b_round=tuple((.36 * math.cos(a), .36 * math.sin(a), .36 * math.cos(a + pi / 4), .36 * math.sin(a + pi / 4)) for a in [i * pi / 4 for i in range(8)]), b_bar=((-.45, 0, .45, 0), (-.45, -.2, -.45, .2), (.45, -.2, .45, .2)), b_slide=((-.45, .2, .45, .2), (-.45, -.2, .45, -.2), (.05, -.1, .3, .1), (.05, .1, .3, -.1)))
def sign(s, name, o, F, size, m, w=.05):
    """o: the middle, F: its axes (x right, y up, z out)"""
    for x0, y0, x1, y1 in SIGN[name]:
        a = math.atan2(y1 - y0, x1 - x0); s.box(Vector(o) + F @ Vector(((x0 + x1) / 2 * size, (y0 + y1) / 2 * size, 0)), (math.hypot(x1 - x0, y1 - y0) * size + w * .7, w, .03), F @ Matrix.Rotation(a, 3, 'Z'), m)
def text(t, p, size, m, rx=60, rz=0):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = .02; c.align_x = 'CENTER'; c.align_y = 'CENTER'
    f = 'C:/Windows/Fonts/georgiab.ttf'
    if os.path.exists(f): c.font = bpy.data.fonts.load(f, check_existing=True)
    o = bpy.data.objects.new('t', c); o.location = p; o.rotation_euler = (math.radians(rx), 0, math.radians(rz)); c.materials.append(m); link(o)
def price(p, n=150, sc=1.0, rx=62):
    s = Soup('coin'); q = Matrix.Rotation(math.radians(rx), 3, 'X'); c = Vector(p) + Vector((-.50 * sc, 0, 0)); s.cyl(c - q @ Vector((0, 0, .03)), c + q @ Vector((0, 0, .03)), .17 * sc, gold, 24, None, False); s.done(.01, 2); text(str(n), Vector(p) + Vector((.12 * sc, 0, 0)), .46 * sc, gold, rx)
def arrow(P, r=.05, both=False):
    s = Soup('arrow'); P = [Vector(p) for p in P]
    for a, b in zip(P, P[1:]): s.cyl(a, b, r, white, 12, None, True, False); s.ball(b, r, white, 12, 6)
    for a, b in ((P[-2], P[-1]),) + (((P[1], P[0]),) if both else ()): d = (b - a).normalized(); s.cyl(b, b + d * r * 5.5, r * 2.7, white, 20, .002)
    o = s.done(); o.visible_shadow = False
def arc(c, r, a0, a1, z, n=16, ry=None): return [(c[0] + r * math.cos(a0 + (a1 - a0) * i / n), c[1] + (ry or r) * math.sin(a0 + (a1 - a0) * i / n), z(i / n) if callable(z) else z) for i in range(n + 1)]

# ---- the ledge it all stands on
def bump(x, y): return .06 * math.sin(x * 1.1 + 1) * math.cos(y * 1.5) + .035 * math.sin(x * 2.7 + y * 2.1)
def ledge(hx, hy, flat=()):
    n = 90; s = Soup('ledge'); V = []
    for i in range(n + 1):
        for j in range(n + 1): x, y = -hx + 2 * hx * i / n, -hy + 2 * hy * j / n; V.append((x, y, bump(x, y) - .03 + R.uniform(-.012, .012)))
    s.add(V, [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)], ground, True); s.box((0, 0, -.42), (2 * hx, 2 * hy, .7), None, ground); s.done()
    s = Soup('rim')
    for a, b, k in (((-hx, -hy), (hx, -hy), 0), ((-hx, hy), (hx, hy), 0), ((-hx, -hy), (-hx, hy), 1), ((hx, -hy), (hx, hy), 1)):
        L = 2 * (hy if k else hx); m = round(L / .62)
        for i in range(m): t = (i + .5) / m; p = Vector((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -.36)); s.box(p, ((.3, L / m - .03) if k else (L / m - .03, .3)) + (.86 + R.uniform(-.05, .05),), None, kerb, .012)
    s.done(.03, 2); s = Soup('table'); [s.box((0, i * 1.3, -1), (90, 1.28, .4), None, wood) for i in range(-9, 45)]; s.done(.02)
    s = Soup('grass')
    for _ in range(int(hx * hy * 70)):
        x, y = R.uniform(-hx + .2, hx - .2), R.uniform(-hy + .2, hy - .2)
        if any(math.hypot(x - a, y - b) < r for a, b, r in flat): continue
        z = bump(x, y) - .04
        for j in range(3): an = R.uniform(0, 6.3); h = R.uniform(.05, .13); dx, dy = math.cos(an), math.sin(an); w = .016; s.add([(x - dy * w, y + dx * w, z), (x + dy * w, y - dx * w, z), (x + dx * .05, y + dy * .05, z + h)], [(0, 1, 2)], ground)
    s.done()
def tree(x, y, h, z=None):
    s = Soup('tree'); z = bump(x, y) if z is None else z; s.cyl((x, y, z - .05), (x, y, z + h * .3), .03, bark, 6)
    for j in range(4): b = z + h * (.14 + .2 * j); s.cyl((x, y, b), (x, y, b + h * .32), h * (.27 - .055 * j), pine, 9, .004, False, False)
    s.done()
def lights(k=1.0): world((.5, .45, .42), .42); light('AREA', (-5, -5, 8), (0, 0, .5), 1150 * k, (1, .86, .68), 2.2); light('AREA', (7, 3, 6), (0, 0, .5), 420 * k, (.55, .72, 1), 4); light('AREA', (0, 7, 5), (0, 0, 1), 380 * k, (1, .9, .7), 4)
def shot(loc, at, lens): render(f'{OUT}/selector-{WHICH}.png', loc, at, lens, (1400, 1000), 48, 11)

# 1: the tunnels. Flick, and the next trap rides out of one tunnel, up onto the stand; the last one rides into the other
def tunnels():
    ledge(4.3, 2.5, [(0, -.6, 1.5), (-1.6, .3, .8), (1.6, .3, .8), (-2.9, 1.2, 1.5), (2.9, 1.2, 1.5)])
    path = np.array([(x * 3.3, -.62 + 2.0 * abs(x) ** 1.45, .10 + .52 * max(0, 1 - (abs(x) / .62)) ** .8 if abs(x) < .62 else .10) for x in np.linspace(-1, 1, 61)]); K = resample(path, .3); s = Soup('rail')
    for a, b in zip(K[:-1], K[1:]):
        F = frame(a, b); m = (Vector(a) + Vector(b)) / 2; L = (Vector(b) - Vector(a)).length
        if math.hypot(m.x, m.y + .62) < .95: continue
        s.box(m + F @ Vector((0, 0, -.06)), (L - .02, 1.02, .16), F, slab, .008); s.box(m + F @ Vector((0, 0, .022)), (L + .01, .10, .012), F, carved)
        for sd in (-1, 1): s.box(m + F @ Vector((0, sd * .56, -.01)), (L - .02, .12, .24), F, kerb, .008)
    s.done(.014, 2)
    for q in (-1, 1):
        d = Vector((-q * .70, -.71, 0)); c = Vector((q * 2.95, 1.25, 0)); g = Sdf((-1.9, -1.7, -.3), (1.9, 1.7, 2.6), .045)
        g.ell((0, .12, .5), (1.45, 1.2, 1.45), .2); g.ell((q * .7, .3, .3), (.95, 1.0, 1.0), .3); g.ell((-q * .75, .55, .2), (.8, .8, .85), .3); g.cap((-.0, 0, .56), tuple(d * 2.4 + Vector((0, 0, .56))), .80, .80, .04, True); g.cap((0, 0, .1), tuple(d * 2.4 + Vector((0, 0, .1))), .76, .76, .04, True)
        o = g.done(mossy, 'hill', .10); o.location = c; F = Matrix((Vector((0, 0, 1)).cross(d), Vector((0, 0, 1)), d)).transposed(); s = Soup('arch'); f = c + d * .93
        for i in range(9): a = pi * (-.06 + 1.12 * i / 8); s.box(f + F @ Vector((.90 * math.cos(a), .60 + .90 * math.sin(a), 0)), (.26, .335, .5), F @ Matrix.Rotation(a, 3, 'Z'), kerb, .015); s.box(f + F @ Vector((.90 * math.cos(a), .60 + .90 * math.sin(a), .26)), (.05, .26, .02), F @ Matrix.Rotation(a, 3, 'Z'), rune)
        s.cyl(c + d * .1 + Vector((0, 0, .56)), c - d * .05 + Vector((0, 0, .56)), 1.0, dark, 24); s.done(.02, 2)
    s = Soup('podium'); c = Vector((0, -.62, 0))
    for r, z0, z1, m in ((1.22, -.1, .2, kerb), (1.06, .2, .42, pale), (.93, .42, .62, kerb)): s.cyl(c + Vector((0, 0, z0)), c + Vector((0, 0, z1)), r, m, 14, r * .985, False)
    o = s.done(.03, 2); q = Soup('glow'); ring(q, .885, .615, rune, .022, .02, 56); q.done().location = c
    put('road', (0, -.62, .62), .35, 1.0); put('mouth', (-2.03, .42, .13), -.5, .84); put('chisel', (2.03, .42, .13), .5, .84); price((0, -1.80, .16), 150, 1.0, 72)
    arrow(arc((0, -.40), 2.2, pi * 1.25, pi * 1.73, .16, 18, 1.95), .05)
    for x, y, h in ((-4.0, -.2, .9), (-3.7, .15, .7), (3.9, -.3, .85), (-3.2, 1.3, .9), (3.4, 1.5, .8), (.2, 1.9, .95), (-.5, 2.1, .75), (.9, 2.1, .7)): tree(x, y, h, 1.75 if abs(x) in (3.2, 3.4) else None)
    lights(); shot((0, -8.6, 5.6), (0, .1, .55), 46)
# 2: the turning column: three rings, turned like a lock. What stands on top is what you get
def column():
    ledge(3.5, 2.5, [(0, 0, 1.9)]); s = Soup('base'); s.cyl((0, 0, -.1), (0, 0, .22), 1.72, kerb, 16, 1.66, False)
    names = ['mouth', 'nose', 'road', 'mushroom', 'chisel', 'beast', 'road', 'nose', 'mushroom']; buttons = ['b_round', 'b_bar', 'b_slide'] * 3
    for z0, z1, r, who, on, off in ((.26, .94, 1.5, buttons, 1, .0), (.99, 1.75, 1.34, names, 0, .0)):
        n = 9; V = [(r * k * math.cos(2 * pi * (i + .5) / n - pi / 2), r * k * math.sin(2 * pi * (i + .5) / n - pi / 2), z) for z, k in ((z0, .985), (z0 + .05, 1), (z1 - .05, 1), (z1, .985)) for i in range(n)]
        s.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(3 * n, 4 * n))], pale)
        for i in range(n):
            a = 2 * pi * i / n - pi / 2; d = Vector((math.cos(a), math.sin(a), 0)); F = Matrix((Vector((0, 0, 1)).cross(d), Vector((0, 0, 1)), d)).transposed(); hot = i == 0; o = d * (r * math.cos(pi / n) + .003) + Vector((0, 0, (z0 + z1) / 2)); sign(s, (['mouth'] + names[1:])[i] if who is names else buttons[i], o, F, .56, rune if hot else carved, .06)
    s.cyl((0, 0, 1.75), (0, 0, 1.92), 1.2, kerb, 16, 1.16, False)
    for x in (-1, 1):                                                                                   # two stones in front point at the signs that count
        s.box((x * .74, -1.66, .86), (.17, .2, 1.72), None, kerb, .012, .85)
        for z in (.62, 1.38): p = Vector((x * .60, -1.70, z)); s.add([p + Vector(v) for v in ((x * .07, 0, .09), (x * .07, 0, -.09), (-x * .08, 0, 0), (x * .07, .06, .09), (x * .07, .06, -.09), (-x * .08, .06, 0))], [(0, 1, 2), (5, 4, 3), (0, 2, 5, 3), (1, 4, 5, 2), (0, 3, 4, 1)], rune)
    s.done(.02, 2); put('mouth', (0, 0, 1.92), 0, 1.2, False); price((0, -2.0, .30), 150, 1.0, 66)
    arrow(arc((0, 0), 1.80, pi * 1.68, pi * 1.96, 1.40), .05); arrow(arc((0, 0), 1.95, pi * 1.31, pi * 1.04, .62), .05)
    for x, y, h in ((-2.9, 1.4, 1.1), (-2.5, 1.9, .8), (2.8, 1.6, 1.0), (3.0, .9, .7), (-3.0, -1.6, .6), (2.2, 2.0, .8)): tree(x, y, h)
    lights(); shot((.7, -8.4, 5.6), (0, 0, 1.12), 45)
# 3: the mixing bowl: drop in a button pebble and a trap pebble, and the finished trap comes up
def bowl():
    ledge(4.1, 2.7, [(0, .15, 1.6)] + [(-2.9, y, .55) for y in (-1.4, -.2, 1.0)] + [(2.9, 0, 1.6)]); g = Sdf((-2, -2, -.3), (2, 2, 1.6), .04); g.ell((0, 0, .35), (1.48, 1.48, .88), .1); g.ell((0, 0, 1.25), (1.32, 1.32, .92), .05, True); g.ell((0, 0, 2.05), (3, 3, 1.05), .06, True)
    o = g.done(giant, 'bowl', .05); o.location = (0, .15, 0); s = Soup('rim'); s.cyl((0, .15, .3), (0, .15, .62), 1.1, water, 40, None, False)
    for i in range(16): a = 2 * pi * i / 16; F = Matrix.Rotation(a, 3, 'Z'); s.box(Vector((0, .15, .95)) + F @ Vector((1.33, 0, 0)), (.05, .2, .03), F, rune)
    s.cyl((0, .15, .3), (0, .15, .98), .52, kerb, 12, .62, False); s.done(.015, 2); put('chisel', (0, .15, .98), 0, 1.0, False)
    def pebble(name, x, y, z=None, hot=False, tilt=0):
        s = Soup('pebble'); s.ball((0, 0, 0), .44, pale, 28, 16, (1, .92, .52)); o = s.done(); t = Soup('sign'); sign(t, name, (0, 0, .222), Matrix.Identity(3), .46, rune if hot else carved, .055); u = t.done(); up = z is not None; z = bump(x, y) + .16 if z is None else z
        for q in (o, u): q.location = (x, y, z); q.rotation_euler = (tilt + .16, 0, 0)
        if not up: d = Soup('dish'); d.cyl((x, y, z - .3), (x, y, z - .07), .58, kerb, 12, .56, False); d.done(.02, 2)
    for i, nme in enumerate(('b_round', 'b_bar', 'b_slide')): pebble(nme, -2.95, 1.15 - 1.22 * i)
    for i, nme in enumerate(('road', 'mouth', 'nose', 'mushroom', 'beast')): pebble(nme, (2.35, 3.4)[i % 2], (1.35, 1.35, .1, .1, -1.15)[i])
    pebble('chisel', 1.35, -1.32, 1.35, True, .35); pebble('b_round', -1.35, -1.32, 1.35, True, .35); s = Soup('free'); s.cyl((3.4, -1.15, -.1), (3.4, -1.15, .1), .58, kerb, 12, .56, False); s.cyl((3.4, -1.15, .1), (3.4, -1.15, .11), .44, carved, 24); s.done(.02, 2)
    for q in (-1, 1): arrow([(q * (1.2 - .75 * t), -1.15 + .72 * t, 1.72 + .55 * math.sin(pi * min(1, t * .8 + .1)) - .55 * t * t) for t in np.linspace(0, 1, 12)], .045)
    price((0, -1.72, .12), 150, 1.05, 60)
    for x, y, h in ((-3.7, 2.2, .9), (-1.9, 2.3, .8), (-1.5, 2.45, 1.0), (1.4, 2.4, .9), (3.8, 2.3, .8)): tree(x, y, h)
    lights(); shot((0, -8.4, 6.5), (0, .0, .55), 45)
# 4: the opening hill: lift its top and floors of traps come up out of the ground, everything in sight at once
def hill():
    ledge(3.7, 2.9, [(0, 0, 2.7)]); s = Soup('floors'); s.cyl((0, 0, 0), (0, 0, 4.6), .30, basalt, 6, None, False)
    F_ = ((2.62, .0, ('road', 'mouth', 'chisel', 'nose', 'mushroom', 'beast', 'road', 'mouth'), .78, 1.88), (1.92, 1.72, ('nose', 'beast', 'mushroom', 'road', 'chisel', 'mouth', 'nose'), .62, 1.36), (1.22, 3.2, ('b_round', 'b_bar', 'b_slide', 'b_round', 'b_bar'), .5, .80))
    for r, z, who, sc, rr in F_:
        s.cyl((0, 0, z), (0, 0, z + .16), r * .97, kerb, 20, r, False); q = Soup('g'); ring(q, r - .09, z + .155, rune, .02, .02, 64); q.done(); s.cyl((0, 0, z - .22), (0, 0, z), r * .45, basalt, 12, r * .7, False)
        for i, nme in enumerate(who): a = -pi / 2 + 2 * pi * (i + (.5 if r > 2.5 else 0)) / len(who); put(nme, (rr * math.cos(a), rr * math.sin(a), z + .16), a + pi / 2, sc)
    s.done(.02, 2); g = Sdf((-1.7, -1.7, -.3), (1.7, 1.7, 1.6), .04); g.ell((0, 0, .05), (1.38, 1.38, .72), .1); g.ell((.35, .3, .35), (.7, .7, .5), .2); g.ell((0, 0, -.62), (3, 3, .6), .04, True); o = g.done(mossy, 'top', .07); o.location = (0, 0, 4.55)
    for x, y, h, z in ((-.55, .1, .85, 5.05), (.45, .35, 1.0, 5.32), (-.1, .5, .75, 5.2), (.75, -.25, .6, 5.0), (-.2, -.55, .55, 5.0)): tree(x, y, h, z)
    for x, y, h in ((-3.3, 2.0, .9), (3.2, 2.2, 1.0), (3.35, -2.4, .6), (-3.3, -2.3, .7)): tree(x, y, h)
    arrow([(-2.45, -.2, 2.6), (-2.45, -.2, 4.3)], .06); arrow(arc((0, 0), 2.95, pi * 1.60, pi * 1.85, .62), .055, True)
    lights(1.35); shot((0, -12.6, 8.2), (0, 0, 2.55), 43)
# 5: the giant's hand: it holds one trap out to you. Swipe over it and it closes; it opens again with the next
def palm():
    ledge(3.6, 2.6, [(.6, .2, 1.9)]); g = Sdf((-2.0, -2.9, -.5), (2.0, 3.0, 3.0), .036); z = 1.25
    g.cap((0, 2.2, -.3), (0, 1.35, z - .22), .60, .46, .1); g.ell((0, .15, z - .14), (1.02, 1.12, .36), .25); g.ell((-.62, .75, z), (.40, .62, .30), .2); g.ell((.70, .55, z - .02), (.32, .68, .28), .2); g.ell((0, .1, z + .40), (.80, .86, .30), .12, True)
    for i, (x, l) in enumerate(((-.74, 1.02), (-.25, 1.18), (.25, 1.10), (.71, .86))):
        a = (x, -.62 + .10 * abs(x), z - .02); b = (x * 1.22, -.72 - l * .62, z + .10); c = (x * 1.32, -.76 - l * 1.12, z + .34); d = (x * 1.34, -.74 - l * 1.36, z + .70); g.cap(a, b, .235, .205, .09); g.cap(b, c, .215, .185, .03); g.cap(c, d, .190, .145, .03)
    g.cap((-.85, .95, z - .02), (-1.38, .30, z + .22), .29, .235, .12); g.cap((-1.38, .30, z + .22), (-1.46, -.26, z + .62), .235, .165, .04); o = g.done(mossy_hand, 'hand', .05); t = math.radians(-66); H = Matrix.Translation((.45, .15, 0)) @ Matrix.Rotation(t, 4, 'Z'); o.matrix_world = H
    P = H @ Vector((0, .1, 0)); s = Soup('w'); s.cyl((P.x, P.y, z), (P.x, P.y, z + .17), .80, kerb, 14, .78, False); s.done(.02, 2); put('road', (P.x, P.y, z + .17), .12, 1.1, False)
    q = Soup('cuff'); w = H @ Vector((0, 2.0, 0))
    for i in range(12): a = 2 * pi * i / 12; q.box((w.x + .80 * math.cos(a), w.y + .80 * math.sin(a), .1), (.4, .34, .42 + R.uniform(0, .2)), Matrix.Rotation(a, 3, 'Z'), kerb, .03)
    q.done(.03, 2); arrow([(P.x + 1.5 - 3.0 * t, P.y - .2, 3.0 + .3 * math.sin(pi * t)) for t in np.linspace(0, 1, 14)], .055); price((1.5, -1.75, .24), 150, 1.05, 62)
    for i, nme in enumerate(('b_round', 'b_bar', 'b_slide')): put(nme, (-2.75 + 1.05 * i, -1.75, .02), 0, .56)
    for x, y, h in ((-3.0, 1.6, 1.1), (-2.5, 2.1, .8), (-3.1, .4, .7), (1.2, 2.2, 1.0), (.5, 2.25, .8), (3.1, -1.5, .7)): tree(x, y, h)
    lights(); shot((0, -8.2, 7.2), (0, .1, .95), 47)
mossy_hand = mat('mh', (0.30, 0.29, 0.26), 0.9, noise=(0.17, 0.17, 0.155), bump=0.8, bscale=5, moss=MOSS, mossy=-0.02)
[tunnels, column, bowl, hill, palm][int(WHICH) - 1]()
