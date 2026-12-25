# Concept pictures of five looks for the fixed and the loose block, in the Sleeping giants look (../../STYLE.md): whole, cracking, and what is left. A look reference, not game models. 1 unit = 1 cm.
#   blender --background --factory-startup --python apps/tumblekeep/art/concept/blocks.py -- <output folder> <1..5>      (PCT=50 is half size)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import openvdb
OUT, WHICH = sys.argv[sys.argv.index('--') + 1:][:2]; W = int(WHICH)
reset()
N = np.random.default_rng(40 + W); pi = math.pi; link = bpy.context.scene.collection.objects.link
MOSS = (0.045, 0.11, 0.018)
grey = mat('grey', (0.33, 0.32, 0.29), 0.9, noise=(0.20, 0.195, 0.18), bump=0.6, bscale=5)
mossy = mat('mossy', (0.33, 0.32, 0.29), 0.9, noise=(0.20, 0.195, 0.18), bump=0.6, bscale=5, moss=MOSS, mossy=0.02)
basalt = mat('basalt', (0.13, 0.135, 0.14), 0.75, noise=(0.21, 0.205, 0.195), bump=0.5, bscale=5)
light_ = mat('light', (0.56, 0.52, 0.43), 0.85, noise=(0.40, 0.37, 0.31), bump=0.5, bscale=5)
bone = mat('bone', (0.62, 0.55, 0.41), 0.55, noise=(0.46, 0.39, 0.27), bump=0.35, bscale=4)
slab = mat('slab', (0.40, 0.37, 0.31), 0.85, noise=(0.28, 0.26, 0.22), bump=0.5, bscale=3)
kerb = mat('kerb', (0.26, 0.25, 0.225), 0.9, noise=(0.17, 0.165, 0.15), bump=0.6, bscale=3)
ground = mat('ground', (0.04, 0.09, 0.015), 1, noise=(0.09, 0.11, 0.03), bump=1, bscale=3)
wood = mat('wood', (0.16, 0.085, 0.04), 0.45, noise=(0.11, 0.055, 0.025), bscale=.5)
hot = mat('hot', ORANGE, 0.5, emit=ORANGE, es=2.6); warm = mat('warm', ORANGE, 0.5, emit=ORANGE, es=1.1); ember = mat('ember', (0.10, 0.03, 0.015), 0.9, emit=ORANGE, es=0.03)
white = mat('white', (0.9, 0.9, 0.88), 0.6, emit=(1, 1, 0.96), es=0.6)

# ---- a block as a field on a grid (below 0: stone), so that it can break along rough faces
H = 0.034
class Grid:
    def __init__(g, hx, hy, z1):
        g.lo = np.array((-hx, -hy, -.25), np.float32); g.ax = [np.arange(a, b, H, np.float32) for a, b in zip(g.lo, (hx, hy, z1))]; g.X, g.Y, g.Z = np.meshgrid(*g.ax, indexing='ij'); g.P = (g.X, g.Y, g.Z)
    def noise(g, size, seed):
        r = np.random.default_rng(seed); out = np.zeros(g.X.shape, np.float32); n = [int((a[-1] - a[0]) / size) + 3 for a in g.ax]; v = r.uniform(-1, 1, n).astype(np.float32)
        I, F = [], []
        for a in g.ax: t = (a - a[0]) / size; i = t.astype(int); f = t - i; I.append(i); F.append((f * f * (3 - 2 * f)).astype(np.float32))
        for d in np.ndindex(2, 2, 2):
            w = [(f if k else 1 - f) for f, k in zip(F, d)]; out += v[np.ix_(*[i + k for i, k in zip(I, d)])] * w[0][:, None, None] * w[1][None, :, None] * w[2][None, None, :]
        return out
def rbox(g, c, h, r=.12, turn=0):
    x, y, z = [a - b for a, b in zip(g.P, c)]
    if turn: x, y = x * math.cos(turn) + y * math.sin(turn), y * math.cos(turn) - x * math.sin(turn)
    q = [np.abs(a) - (b - r) for a, b in zip((x, y, z), h)]; return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def ell(g, c, r):
    p = [x - q for x, q in zip(g.P, c)]; a = np.sqrt(sum((q / e) ** 2 for q, e in zip(p, r))); b = np.sqrt(sum((q / e ** 2) ** 2 for q, e in zip(p, r))); return a * (a - 1) / np.maximum(b, 1e-5)
def cap(g, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a, b = np.array(a, np.float32), np.array(b, np.float32); ba = b - a; h = np.clip(sum((x - q) * e for x, q, e in zip(g.P, a, ba)) / max(ba @ ba, 1e-9), 0, 1)
    return np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip(g.P, a, ba))) - (ra + (rb - ra) * h)
def hexa(g, c, r, z0, z1, turn=0):
    x, y = g.X - c[0], g.Y - c[1]; d = np.maximum.reduce([np.abs(x * math.cos(turn + i * pi / 3) + y * math.sin(turn + i * pi / 3)) for i in range(3)]) - r; return np.maximum(d, np.maximum(g.Z - z1, z0 - g.Z))
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def strokes(g, lines, w):
    """how far from lines drawn on the front ((x, z), ...)"""
    d = np.full(g.X.shape, 9, np.float32)
    for l in lines:
        for a, b in zip(l, l[1:]):
            ba = np.array(b) - a; h = np.clip(((g.X - a[0]) * ba[0] + (g.Z - a[1]) * ba[1]) / max(ba @ ba, 1e-9), 0, 1); d = np.minimum(d, np.hypot(g.X - a[0] - h * ba[0], g.Z - a[1] - h * ba[1]))
    return d - w

def mesh(g, F, m, at, name='p', M=None, bias=0):
    if F.min() > -.01: return None
    F = F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6
    v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0)
    if not len(p): return None
    p = p * H + g.lo
    if M is not None: mid = p.mean(0); p = (p - mid) @ np.array(M).T; p[:, 2] -= p[:, 2].min()
    me = bpy.data.meshes.new(name); me.from_pydata((p + np.array(at)).tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); link(o)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 2; return o

# ---- the five looks: each gives (its field, its light's field: thin, just inside the surface, or None; its core: what shines out of its joints and cracks; how high its stump is)
def rune(g, F, lines, w=.075, deep=.10):
    d = strokes(g, lines, w); front = g.Y < 0; carved = np.where(front, d, 9); return np.maximum(F, -np.maximum(carved, -(F + deep))), np.maximum(np.maximum(carved - .012, F + deep - .055), -(F + deep + .05))
def rough(g, F, s=.05, big=.9, seed=1): return F + g.noise(big, seed) * s + g.noise(big * .33, seed + 1) * s * .4
def chisel_(g, F, seed, n, size, lo=.0):
    """flat faces struck off the corners"""
    r = np.random.default_rng(seed)
    for _ in range(n):
        a = r.normal(size=3); a[2] = abs(a[2]) * .8 + lo; a = np.sign(a) * np.maximum(np.abs(a), .35); a /= np.linalg.norm(a); c = np.array((0, 0, size[2])); F = np.maximum(F, sum((x - q) * e for x, q, e in zip(g.P, c, a)) - (np.abs(a) @ np.array(size)) * r.uniform(.80, .90))
    return F
RUNES = [[(-.0, .75), (0, 2.35)], [(0, 2.35), (.62, 1.80)], [(0, 1.75), (.62, 1.22)]]
def standing(g, big):
    if big: F = chisel_(g, rbox(g, (0, 0, 1.45), (2.45, .8, 1.55), .10), 3, 12, (2.45, .8, 1.5)); return (*rune(g, rough(g, F, .06), [[(x - .05, z) for x, z in l] for l in RUNES] + [[(-1.35, 1.0), (-1.35, 2.0)], [(1.45, 1.0), (1.45, 2.0)]]), None, .75)
    F = chisel_(g, rbox(g, (0, 0, 1.25), (1.25, 1.25, 1.25), .22), 5, 14, (1.25, 1.25, 1.25), .1); return (*rune(g, rough(g, F, .06), [[(-.45, .8), (.05, 1.75), (.5, .8)]], .07), None, .5)
def wall(g, big):
    r = np.random.default_rng(8); F = np.full(g.X.shape, 9, np.float32)
    if big:
        for k, cuts in enumerate(((-2.5, -1.05, .35, 1.5, 2.5), (-2.5, -1.7, -.25, .95, 2.5), (-2.4, -.9, .1, 1.25, 2.4))):
            for a, b in zip(cuts, cuts[1:]): F = np.minimum(F, rough(g, rbox(g, ((a + b) / 2, r.uniform(-.05, .05), .5 + k), ((b - a) / 2 - .055, .76 + r.uniform(-.07, .03), .45), .17, r.uniform(-.03, .03)), .05, .7, 20 + k))
        return F, None, rbox(g, (0, 0, 1.42), (2.25, .50, 1.38), .1), 1.02
    for i, (x, y, z) in enumerate(np.ndindex(2, 2, 2)): F = np.minimum(F, rough(g, rbox(g, ((x - .5) * 1.25 + (.12 if (y + z) % 2 else -.1) * 0, (y - .5) * 1.25, .62 + z * 1.25), (.585, .585, .585), .2, r.uniform(-.05, .05)), .05, .6, 30 + i))
    return F, None, rbox(g, (0, 0, 1.25), (.95, .95, .95), .1), .6
def columns(g, big):
    r = np.random.default_rng(4); F = np.full(g.X.shape, 9, np.float32); R = .435
    if big:
        for row, y in ((0, -.41), (1, .41)):
            for i in range(5): x = (i - 2) * 1.0 + (.25 if row else -.25); F = np.minimum(F, hexa(g, (x, y), R, -.2, 2.55 + r.uniform(0, .45)))
        return F + g.noise(.8, 3) * .03, None, rbox(g, (0, 0, 1.2), (2.25, .36, 1.15), .1), .7
    F = hexa(g, (0, 0), 1.17, .02, 2.45); d = np.abs(g.Z - 1.25) - .10; F = rough(g, F, .035, .8, 6); return np.maximum(F, -np.maximum(d, -(F + .09))), np.maximum(np.maximum(d - .01, F + .05), -(F + .14)), None, .5
def tooth(g, x, w, d, z0, h, roots):
    F = rbox(g, (x, 0, z0 + h * (.68 if roots else .62)), (w, d, h * (.25 if roots else .32)), .30)
    for a in (-1, 1):
        for b in (-1, 1): F = smin(F, ell(g, (x + a * w * .48, b * d * .46, z0 + h * .92), (w * .46, d * .46, .42)), .08)
    F = np.maximum(F, -smin(cap(g, (x - w, 0, z0 + h * 1.06), (x + w, 0, z0 + h * 1.06), .20), cap(g, (x, -d, z0 + h * 1.08), (x, d, z0 + h * 1.08), .18), .05)); neck = ell(g, (x, 0, z0 + h * .32), (w * .84, d * .84, h * .36)); F = smin(F, neck, .22)
    if roots:
        for a in (-1, 1): F = smin(F, cap(g, (x + a * w * .42, 0, z0 + .9), (x + a * w * .62, 0, z0 + .20), .42, .19), .16)
    return F
def teeth(g, big):
    if big:
        F = np.minimum.reduce([tooth(g, x, .78, .76, .1, 2.75 + .1 * (x == 0), False) for x in (-1.64, 0, 1.64)]) + g.noise(.8, 3) * .03; gum = smin(smin(ell(g, (-1.64, 0, .05), (.98, .92, .62)), ell(g, (0, 0, .05), (1.0, .92, .62)), .25), ell(g, (1.64, 0, .05), (.98, .92, .62)), .25)
        g.gum = np.maximum(rough(g, gum, .05, .6), -(F - .04)); return F, None, None, 1.05
    return tooth(g, 0, 1.16, 1.12, 0, 2.4, True) + g.noise(.8, 3) * .03, np.maximum(np.abs(g.Z - .98) - .05, np.abs(tooth(g, 0, 1.16, 1.12, 0, 2.4, True) + g.noise(.8, 3) * .03) - .02), None, .5
def face(g, big, awake=False):
    if big:
        F = rbox(g, (0, .06, 1.42), (2.42, .70, 1.55), .42); F = smin(F, ell(g, (0, -.55, 1.30), (.34, .52, .52)), .16); F = smin(F, ell(g, (0, -.45, 1.75), (.22, .36, .55)), .14)
        for s in (-1, 1): F = smin(F, cap(g, (s * .28, -.62, 2.22), (s * 1.75, -.46, 2.12), .20, .16), .14); F = smin(F, ell(g, (s * 1.0, -.42, 1.78), (.46, .32, .22)), .06); F = smin(F, ell(g, (s * 1.45, -.45, 1.05), (.55, .32, .38)), .25)
        F = smin(F, cap(g, (-.62, -.60, .72), (.62, -.60, .72), .13), .10); F = smin(F, cap(g, (-.50, -.60, .45), (.50, -.60, .45), .14), .10); F = rough(g, F, .05); F = np.maximum(F, -(strokes(g, [[(-.75, .60), (.75, .60)]], .03) + (g.Y > -.45) * 9))
        eyes = [[(s * .62, 1.72), (s * 1.0, 1.62), (s * 1.38, 1.74)] for s in (-1, 1)]; return (*rune(g, F, eyes, .10 if awake else .05, .13), None, .95)
    F = rbox(g, (0, .05, 1.22), (1.2, 1.12, 1.22), .52); F = smin(F, ell(g, (0, -1.08, 1.08), (.22, .30, .30)), .12); F = smin(F, cap(g, (-.75, -1.0, 1.68), (.75, -1.0, 1.68), .13), .12); F = smin(F, cap(g, (-.35, -1.04, .55), (.35, -1.04, .55), .10), .08); F = rough(g, F, .05)
    return (*rune(g, F, [[(s * .28, 1.36), (s * .50, 1.28), (s * .74, 1.37)] for s in (-1, 1)], .085 if awake else .045, .11), None, .55)
LOOK = [standing, wall, columns, teeth, face][W - 1]; NAME = ['Standing stone', 'Fitted wall', 'Basalt columns', "Giant's teeth", 'Sleeping face'][W - 1]
STONE = [(mossy, light_), (grey, light_), (basalt, light_), (bone, bone), (mossy, light_)][W - 1]

def block(big, state, at):
    g = Grid(2.85, 1.35, 3.45) if big else Grid(1.7, 1.7, 2.95); F, L, core, low = LOOK(g, big, True) if W == 5 and state == 1 else LOOK(g, big); m = STONE[0 if big else 1]; at = Vector((*at, 0)); F = np.maximum(F, -g.Z)
    gum = getattr(g, 'gum', None)
    if gum is not None: mesh(g, np.maximum(gum, -g.Z - .1), grey, at, 'gum')
    band = np.maximum(gum - .035, np.maximum(-F - .20, .52 - g.Z)) if gum is not None else None
    if state == 0:
        mesh(g, F, m, at, 'whole')
        for q in (L, core): q is not None and mesh(g, q, hot, at, 'light')
        if gum is not None: mesh(g, np.maximum(F - .025, np.abs(g.Z - (.60 + g.noise(.8, 9) * .05)) - .04), hot, at, 'light')
        return
    # cells: rough pieces round scattered points
    hx, hy, hz = (2.4, .75, 2.9) if big else (1.2, 1.2, 2.45); n = 30 if big else 16; S = np.stack([N.uniform(-hx, hx, n), N.uniform(-hy, hy, n), N.uniform(.15, hz, n)], 1); warp = [g.noise(.55, 50 + i) * .16 + g.noise(.2, 60 + i) * .05 for i in range(3)]
    D = np.stack([np.sqrt(sum((p + w - q) ** 2 for p, w, q in zip(g.P, warp, s))) for s in S]); own = D.argmin(0); D.sort(0); edge = (D[1] - D[0]) * .5
    if state == 1:
        hit = np.array((.9, -.9, 2.3)) if big else np.array((.5, -1.2, 1.9)); far = np.sqrt(sum((p - q) ** 2 for p, q in zip(g.P, hit))); w = np.clip(.050 - far * (.012 if big else .014), .006, .050)
        crack = edge - w; deep = -.34; F1 = np.maximum(F, -np.maximum(crack, -(F - deep)))
        top = np.linalg.norm(S - (hit + (.7 if big else .3, .3, .55)), axis=1).argsort()[:3 if big else 2]; chip = np.maximum(np.where(np.isin(own, top), -edge - .01, .3), -(F + .45)); F1 = np.maximum(F1, -chip)            # (chips that have gone)
        mesh(g, F1, m, at, 'cracked'); inner = np.maximum(F + .27, -(F + .60)); inner = np.maximum(inner, np.where(np.isin(own, top), .3, crack - .02)); mesh(g, inner, hot, at, 'heat')
        for q in (L, core): q is not None and mesh(g, np.maximum(q, -np.maximum(crack, -9)) if q is L else np.maximum(q, np.where(np.isin(own, top), .3, -9)), warm, at, 'light')
        if gum is not None: mesh(g, np.maximum(F1 - .025, np.abs(g.Z - (.60 + g.noise(.8, 9) * .05)) - .04), warm, at, 'light')
        gone, amount = top, .85
    else:
        tall = low + g.noise(.45, 70) * .22 + g.noise(.17, 71) * .10; hollow = np.clip(np.maximum(np.abs(g.X) / hx, np.abs(g.Y) / hy), 0, 1); tall = (tall + N.uniform(-.38, .42, n).astype(np.float32)[own]) * (.55 + .62 * hollow ** 3)          # (its edge stands higher than its middle)
        keep = np.maximum(F, g.Z - tall)
        if big: mesh(g, keep, m, at, 'stump')
        if L is not None and big: mesh(g, np.maximum(L, g.Z - tall + .03), ember, at, 'dead')
        gone, amount = [i for i in np.argsort(S[:, 2]) if S[i, 2] > low + .25][:(11 if big else 9)], .60 if big else .74
    put = [(0, 0, 2.55 if big else .1)] if big else []; R = np.random.default_rng(90 + W)
    for i in gone:
        piece = np.maximum(F, np.where(own == i, -edge + .015, .3)); r = .62 * amount
        for _ in range(60):
            a = R.uniform(-3.1, 3.1) if big else R.uniform(-1.6, 1.6); b = R.uniform(-2.1, 2.1) if big else R.uniform(-1.5, 1.5)
            if big and abs(b) < 1.15 and abs(a) < 2.9: continue
            if not big and state == 1 and math.hypot(a, b) < 1.95 and max(abs(a), abs(b)) < 1.75: b = -1.85;
            if all(math.hypot(a - x, b - y) > .72 * amount + .35 for x, y, _ in put[1 if big else 0:]): break
        put.append((a, b, r)); q = Quaternion(R.normal(size=4)).normalized().to_matrix() * amount; mesh(g, piece, m, at + Vector((a, b, 0)), 'bit', q)
    s = Soup('crumbs')
    for _ in range(70 if state == 2 else 22):
        a, b = R.normal(0, 1.5 if big else 1.0), R.normal(0, 1.0); k = R.uniform(.04, .15)
        if big and state == 1 and abs(b) < .95: b = -1.0 - abs(R.normal(0, .35))
        if not big and state == 1 and max(abs(a), abs(b)) < 1.3: b = -1.4 - abs(R.normal(0, .3))
        s.box(at + Vector((a, b, k * .35)), (k, k * R.uniform(.6, 1.2), k * .8), Quaternion(R.normal(size=4)).normalized().to_matrix(), m, k * .15)
    s.done(.01, 1)

# ---- where they stand: a stretch of road from left to right, the big one's row behind, the small one's before it; a boulder for its size
s = Soup('road'); x = -12.5
while x < 13.5:
    L_ = rnd.uniform(2.2, 3.2); y = -7.2
    for b in (3.1, 2.6, 3.4, 2.7): s.box((x + L_ / 2 + rnd.uniform(-.1, .1), y + b / 2, -.25), (L_ - .08, b - .08, .5), None, slab, .03); y += b
    s.box((x + L_ / 2, 5.25, .35), (L_ - .07, 1.0, 1.7), None, kerb, .04); s.box((x + L_ / 2, 4.735, .92), (L_ - .02, .05, .10), None, warm); s.box((x + L_ / 2, -7.7, -.25), (L_ - .07, .9, .56), None, kerb, .04); x += L_
s.done(.05, 2); t = Soup('grass'); t.box((0, 13, -1), (60, 15, 1.4), None, ground); t.box((0, 0, -1.5), (60, 60, 1), None, ground); t.done()
for k, x in enumerate((-7.0, .2, 7.4)): block(True, k, (x, 1.6)); block(False, k, (x, -3.7))
b = Soup('boulder'); b.ball((11.4, -3.4, 1.5), 1.5, kerb, 40, 24)
for ax in (Vector((1, .3, .5)), Vector((-.4, 1, .3))):
    q = ax.normalized().to_track_quat('Z', 'Y'); n = 40; V = [Vector((11.4, -3.4, 1.5)) + q @ Vector((1.5 * a * math.cos(2 * pi * i / n), 1.5 * a * math.sin(2 * pi * i / n), 1.5 * h)) for a, h in ((1, -.08), (1.02, -.08), (1.02, .08), (1, .08)) for i in range(n)]
    b.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], hot, True)
b.done()
def text(t, p, size):
    c = bpy.data.curves.new('t', 'FONT'); c.body = t; c.size = size; c.extrude = .02; c.align_x = 'CENTER'; c.align_y = 'CENTER'; f = 'C:/Windows/Fonts/georgiab.ttf'
    if os.path.exists(f): c.font = bpy.data.fonts.load(f, check_existing=True)
    o = bpy.data.objects.new('t', c); o.location = p; o.rotation_euler = (math.radians(52), 0, 0); c.materials.append(white); link(o); o.visible_shadow = False
text(f'{W}  {NAME}', (0, 6.6, 3.4), 1.25)
for q, x in zip(('whole', 'cracking', 'what is left'), (-7.0, .2, 7.4)): text(q, (x, -7.75, .30), .72)
world((.5, .45, .42), .45); light('AREA', (-13, -12, 19), (0, 0, .5), 8200, (1, .87, .70), 5); light('AREA', (17, 6, 14), (0, 0, .5), 2600, (.58, .74, 1), 9); light('AREA', (0, 17, 11), (0, 0, 1), 2000, (1, .9, .7), 9)
render(f'{OUT}/block-{W}.png', (0, -25.5, 19.0), (0.5, -.85, .3), 44, (1700, 1150), 48)
