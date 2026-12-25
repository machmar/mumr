# Concept pictures of three looks for the ramp, in the Sleeping giants look (../../STYLE.md), each on a piece of road with a boulder going over it. A look reference, not game models. 1 unit = 1 cm.
#   py -3 desk.py --name ramp blender ../art/concept/ramps.py --get ../art/ramp-1.png ../art/ramp-2.png ../art/ramp-3.png -- apps/tumblekeep/art 1 2 3      (from ../../models; PCT=50 is half size)
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', '..', 'models')]
os.environ['CYCLES'] = '1'; sys.argv = [a for a in sys.argv if not a.startswith('desk:')]; i_ = sys.argv.index('--') + 2; sys.argv, TODO = sys.argv[:i_ + 1], sys.argv[i_ + 1:]
exec(open(os.path.join(HERE, 'blocks.py'), encoding='utf8').read().split('# ---- the five looks')[0])          # (its materials, and shapes as fields on a grid)
import addon_utils; addon_utils.enable('cycles'); import desk_blender
blue = mat('blue', BLUE, .5, emit=BLUE, es=2.4); dash = mat('dash', (.95, .95, .9), .6, emit=(1, 1, .95), es=1.6)
giant = mat('giant', (.30, .295, .27), .9, noise=(.19, .185, .17), bump=.55, bscale=5, moss=MOSS, mossy=-.10); skin = mat('skin', (.36, .35, .32), .9, noise=(.24, .235, .215), bump=.5, bscale=5)
ghost = bpy.data.materials.new('ghost'); ghost.use_nodes = True; n_, l_ = ghost.node_tree.nodes, ghost.node_tree.links; p_ = next(x for x in n_ if x.type == 'BSDF_PRINCIPLED'); p_.inputs['Base Color'].default_value = (.55, .53, .48, 1); p_.inputs['Alpha'].default_value = .30
HALF, WALL = 4.0, 2.5

def road(y0=0, z0=0, x0=-17, x1=17, line=warm, gap=None, seed=3):
    """a stretch of road from left to right, its floor at z0; gap: from where to where its slabs are left out"""
    r = random.Random(seed); s = Soup('road'); x = x0
    while x < x1:
        L = r.uniform(2.4, 3.3); cut = r.uniform(-.7, .7)
        if not (gap and x + L > gap[0] and x < gap[1]):
            for a, b in ((-HALF, cut), (cut, HALF)): s.box((x + L / 2, y0 + (a + b) / 2, z0 - .5), (L - .09, b - a - .09, 1), None, slab, .03)
        for e in (-1, 1): s.box((x + L / 2, y0 + e * (HALF + .5), z0 + .5), (L - .07, 1, 2 * WALL - 1), None, kerb, .04); s.box((x + L / 2, y0 + e * (HALF + .5), z0 + WALL + .01), (L + .02, .26, .08), None, line)
        x += L
    s.done(.06, 2)
    t = Soup('under'); [t.box((x_, y0, z0 - 5.5 - r.uniform(0, .6)), (2.2, 9.4, 8.6), None, basalt, .1) for x_ in np.arange(x0, x1, 2.35)]; t.done(.1, 1)
def boulder(at, solid=True, turn=0.):
    b = Soup('boulder'); b.ball(at, 1.5, kerb if solid else ghost, 40, 24)
    for ax in (Vector((1, .3, .5)), Vector((-.4, 1, .3))) if solid else ():
        q = Quaternion((0, 1, 0), turn) @ ax.normalized().to_track_quat('Z', 'Y'); n = 40; V = [Vector(at) + q @ Vector((1.5 * a * math.cos(2 * pi * i / n), 1.5 * a * math.sin(2 * pi * i / n), 1.5 * h)) for a, h in ((1, -.08), (1.02, -.08), (1.02, .08), (1, .08)) for i in range(n)]
        b.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], hot, True)
    b.done()
def dots(P, step=.62, r=.11):
    s = Soup('dots'); [s.ball(tuple(p), r, dash, 10, 6) for p in resample(np.array(P, float), step)]; s.done()
def fly(a, b, up, n=60):
    """the way from a to b through the air, `up` over the higher of the two"""
    a, b = np.array(a, float), np.array(b, float); top = max(a[2], b[2]) + up; k1, k2 = math.sqrt(top - a[2]), math.sqrt(top - b[2]); f = np.linspace(0, 1, n)[:, None]; h = (k1 + k2) * f[:, 0] - k1; P = a + (b - a) * f; P[:, 2] = top - h ** 2; return P
def bits(at, n, spread, seed=1, m=None):
    r = np.random.default_rng(seed); s = Soup('bits')
    for _ in range(n): k = r.uniform(.07, .26); d = r.normal(size=3) * spread; s.box((at[0] + d[0], at[1] + d[1], at[2] + abs(d[2])), (k, k * .8, k * .7), Quaternion(r.normal(size=4)).normalized().to_matrix(), m or skin, k * .15)
    s.done(.01, 1)
def lit(g, F, d, deep=.13):
    """lines of light cut into F: where d < 0"""
    return np.maximum(F, -np.maximum(d, -(F + deep))), np.maximum(np.maximum(d - .012, F + deep - .06), -(F + deep + .05))
def lines(g, L, w):
    """how far from lines drawn on it from above ((x, y), ...)"""
    d = np.full(g.X.shape, 9, np.float32)
    for l in L:
        for a, b in zip(l, l[1:]): v = np.array(b, float) - a; h = np.clip(((g.X - a[0]) * v[0] + (g.Y - a[1]) * v[1]) / max(v @ v, 1e-9), 0, 1); d = np.minimum(d, np.hypot(g.X - a[0] - h * v[0], g.Y - a[1] - h * v[1]))
    return d - w

if W == 1:                                                                                              # a slab of the road, lifted by a fist under it: up and over
    NAME = 'The fist under the slab'; road(x1=22, gap=(-2.4, 2.2)); L, Z = 7.0, 2.3; g = Grid(7.4, 4.6, 4.2); a = math.atan2(Z, L); x, z = g.X + L / 2, g.Z
    u, v = x * math.cos(a) + z * math.sin(a), z * math.cos(a) - x * math.sin(a); half = L / math.cos(a) / 2; q = [np.abs(u - half) - half + .10, np.abs(g.Y + .02) - 3.80, np.abs(v + .36) - .28]; S = np.sqrt(sum(np.maximum(i, 0) ** 2 for i in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - .09
    S = S + g.noise(.8, 3) * .05 + g.noise(.3, 4) * .02
    for c, w in (((3.5, -3.9), .55), ((3.7, 3.1), .35), ((-.4, 3.95), .4)): S = np.maximum(S, -(np.hypot(g.X - c[0], g.Y - c[1]) - w - g.noise(.4, 8) * .15))                                # (chips off its edge)
    S, glow = lit(g, S, lines(g, [[(-1.9, -1.5), (-.5, 0), (-1.9, 1.5)], [(-.1, -1.9), (1.7, 0), (-.1, 1.9)]], .11)); mesh(g, np.maximum(S, -g.Z - .1), light_, (0, 0, 0)); mesh(g, glow, blue, (0, 0, 0))
    F = np.full(g.X.shape, 9, np.float32)
    for i, y in enumerate((-2.75, -.95, .85, 2.6)):                                                      # (four fingers under its edge, their knuckles before it)
        k = .12 * (i in (1, 2)); f = smin(cap(g, (6.3 + k, y * 1.06, -.45), (5.3 + k, y * 1.04, .95 + k), .74, .78), cap(g, (5.3 + k, y * 1.04, .95 + k), (3.0, y, 1.15), .74, .64), .10); f = smin(f, ell(g, (5.35 + k, y * 1.04, 1.12 + k), (.82, .86, .70)), .10)
        for c in (3.95, 4.2): f = np.maximum(f, -np.maximum(np.abs(g.X - c - .06 * np.sin(g.Y * 3)) - .035, -(f + .09)))                               # (creases)
        F = np.minimum(F, f)
    F = smin(F, cap(g, (.6, -3.35, .15), (2.5, -3.45, 1.05), .55, .46), .2); F = np.maximum(F + g.noise(.6, 11) * .06, S + .02 - 9 * (g.X > 3.45)); F = np.maximum(F, np.where(g.X < 3.45, v + .62, -9))
    mesh(g, np.maximum(F, -g.Z - .1), giant, (0, 0, 0)); bits((6.6, 0, .1), 26, 1.0, 2)
    way = fly((L / 2 - .3, 0, Z + 1.45), (15.0, 0, 1.5), 4.2); boulder((-11, 0, 1.5)); [boulder(tuple(way[i]), False) for i in (6, 20, 44)]; boulder(tuple(way[31]), True, 2.2); dots([(-9.3, 0, 1.5), (-3.6, 0, 1.6), tuple(way[0])]); dots(way); bits((15, 0, .1), 40, 1.1, 5, light_)
    CAM, AT = (15, -27, 25), (3.6, 0, 2.2)
if W == 2:                                                                                              # a shoulder that has pushed up through the road, leaning to one side: into the wall
    NAME = 'The shoulder'; road(gap=(-2.6, 2.4)); g = Grid(5.6, 4.6, 5.2); t = np.clip((g.X + 4.8) / 7.6, 0, 1); t = t * t * (3 - 2 * t); lean = np.clip((g.Y + 3.9) / 7.6, 0, 1); top = t * (.25 + 2.9 * lean ** 1.25) - .1; back = np.clip((g.X - 2.6) / 2.4, 0, 1); top = top * (1 - back ** 2) - .5 * back ** 3
    F = (g.Z - top) * .8; F = np.maximum(F, np.abs(g.Y) - 3.88); F = smin(F, ell(g, (2.5, 2.5, 1.9), (1.9, 1.45, 1.7)), .5); F = smin(F, cap(g, (-3.4, 3.2, .1), (1.8, 2.9, 2.35), .42, .75), .5)       # (the ball of the shoulder, the collar bone)
    for k in range(3): c = np.abs(np.hypot(g.X - 2.6, g.Y - 3.2) - (2.35 + .85 * k)) - .05; F = np.maximum(F, -np.maximum(c, -(F + .10)))                                                 # (folds round it)
    F = np.maximum(F, np.abs(g.Y) - 3.92) + g.noise(.9, 5) * .07 + g.noise(.3, 6) * .025; F, glow = lit(g, F, lines(g, [[(-2.6, .9), (.3, .5), (1.7, -2.6)], [(.55, -2.0), (1.7, -2.6), (2.35, -1.5)]], .12)); F = np.maximum(F, -g.Z - .15)
    m = mat('mossy2', (.30, .295, .27), .9, noise=(.19, .185, .17), bump=.55, bscale=5, moss=MOSS, mossy=.06, bare=[((-1.4, -1.6, .8), 2.5)]); mesh(g, F, m, (0, 0, 0)); mesh(g, glow, blue, (0, 0, 0)); s = Soup('rubble'); r = np.random.default_rng(4)
    for e, y in [(-4.8, y) for y in np.arange(-3.3, 3.8, 1.3)] + [(4.4, y) for y in np.arange(-3.3, 3.8, 1.1)]: k = r.uniform(.4, .9); s.box((e + r.uniform(-.2, .2), y, .02), (k, k * 1.3, .35), Quaternion((r.uniform(.8, 1), *(r.normal(size=3) * .18))).normalized().to_matrix(), slab, .06)
    s.done(.05, 1); P = np.array([(-9.3, .4, 1.5), (-4.8, .4, 1.55), (-2.2, .35, 2.25), (.4, -.3, 2.75), (2.3, -1.3, 2.7), (4.6, -2.4, 1.6)]); boulder((-11, .4, 1.5)); boulder((-1.0, .15, 2.62), False); boulder((2.0, -1.1, 2.75), False); boulder((4.7, -2.45, 1.5), True, 2.2); boulder((10.2, -.6, 1.5), False)
    dots(P); dots([(5.2, -2.3, 1.5), (8.7, -1.0, 1.5), (15, .3, 1.5)]); bits((5.0, -3.8, 1.6), 34, .55, 5, kerb); bits((5.2, -3.0, .1), 26, .9, 6, kerb); CAM, AT = (4.5, -21, 26), (1.2, .3, 1.0)
if W == 3:                                                                                              # an open hand across the road: over the wall, onto the other road
    NAME = 'The open hand'; road(gap=(-2.4, 2.6)); road(-15.5, -6.2, line=mat('warm2', BLUE, .5, emit=BLUE, es=1.1), seed=9); g = Grid(5.4, 6.4, 5.0)
    F = ell(g, (0, 1.0, -.25), (3.5, 3.3, 1.25)); F = smin(F, ell(g, (2.1, 1.6, .15), (1.35, 2.3, 1.45)), .5); F = smin(F, cap(g, (.3, 5.6, .1), (.1, 3.4, .1), 1.75, 1.6), .7)          # (palm, its heel, wrist)
    for x, x2, y2, y3, r in ((-2.35, -2.75, -2.75, -3.45, .62), (-.85, -.95, -3.0, -3.65, .68), (.72, .85, -3.0, -3.6, .66), (2.15, 2.5, -2.55, -3.3, .58)):
        f = smin(cap(g, (x, -.9, .15), (x2, y2, .30), r + .08, r), cap(g, (x2, y2, .30), (x2 * 1.02, y3 + .05, 1.55), r * 1.05, r), .18); f = smin(f, cap(g, (x2 * 1.02, y3 + .05, 1.55), (x2 * 1.0, y3 + .35, 2.55), r, r * .92), .12); F = smin(F, f, .12)
    F = smin(F, smin(cap(g, (2.5, 2.4, .5), (3.75, 1.2, 1.0), .85, .70), cap(g, (3.75, 1.2, 1.0), (3.9, .0, 1.75), .68, .52), .15), .35); F = np.maximum(F, -(ell(g, (-.5, .3, 2.35), (2.6, 2.5, 1.75)) + .0))         # (the thumb; the hollow of the palm)
    F = F + g.noise(.8, 5) * .06 + g.noise(.3, 6) * .02; F, glow = lit(g, F, lines(g, [[(-2.6, -.2), (-1.2, .55), (1.5, .1)], [(-2.0, 1.4), (-.3, 1.6), (1.0, 2.7)]], .10)); F = np.maximum(F, -g.Z - .15); F = np.maximum(F, np.where(g.Z < 2.6, g.Y - 3.93, -9))
    m = mat('mossy3', (.33, .32, .29), .9, noise=(.21, .205, .185), bump=.55, bscale=5, moss=MOSS, mossy=.0, bare=[((-.3, -1.0, .6), 3.7)]); mesh(g, F, m, (0, 0, 0)); mesh(g, glow, blue, (0, 0, 0))
    way = fly((-.3, .2, 2.2), (5.5, -15.2, -4.7), 5.0); boulder((-11, .2, 1.5)); boulder(tuple(way[49]), False); boulder(tuple(way[38]), True, 2.2); boulder((-6.5, -15.4, -4.7), False)
    dots([(-9.3, .2, 1.5), (-3.8, .2, 1.6), (-.35, .2, 2.15)]); dots(way); dots([(5.2, -15.3, -4.7), (0, -15.4, -4.7), (-15, -15.5, -4.7)]); bits((5.5, -15.2, -6.1), 30, 1.0, 5, light_); CAM, AT = (16, -27, 37), (.4, -6.6, -1.6)

g_ = Soup('grass'); g_.box((0, 10, -11), (140, 120, 1.4), None, ground); g_.done(); r = random.Random(5); t = Soup('pines'); pine = mat('pine', (.018, .06, .022), 1)
for _ in range(34):
    x, y = r.uniform(-26, 26), r.uniform(8, 30); h = r.uniform(3.5, 6.5)
    for i in range(3): t.cyl((x, y, -10.3 + h * (.12 + .27 * i)), (x, y, -10.3 + h * (.55 + .27 * i)), h * (.24 - .055 * i), pine, 7, .02, False)
t.done()
def text(t, p, size, tilt):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = .02; c.align_x = 'CENTER'; c.align_y = 'CENTER'; f = 'C:/Windows/Fonts/georgiab.ttf'
    if os.path.exists(f): c.font = bpy.data.fonts.load(f, check_existing=True)
    o = bpy.data.objects.new('t', c); o.location = p; c.materials.append(white); link(o); o.visible_shadow = False; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(CAM) - Vector(AT)).to_track_quat('Z', 'Y'); return o
look = (Vector(CAM) - Vector(AT)).normalized(); up = look.cross(Vector((0, 0, 1)).cross(look).normalized()); far = (Vector(CAM) - Vector(AT)).length; text(f'{W}  {NAME}', Vector(AT) + (up * far * .205 if W < 3 else up * far * -.205 + up.cross(look) * far * .25) + look * 6, far * .036, 0)
world((.5, .47, .44), .75); light('AREA', (-15, -14, 24), (0, 0, .5), 11000, (1, .87, .70), 5); light('AREA', (20, 4, 17), (0, 0, .5), 3600, (.58, .74, 1), 9); light('AREA', (0, 20, 14), (0, 0, 1), 2600, (1, .9, .7), 9)
desk_blender.gpu(bpy.context.scene); render(os.path.abspath(f'{OUT}/ramp-{W}.png'), CAM, AT, 40, (1700, 1150), 48)
if TODO: sys.argv[i_:] = TODO; exec(open(os.path.abspath(__file__), encoding='utf8').read())
