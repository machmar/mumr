# The Sleeping giants concept scene (../../STYLE.md): makes the pictures in art/. A look reference, not a game model: far too heavy for a
# headset, and it only knows the S map. Needs ../../models/courses.json (models/export-course.js). 1 unit = 10 cm. Run in the repo's root:
#   blender --background --factory-startup --python apps/tumblekeep/art/concept/giants.py -- <output folder>
# SHOT=ear or SHOT=inside (environment) makes the pictures of the broken gate with the ear, and of the head cut open; PCT=50 is half size.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import openvdb
from mathutils.bvhtree import BVHTree
OUT = sys.argv[sys.argv.index('--') + 1]
reset()
MOSS = (0.045, 0.11, 0.018)
stone = mat('giant', (0.30, 0.29, 0.26), 0.9, noise=(0.17, 0.17, 0.155), bump=0.9, bscale=7, moss=MOSS, mossy=0.28, bare=(((-5.35, -1.75, .6), 1.35), ((-1.3, -1.95, 1.0), .5)))
beard = mat('beard', (0.05, 0.10, 0.02), 1, noise=(0.11, 0.15, 0.03), bump=1.0, bscale=14)
basalt = mat('basalt', (0.10, 0.105, 0.11), 0.75, noise=(0.17, 0.165, 0.155), bump=0.5, bscale=10, moss=MOSS, mossy=0.12)
ground = mat('ground', (0.04, 0.09, 0.015), 1, noise=(0.10, 0.12, 0.03), bump=1, bscale=9)
slab = mat('slab', (0.50, 0.46, 0.38), 0.85, noise=(0.36, 0.33, 0.28), bump=0.5, bscale=9)
kerb = mat('kerb', (0.33, 0.31, 0.28), 0.9, noise=(0.22, 0.21, 0.19), bump=0.6, bscale=9)
bark = mat('bark', (0.08, 0.045, 0.02), 1); pine = mat('pine', (0.018, 0.06, 0.022), 1, noise=(0.04, 0.10, 0.03), bscale=5)
bone = mat('bone', (0.75, 0.68, 0.52), 0.6, noise=(0.6, 0.5, 0.36)); wood = mat('wood', (0.16, 0.085, 0.04), 0.45, noise=(0.11, 0.055, 0.025), bscale=3)
rune = [mat(f'rune{k}', SIDE[k], 0.5, emit=SIDE[k], es=1.6) for k in (0, 1)]
dark = mat('dark', (0.02, 0.02, 0.02), 1)

# ---- the giant as a signed distance field, smooth unions of ellipsoids and capsules
H = 0.02; X0, X1, Y0, Y1, Z0, Z1 = -7.1, 1.2, -3.5, 1.0, -0.35, 1.9
gx, gy, gz = np.arange(X0, X1, H, np.float32), np.arange(Y0, Y1, H, np.float32), np.arange(Z0, Z1, H, np.float32)
G = np.full((len(gx), len(gy), len(gz)), 9, np.float32); B = G.copy()
def put(F, fn, lo, hi, k=0.12, op='add'):
    a = [max(0, int((l - o) / H) - 9) for l, o in zip(lo, (X0, Y0, Z0))]; b = [int((h - o) / H) + 10 for h, o in zip(hi, (X0, Y0, Z0))]
    s = tuple(slice(i, j) for i, j in zip(a, b)); X, Y, Z = np.meshgrid(gx[s[0]], gy[s[1]], gz[s[2]], indexing='ij')
    if X.size == 0: return
    d = fn(X, Y, Z).astype(np.float32); c = F[s]
    if op == 'add': h = np.clip(.5 + .5 * (c - d) / k, 0, 1); F[s] = c * (1 - h) + d * h - k * h * (1 - h)
    else: h = np.clip(.5 - .5 * (c + d) / k, 0, 1); F[s] = c * (1 - h) - d * h + k * h * (1 - h)
def ell(F, M, c, r, k=.12, op='add'):
    """M: (3x3 whose columns are the part's axes, origin, scale)"""
    R, o, sc = M; w = np.array(o) + R @ (np.array(c) * sc); rr = np.array(r) * sc; m = max(rr) + k
    def fn(X, Y, Z):
        q = np.stack([X - w[0], Y - w[1], Z - w[2]]); p = np.tensordot(R.T, q, 1); a = np.sqrt(sum((p[i] / rr[i]) ** 2 for i in range(3))); b = np.sqrt(sum((p[i] / rr[i] ** 2) ** 2 for i in range(3)))
        return a * (a - 1) / np.maximum(b, 1e-6)
    put(F, fn, w - m, w + m, k, op)
def cap(F, M, a, b, ra, rb=None, k=.12, op='add'):
    R, o, sc = M; a, b = (np.array(o) + R @ (np.array(p) * sc) for p in (a, b)); rb = ra if rb is None else rb; ra, rb = ra * sc, rb * sc; m = max(ra, rb) + k
    def fn(X, Y, Z):
        ba = b - a; h = np.clip(((X - a[0]) * ba[0] + (Y - a[1]) * ba[1] + (Z - a[2]) * ba[2]) / max(ba @ ba, 1e-9), 0, 1)
        return np.sqrt((X - a[0] - h * ba[0]) ** 2 + (Y - a[1] - h * ba[1]) ** 2 + (Z - a[2] - h * ba[2]) ** 2) - (ra + (rb - ra) * h)
    put(F, fn, np.minimum(a, b) - m, np.maximum(a, b) + m, k, op)
W = (np.eye(3), (0, 0, 0), 1.0)
# the body: chest, belly, hips sinking into the ground, one arm round the lanes, the other laid on the belly
ell(G, W, (-2.75, -1.75, .1), (1.25, 1.25, .95)); ell(G, W, (-1.45, -2.1, .05), (1.05, .95, .85), .3); ell(G, W, (-.2, -2.45, -.1), (1.0, .75, .7), .3)
ell(G, W, (-3.35, -.85, .15), (.62, .6, .62), .25); ell(G, W, (-3.35, -2.8, .15), (.62, .5, .62), .25)
cap(G, W, (-3.3, -.75, .3), (-2.35, -.3, .25), .42, .36, .2); cap(G, W, (-2.35, -.3, .25), (-1.45, -.75, .3), .36, .25, .15)
cap(G, W, (-3.3, -2.9, .35), (-2.2, -3.1, .45), .42, .36, .2); cap(G, W, (-2.2, -3.1, .45), (-1.6, -2.4, .92), .34, .24, .15)
for (hx, hy, hz), (dx, dy), n in (((-1.4, -2.2, .98), (.35, .9), 0), ((-1.2, -.85, .42), (1, -.15), 1)):   # hands
    L = math.hypot(dx, dy); dx, dy = dx / L, dy / L; nx, ny = -dy, dx
    ell(G, (np.array([[dx, nx, 0], [dy, ny, 0], [0, 0, 1]]).astype(float), (hx, hy, hz), 1), (0, 0, 0), (.36, .33, .15), .1)
    for i in range(4):
        o = (i - 1.5) * .165; l = (.42, .5, .48, .36)[i]; a = (hx + dx * .24 + nx * o, hy + dy * .24 + ny * o, hz + .02); m = (a[0] + dx * l * .55, a[1] + dy * l * .55, a[2] + .05); e = (a[0] + dx * l, a[1] + dy * l, a[2] - .1)
        cap(G, W, a, m, .088, .08, .035); cap(G, W, m, e, .08, .066, .03)
    cap(G, W, (hx - dx * .05 - nx * .25, hy - dy * .05 - ny * .25, hz), (hx + dx * .28 - nx * .48, hy + dy * .28 - ny * .48, hz - .03), .1, .075, .05)
# the head, on its back, the crown to the table's corner and one ear to the track from the gate
a, t = math.radians(-20), math.radians(6)
Yl = np.array([-math.cos(a), math.sin(a), 0]); Zl = np.array([0, -math.sin(t), math.cos(t)]); Zl -= Yl * (Zl @ Yl); Zl /= np.linalg.norm(Zl); Xl = np.cross(Yl, Zl)
HC = np.array([-5.35, -1.75, .42]); HD = (np.stack([Xl, Yl, Zl], 1), HC, 1.25); EN = np.array([Xl[0], Xl[1], 0]); EN /= np.linalg.norm(EN)
EF = (np.stack([EN, np.cross([0, 0, 1.], EN), [0, 0, 1.]], 1), np.array([*(HC + EN * .88)[:2], -.03]), 1.2)      # the ear: out of the head, along it, up
def bez(a, b, c, d, n=28): return np.array([[(1 - t) ** 3 * a[i] + 3 * (1 - t) ** 2 * t * b[i] + 3 * (1 - t) * t * t * c[i] + t ** 3 * d[i] for i in range(3)] for t in np.linspace(0, 1, n)])
T1 = HC + EN * 1.22; TRACK = bez((-5.66, 1.07, 0), (-6.95, 1.12, -.01), (T1[0] + EN[0] * 1.05, T1[1] + EN[1] * 1.05, -.04), (T1[0], T1[1], -.05))      # from behind the gate round to the ear
cap(G, HD, (0, -.6, -.1), (0, -1.2, -.2), .42, .55, .2)
ell(G, HD, (0, .15, 0), (.72, .95, .70), .1); ell(G, HD, (0, -.48, .1), (.5, .48, .53), .15)
for s in (-1, 1): ell(G, HD, (s * .28, .10, .74), (.23, .16, .24), .06, 'cut')
cap(G, HD, (-.46, .27, .52), (-.1, .30, .68), .10, .12, .08); cap(G, HD, (.46, .27, .52), (.1, .30, .68), .10, .12, .08)
cap(G, HD, (0, .28, .68), (0, -.14, .88), .085, .15, .07)
for s in (-1, 1):
    ell(G, HD, (s * .125, -.17, .76), (.10, .09, .10), .05); ell(G, HD, (s * .37, -.16, .50), (.21, .19, .18), .12)
    ell(G, HD, (s * .275, .09, .535), (.185, .125, .15), .02); cap(G, HD, (s * .11, .06, .665), (s * .27, .02, .695), .03, .03, .012, 'cut'); cap(G, HD, (s * .27, .02, .695), (s * .44, .06, .60), .03, .03, .012, 'cut')
    if s < 0: ell(G, HD, (s * .74, .04, .02), (.09, .22, .17), .04)
cap(G, HD, (-.2, -.40, .64), (.2, -.40, .64), .07, .07, .05); cap(G, HD, (-.15, -.53, .64), (.15, -.53, .64), .075, .075, .05); cap(G, HD, (-.23, -.465, .72), (.23, -.465, .72), .028, .028, .02, 'cut')
# the ear the boulder rolls into: a wide shell whose floor is level with the track, and a hole going in (3 cm boulder, 5 cm hole)
ell(G, EF, (0, 0, .34), (.22, .50, .56), .08); ell(G, EF, (.18, -.04, .32), (.25, .34, .40), .05, 'cut')
for i in range(14):                                                                                    # the rolled rim, open at the front, and the fold inside it
    a0, a1 = (math.radians(-60 + 250 * (i + q) / 14) for q in (0, 1)); f_ = lambda a, ry, rz: (.14, ry * math.cos(a), .36 + rz * math.sin(a)); cap(G, EF, f_(a0, .44, .50), f_(a1, .44, .50), .075, .075, .03)
    if 3 < i < 11: cap(G, EF, f_(a0, .27, .32), f_(a1, .27, .32), .04, .04, .04)
cap(G, EF, (.6, 0, .2), (-.6, 0, .2), .215, .19, .03, 'cut'); ell(G, EF, (.12, .30, .26), (.08, .08, .12), .04)
ell(G, W, (HC[0], HC[1], .34), (.58, .58, .44), .05, 'cut')                                            # the hollow in the head, where its life is
if os.environ.get('SHOT') == 'inside':                                                                 # the head cut open, for a look inside
    near = (np.hypot(gx[:, None] - HC[0], gy[None, :] - HC[1]) < 1.75)[:, :, None]; G = np.where(near, np.maximum(G, gz[None, None, :] - .36), G); G = G.astype(np.float32)
R = random.Random(3)
for i in range(90):                                                                                    # beard, moustache and hair: locks of moss
    u = R.uniform(-1, 1); p = np.array((u * .50, -.66 + .42 * abs(u) ** 1.5, .50 - .30 * u * u)); q = p + np.array((R.uniform(-.06, .06) - u * .12, -R.uniform(.3, .62) * (1.1 - .55 * abs(u)), R.uniform(-.06, .06))); cap(B, HD, p, q, .058, .018, .02)
for s_ in (-1, 1):
    for i in range(5): cap(B, HD, (s_ * (.05 + .03 * i), -.315 - .01 * i, .76), (s_ * (.24 + .03 * i), -.50 - .07 * i, .60 - .02 * i), .04, .016, .015)
    cap(B, HD, (s_ * .12, .33, .80), (s_ * .46, .33, .62), .055, .035, .02)
for i in range(150):
    th = R.uniform(.05, math.pi - .05); r0 = R.uniform(.92, 1.04); zz_ = R.uniform(-.2, .30); p = np.array((.70 * math.cos(th) * r0, .22 + .84 * math.sin(th) * r0, zz_)); q = p + np.array((math.cos(th) * .12, .10 + .08 * math.sin(th), -R.uniform(.15, .35))); cap(B, HD, p, q, .06, .025, .02)
X, Y = np.meshgrid(gx, gy, indexing='ij'); clear = np.full(X.shape, 9.0)                               # the lanes stay clear of the giant
for P in PATHS: clear = np.minimum(clear, nearest(P, X, Y)[0])
tk = nearest(TRACK, X, Y)[0] + .14; tk[np.hypot(X - EF[1][0], Y - EF[1][1]) < .85] = 9; clear = np.minimum(clear, tk); cut = (0.56 - clear)[:, :, None].astype(np.float32); G = np.maximum(G, cut); B = np.maximum(B, cut)
if os.environ.get('SHOT') == 'inside': B = np.where(near, np.maximum(B, gz[None, None, :] - .36), B).astype(np.float32)
box = np.maximum(-6.97 - X, -3.45 - Y)[:, :, None].astype(np.float32); G = np.maximum(G, box); B = np.maximum(B, box)
def mesh(F, m, name, rough):
    g = openvdb.FloatGrid(9.0); g.copyFromArray(F); v, q = g.convertToQuads(0.0); v = v * H + np.array([X0, Y0, Z0])
    me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    for sc, st in ((.45, rough), (.12, rough * .45)):
        tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = st; d.mid_level = .5; d.texture_coords = 'GLOBAL'
    return o
ga, gb = mesh(G, stone, 'giantA', .035), mesh(B, beard, 'beardA', .03)
for o in (ga, gb): c = o.copy(); c.rotation_euler[2] = math.pi; bpy.context.scene.collection.objects.link(c)
print('giants', len(ga.data.polygons), len(gb.data.polygons))

# ---- the ground, and basalt columns that rise to carry the lanes
def zz(x, y): return .07 * math.sin(x * 1.3 + 1) * math.cos(y * 1.7) + .05 * math.sin(x * 3.1 + y * 2.3)
N = 150; V = [(-7 + 14 * i / N, -3.5 + 7 * j / N) for i in range(N + 1) for j in range(N + 1)]; V = [(x, y, zz(x, y) - .12 + rnd.uniform(-.015, .015)) for x, y in V]
s = Soup('ground'); s.add(V, [(i * (N + 1) + j, (i + 1) * (N + 1) + j, (i + 1) * (N + 1) + j + 1, i * (N + 1) + j + 1) for i in range(N) for j in range(N)], ground, True); s.box((0, 0, -.3), (14, 7, .25), None, basalt); s.done()
r = .155; hx, hy = [], []
for i in range(int(14 / (1.5 * r)) + 1):
    for j in range(int(7 / (math.sqrt(3) * r)) + 1): hx.append(-7 + i * 1.5 * r); hy.append(-3.5 + (j + .5 * (i % 2)) * math.sqrt(3) * r)
hx, hy = np.array(hx), np.array(hy); (d0, z0), (d1, z1) = nearest(PATHS[0], hx, hy), nearest(PATHS[1], hx, hy); s = Soup('basalt')
for x, y, a0, b0, a1, b1 in zip(hx, hy, d0, z0, d1, z1):
    if abs(x) > 6.85 or abs(y) > 3.4 or min(min(math.hypot(x - q * HC[0], y - q * HC[1]) - 1.2, float(np.min(np.hypot(TRACK[:, 0] * q - x, TRACK[:, 1] * q - y))) - .6) for q in (1, -1)) < 0: continue
    tops = [(b - .13 if d < .55 else b - .16 - (d - .55) * 1.9 - R.uniform(0, .28)) for d, b in ((a0, b0), (a1, b1))]
    cap_ = min([b - .13 for d, b in ((a0, b0), (a1, b1)) if d < .55 + r] or [9]); h = min(max(tops), cap_)
    if h < .02: continue
    V = [(x + r * .97 * math.cos(math.pi / 3 * k), y + r * .97 * math.sin(math.pi / 3 * k), z) for z in (-.2, h) for k in range(6)]
    s.add(V, [tuple(range(6, 12))] + [(k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k) for k in range(6)], basalt)
s.done(.018, 1)

# ---- the lanes: worn slabs, kerb stones where the rails are, runes in the side's colour
for k, P in enumerate(PATHS):
    s = Soup(f'lane{k}'); Q_ = resample(P, .27); z = Vector((0, 0, 1))
    for a, b in zip(Q_[:-1], Q_[1:]):
        F = frame(a, b); m = (Vector(a) + Vector(b)) / 2; L = (Vector(b) - Vector(a)).length; sp = rnd.uniform(-.13, .13)
        for y0, y1 in ((-.4, sp), (sp, .4)): s.box(m + F @ Vector((0, (y0 + y1) / 2, -.055)), (L - .012, y1 - y0 - .012, .10), F, slab, .004)
    for sd in (-1, 1):
        K = resample(offset(P, sd * .455), .30)
        for i, (a, b) in enumerate(zip(K[:-1], K[1:])):
            F = frame(a, b); m = (Vector(a) + Vector(b)) / 2; L = (Vector(b) - Vector(a)).length; s.box(m + F @ Vector((0, 0, .08)), (L - .02, .105, .34), F, kerb, .008)
            s.box(m + F @ Vector((0, 0, .252)), (L + .02, .035, .016), F, rune[k])
            if i % 3 == 1:
                for x0, z0, x1, z1 in (((0, .03, 0, .19), (0, .19, .05, .13)), ((-.03, .03, -.03, .19), (-.03, .11, .04, .19), (-.03, .11, .04, .03)), ((0, .03, 0, .19), (-.045, .14, .045, .08)), ((-.04, .03, 0, .19), (0, .19, .04, .03)))[(i // 3) % 4]:
                    g_ = math.atan2(z1 - z0, x1 - x0); s.box(m + F @ Vector(((x0 + x1) / 2, sd * .052, (z0 + z1) / 2)), (math.hypot(x1 - x0, z1 - z0), .012, .02), F @ Matrix.Rotation(-g_, 3, 'Y'), rune[k])
    s.done(.012, 2)
# ---- the gates (the defender's colour): the giant's door, with an eye
for k, P in enumerate(PATHS):
    c = 1 - k; e = Vector(P[-1]); ux = (Vector(P[-1]) - Vector(P[-5])); ux.z = 0; ux.normalize(); F = Matrix((ux, Vector((0, 0, 1)).cross(ux), Vector((0, 0, 1)))).transposed(); s = Soup('gate')
    A = lambda x, y, z: e + F @ Vector((x, y, z))
    broken = k == 1 and os.environ.get('SHOT') in ('ear', 'inside')
    for sd in (-1, 1):
        if not broken: s.box(A(.16, sd * .25, .27), (.12, .48, .56), F, kerb, .006)
        s.box(A(.16, sd * .6, .28), (.3, .24, .66), F, kerb, .02, .86)
    s.box(A(.16, 0, .69), (.32, 1.5, .18), F, kerb, .02)
    if broken:
        for i in range(9): s.box(A(R.uniform(-.35, .12), R.choice((-1, 1)) * R.uniform(.24, .40), .05), (R.uniform(.08, .2), R.uniform(.08, .16), R.uniform(.06, .12)), Matrix.Rotation(R.uniform(0, 3), 3, 'Z') @ Matrix.Rotation(R.uniform(-.4, .4), 3, 'X'), kerb, .02)
    else: s.cyl(A(.10, 0, .32), A(.07, 0, .32), .20, dark, 32); s.cyl(A(.095, 0, .32), A(.055, 0, .32), .155, rune[c], 32); s.cyl(A(.06, 0, .32), A(.04, 0, .32), .07, dark, 6)
    for i in range(0 if broken else 10):
        an = 2 * math.pi * i / 10; s.box(A(.09, .25 * math.cos(an), .32 + .25 * math.sin(an)), (.02, .03, .03), F, rune[c])
    for sd in (-1, 1):
        for z in (.18, .32, .46): s.box(A(.0, sd * .6, z), (.02, .1, .025), F, rune[c])
    s.done(.015, 2)
# ---- the giants' life: a glowing stone in the hollow of the head, in the giant's own side's colour; the eye on the gate is lit by it
for k, q in ((0, 1), (1, -1)):
    c = Vector((HC[0] * q, HC[1] * q, .30)); s = Soup('life'); V = []; n = 7
    for z, rr in ((-.2, .03), (-.08, .15), (.09, .17), (.24, .02)): V += [(c.x + rr * math.cos(2 * math.pi * i / n + z * 2), c.y + rr * math.sin(2 * math.pi * i / n + z * 2), c.z + z) for i in range(n)]
    s.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], rune[k]); s.done(); light('POINT', c + Vector((EN[0] * .33 * q, EN[1] * .33 * q, .02)), c, 12, SIDE[k], .06); light('POINT', c + Vector((0, 0, .3)), c, 5, SIDE[k], .06)
# ---- blocks: standing stones stay put, bones and round rocks are loose
def on(k, f, d=0):
    Q_ = resample(PATHS[k], .02); i = int(f * (len(Q_) - 1)); F = frame(Q_[i], Q_[min(i + 3, len(Q_) - 1)]); return Vector(Q_[i]) + F @ Vector((0, d, 0)), F
s = Soup('blocks')
for k, f, d in ((0, .45, -.2), (0, .68, .22), (1, .40, .2), (1, .80, -.2), (1, .62, .18)):
    p, F = on(k, f, d); s.box(p + Vector((0, 0, .24)), (.16, .34, .48), F, kerb, .03, .75)
    for z in (.2, .3): s.box(p + F @ Vector((-.085, 0, z)), (.012, .12, .025), F, rune[1 - k])
for k, f, d, n in ((0, .90, -.15, 3), (1, .52, -.15, 3), (1, .9, .1, 2)):
    p, F = on(k, f, d)
    for i in range(n):
        q = p + F @ Vector((i % 2 * .13, i * .1 - .1, .06 + (i == 2) * .1)); ax = F @ Vector((.35 * (i - 1), 1, 0)).normalized() * .17; s.cyl(q - ax, q + ax, .035, bone, 12)
        for e in (q - ax, q + ax):
            for j in (-1, 1): s.ball(e + F @ Vector((j * .035, 0, 0)), .048, bone, 12, 8)
s.done(.012, 2)
# ---- the boulders: carved stone marbles with glowing bands (their real size)
def boulder(p, k, r=.15):
    s = Soup('boulder'); s.ball(p, r, kerb, 40, 24)
    for ax in (Vector((1, .3, .5)), Vector((-.4, 1, .3))):
        ax.normalize(); q = ax.to_track_quat('Z', 'Y'); V = []; n = 48
        for rr, h in ((1.0, -.07), (1.02, -.07), (1.02, .07), (1.0, .07)): V += [Vector(p) + q @ Vector((r * rr * math.cos(2 * math.pi * i / n), r * rr * math.sin(2 * math.pi * i / n), r * h)) for i in range(n)]
        s.add(V, [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(3) for i in range(n)], rune[k], True)
    s.done()
p, F = on(0, .30); boulder(p + Vector((0, 0, .155)), 0); p, F = on(1, .72, .05); boulder(p + Vector((0, 0, .155)), 1); p, F = on(0, .85); boulder(p + Vector((0, 0, .155)), 0)
if os.environ.get('SHOT') in ('ear', 'inside'): i = dict(ear=17, inside=23)[os.environ['SHOT']]; boulder(Vector(TRACK[i]) + Vector((0, 0, .155)), 1)
# ---- the track from behind each gate to the ear: the lane's slabs, narrower, with low kerbs and a line in the attacker's colour
for q, k in ((1, 1), (-1, 0)):
    s = Soup('track'); K = resample(TRACK, .2) * np.array([q, q, 1])
    for a, b in zip(K[:-1], K[1:]): F = frame(a, b); m = (Vector(a) + Vector(b)) / 2; s.box(m + F @ Vector((0, 0, -.05)), ((Vector(b) - Vector(a)).length + .03, .56, .10), F, slab, .004)
    for sd in (-1, 1):
        K2 = resample(offset(K, sd * .325), .18)
        for a, b in zip(K2[:-2], K2[1:-1]): F = frame(a, b); m = (Vector(a) + Vector(b)) / 2; L = (Vector(b) - Vector(a)).length; s.box(m + F @ Vector((0, 0, .02)), (L - .015, .09, .22), F, kerb, .006); s.box(m + F @ Vector((0, 0, .132)), (L + .02, .03, .014), F, rune[k])
    s.done(.01, 2)
# ---- pines and standing stones, kept off the lanes; they say how big the giants are
dg = bpy.context.evaluated_depsgraph_get(); trees = []
T = [BVHTree.FromObject(o, dg) for o in (ga, gb)]
def top(x, y):
    z = zz(x, y) - .12
    for sx in (1, -1):
        for i, t in enumerate(T):
            h = t.ray_cast(Vector((x * sx, y * sx, 5)), Vector((0, 0, -1)))
            if h[0] and h[0].z > z: z = h[0].z; hit = (i, h[1].z)
    return z
hands = [np.array(h) * q for q in (1, -1) for h in ((-1.3, -2.0),)]; heads = [(np.array(HD[1])[:2]) * q for q in (1, -1)]; s = Soup('trees')
for _ in range(900):
    x, y = R.uniform(-6.8, 6.8), R.uniform(-3.35, 3.35); dd = min(float(nearest(P, np.array([x]), np.array([y]))[0][0]) for P in PATHS) if len(trees) < 175 else 0
    if dd < .95 or min(math.hypot(x - h[0], y - h[1]) for h in heads) < 1.75 or min(math.hypot(x - h[0], y - h[1]) for h in hands) < .75 or min(float(np.min(np.hypot(TRACK[:, 0] * q - x, TRACK[:, 1] * q - y))) for q in (1, -1)) < .62 or any(math.hypot(x - a, y - b) < .2 for a, b in trees): continue
    z = top(x, y)
    if z > .35 and R.random() < .72: continue
    trees.append((x, y)); h = R.uniform(.28, .62); s.cyl((x, y, z - .05), (x, y, z + h * .3), .02, bark, 6)
    for j in range(4): zb = z + h * (.14 + .2 * j); s.cyl((x, y, zb), (x, y, zb + h * .32), h * (.27 - .055 * j), pine, 9, .004, False, False)
s.done(); print('trees', len(trees))
# grass tufts on the mossy tops
s = Soup('tufts')
for t in range(9000):
    x, y = R.uniform(-6.9, 6.9), R.uniform(-3.4, 3.4)
    if min(math.hypot(x - h[0], y - h[1]) for h in heads) < 1.3 or min(math.hypot(x - h[0], y - h[1]) for h in hands) < .6 or min(float(np.min(np.hypot(TRACK[:, 0] * q - x, TRACK[:, 1] * q - y))) for q in (1, -1)) < .5: continue
    if min(float(np.min(np.hypot(P[:, 0] - x, P[:, 1] - y))) for P in PATHS) < .8: continue
    z = top(x, y); w = .016
    for j in range(3): an = R.uniform(0, 6.3); h = R.uniform(.04, .10); dx, dy = math.cos(an), math.sin(an); s.add([(x - dy * w, y + dx * w, z - .01), (x + dy * w, y - dx * w, z - .01), (x + dx * .04, y + dy * .04, z + h)], [(0, 1, 2)], ground)
s.done()
tabletop(wood, -.43)
world((.5, .45, .42), .45); light('AREA', (-6, -6, 9), (0, 0, 0), 2000, (1, .86, .68), 2.5); light('AREA', (8, 5, 7), (0, 0, 0), 700, (.55, .72, 1), 5); light('AREA', (0, 9, 4), (0, 0, .5), 450, (1, .9, .7), 4)
which = os.environ.get('SHOT', 'all')
if which == 'inside': light('AREA', (-7, -1, 5), (-5.5, -1, .2), 250, (1, .9, .8), 2)
if which == 'ear': light('AREA', (-7.6, .4, 2.6), (-5.6, -.8, .3), 110, (1, .9, .8), 1.2)
if which in ('all', 'hero'): render(OUT + '/giants_hero.png', (.6, -11.2, 10.2), (.2, -.1, 0), 33)
if which in ('all', 'face'): render(OUT + '/giants_face.png', (-7.6, -5.3, 5.0), (-4.95, -.85, .3), 36, dof=9)
if which == 'ear': render(OUT + '/giants_ear.png', (-7.9, 1.45, 1.75), (-5.72, -.55, .22), 36, dof=9)
if which == 'inside': render(OUT + '/giants_inside.png', (-7.5, -3.2, 5.2), (-5.5, -.85, .1), 38, dof=14)
if which in ('all', 'gate'): render(OUT + '/giants_gate.png', (3.0, -.55, 1.45), (5.3, -1.1, .42), 34, dof=6)
