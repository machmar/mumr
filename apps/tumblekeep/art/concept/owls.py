# Concept pictures of three stone owls that spit pebbles, on their pedestals beside a road of the real S map, in the Sleeping giants look (../../STYLE.md). A look reference, not game models. An owl's own shape: 1 unit = 1 cm.
#   py -3 models/desk.py --name owl blender --file kit-full.blend apps/tumblekeep/art/concept/owls.py --get <pictures> -- <output folder> <1..3> [low]      (needs models/tmp/owl/perches.json: where the pedestals stand)
import sys, os, json, math, subprocess; HERE = os.path.dirname(os.path.abspath(__file__)); MOD = os.path.join(HERE, '..', '..', 'models'); sys.path[:0] = [HERE, MOD]
import bpy, bmesh, openvdb, numpy as np
from mathutils import Vector, Matrix
import desk_blender as d, build as b
from common import mat, Soup, ORANGE, BLUE
A = [a for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('desk:')]; OUT, N = os.path.abspath(A[0]), int(A[1]); LOWQ = 'low' in A; pi = math.pi; os.makedirs(OUT, exist_ok=True)
b.use('s'); f = 'apps/tumblekeep/models/tmp/owl/w.json'; subprocess.run(['node', 'apps/tumblekeep/models/assemble.js', f, 's', '1.4', '.7', '1'], check=True); b.assemble(f)
for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = n != 'map'
MAP = b.col('map'); link = MAP.objects.link; H = .045 if LOWQ else .032

def small(m):
    """common.mat is made for 1 unit = 10 cm: here everything is ten times finer"""
    for x in m.node_tree.nodes:
        if x.type == 'TEX_NOISE': x.inputs['Scale'].default_value *= 9
        if x.type == 'BUMP': x.inputs['Distance'].default_value = .014
    return m
MOSS = (.045, .11, .018)
stone = small(mat('o.stone', (.40, .385, .35), .9, noise=(.25, .245, .225), bump=.7, bscale=5, moss=MOSS, mossy=-.05)); mossy = small(mat('o.mossy', (.37, .355, .32), .9, noise=(.23, .225, .205), bump=.7, bscale=5, moss=MOSS, mossy=.26))
basalt = small(mat('o.basalt', (.12, .125, .13), .75, noise=(.19, .185, .175), bump=.5, bscale=5, moss=MOSS, mossy=.0)); pebble = small(mat('o.pebble', (.36, .34, .30), .9, noise=(.24, .23, .205), bump=.5, bscale=5)); black = mat('o.black', (.01, .01, .01), .4)
marble = small(mat('o.marble', (.20, .195, .185), .8, noise=(.13, .128, .12), bump=.5, bscale=5))
def glow(name, c, s): return mat(name, c, .5, emit=c, es=s)
blue, orange = glow('o.blue', BLUE, 1.7), glow('o.orange', ORANGE, 1.5)

class Grid:
    def __init__(g, lo, hi): g.lo = np.array(lo, np.float32); g.ax = [np.arange(a, c, H, np.float32) for a, c in zip(lo, hi)]; g.X, g.Y, g.Z = np.meshgrid(*g.ax, indexing='ij'); g.A = np.abs(g.Y); g.F = np.full(g.X.shape, 9, np.float32)
    def ell(g, c, r, both=False): p = [x - q for x, q in zip((g.X, g.A if both else g.Y, g.Z), c)]; a = np.sqrt(sum((q / e) ** 2 for q, e in zip(p, r))); e = np.sqrt(sum((q / e ** 2) ** 2 for q, e in zip(p, r))); return a * (a - 1) / np.maximum(e, 1e-5)
    def cap(g, a, c, ra, rb=None):
        rb = ra if rb is None else rb; a, c = np.array(a, np.float32), np.array(c, np.float32); v = c - a; h = np.clip(sum((x - q) * e for x, q, e in zip((g.X, g.A, g.Z), a, v)) / max(v @ v, 1e-9), 0, 1)
        return np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip((g.X, g.A, g.Z), a, v))) - (ra + (rb - ra) * h)
    def add(g, D, k=.2): h = np.clip(.5 + .5 * (g.F - D) / k, 0, 1); g.F = g.F * (1 - h) + D * h - k * h * (1 - h); return g
    def cut(g, D, k=.1): h = np.clip(.5 - .5 * (g.F + D) / k, 0, 1); g.F = g.F * (1 - h) - D * h + k * h * (1 - h); return g
    def noise(g, size, seed):
        r = np.random.default_rng(seed); out = np.zeros(g.X.shape, np.float32); v = r.uniform(-1, 1, [int((a[-1] - a[0]) / size) + 3 for a in g.ax]).astype(np.float32); I, F = [], []
        for a in g.ax: t = (a - a[0]) / size; i = t.astype(int); q = t - i; I.append(i); F.append((q * q * (3 - 2 * q)).astype(np.float32))
        for o in np.ndindex(2, 2, 2): w = [(q if k else 1 - q) for q, k in zip(F, o)]; out += v[np.ix_(*[i + k for i, k in zip(I, o)])] * w[0][:, None, None] * w[1][None, :, None] * w[2][None, None, :]
        return out
    def worn(g, a=.05): g.F += g.noise(.9, 3) * a + g.noise(.3, 4) * a * .5; return g
    def mesh(g, m, name):
        F = g.F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6; v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0); return raw((p * H + g.lo).tolist(), q[:, ::-1].tolist(), m, name)
def raw(V, F, m, name):
    me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(m); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); link(o); return o
def ball(c, r, m, squash=(1, 1, 1), turn=None):
    s = Soup('ball'); s.ball((0, 0, 0), r, m, 28, 16, squash); me = s.done(); [k.objects.unlink(me) for k in list(me.users_collection)]; link(me); me.data.transform(Matrix.Translation(Vector(c)) @ (turn or Matrix.Identity(4))); return me
def ringed(c, r, w, m, to):
    """a round bar (an eye's ring) that looks towards `to`"""
    q = Vector(to).normalized().to_track_quat('Z', 'Y'); n, k = 40, 10; V = [Vector(c) + q @ Vector(((r + w * math.cos(2 * pi * j / k)) * math.cos(2 * pi * i / n), (r + w * math.cos(2 * pi * j / k)) * math.sin(2 * pi * i / n), w * math.sin(2 * pi * j / k))) for i in range(n) for j in range(k)]
    return raw([tuple(v) for v in V], [(i * k + j, i * k + (j + 1) % k, (i + 1) % n * k + (j + 1) % k, (i + 1) % n * k + j) for i in range(n) for j in range(k)], m, 'ring')
frac = lambda x: x - np.floor(x)
def scales(g, z0, z1, w=.62, h=.50, deep=.085):
    """rows of overlapping breast feathers on what looks forward, their tips standing off"""
    s = frac((g.Z + .17 * np.abs(np.cos(pi * g.Y / w))) / h); on = np.clip((g.X - .15) / .5, 0, 1) * np.clip((g.Z - z0) / .3, 0, 1) * np.clip((z1 - g.Z) / .3, 0, 1); g.F -= deep * (1 - s) * on; return g
def feet(g, x=1.15, y=.62):
    for e in (-.30, 0, .30): g.add(g.cap((x - .5, y + e * .5, .22), (x + .28, y + e, .12), .19, .15), .06)
    return g

# ---- the three: each -> (objects of the body, objects of the head, the middle the head turns about, where the beak spits from)
def watcher():
    g = Grid((-2.1, -2.2, -.2), (2.1, 2.2, 4.5)); g.add(g.ell((-.05, 0, 2.0), (1.22, 1.30, 2.15))).add(g.cap((-.9, 0, .8), (-1.35, 0, .15), .55, .35), .3); scales(g, .5, 3.5)
    w = g.ell((-.25, 1.22, 2.15), (1.02, .36, 1.75), True); w = w + .07 * np.abs(np.sin((g.X * .9 + g.Z * .28) * 5.2)) ** .5 * np.clip((2.6 - g.Z) / .6, 0, 1); g.add(w, .07); feet(g).worn(); body = [g.mesh(mossy, 'watcher')]
    h = Grid((-2.0, -2.2, 3.2), (2.2, 2.2, 7.0)); h.add(h.ell((0, 0, 4.72), (1.34, 1.55, 1.22))); h.add(h.cap((.15, .85, 5.45), (-.05, 1.30, 6.35), .42, .10), .25)
    h.add(h.cap((1.05, .05, 4.9), (.75, 1.05, 5.75), .22, .16), .18); h.cut(h.ell((1.42, .66, 4.78), (.48, .74, .80), True), .10); h.add(h.cap((1.18, 0, 5.15), (1.50, 0, 4.30), .20, .11), .10)
    a = np.arctan2(h.Z - 4.78, h.A - .66); r = np.hypot(h.Z - 4.78, h.A - .66); h.F += .045 * np.abs(np.sin(a * 9)) * np.clip((h.X - .6) / .3, 0, 1) * np.clip((r - .42) / .1, 0, 1) * np.clip((.85 - r) / .1, 0, 1); h.worn(.04); head = [h.mesh(stone, 'watcher.head')]
    for s in (-1, 1): t = (1, s * .16, .02); head += [ringed((1.13, s * .64, 4.80), .30, .085, blue, t), ball((.98, s * .64, 4.80), .27, black)]
    return body, head, (0, 0), (1.5, 0, 4.25)
def sleeper():
    g = Grid((-2.5, -2.5, -.2), (2.7, 2.5, 5.2)); g.add(g.ell((0, 0, 2.15), (1.95, 2.02, 2.15))).add(g.ell((-.05, 0, 3.15), (1.72, 1.80, 1.55)), .5); g.add(g.cap((.55, .95, 4.25), (.20, 1.30, 4.85), .34, .12), .3); scales(g, .3, 2.1, .75, .55, .10)
    w = g.ell((-.15, 1.72, 1.75), (1.35, .48, 1.45), True) + .08 * np.abs(np.sin((g.X * .8 + g.Z * .5) * 4.6)) ** .5 * np.clip((1.9 - g.Z) / .5, 0, 1); g.add(w, .08); feet(g, 1.45, .72)
    g.add(g.ell((1.32, .78, 2.78), (.62, .70, .52), True), .16); g.add(g.cap((1.62, .25, 3.62), (1.05, 1.42, 3.92), .20, .15), .16); g.cut(g.ell((1.95, .74, 3.36), (.42, .40, .15), True), .05); g.cut(g.ell((2.05, 0, 2.72), (.55, .27, .24)), .06); g.add(g.cap((1.70, 0, 3.62), (2.28, 0, 2.98), .27, .10), .10); g.add(g.cap((1.70, 0, 2.34), (2.12, 0, 2.40), .24, .12), .08); g.worn(.06)
    body = [g.mesh(mossy, 'sleeper')] + [ball((1.50, s * .74, 3.37), .30, blue, (.8, 1.18, .42)) for s in (-1, 1)] + [ball((1.50, 0, 2.72), .22, black)]
    return body, [], (0, 0), (2.1, 0, 2.72)
def screecher():
    g = Grid((-2.3, -3.3, -.2), (3.3, 3.3, 7.2)); g.add(g.cap((-.55, 0, 1.0), (.55, 0, 3.3), 1.15, .95)).add(g.ell((.95, 0, 4.15), (1.25, 1.20, 1.0)), .3).add(g.cap((-.9, 0, .8), (-1.5, 0, .1), .5, .3), .3); scales(g, .7, 3.1, .60, .52, .09); feet(g, .95, .60)
    y, z = g.A, g.Z; top = 3.5 + 1.5 * np.sqrt(np.clip((y - .8) / 2.0, 0, 1)) + 1.5 * np.clip((y - .8) / 2.0, 0, 1); step = np.floor((y - .85) / .42); low = .9 + .62 * step + .34 * np.abs(frac((y - .85) / .42) - .5) * 1.6
    wing = np.maximum(np.maximum(np.abs(g.X + .25 + .10 * (y - 1)) - (.36 - .045 * (y - .9)), z - top), np.maximum(low - z, np.maximum(y - 2.92, .3 - y))) + .07 * np.exp(-((frac((y - .85) / .42)) * (1 - frac((y - .85) / .42)) / .05)) * (z < top - .95); g.add(wing * .8, .12)
    g.add(g.cap((1.95, .10, 4.75), (.55, 1.28, 5.55), .24, .10), .14); g.add(g.cap((1.75, 0, 4.62), (2.75, 0, 4.12), .42, .10), .14); g.add(g.cap((1.45, 0, 3.25), (2.45, 0, 2.85), .40, .15), .12); g.cut(g.cap((1.30, 0, 3.85), (2.9, 0, 3.50), .30, .36), .06); g.cut(g.ell((1.98, .72, 4.45), (.34, .34, .20), True), .05); g.worn(.055)
    body = [g.mesh(mossy, 'screecher')] + [ball((1.70, s * .68, 4.44), .25, blue, (.8, 1.15, .62), Matrix.Rotation(s * .35, 4, 'X')) for s in (-1, 1)] + [ball((1.22, 0, 3.80), .30, blue)]
    return body, [], (0, 0), (2.5, 0, 3.75)
def pedestal(z):
    """a column of the map's own basalt up from the table, a round carved stone on it with a ring of light; its top at 0"""
    s = Soup('column'); foot = -z * 100 - 2.9
    V = [(1.72 * math.cos(pi / 3 * i), 1.72 * math.sin(pi / 3 * i), h) for h in (foot, -.75) for i in range(6)]; s.add(V, [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [tuple(range(6, 12))], basalt)
    for a, dz in ((.5, 2.0), (2.7, 4.6), (4.6, 3.1)): x, y = 2.1 * math.cos(a), 2.1 * math.sin(a); s.add([(x + .95 * math.cos(pi / 3 * i), y + .95 * math.sin(pi / 3 * i), h) for h in (foot, -.75 - dz) for i in range(6)], [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)] + [tuple(range(6, 12))], basalt)
    o = s.done(.06); [k.objects.unlink(o) for k in list(o.users_collection)]; link(o)
    g = Grid((-2.3, -2.3, -1.0), (2.3, 2.3, .3)); r = np.hypot(g.X, g.Y); g.F = np.maximum(r - 2.0 + .06 * np.abs(np.sin(np.arctan2(g.Y, g.X) * 6)) ** 8, np.abs(g.Z + .42) - .44); g.cut(np.hypot(r - 2.02, g.Z + .42) - .13, .04); g.worn(.05); return [o, g.mesh(mossy, 'cap'), ringed((0, 0, -.42), 1.93, .055, blue, (0, 0, 1))]
def boulder(p, turn):
    o = [ball((0, 0, 0), 1.5, marble)]; q = Matrix.Rotation(turn, 4, 'Y')
    for ax in ((1, .3, .5), (-.4, 1, .3)):
        u = Vector(ax).normalized().to_track_quat('Z', 'Y'); n = 60; V = [u @ Vector((1.5 * a * math.cos(2 * pi * i / n), 1.5 * a * math.sin(2 * pi * i / n), 1.5 * h)) for a, h in ((.98, -.075), (1.012, -.075), (1.012, .075), (.98, .075)) for i in range(n)]; o.append(raw([tuple(v) for v in V], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], orange, 'band'))
    for x in o: x.matrix_world = Matrix.Translation(p) @ Matrix.Scale(.1, 4) @ q
def stone_at(p, r, seed):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r); R = np.random.default_rng(seed)
    for v in bm.verts: v.co *= 1 + R.uniform(-.13, .13)
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free(); me.materials.append(pebble); o = bpy.data.objects.new('p', me); link(o); o.matrix_world = Matrix.Translation(p) @ Matrix.Rotation(seed, 4, (1, .5, .2)) @ Matrix.Scale(.1, 4); return o

P = json.load(open('apps/tumblekeep/models/tmp/owl/perches.json'))['s']; at = P['perches'][0][1]; road = np.array(P['lanes'][0][0]) * 10; yaw = math.atan2(at['to'][1], at['to'][0]); base = Vector((at['x'] * 10, at['y'] * 10, at['z'] * 10 + .335))
to = Vector((*at['to'], 0)); cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(road, axis=0), axis=1))]); here = cum[-1] * at['at']; along = lambda s: Vector([np.interp(s, cum, road[:, i]) for i in range(3)]); way = (along(here + .1) - along(here - .1)).normalized(); left = Vector((-way.y, way.x, 0)).normalized()
def flight(a, c, high, r, n, seed, last=.96):
    """pebbles on their way from a to c, as one sees them one after another: an arc"""
    for i in range(n): t = last * (i + .6) / n if n > 1 else .5; q = a.lerp(c, t); q.z += high * 4 * t * (1 - t); stone_at(q, r, seed + i)
body, head, _, spit = [watcher, sleeper, screecher][N - 1](); target = along(here - (.75, .55, .95)[N - 1]) + left * (0, -.05, -.10)[N - 1] + Vector((0, 0, .152))
v = target - base; look = math.atan2(v.y, v.x); M0 = Matrix.Translation(base) @ Matrix.Scale(.1, 4); turned = look if N != 1 else yaw + .35 * ((look - yaw + pi) % (2 * pi) - pi)
for o in body: o.matrix_world = M0 @ Matrix.Rotation(turned, 4, 'Z')
for o in head: o.matrix_world = M0 @ Matrix.Rotation(look, 4, 'Z')
for o in pedestal(at['z']): o.matrix_world = M0 @ Matrix.Rotation(yaw, 4, 'Z')
beak = M0 @ Matrix.Rotation(look, 4, 'Z') @ Vector(spit); boulder(target, .7); hit = target + (beak - target).normalized() * .16
if N == 1: flight(beak, hit, .22, .34, 4, 1)
if N == 2:
    for i, e in enumerate((-.42, -.2, 0, .22, .45)): c = target + way * e * 1.1 + Vector((0, 0, -.05)); flight(beak, c, .16, .27, 1, 10 + i); q = beak.lerp(c, .82); q.z += .16 * 4 * .82 * .18; stone_at(q, .27, 20 + i)
if N == 3: flight(beak, hit, .10, .62, 1, 30)
R_ = np.random.default_rng(3)
for i in range(9 if N != 2 else 6): u = Vector(R_.normal(size=3)).normalized(); stone_at(hit + u * R_.uniform(.03, .20) + Vector((0, 0, .03)), R_.uniform(.05, .13), 40 + i)
S = b.scene(); smp = 40 if LOWQ else 200; size = (900, 640) if LOWQ else (1500, 1060); side = -to; mid = base.lerp(target, .5); eye = mid + to * 3.3 - way * 1.3 + Vector((0, 0, 2.5)); d.picture(f'{OUT}/owl-{N}-road.png', eye, mid + Vector((0, 0, .12)), 62, size, smp, S)
for o in bpy.data.objects:
    if N == 1 and o.name.split('.')[0] == 'p': o.hide_render = True                                         # (they would hide its face)
face = Vector((math.cos(look), math.sin(look), 0)); c = base + Vector((0, 0, (.28, .22, .27)[N - 1])); e = Vector((-face.y, face.x, 0)); d.picture(f'{OUT}/owl-{N}-near.png', c + face * 1.55 + e * (.75, .75, .6)[N - 1] + Vector((0, 0, .5)), c, (62, 62, 52)[N - 1], (640, 640) if LOWQ else (1060, 1060), smp, S)
