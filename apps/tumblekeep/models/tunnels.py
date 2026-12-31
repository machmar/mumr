# Builds each side's stand (../STYLE.md, ../art/selector-1.jpg, ../carousel.js): tunnels.glb: one ledge with the carousel on which a player chooses a trap, the small traps on it, and beside it the
# controls: what the small hand stands on, the stick, and the two pedestals for the stones (controls()). 'end' closes the ledge where there is no carousel.
#   import sys; sys.path.insert(0, 'apps/tumblekeep/models'); import desk_blender as d, tunnels as t
#   t.build(); t.bake(); t.finish(); t.export(); t.save()          (desk.py --name tunnels blender ... --get tunnels.glb tunnels.blend)
# Shaped as in the concept: 1 unit is 2.2 cm, x to the player's right, y from the player to the map, z up; finish() turns it into the ledge's own frame (x to the map, y to the left) in metres.
# The rail is read from ../carousel.js (WAY), so the traps ride on it. Everything lies in one texture; each group of pieces is shaped apart from the others (AT), and baked from its own detailed pieces only.
import os, re, json, math, time, random, bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import build as b
from build import obj, col, clear, Soup, mat

U = .022; SKIN = 'tunnels'; pi = math.pi; I = Matrix.Identity(3); X, Z = Vector((1, 0, 0)), Vector((0, 0, 1))
WAY = json.loads(re.search(r'const WAY = (\{.*?\});', open(os.path.join(b.HERE, '..', 'carousel.js'), encoding='utf8').read()).group(1))
def here(p, q=1): return Vector((-p[1] / U * -q, p[0] / U, (p[2] if len(p) > 2 else 0) / U))                # a point of the left side (q -1) or its mirror (q 1)
S0, TOP, FLOOR = here(WAY['stand']), WAY['stand'][2] / U, WAY['mouth'][2] / U; C0 = Vector((0, S0.y, 0)); OPEN, HIGH, DARK = (WAY[k] / U for k in ('open', 'high', 'dark'))
HX, HY, DEEP = .1 / U - .002, .07 / U - .002, .02 / U
# where each group is shaped (x), how fine its picture is, and how far off the light one its detailed one is looked for (out, in)
AT = dict(ledge=0, rim=0, under=0, hill=0, stone=0, pine=0, cledge=0, crim=0, cunder=0, cstone=0, cpine=0, mini_mouth=18, mini_chisel=21, mini_road=24, end=36, stick=42)
GROUPS = list(AT); STILL = GROUPS[:6]; CONTROLS = GROUPS[6:11]                                            # (what lies at 0 stands in its place on the one ledge)
FINE = dict(ledge=.62, rim=1.0, under=.12, hill=.9, stone=1.15, pine=.7, cledge=.62, crim=1.0, cunder=.12, cstone=1.1, cpine=.7, mini_mouth=1.5, mini_chisel=1.4, mini_road=1.25, end=.9, stick=1.3)
REACH = dict(cledge=(.12, .3), crim=(.10, .25), cunder=(.12, .3), cpine=(.05, .16), end=(.10, .25), ledge=(.12, .3), rim=(.10, .25), under=(.12, .3), hill=(.16, .4), mini_mouth=(.06, .16), pine=(.05, .16)); R = random.Random(5)

MATS = {}
def m_(n):
    MOSS = b.MOSS
    spec = dict(mossy=dict(col=(.27, .26, .235), rough=.9, noise=(.17, .17, .155), bump=.8, bscale=5, moss=MOSS, mossy=.36), giant=dict(col=(.30, .29, .26), rough=.9, noise=(.17, .17, .155), bump=.8, bscale=5),
        basaltmoss=dict(col=(.10, .105, .11), rough=.75, noise=(.17, .165, .155), bump=.5, bscale=6, moss=MOSS, mossy=.30), basalt=dict(col=(.10, .105, .11), rough=.75, noise=(.17, .165, .155), bump=.5, bscale=6), ground=dict(col=(.04, .09, .015), rough=1, noise=(.10, .12, .03), bump=1, bscale=6), grass=dict(col=(.05, .115, .018), rough=1, noise=(.12, .16, .035), bscale=6),
        slab=dict(col=(.50, .46, .38), rough=.85, noise=(.36, .33, .28), bump=.5, bscale=6), kerb=dict(col=(.33, .31, .28), rough=.9, noise=(.22, .21, .19), bump=.6, bscale=6), kerbmoss=dict(col=(.33, .31, .28), rough=.9, noise=(.22, .21, .19), bump=.6, bscale=6, moss=MOSS, mossy=.10),
        pale=dict(col=(.42, .40, .35), rough=.85, noise=(.31, .29, .25), bump=.5, bscale=6), slate=dict(col=(.045, .048, .052), rough=.9, noise=(.065, .066, .068), bump=.25, bscale=7), bark=dict(col=(.08, .045, .02), rough=1), pine=dict(col=(.018, .06, .022), rough=1, noise=(.04, .10, .03), bscale=5, bump=.6),
        bone=dict(col=(.75, .68, .52), rough=.6, noise=(.6, .5, .36), bscale=6), dark=dict(col=(.004, .004, .004), rough=1), carved=dict(col=(.045, .042, .038), rough=1))[n]
    if n not in MATS: MATS[n] = mat('t_' + n, **spec)
    return MATS[n]

# ---- a piece: a detailed one (rough, with worn edges) and a light one, made together from the same boxes
LO, GLOW = {}, {}
def low(g, V, F): L = LO.setdefault(g, ([], [])); n = len(L[0]); L[0].extend(Vector(v) for v in V); L[1].extend(tuple(i + n for i in f) for f in F)
def light(g, V, F, C=1.0):
    L = GLOW.setdefault(g, ([], [], [])); n = len(L[0]); L[0].extend(Vector(v) for v in V); L[1].extend(tuple(i + n for i in f) for f in F); L[2].extend([C] * len(V) if isinstance(C, float) else C)
BOX = {'-z': (3, 2, 1, 0), '+z': (4, 5, 6, 7), '-y': (0, 1, 5, 4), '+x': (1, 2, 6, 5), '+y': (2, 3, 7, 6), '-x': (3, 0, 4, 7)}
class Piece:
    def __init__(s, g, name=None): s.g, s.x, s.hi, s.o = g, Vector((AT[g], 0, 0)), Soup('hi.' + (name or g)), None
    def box(s, c, size, F=None, m='kerb', jit=.012, taper=1.0, skip='', hi=True, lo=True, cut=0):
        """skip: sides nobody sees; cut: the light one's edges are cut off by this much"""
        F = F or I; c = Vector(c) + s.x
        if hi: s.hi.box(c, size, F, m_(m), jit, taper)
        if not lo: return
        if cut: return s.cut(c, size, F, taper, cut)
        V = [c + F @ Vector((x * size[0] * (taper if z > 0 else 1), y * size[1] * (taper if z > 0 else 1), z * size[2])) for z in (-.5, .5) for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5))]
        low(s.g, V, [f for k, f in BOX.items() if k not in skip.split()])
    def cut(s, c, size, F, taper, w):
        q = Soup('x'); q.box(c, size, F, m_('kerb'), 0, taper); o = q.done(w, 1); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); low(s.g, [v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); bpy.data.objects.remove(o)
    def drum(s, c, r, z0, z1, m, n=12, top=True, side=True, r2=None, hi=True, lo=True, turn=0.0, inner=0):
        """an upright many-sided stone; inner: its top is only a ring down to this radius (the rest lies under the next stone)"""
        c = Vector(c) + s.x; r2 = r2 or r * .985; P = lambda q, z: [c + Vector((q * math.cos(turn + 2 * pi * i / n), q * math.sin(turn + 2 * pi * i / n), z)) for i in range(n)]; V = P(r, z0) + P(r2, z1); f = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        if hi: s.hi.add(V, f + [tuple(range(n))[::-1], tuple(range(n, 2 * n))], m_(m))
        if lo:
            if side: low(s.g, V, f)
            if inner: low(s.g, P(r2, z1) + P(inner, z1), f)
            elif top: low(s.g, P(r2, z1), [tuple(range(n))])
    def ball(s, p, r, seg=8, rings=4):
        """a boulder with its two bands of light"""
        p = Vector(p) + s.x; s.hi.ball(p, r, m_('kerb'), 32, 18); V = [p + Vector((r * 1.03 * math.sin(pi * j / rings) * math.cos(2 * pi * i / seg), r * 1.03 * math.sin(pi * j / rings) * math.sin(2 * pi * i / seg), r * 1.03 * math.cos(pi * j / rings))) for j in range(1, rings) for i in range(seg)] + [p + Z * r, p - Z * r]; k = len(V) - 2
        low(s.g, V, [(j * seg + i, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg) for j in range(rings - 2) for i in range(seg)] + [(k, i, (i + 1) % seg) for i in range(seg)] + [(k + 1, (rings - 2) * seg + (i + 1) % seg, (rings - 2) * seg + i) for i in range(seg)])
        for ax in (Vector((1, .3, .5)), Vector((-.4, 1, .3))):
            q = ax.normalized().to_track_quat('Z', 'Y'); n = 10; light(s.g, [p + q @ Vector((r * 1.075 * math.cos(2 * pi * i / n), r * 1.075 * math.sin(2 * pi * i / n), r * h)) for h in (-.10, .10) for i in range(n)], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)])
    def bar(s, c, size, F=None, C=1.0):
        """a flat line of light: x along, y across, z out of the stone"""
        c = Vector(c) + s.x; F = F or I; light(s.g, [c + F @ Vector((x * size[0] / 2, y * size[1] / 2, 0)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 1, 2, 3)], C)
    def round(s, c, r, w, n=28, C=1.0): c = Vector(c) + s.x; light(s.g, [c + Vector((q * math.cos(2 * pi * i / n), q * math.sin(2 * pi * i / n), 0)) for q in (r + w, r - w) for i in range(n)], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], C)
    def done(s, bevel=.014): s.o = b.done(s.hi, bevel=bevel, seg=2); return s.o
def clay(lo, hi, h): b.H = h; b.X0, b.Y0, b.Z0 = lo; b.X1, b.Y1, b.Z1 = hi; b.HC = np.array((99., 0, 0)); return b.Clay()
def rough(o, *how):
    for sc, st in how: t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = st; d.mid_level = .5; d.texture_coords = 'GLOBAL'
def thinned(o, tris, drop):
    """the light copy of a shape of blobs: first without the faces nobody sees (drop), then thinned -> points, faces"""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if drop(f.calc_center_median(), f.normal)], context='FACES'); me = bpy.data.meshes.new('thin'); bm.to_mesh(me); bm.free(); l = bpy.data.objects.new('thin', me); col('low').objects.link(l)
    k = sum(len(p.vertices) - 2 for p in me.polygons); q = l.modifiers.new('thin', 'DECIMATE'); q.ratio = tris / k; q.use_collapse_triangulate = True; bpy.context.view_layer.update(); r = bpy.data.meshes.new_from_object(l.evaluated_get(bpy.context.evaluated_depsgraph_get())); out = [v.co.copy() for v in r.vertices], [tuple(p.vertices) for p in r.polygons]; bpy.data.objects.remove(l); return out
def solid(name, V, F, m='carved'):
    """only there to shade what stands near it"""
    obj('hi.shade.' + name, V, F, m_(m), 'high')

# ---- the way: the rail's points and frames, on the right side (q 1) or the left one (-1)
def curve():
    P0, P1, P2 = (Vector(here(WAY[k])[:2]) for k in ('stand', 'bend', 'mouth')); L = [(P0, 0.0)]
    for i in range(1, 201): t = i / 200; p = (1 - t) ** 2 * P0 + 2 * t * (1 - t) * P1 + t * t * P2; L.append((p, L[-1][1] + (p - L[-1][0]).length))
    return L, (P2 - P1).normalized()
CURVE, INTO = curve(); LEN = CURVE[-1][1]
def along(d, q):
    i = next((i for i, (_, l) in enumerate(CURVE) if l > d), None); p = CURVE[-1][0] + INTO * (d - LEN) if i is None else CURVE[i - 1][0].lerp(CURVE[i][0], (d - CURVE[i - 1][1]) / (CURVE[i][1] - CURVE[i - 1][1]))
    a, e = (x / U for x in WAY['drop']); s = min(1, max(0, (d - a) / (e - a))); return Vector((p.x * q, p.y, TOP - (TOP - FLOOR) * s * s * (3 - 2 * s)))
def arch(q):
    """the arch's middle on the ledge's level, and its frame: across, up, out of the hill"""
    o = Vector((-INTO.x * q, -INTO.y, 0)); m = here(WAY['mouth'], q); return Vector((m.x, m.y, 0)), Matrix((Z.cross(o), Z, o)).transposed(), o

# ---- the ledge with its hills, tunnels, rails, stand and pines
def hills():
    at = {}
    for q in (-1, 1):
        m, F, o = arch(q); mid = m - o * .95; c = clay((mid.x - 2.0, mid.y - 1.75, -.3), (mid.x + 2.0, mid.y + 1.95, 3.0), .036); G, W = c.G, c.W; P = lambda x, y, z: tuple(mid + Vector((x * q, y, z)))
        c.ell(G, W, P(-.02, .22, .55), (1.38, 1.22, 1.78), .2); c.ell(G, W, P(.50, .40, .30), (.98, 1.05, 1.35), .3); c.ell(G, W, P(-.70, .72, .2), (.85, .75, 1.05), .3); c.ell(G, W, P(.30, -.35, .1), (.95, .9, .75), .3)
        ax = lambda a, z: tuple(m + o * a + Z * z); c.cap(G, W, ax(.52, FLOOR + HIGH), ax(3, FLOOR + HIGH), OPEN + .34, k=.10, op='cut'); c.cap(G, W, ax(.52, 0), ax(3, 0), OPEN + .34, k=.10, op='cut')      # the front, behind the arch's stones
        for z in (FLOOR + HIGH, FLOOR + HIGH * .5, FLOOR): c.cap(G, W, ax(-DARK + .45, z), ax(3, z), OPEN + .06, k=.04, op='cut')                                                 # the tunnel
        X_, Y_ = (np.abs(v) for v in np.meshgrid(c.gx, c.gy, indexing='ij')); c.keep(np.maximum(X_ - HX + .12, Y_ - HY + .12)[:, :, None]); h = b.voxels(G, 'hi.hill_' + ' RL'[q], m_('mossy'), 'high'); rough(h, (1.1, .22)); bpy.context.view_layer.update()      # (nothing of it reaches past the ledge)
        me = bpy.data.meshes.new_from_object(h.evaluated_get(bpy.context.evaluated_depsgraph_get())); h.modifiers.clear(); h.data = me
        def drop(p, n, m=m, o=o):
            d = p - m; a, s, u = d.dot(o), abs(d.dot(Z.cross(o))), p.z - FLOOR - HIGH; return p.z < -.02 or a > -DARK - .12 and (math.hypot(s, u) if u > 0 else s) < OPEN + .07
        V, F_ = thinned(h, 488, drop); low('hill', V, F_); rough(h, (.4, .07), (.14, .035)); at[q] = BVHTree.FromPolygons(V, F_)
    return at
XL = here((0, .185 + .26), -1)[0]                                                                           # the controls' far end: the ledge goes on to the left as far as the small hand's foot needs (course.js: C.SHELF_LEFT)
def bump(x, y): return .045 * math.sin(x * 1.1 + 1) * math.cos(y * 1.5) + .03 * math.sin(x * 2.7 + y * 2.1)
def rim(g, P):
    """the light rim along the places P (outer, inner), anticlockwise from above: its inside, top and outside, in lengths that fit in the texture"""
    for (a, i), (e, j) in zip(P, P[1:]):
        k = math.ceil(math.dist(a, e) / 5.5); at = lambda p, q, u: (p[0] + (q[0] - p[0]) * u + AT[g], p[1] + (q[1] - p[1]) * u)
        for m in range(k):
            V = [(*at(p, q, u), z) for p, q, z in ((i, j, -.06), (i, j, .045), (a, e, .045), (a, e, -DEEP)) for u in (m / k, (m + 1) / k)]; low(g, V, [(2 * n + 1, 2 * n, 2 * n + 2, 2 * n + 3) for n in range(3)])
def still():
    r = random.Random(3); hill = hills(); T = {}; L = Piece('ledge'); s = L.hi; n = 90; E = Piece('end')
    V = [(-HX + .1 + 2 * (HX - .1) * i / n, -HY + .1 + 2 * (HY - .1) * j / n) for i in range(n + 1) for j in range(n + 1)]; s.add([(x, y, bump(x, y) - .03 + r.uniform(-.012, .012)) for x, y in V], [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)], m_('ground'), True)
    for y, x in ((-HY, 0), (HY, 0), (0, -HX), (0, HX)):                                                   # the rim: rough stones, down to the ledge's underside
        l = 2 * (HY if x else HX); k = round(l / .62); w = .30; to = E if x < 0 else L                              # (the side towards the controls closes their end where there is no carousel)
        for i in range(k):
            t = -l / 2 + (i + .5) * l / k; h = r.uniform(-.04, .03); p = (x - math.copysign(w / 2 + .012, x), t) if x else (t, y - math.copysign(w / 2 + .012, y)); p = (p[0] - .324 + AT['end'], p[1]) if x < 0 else p; to.hi.box((*p, (.05 + h - DEEP) / 2), ((w, l / k - .03) if x else (l / k - .03, w)) + (DEEP + .05 + h,), I, m_('kerb'), .010)
    s.box((0, 0, -DEEP / 2 - .08), (2 * HX - .12, 2 * HY - .12, DEEP - .18), I, m_('carved')); L.done(.045); E.done(.045); NX, NY = 9, 7; g = lambda i, j: Vector((-HX + (2 * HX - .28) * i / NX, -HY + .28 + 2 * (HY - .28) * j / NY, -.02)); tr = lambda p: any(t.ray_cast(p + Z * 9, -Z)[0] and t.ray_cast(p + Z * 9, -Z)[0].z > .1 for t in hill.values()) or (p - C0).length < 1.42
    low('ledge', [g(i, j) for i in range(NX + 1) for j in range(NY + 1)], [f for i in range(NX) for j in range(NY) for f in [(i * (NY + 1) + j, (i + 1) * (NY + 1) + j, (i + 1) * (NY + 1) + j + 1, i * (NY + 1) + j + 1)] if not all(tr(g(i + a, j + e)) for a in (0, 1) for e in (0, 1))])
    a, c = HX - .31, HY - .31; rim('rim', [((-HX, -HY), (-HX, -c)), ((HX, -HY), (a, -c)), ((HX, HY), (a, c)), ((-HX, HY), (-HX, c))]); rim('end', [((-HX, -HY), (-HX - .31, -c)), ((-HX, HY), (-HX - .31, c))]); low('under', [(x, y, -DEEP) for x, y in ((-HX, -HY), (HX, -HY), (HX, HY), (-HX, HY))], [(3, 2, 1, 0)])
    # tunnels: the arch's stones with their light, the dark behind them
    P = Piece('stone', 'arches')
    for sd in (-1, 1):
        m, F, o = arch(sd); f = m + Z * (FLOOR + HIGH); ks = []
        for i in range(9):
            a = pi * (-.03 + 1.06 * i / 8); G = F @ Matrix.Rotation(a, 3, 'Z'); e = Vector((math.cos(a), math.sin(a), 0)); k = r.uniform(-.02, .05); P.box(f + F @ (e * (OPEN + .16 + k / 2)), (.31 + k, .335, WAY['arch'] / U * 2 + r.uniform(-.05, .03)), G, 'kerbmoss', .015, lo=False); ks.append(k); P.bar(f + F @ (e * (OPEN + .15) + Z * (WAY['arch'] / U + .035)), (.05, .24, 0), G)
        for x in (-1, 1): P.box(m + F @ Vector((x * (OPEN + .17), (FLOOR + HIGH - .24) / 2 - .03, 0)), (.34, FLOOR + HIGH - .22, WAY['arch'] / U * 2 + .02), F, 'kerb', .015, lo=False)
        W = OPEN + .13; D = [m - o * (DARK - .012) + F @ Vector((x, y, 0)) for x, y in [(-W, 0), (W, 0)] + [(W * math.cos(a), FLOOR + HIGH + W * math.sin(a)) for a in [pi * i / 8 for i in range(9)]]]; P.hi.add(D, [tuple(range(len(D)))], m_('dark')); low('stone', D, [tuple(range(len(D)))])
        # the light arch is one body: its stones lie in the texture. From one foot over the top to the other; at each place its inside, front, outside, and a collar into the hill (nobody looks in behind it)
        A = WAY['arch'] / U; low_ = -FLOOR - HIGH - .04; c = 1 / math.cos(pi * .06625); K = [(1, low_, 0, .34), (1, -.17, 0, .33)] + [(math.cos(a), math.sin(a), .005, .315 + (ks[i - 1] + ks[i]) / 2) for i in range(1, 9) for a in [pi * (-.03 + 1.06 * (i - .5) / 8)]] + [(-1, -.17, 0, .33), (-1, low_, 0, .34)]
        def body(d):                                                                                     # d: so much inside the stones
            V = []
            for x, y, i0, i1 in K:
                up = abs(x) < 1; at = lambda q, a: f + F @ Vector((x * q, y * q if up else y, a)); r0, r1 = ((OPEN + v) * (c if up else 1) for v in (i0 + d, i1 - d)); h, n_ = hill[sd].ray_cast(f + F @ Vector((x * (OPEN + .15), max(y * (OPEN + .15) if up else y, .15 + low_ + .04), -.2)), -o)[:2]
                V += [at(r0, -A), at(r0, A - d), at(r1, A - d), at(r1, -A), at(OPEN + .15, min(-A - .06, (h - f).dot(o) - .1) if h and n_.dot(o) > 0 else -A - .06)]      # (a face that looks away is the hill's far side: here the stones already stand in it)
            return V
        N = [(5 * i + j, 5 * i + j + 1, 5 * i + j + 6, 5 * i + j + 5) for i in range(len(K) - 1) for j in range(4)]; V = body(.035); P.hi.add(V, [f for f in N if f[0] % 5 != 3], m_('kerb')); P.hi.add(V, [f for f in N if f[0] % 5 == 3], m_('mossy')); low('stone', body(0), N)
    P.done(.02)
    # the rail: two slabs across, a dark groove for the traps' foot, kerbs, and rough walls down to the ground
    P = Piece('stone', 'rail'); D0, D1, NS = .90, LEN + DARK - .02, 7
    for sd in (-1, 1):
        K = [along(D0 + (D1 - D0) * i / NS, sd) for i in range(NS + 1)]; W = []
        for i, p in enumerate(K):
            t = K[min(NS, i + 1)] - K[max(0, i - 1)]; t.z = 0; w = Z.cross(t.normalized()) * sd * -1; W.append((p, w))                                                  # (w: towards the player)
        base = lambda i: -.06 if (K[i] - C0).to_2d().length > 1.42 else .63
        V = [p + w * e + Z * h for i, (p, w) in enumerate(W) for e, h in ((.63, base(i) - p.z), (.63, 0), (-.63, 0), (-.63, base(i) - p.z))]; low('stone', V, [((4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + j + 4) if sd < 0 else (4 * i + j + 4, 4 * i + 4 + (j + 1) % 4, 4 * i + (j + 1) % 4, 4 * i + j)) for i in range(NS) for j in range(4 if i < 3 else 3)] + [(3, 2, 1, 0) if sd < 0 else (0, 1, 2, 3)])
        N2 = 10; K = [along(D0 + (D1 - D0) * i / N2, sd) for i in range(N2 + 1)]
        for a, e in zip(K, K[1:]):
            G = b.K.frame(a, e); c = (a + e) / 2; l = (e - a).length; y = lambda v, h: c + G @ Vector((0, v, h)); low_ = .63 if (c - C0).to_2d().length < 1.5 else -.05
            for v in (-1, 1):
                P.box(y(v * .265, -.09), (l - .025, .40, .12), G, 'slab', .008, lo=False); P.box(y(v * .56, -.10), (l - .02, .13, .20), G, 'kerb', .008, lo=False); p = y(v * .545, 0); h = p.z - .19 - low_; F2 = Matrix.Rotation(math.atan2((e - a).y, (e - a).x), 3, 'Z')
                if h > .06: k = 2 if h > .4 else 1; [P.box((p.x, p.y, low_ + h * (j + .5) / k), (l * r.uniform(.84, .95), .14, h / k - .015), F2, 'kerb', .015, lo=False) for j in range(k)]
            P.box(y(0, -.10), (l + .02, 1.1, .1), G, 'carved', .0, lo=False)
    P.done(.014)
    # the stand: a foot, a high step with nine sides, and two more; a slate for the price in front of it
    P = Piece('stone', 'stand'); P.drum(C0, 1.52, -.05, .07, 'kerb', 12, inner=1.2); P.drum(C0, 1.12, .61, .82, 'pale', 12, inner=.93); P.drum(C0, .95, .82, TOP - .002, 'kerb', 12); P.drum(C0, 1.06, .0, .62, 'carved', 12, lo=False); P.round(C0 + Z * (TOP + .006), .87, .028)
    skip = lambda n: [b.Soup.box.__globals__['rnd'].random() for _ in range(24 * n)]; skip(2)               # (the button's selector stood here, 2 and 45 boxes: passed over, so every other stone keeps its wear)
    a = SLOPE; G = Matrix.Rotation(a, 3, 'X'); c = PRICE; P.box(c - G @ Vector((0, 0, .11)), (2.0, .64, .22), G, 'kerb', .008, skip='-z'); P.box(c + G @ Vector((0, 0, -.045)), (1.84, .50, .10), G, 'slate', .0, lo=False); P.done(.02)
    P = Piece('stone', 'foot'); n, w = 9, 1.36; ring = lambda *zk: [C0 + Vector((w * k * math.cos(-pi / 2 - 2 * pi * (i + .5) / n), w * k * math.sin(-pi / 2 - 2 * pi * (i + .5) / n), z)) for z, k in zk for i in range(n)]; F = lambda m: [(j * n + (i + 1) % n, j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n) for j in range(m) for i in range(n)]
    P.hi.add(ring((.06, .985), (.108, 1), (.565, 1), (.60, .975), (.612, .8), (.06, .8)), F(5), m_('pale')); low('stone', ring((.06, 1), (.57, 1), (.60, .98), (.612, .8)), F(3)); P.done(.008)
    # pines
    s = Soup('hi.pines')
    for i, (x, y, h) in enumerate(((-2.95, 1.62, .95), (3.15, 1.75, .85), (-3.95, -.95, .80), (-3.62, -.62, .58), (3.9, -1.05, .75), (.12, 2.3, .95), (-.55, 2.45, .72), (.78, 2.5, .66))):
        g = [t.ray_cast(Vector((x, y, 9)), -Z)[0] for t in hill.values()]; z = max([p.z for p in g if p] + [0]) - .06 - .12 * h      # (their lowest branches lie on the ground)
        for V, F, _ in b.pine(x, y, z, h, i, 6 if i < 6 else 5): s.add(V, F, m_('pine'))
        for V, F, _ in b.pine(x, y, z, h, i, 6 if i < 6 else 5)[:3]: low('pine', V, F)
    b.done(s); s = Soup('hi.tufts'); b.MATS['grass'] = m_('grass')
    for _ in range(900):                                                                                  # grass, painted onto the light ledge
        x, y = r.uniform(-HX + .4, HX - .4), r.uniform(-HY + .4, HY - .4)
        if not tr(Vector((x, y, 0))) and not (abs(x) < 1.05 and abs(y - PRICE.y) < .4): b.tuft(s, r, x, y, bump(x, y) - .04, r.uniform(.04, .09))
    b.done(s); skip(45)
PRICE, SLOPE = Vector((0, -2.56, .135)), math.radians(13)                                                # the price's slate: the middle of its face, how far it leans back

# ---- the small traps and buttons; their origin is their bottom's middle
def mini_mouth():
    P = Piece('mini_mouth', 'teeth'); x0 = P.x.x; M = Matrix.Translation((x0, .13, .135)) @ Matrix.Rotation(math.radians(30), 4, 'X') @ Matrix.Scale(.84, 4); A, o = np.array(M.to_3x3()) / .84, M.translation; c = clay((x0 - 1, -1, -.12), (x0 + 1, 1, 1.35), .02); G = c.G; Q = (A, tuple(o), .84)
    ell = lambda p, r, k, op='add': c.ell(G, Q, p, r, k, op); cap = lambda a, e, ra, re, k: c.cap(G, Q, a, e, ra, re, k)
    ell((0, .02, .02), (.72, .84, .42), .1); ell((0, -.30, .22), (.56, .46, .28), .12); E = [(.44 * math.cos(2 * pi * i / 22), -.30 + .33 * math.sin(2 * pi * i / 22), .47) for i in range(23)]
    for a, e in zip(E, E[1:]): cap(a, e, .085, .085, .025)
    ell((0, -.30, .52), (.375, .265, .5), .02, 'cut'); cap((0, .55, .40), (0, .22, .60), .09, .14, .07)
    for x in (-1, 1): ell((x * .13, .20, .54), (.085, .08, .07), .04); ell((x * .33, .44, .37), (.17, .12, .09), .04); cap((x * .12, .62, .43), (x * .52, .60, .33), .07, .06, .05)
    c.ell(G, (np.eye(3), (x0, 0, 0), 1.0), (0, .02, .0), (.62, .60, .22), .12); c.keep(-np.broadcast_to(c.gz[None, None, :], G.shape)); h = b.voxels(G, 'hi.face', m_('giant'), 'high'); V, F = thinned(h, 292, lambda p, n: p.z < .012); low('mini_mouth', V, F); rough(h, (.5, .018), (.14, .008)); T = M.to_3x3() * 1.0
    for y, top, X_ in ((-.075, 1, (-.24, -.12, 0, .12, .24)), (-.525, -1, (-.18, -.06, .06, .18))):
        for x in X_: P.box(M @ Vector((x, y - top * .28 * x * x * 4, .44)) - P.x, (.108 * .84, .07 * .84, .15 * .84), M.to_3x3().normalized(), 'bone', .003, .9, skip='-z')
    N = 10; D = [M @ Vector((.36 * math.cos(2 * pi * i / N), -.30 + .26 * math.sin(2 * pi * i / N), .27)) for i in range(N)]; P.hi.add(D, [tuple(range(N))], m_('dark')); low('mini_mouth', D, [tuple(range(N))]); P.done(.012)
def mini_chisel():
    P = Piece('mini_chisel'); y0 = .16
    for x in (-1, 1): P.box((x * .55, y0, .49), (.17, .22, .98), None, 'kerb', .008, .86, skip='-z +z')
    P.box((0, y0, 1.035), (1.36, .27, .17), None, 'kerb', .010); P.box((0, y0, .87), (.27, .2, .20), None, 'pale', .005, skip='-z +z')
    V = [P.x + Vector((x * .24, y0 + y * .13, .80)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [P.x + Vector((x * .24, y0 + y * .012, .34)) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; f = [(0, 1, 2, 3), (4, 0, 3, 7), (5, 1, 0, 4), (6, 2, 1, 5), (7, 3, 2, 6)]; P.hi.add(V, f + [(7, 6, 5, 4)], m_('pale')); low('mini_chisel', V, f)
    for sd in (-1, 1): P.bar((0, y0 + sd * .135, .755), (.50, .055, 0), Matrix((X * -sd, Z, Vector((0, sd, 0)))).transposed())
    for p in ((-.27, -.13, .155), (.27, -.11, .155), (.02, -.42, .155)): P.ball(p, .15)
    for i in range(12): a = R.uniform(0, 6.3); e = R.uniform(.1, .5); P.box((e * math.cos(a), e * math.sin(a) - .06, .02), (.05, .04, .04), Matrix.Rotation(a, 3, 'Z'), 'kerb', .01, lo=i < 5, skip='-z')
    P.done(.012)
def mini_road():
    P = Piece('mini_road'); l = .275
    for i in range(5):
        dz, tilt, roll = ((0, 0, 0), (0, 0, 0), (-.02, -.06, .03), (-.17, -.42, .16), (-.265, .62, -.3))[4 - i]; F = Matrix.Rotation(tilt, 3, 'Y') @ Matrix.Rotation(roll, 3, 'X'); c = Vector(((i - 2) * l, 0, .52 + dz)); at = lambda *q: c + F @ Vector(q)
        for y in (-.17, .17): P.box(at(0, y, 0), (l - .02, .325, .09), F, 'slab', .004, lo=False)
        if i < 2: c = c + Vector((.04, 0, 0))
        w = l - .015; V = [P.x + at(x * w / 2, y, z) for x in (-1, 1) for y, z in ((-.405, -.06), (-.405, .18), (-.305, .18), (-.305, .045), (.305, .045), (.305, .18), (.405, .18), (.405, -.06))]; ends = ([(3, 2, 1, 0), (7, 6, 5, 4), (7, 4, 3, 0)] if i < 4 else []) + ([(8, 9, 10, 11), (12, 13, 14, 15), (8, 11, 12, 15)] if i in (0, 1, 4) else [])
        low('mini_road', V, [f[::-1] for f in [(j + 1, j, j + 8, j + 9)[::-1] for j in range(7)] + ends + ([(0, 7, 15, 8)[::-1]] if i < 2 else [])])
        for sd in (-1, 1): P.box(at(0, sd * .355, .06), (l - .02, .1, .24), F, 'kerb', .006, lo=False); P.bar(at(0, sd * .355, .19), (l - .02, .04, 0), F)
    for j, (x, y, h) in enumerate(((.58, -.2, .46), (.58, .2, .46), (.36, 0, .46), (.3, -.32, .30), (-.60, .2, .16), (-.45, -.22, .10), (-.22, .28, .09))): P.drum((x, y, 0), .16 if j < 4 else .13, 0, h, 'basalt', 6, top=j > 2, turn=j)
    P.ball((.50, 0, .715), .15, 8, 4); P.done(.010)
# ---- the controls, on the same ledge to the left of the carousel; the places are course.js's (flicks, hinges, sticks, trays): what stands there is touched there
HAND, STICK, FIXED, LOOSE = (here((0, y + .26), -1)[0] for y in (.153, .031, -.046, -.12)); STEP = .010 / U; POST = .04957 / U      # STEP: how high the pedestals' tops are; POST: where the hand's round stone stands
def controls():
    r = random.Random(11); L = Piece('cledge'); s = L.hi; x0, x1 = XL, -HX; w = x1 - x0; n, m = 150, 90
    V = [(x0 + .1 + (w + .30) * i / n, -HY + .1 + 2 * (HY - .1) * j / m) for i in range(n + 1) for j in range(m + 1)]; s.add([(x, y, bump(x, y) - .03 + r.uniform(-.012, .012)) for x, y in V], [(i * (m + 1) + j, (i + 1) * (m + 1) + j, (i + 1) * (m + 1) + j + 1, i * (m + 1) + j + 1) for i in range(n) for j in range(m)], m_('ground'), True)
    for y, x in ((-HY, 0), (HY, 0), (0, x0)):                                                             # the rim, as the carousel's
        l = 2 * HY if x else w; k = round(l / .62)
        for i in range(k): t = (i + .5) * l / k + (-HY if x else x0); h = r.uniform(-.04, .035); d = .15 + .012; p = (x + d, t) if x else (t, y - math.copysign(d, y)); s.box((*p, (.05 + h - DEEP) / 2), ((.3, l / k - .03) if x else (l / k - .03, .3)) + (DEEP + .05 + h,), I, m_('kerbmoss' if r.random() < .3 else 'kerb'), .010)
    s.box(((x0 + x1) / 2, 0, -DEEP / 2 - .08), (w - .12, 2 * HY - .12, DEEP - .18), I, m_('carved')); L.done(.045)
    s = Soup('hi.path')                                                                                   # a worn path past everything one can touch: flat stones, painted onto the light ledge
    for i in range(33):
        for v in (-.17, .17):
            x = x0 + .75 + i * .55 + r.uniform(-.06, .06); y = -2.18 + .14 * math.sin(x * .75) - .16 * max(0, (x + 5) / 4) + v + r.uniform(-.04, .04); k = r.randint(5, 7); a0 = r.uniform(0, 6); q = r.uniform(.17, .25)
            if r.random() < .12: continue
            ring = [(x + q * 1.35 * math.cos(a0 + 2 * pi * j / k) * r.uniform(.88, 1.1), y + q * .8 * math.sin(a0 + 2 * pi * j / k) * r.uniform(.88, 1.1)) for j in range(k)]; z = bump(x, y) + r.uniform(-.035, -.012); s.add([(*p, z - .1) for p in ring] + [(*p, z + .015) for p in ring], [(j, (j + 1) % k, k + (j + 1) % k, k + j) for j in range(k)] + [tuple(range(k, 2 * k))], m_('kerbmoss' if r.random() < .5 else 'kerb'))
    b.done(s, bevel=.02, seg=2); c = HY - .31; k = 3; low('cledge', [(x0 + .28 + (w - .28) * i / k, y, -.02) for i in range(k + 1) for y in (-HY + .28, HY - .28)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(k)])
    rim('crim', [((x1, HY), (x1, c)), ((x0, HY), (x0 + .31, c)), ((x0, -HY), (x0 + .31, -c)), ((x1, -HY), (x1, -c))]); low('cunder', [(x, y, -DEEP) for x, y in ((x0, -HY), (x1, -HY), (x1, HY), (x0, HY))], [(3, 2, 1, 0)])
    def joints(P, c, r0, r1, z0, z1, n, turn=0.0):                                                       # thin dark lines over a step's top and side: it is laid of n stones
        for i in range(n): a = turn + 2 * pi * (i + r.uniform(-.12, .12)) / n; F = Matrix.Rotation(a, 3, 'Z'); q = Vector((math.cos(a), math.sin(a), 0)); P.box(Vector(c) + q * ((r0 + r1) / 2) + Z * ((z0 + z1) / 2 + .002), (r1 - r0, .026, z1 - z0), F, 'carved', 0, lo=False)
    def groove(P, c, q, z, n=48): P.hi.add([P.x + Vector(c) + Vector(((q + d) * math.cos(2 * pi * i / n), (q + d) * math.sin(2 * pi * i / n), z)) for d in (.014, -.014) for i in range(n)], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m_('carved'))
    # what the small hand stands on: two steps, a pillar and its head; and the two pedestals, in the shape of the carousel's stand
    P = Piece('cstone', 'handstand'); c = (HAND, 0, 0); P.drum(c, 1.02, -.05, .12, 'kerb', 10, inner=.84); P.drum(c, .86, .12, .34, 'pale', 10, inner=.40); P.drum(c, .42, .33, 1.92, 'kerb', 8, top=False, r2=.335, hi=False); hs = (.33, .74, 1.06, 1.42, 1.70, 1.92); [P.drum(c, .425 - .053 * (z0 - .33) + r.uniform(-.012, .012), z0 + .008, z1 - .008, ('kerbmoss', 'kerb', 'pale', 'kerb', 'kerb')[i], 8, r2=.418 - .053 * (z1 - .33), lo=False, turn=r.uniform(-.05, .05)) for i, (z0, z1) in enumerate(zip(hs, hs[1:]))]; P.drum(c, .32, .3, 1.95, 'carved', 8, lo=False, r2=.27); joints(P, c, .42, .862, .13, .342, 7, .3); joints(P, c, .8, 1.022, -.04, .122, 9); P.drum(c, .455, 1.90, POST, 'pale', 8, r2=.44); low('cstone', *(lambda q: (q, [tuple(range(8))[::-1]]))([(HAND + .455 * math.cos(2 * pi * i / 8), .455 * math.sin(2 * pi * i / 8), 1.90) for i in range(8)])); P.round((HAND, 0, .347), .66, .026, 18); P.done(.02)
    P = Piece('cstone', 'pedestals')
    for x in (FIXED, LOOSE): c = (x, 0, 0); P.drum(c, 1.50, -.05, .10, 'kerb', 12, inner=1.36); P.drum(c, 1.40, .10, .29, 'pale', 12, inner=1.26, turn=pi / 12); P.drum(c, 1.31, .29, STEP - .002, 'kerb', 12); joints(P, c, 1.2, 1.402, .11, .292, 9, x); joints(P, c, 1.3, 1.502, -.04, .102, 11, x); groove(P, c, 1.08, STEP + .001); [joints(P, c, .30, 1.08, STEP - .05, STEP, 6, x), groove(P, c, .30, STEP + .001)]; P.round((x, 0, STEP + .006), 1.21, .028, 24)
    P.done(.02)
    # the stick's socket: a ring of stone round the ball it turns on
    P = Piece('cstone', 'socket'); c = (STICK, 0, 0); P.drum(c, 1.10, -.05, .10, 'kerb', 12, inner=.90); P.drum(c, .95, .10, .34, 'pale', 12, inner=.49); P.drum(c, .62, .0, .345, 'carved', 24, lo=False); joints(P, c, .62, .952, .11, .342, 8, .2); joints(P, c, .9, 1.102, -.04, .102, 10); P.round((STICK, 0, .347), .79, .026, 18); P.done(.02)
    P = Piece('cstone', 'basalt')
    for i, (x, y, h) in enumerate(((-19.52, 1.32, 1.25), (-18.98, 1.62, .85), (-19.50, 1.94, .55), (-15.55, 2.22, .95), (-16.08, 2.52, .55), (-15.00, 2.55, .40), (-11.42, 2.28, .60), (-11.05, 2.62, .95), (-11.98, 2.56, .35))): P.drum((x, y, 0), .305, -.05, h, 'basaltmoss', 6, turn=.2 + .03 * i)
    P.done(.022); s = Soup('hi.cpines')
    for i, (x, y, h) in enumerate(((-19.45, 2.52, .95), (-18.35, 2.45, .70), (-14.35, 2.42, .85), (-13.75, 2.62, .58), (-8.35, 2.38, .92), (-7.78, 2.62, .64), (-5.05, 2.35, .80), (-19.55, -1.45, .62), (-11.62, -1.35, .60))):
        for V, F, _ in b.pine(x, y, -.06 - .12 * h, h, i, 6): s.add(V, F, m_('pine'))
        for V, F, _ in b.pine(x, y, -.06 - .12 * h, h, i, 6)[:3]: low('cpine', V, F)
    b.done(s); s = Soup('hi.ctufts'); free = lambda x, y: all(math.hypot(x - q, y) > R_ for q, R_ in ((HAND, 1.05), (STICK, 1.13), (FIXED, 1.52), (LOOSE, 1.52))) and abs(y + 2.18) > .5
    for _ in range(1500):
        x, y = r.uniform(x0 + .4, x1 + .3), r.uniform(-HY + .4, HY - .4)
        if free(x, y): b.tuft(s, r, x, y, bump(x, y) - .04, r.uniform(.04, .09))
    b.done(s)
    # the stick, from the place it turns on (0): a ball that rolls in its socket, a standing stone, and the light at its top in three claws of stone
    P = Piece('stick'); g = 'stick'; P.hi.ball(P.x, .60, m_('pale'), 32, 18); n = 8; A = [math.radians(v) for v in (28, 62, 95, 124)]; low(g, [P.x + .605 * Vector((math.sin(a) * math.cos(2 * pi * i / n), math.sin(a) * math.sin(2 * pi * i / n), math.cos(a))) for a in A for i in range(n)], [(j * n + i, (j + 1) * n + i, (j + 1) * n + (i + 1) % n, j * n + (i + 1) % n) for j in range(3) for i in range(n)])
    P.drum((0, 0, 0), .33, .48, .80, 'kerb', 6, top=False, r2=.27, turn=.5); P.drum((0, 0, 0), .255, .78, 2.02, 'kerbmoss', 6, top=False, r2=.18, turn=.5); P.drum((0, 0, 0), .24, 1.98, 2.20, 'pale', 6, r2=.26, turn=.5); low(g, [P.x + Vector((.24 * math.cos(.5 + 2 * pi * i / 6), .24 * math.sin(.5 + 2 * pi * i / 6), 1.98)) for i in range(6)], [tuple(range(6))[::-1]])
    for z in (1.02, 1.12, 1.78): P.drum((0, 0, 0), .262 - (z - .78) * .06, z, z + .035, 'carved', 6, lo=False, turn=.5)
    for i in range(3): a = .5 + pi / 6 + 2 * pi * i / 3; F = Matrix.Rotation(a, 3, 'Z') @ Matrix.Rotation(.16, 3, 'Y'); P.box(Vector((.235 * math.cos(a), .235 * math.sin(a), 2.40)), (.085, .15, .52), F, 'pale', .006, .62, skip='-z')
    q = [Vector((0, 0, 2.26))] + [Vector((.215 * math.cos(2 * pi * i / 6 + .5), .215 * math.sin(2 * pi * i / 6 + .5), 2.62)) for i in range(6)] + [Vector((0, 0, 3.10))]; light(g, [P.x + v for v in q], [f for i in range(6) for f in ((0, 1 + (i + 1) % 6, 1 + i), (7, 1 + i, 1 + (i + 1) % 6))]); P.done(.012)

# ---- all of it, and its place in one texture
HIGHS = {}; CLOSE = True                                                                                 # (False for a quick look: a looser texture)
def build():
    b.setup(); b.calm(); b.TEX = 2048; b.PAD = 8; b.SKIN = SKIN; LO.clear(); GLOW.clear()
    with bpy.context.temp_override(window=b.window()):
        for c in ('high', 'low', 'glow', 'kit', 'map'): col(c).hide_viewport = False
        for o in [o for o in bpy.data.objects if o.name.split('.')[0] in ('hi', 'lo', 'glow')]: bpy.data.objects.remove(o)
        for f, g in ((still, None), (mini_mouth, 'mini_mouth'), (mini_chisel, 'mini_chisel'), (mini_road, 'mini_road'), (controls, None)):
            t0 = time.time(); had = set(o.name for o in bpy.data.objects); f(); new = [o.name for o in bpy.data.objects if o.name not in had and o.name.startswith('hi.') and not o.name.startswith('hi.shade')]
            if g: HIGHS[g] = new
            print(f'  {f.__name__} {time.time() - t0:.1f} s', flush=True)
        H = lambda *w: [o.name for o in bpy.data.objects if o.name.startswith('hi.') and o.name[3:].split('_')[0] in w]; g_ = ['hi.ledge', 'hi.cledge', 'hi.path', 'hi.tufts', 'hi.ctufts']; HIGHS.update(ledge=g_, cledge=g_, cunder=['hi.cledge'], crim=['hi.cledge'], end=['hi.end'], stick=['hi.stick'], cstone=['hi.handstand', 'hi.pedestals', 'hi.socket', 'hi.basalt'], cpine=['hi.cpines'], under=['hi.ledge'], rim=['hi.ledge'], hill=H('hill'), stone=['hi.arches', 'hi.rail', 'hi.stand', 'hi.foot'], pine=['hi.pines'])
        turned_ = facing()
        for g, (V, F, C) in GLOW.items(): o = obj('glow.' + g, V, F, b.glowing(), 'glow'); b.colour(o, C)
        V, F, part = [], [], []
        for i, g in enumerate(GROUPS): v, f = LO[g]; n = len(V); V += v; F += [tuple(j + n for j in q) for q in f]; part += [i] * len(f)
        o = obj('lo.skin', V, F, b.surface(SKIN), 'low', True); o.data.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', part); o.data.set_sharp_from_angle(angle=math.radians(38)); o.data.uv_layers.new(name='UV'); bpy.context.view_layer.update()
        n_ = {g: sum(len(f) - 2 for f in LO[g][1]) for g in GROUPS}; n_.update({'glow.' + g: sum(len(f) - 2 for f in GLOW[g][1]) for g in GLOW}); n_['still'] = sum(n_[g] for g in STILL + ['glow.stone']); n_['controls'] = sum(n_[g] for g in CONTROLS + ['glow.cstone']); r = unwrap(o, part); split(o, part)
    return dict(triangles=n_, turned=turned_, **r)
def facing():
    """the game draws only the front of a face: every line of light has to look away from the stone it lies on -> how many had to be turned round"""
    dg = bpy.context.evaluated_depsgraph_get(); out = {}
    for g, (V, F, _) in GLOW.items():
        T = [BVHTree.FromObject(bpy.data.objects[n], dg) for n in HIGHS[g]]
        for i, f in enumerate(F):
            P = [V[j] for j in f]; c = sum(P, Vector()) / len(P); n = sum((a.cross(e) for a, e in zip(P, P[1:] + P[:1])), Vector()).normalized(); far = [min((t.ray_cast(c + n * k * .001, n * k, .5)[3] or 9 for t in T)) for k in (1, -1)]
            if far[0] < far[1]: F[i] = f[::-1]; out[g] = out.get(g, 0) + 1
    return out
def unwrap(o, part):
    for x in bpy.context.view_layer.objects: x.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; F = o.data.polygons; over = range(len(F)); cut = 0; edit = lambda on: bpy.ops.object.mode_set(mode='EDIT' if on else 'OBJECT'); uv = o.data.uv_layers[0].data
    def pack(shape): bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0034, shape_method=shape)
    while over and cut < 6:                                                                              # (as build.py's unwrap_giant: what lies double gets a place of its own)
        edit(1); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); edit(0)
        for i in over: F[i].select = True
        edit(1); bpy.ops.uv.smart_project(angle_limit=math.radians(60), margin_method='FRACTION', island_margin=.002, area_weight=.3); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); edit(0); uv = o.data.uv_layers[0].data
        a = np.zeros(len(uv) * 2, np.float32); uv.foreach_get('uv', a); a = a.reshape(-1, 2)
        for p in o.data.polygons: a[list(p.loop_indices)] *= FINE[GROUPS[part[p.index]]]               # (every island belongs to one group, so it is only made bigger or smaller)
        uv.foreach_set('uv', a.ravel()); edit(1); pack('AABB'); edit(0); over = b.texels()[2]; cut += 1; F = o.data.polygons
    if CLOSE: edit(1); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); pack('CONCAVE'); edit(0)
    a = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', a); a = a.reshape(-1, 2); area = lambda q: .5 * abs(sum(q[i][0] * q[i - 1][1] - q[i - 1][0] * q[i][1] for i in range(len(q)))); A = [area(a[list(p.loop_indices)]) for p in o.data.polygons]
    k = {g: math.sqrt(sum(x for x, q in zip(A, part) if q == i) / sum(p.area for p, q in zip(o.data.polygons, part) if q == i)) * 1024 / (U * 1000) for i, g in enumerate(GROUPS)}; return dict(double=len(over), rounds=cut, filled=round(float(sum(A)), 3), px_a_mm={g: round(float(v), 1) for g, v in k.items()})
def split(o, part):
    """a light object for each group, so each is baked from its own detailed pieces"""
    for i, g in enumerate(GROUPS):
        me = o.data.copy(); bm = bmesh.new(); bm.from_mesh(me); q = bm.faces.layers.int['part']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[q] != i], context='FACES'); bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS'); bm.to_mesh(me); bm.free(); clear('lo.' + g); col('low').objects.link(bpy.data.objects.new('lo.' + g, me))
    b.JOBS[SKIN] = [('lo.' + g, tuple(HIGHS[g]), *REACH.get(g, (.05, .14))) for g in GROUPS]; clear('lo.skin')

def bake():
    import desk_blender as d; d.gpu(b.scene()); b.WAIT = True; b.save = lambda: None; b.bake(*[(SKIN, k) for k in ('COLOR', 'NORMAL', 'AO')])
    while b.QUEUE: b.step(); print(' ', b.LOG[-1], flush=True)
    b.WAIT = False
    for o in bpy.data.objects:
        if o.name.startswith('hi.'): o.hide_render = False
def finish():
    """the shade into the colour, and every part by its name, in the ledge's frame, with its own origin"""
    def shade(s): i = bpy.data.images[f'kit_{s}_ao']; b.fill(i, 0); return .22 + .78 * b.px(i)[:, :, :1] ** 1.4
    b.shade = shade; b.shaded(SKIN); k = col('kit'); made = {}
    for o in list(k.objects): bpy.data.objects.remove(o)
    TURN = Matrix.Rotation(-pi / 2, 4, 'Z') @ Matrix.Scale(U * 10, 4)                                   # (1 unit here = 10 cm again, as in every other file: write_glb makes metres of it)
    def put(name, sources):
        bm = bmesh.new()
        for n in sources: bm.from_mesh(bpy.data.objects[n].data)
        me = bpy.data.objects[sources[0]].data.copy(); bm.to_mesh(me); bm.free(); me.name = name; me.transform(TURN @ Matrix.Translation((-AT[sources[0].split('.')[1]], 0, 0))); me.validate(); o = bpy.data.objects.new(name, me); k.objects.link(o); made[name] = sum(len(p.vertices) - 2 for p in me.polygons)
    put('tunnels', ['lo.' + g for g in STILL]); put('controls', ['lo.' + g for g in CONTROLS]); [put(g, ['lo.' + g]) for g in GROUPS if g not in STILL + CONTROLS]
    for g in GLOW: put(dict(stone='glow', cstone='controls_glow').get(g, g + '_glow'), ['glow.' + g])
    return made
def export(): return b.write_glb('tunnels', [o.name for o in col('kit').objects], (SKIN,))                # (the colours as they were baked, 2048: the ledge is 54 cm long; the relief at half of it, as everywhere)
def save(name='tunnels.blend', slim=True):
    if slim:
        for n in ('high', 'low', 'glow'):
            for o in list(col(n).objects): bpy.data.objects.remove(o)
        for i in list(bpy.data.images):
            if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)
        bpy.data.orphans_purge(do_recursive=True)
    for i in bpy.data.images:
        if i.name.startswith('kit_') and i.is_dirty: i.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(b.HERE, name), compress=True)

def stage(kind='high', poses=None):
    """what the windows on both computers show: the collection 'map' with everything in its place, the traps as carousel.js puts them (poses: a file it wrote)"""
    m = col('map'); m.hide_render = m.hide_viewport = False; TURN = Matrix.Rotation(-pi / 2, 4, 'Z') @ Matrix.Scale(U, 4)
    for o in list(m.objects): bpy.data.objects.remove(o)
    def show(g, M):
        parts = dict(still=STILL + CONTROLS).get(g, [g]); own = sum((HIGHS[x] for x in parts), []) if kind == 'high' else ['lo.' + x for x in parts]; own += ['glow.' + x for x in parts]
        for o in list(bpy.data.objects):
            n = o.name
            if n in own: c = o.copy(); m.objects.link(c); c.name = 'map.' + n; c.hide_render = False; c.matrix_world = M @ Matrix.Translation((-AT[parts[0]], 0, 0))
    side = bpy.data.materials.get('t_orange') or mat('t_orange', (1.0, .13, 0), .5, emit=(1.0, .13, 0), es=1.6)      # (the game gives the light its side's colour)
    show('still', Matrix()); show('stick', Matrix.Translation((STICK, 0, 0))); P = json.load(open(poses)) if poses else []
    for g, q in zip(('mini_road', 'mini_mouth', 'mini_chisel'), P):
        if not q['hidden']: x, y, z, w = q['q']; W = Matrix.Translation(q['p']) @ Matrix((*[Vector(v) for v in __import__('mathutils').Quaternion((w, x, y, z)).to_matrix()],)).to_4x4() @ Matrix.Scale(q['size'], 4); show(g, TURN.inverted() @ W @ TURN)
    for o in m.objects:
        if 'glow.' in o.name: o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = side
