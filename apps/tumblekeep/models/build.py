# Builds Tumblekeep's kit of parts in Blender (../STYLE.md): the things a map is put together from, at real size, with their detail in textures.
# The page builds lanes, walls, columns and ground itself for the table in use (../land.js) and only takes their repeating textures from here.
# Each part has a detailed version, whose look is baked onto a light one; only the light ones are exported. Run inside an open Blender:
#   import sys; sys.path.insert(0, r'<repo>/apps/tumblekeep/models'); import build as b
#   b.setup(); b.build()
#   b.bake(*[(s, k) for k in ('COLOR', 'NORMAL', 'AO') for s in ('stone', 'giant')], ('stone', 'CREASE'))          (some minutes; done when b.LOG ends with 'all done')
#   b.finish(); b.export()                                                                     -> kit.glb, kit.js
#   b.assemble(r'<file written by assemble.js>')                                               (a whole map in this window, as the page builds it)
#   b.slim()                                                                                   -> kit.blend, for the repo
# kit-full.blend holds the detailed versions and the raw bakes too; it is large and stays on this PC (git ignores it), build() makes it again.
# 1 unit here = 10 cm of the table, as in the concept; kit.glb and kit.js are in metres.
import os, sys, json, math, random, struct
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'art', 'concept'))
import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import common as K
from common import Soup, mat

SCENE = 'Tumblekeep kit'; TEX = 2048
HALF, WALL, TOP, DEEP = .4, .5, .25, .10                # the lane's half width, the walls' outer face and top, the floor's thickness (course.js C, x10)
MOSS = (0.045, 0.11, 0.018)
I3 = Matrix.Identity(3)

# ---- the scene
def scene(): return bpy.data.scenes[SCENE]
def col(name):
    c = bpy.data.collections.get(name)
    if not c: c = bpy.data.collections.new(name); scene().collection.children.link(c)
    return c
def adopt(o, name):
    for c in list(o.users_collection): c.objects.unlink(o)
    col(name).objects.link(o); return o
def clear(prefix):
    for o in [o for o in bpy.data.objects if o.name == prefix]: bpy.data.objects.remove(o)
def obj(name, V, F, m=None, where='high', smooth=False):
    clear(name); me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in V], [], [tuple(f) for f in F])
    if m: me.materials.append(m)
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update(); o = bpy.data.objects.new(name, me); col(where).objects.link(o); return o
def done(soup, where='high', **kw): clear(soup.name); return adopt(soup.done(**kw), where)
def window():
    for w in bpy.context.window_manager.windows:
        if w.scene.name == SCENE: return w
def view(at=(0, 0, 0), dist=13, rot=(58, 0, 0), shading='MATERIAL', overlays=True):
    from mathutils import Euler
    w = window(); a = max((a for a in w.screen.areas if a.type == 'VIEW_3D'), key=lambda a: a.width * a.height); sp = a.spaces[0]; r = sp.region_3d
    r.view_perspective = 'PERSP'; r.view_location = at; r.view_distance = dist; r.view_rotation = Euler([math.radians(x) for x in rot]).to_quaternion()
    sp.shading.type = shading; sp.overlay.show_overlays = overlays; sp.lens = 45; sp.clip_start = .05; a.tag_redraw()
def setup():
    if SCENE not in bpy.data.scenes:
        s = bpy.data.scenes.new(SCENE); s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'
        w = bpy.data.worlds.new(SCENE); w.light_settings.distance = 1.2; s.world = w
        bpy.context.window_manager.windows[-1].scene = s
    for n in ('high', 'low', 'glow', 'kit', 'map'): col(n)
# ---- a path with exact sides: points beside it lie on the lines the rails' boxes stand on (mitred corners)
class Way:
    def __init__(s, P, extra=0.0):
        P = np.array(P, float)
        if extra: d = P[0] - P[1]; P[0] += d / np.linalg.norm(d) * extra
        s.P = P; d = np.diff(P[:, :2], axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True); n = np.stack([-d[:, 1], d[:, 0]], 1)
        m = np.vstack([n[:1], n[:-1] + n[1:], n[-1:]]); m /= np.linalg.norm(m, axis=1, keepdims=True); m /= np.sum(m * np.vstack([n[:1], n]), axis=1)[:, None]
        s.m = m; s.cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); s.len = s.cum[-1]
    def at(s, d, y, h, low=-9):
        i = min(max(int(np.searchsorted(s.cum, d)) - 1, 0), len(s.P) - 2); f = (d - s.cum[i]) / (s.cum[i + 1] - s.cum[i])
        p = s.P[i] * (1 - f) + s.P[i + 1] * f; m = s.m[i] * (1 - f) + s.m[i + 1] * f
        return Vector((p[0] + m[0] * y, p[1] + m[1] * y, max(p[2] + h, low)))
    def stops(s, a, b): return [a] + [c for c in s.cum if a + 1e-4 < c < b - 1e-4] + [b]
    def stone(s, soup, a, b, y0, y1, h0, h1, m):
        """a block that follows the path, a..b along it"""
        y0, y1 = sorted((y0, y1)); st = s.stops(a, b); V = [s.at(d, y, h) for d in st for y, h in ((y0, h0), (y1, h0), (y1, h1), (y0, h1))]; n = len(st); F = [(3, 2, 1, 0), tuple(4 * n - 4 + i for i in range(4))]
        for i in range(n - 1): F += [(4 * i + j, 4 * i + (j + 1) % 4, 4 * i + 4 + (j + 1) % 4, 4 * i + 4 + j) for j in range(4)]
        soup.add(V, F, m)

# ---- materials of the detailed version (the concept's)
MATS = {}
def M(name):
    if name in MATS:
        try: MATS[name].name; return MATS[name]
        except ReferenceError: pass
    spec = dict(
        giant=lambda: mat('giant', (.30, .29, .26), .9, noise=(.17, .17, .155), bump=.9, bscale=7, moss=MOSS, mossy=.28, bare=(((-5.35, -1.75, .6), 1.35), ((-1.3, -1.95, 1.0), .5))),
        beard=lambda: mat('beard', (.05, .10, .02), 1, noise=(.11, .15, .03), bump=1, bscale=14),
        basalt=lambda: mat('basalt', (.10, .105, .11), .75, noise=(.17, .165, .155), bump=.6, bscale=10, moss=MOSS, mossy=.12),
        ground=lambda: mat('ground', (.04, .09, .015), 1, noise=(.10, .12, .03), bump=1, bscale=9),
        grass=lambda: mat('grass', (.05, .115, .018), 1, noise=(.12, .16, .035), bscale=6),
        rock=lambda: mat('rock', (.24, .235, .21), .9, noise=(.14, .14, .13), bump=.8, bscale=12, moss=MOSS, mossy=.2),
        slab=lambda: mat('slab', (.50, .46, .38), .85, noise=(.36, .33, .28), bump=.5, bscale=9),
        kerb=lambda: mat('kerb', (.33, .31, .28), .9, noise=(.22, .21, .19), bump=.6, bscale=9),
        grout=lambda: mat('grout', (.07, .068, .05), 1), dark=lambda: mat('dark', (.02, .02, .02), 1),
        pine=lambda: mat('pine', (.018, .06, .022), 1, noise=(.04, .10, .03), bscale=14, bump=.8), bark=lambda: mat('bark', (.08, .045, .02), 1))
    old = bpy.data.materials.get(name)
    MATS[name] = old or spec[name](); return MATS[name]

# ---- the light version: every part is made of islands that lie flat in one texture. An island: points, faces, where each point lies in the
# texture (in units), how many times finer than the rest it is
LOW = {}
def island(part, V, F, UV, out, fine=1.0):
    """out: which way each face must look (a list, or one for all); the faces are turned to match"""
    V = [Vector(v) for v in V]; G = []
    for i, f in enumerate(F):
        o = Vector(out[i] if isinstance(out, list) else out); n = Vector((0, 0, 0))
        for a, b in zip(f, f[1:] + f[:1]): n += V[a].cross(V[b])
        G.append(tuple(f) if n.dot(o) >= 0 else tuple(f)[::-1])
    UV = np.array(UV, float); lo = UV.min(0); UV = UV - lo
    LOW.setdefault(part, []).append(dict(V=V, F=G, UV=UV * fine, size=UV.max(0) * fine))
def quad(part, a, b, c, d, out, fine=1.0):
    a, b, c, d = map(Vector, (a, b, c, d)); w, h = (b - a).length, (d - a).length; island(part, (a, b, c, d), [(0, 1, 2, 3)], ((0, 0), (w, 0), (w, h), (0, h)), out, fine)
def slabside(part, c, size, F, skip=(), fine=1.0):
    """a plain box, an island a side; skip: sides nobody sees ('-z' ...)"""
    c = Vector(c); h = [s / 2 for s in size]
    for ax in range(3):
        for sg in (-1, 1):
            if ('-' if sg < 0 else '+') + 'xyz'[ax] in skip: continue
            u, v = [(1, 2), (0, 2), (0, 1)][ax]; P = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = [0, 0, 0]; p[ax] = sg * h[ax]; p[u] = i * h[u]; p[v] = j * h[v]; P.append(c + F @ Vector(p))
            o = [0, 0, 0]; o[ax] = sg; quad(part, *P, F @ Vector(o), fine)

# ---- the giant: the concept's blobs, with the ear and the hollow raised so their floor is level with the table (the boulder has to roll in)
H = .02; X0, X1, Y0, Y1, Z0, Z1 = -7.1, 1.2, -3.5, 1.0, -.35, 1.9
HC = np.array([-5.35, -1.75, .42])
_a, _t = math.radians(-20), math.radians(6)
Yl = np.array([-math.cos(_a), math.sin(_a), 0]); Zl = np.array([0, -math.sin(_t), math.cos(_t)]); Zl -= Yl * (Zl @ Yl); Zl /= np.linalg.norm(Zl); Xl = np.cross(Yl, Zl)
HD = (np.stack([Xl, Yl, Zl], 1), HC, 1.25); EN = np.array([Xl[0], Xl[1], 0]); EN /= np.linalg.norm(EN)
EF = (np.stack([EN, np.cross([0, 0, 1.], EN), [0, 0, 1.]], 1), np.array([*(HC + EN * .88)[:2], .032]), 1.2)
LID = ((.275, .09, .535), (.185, .125, .15))
F_ = {}
def giant():
    gx, gy, gz = np.arange(X0, X1, H, np.float32), np.arange(Y0, Y1, H, np.float32), np.arange(Z0, Z1, H, np.float32)
    G = np.full((len(gx), len(gy), len(gz)), 9, np.float32); B = G.copy()
    def put(F, fn, lo, hi, k=.12, op='add'):
        a = [max(0, int((l - o) / H) - 9) for l, o in zip(lo, (X0, Y0, Z0))]; b = [int((h - o) / H) + 10 for h, o in zip(hi, (X0, Y0, Z0))]
        s = tuple(slice(i, j) for i, j in zip(a, b)); X, Y, Z = np.meshgrid(gx[s[0]], gy[s[1]], gz[s[2]], indexing='ij')
        if X.size == 0: return
        d = fn(X, Y, Z).astype(np.float32); c = F[s]
        if op == 'add': h = np.clip(.5 + .5 * (c - d) / k, 0, 1); F[s] = c * (1 - h) + d * h - k * h * (1 - h)
        else: h = np.clip(.5 - .5 * (c + d) / k, 0, 1); F[s] = c * (1 - h) - d * h + k * h * (1 - h)
    def ell(F, Q, c, r, k=.12, op='add'):
        A, o, sc = Q; w = np.array(o) + A @ (np.array(c) * sc); rr = np.array(r) * sc; m = max(rr) + k
        def fn(X, Y, Z):
            p = np.tensordot(A.T, np.stack([X - w[0], Y - w[1], Z - w[2]]), 1); a = np.sqrt(sum((p[i] / rr[i]) ** 2 for i in range(3))); b = np.sqrt(sum((p[i] / rr[i] ** 2) ** 2 for i in range(3)))
            return a * (a - 1) / np.maximum(b, 1e-6)
        put(F, fn, w - m, w + m, k, op)
    def cap(F, Q, a, b, ra, rb=None, k=.12, op='add'):
        A, o, sc = Q; a, b = (np.array(o) + A @ (np.array(p) * sc) for p in (a, b)); rb = ra if rb is None else rb; ra, rb = ra * sc, rb * sc; m = max(ra, rb) + k
        def fn(X, Y, Z):
            ba = b - a; h = np.clip(((X - a[0]) * ba[0] + (Y - a[1]) * ba[1] + (Z - a[2]) * ba[2]) / max(ba @ ba, 1e-9), 0, 1)
            return np.sqrt((X - a[0] - h * ba[0]) ** 2 + (Y - a[1] - h * ba[1]) ** 2 + (Z - a[2] - h * ba[2]) ** 2) - (ra + (rb - ra) * h)
        put(F, fn, np.minimum(a, b) - m, np.maximum(a, b) + m, k, op)
    W = (np.eye(3), (0, 0, 0), 1.0)
    ell(G, W, (-2.75, -1.75, .1), (1.25, 1.25, .95)); ell(G, W, (-1.45, -2.1, .05), (1.05, .95, .85), .3); ell(G, W, (-.2, -2.45, -.1), (1.0, .75, .7), .3)
    ell(G, W, (-3.35, -.85, .15), (.62, .6, .62), .25); ell(G, W, (-3.35, -2.8, .15), (.62, .5, .62), .25)
    cap(G, W, (-3.3, -.8, .3), (-2.45, -.5, .25), .42, .34, .2); cap(G, W, (-2.45, -.5, .25), (-1.85, -1.0, .42), .34, .24, .15)
    cap(G, W, (-3.3, -2.9, .35), (-2.2, -3.1, .45), .42, .36, .2); cap(G, W, (-2.2, -3.1, .45), (-1.6, -2.4, .92), .34, .24, .15)
    for (hx, hy, hz), (dx, dy) in (((-1.4, -2.2, .98), (.35, .9)), ((-1.62, -1.2, .5), (.8, -.55))):      # hands
        L = math.hypot(dx, dy); dx, dy = dx / L, dy / L; nx, ny = -dy, dx
        ell(G, (np.array([[dx, nx, 0], [dy, ny, 0], [0, 0, 1]]).astype(float), (hx, hy, hz), 1), (0, 0, 0), (.36, .33, .15), .1)
        for i in range(4):
            o = (i - 1.5) * .165; l = (.42, .5, .48, .36)[i]; a = (hx + dx * .24 + nx * o, hy + dy * .24 + ny * o, hz + .02); m = (a[0] + dx * l * .55, a[1] + dy * l * .55, a[2] + .05); e = (a[0] + dx * l, a[1] + dy * l, a[2] - .1)
            cap(G, W, a, m, .088, .08, .035); cap(G, W, m, e, .08, .066, .03)
        cap(G, W, (hx - dx * .05 - nx * .25, hy - dy * .05 - ny * .25, hz), (hx + dx * .28 - nx * .48, hy + dy * .28 - ny * .48, hz - .03), .1, .075, .05)
    cap(G, HD, (0, -.6, -.1), (0, -1.2, -.2), .42, .55, .2)                                              # the neck, the head
    ell(G, HD, (0, .15, 0), (.72, .95, .70), .1); ell(G, HD, (0, -.48, .1), (.5, .48, .53), .15)
    for s in (-1, 1): ell(G, HD, (s * .28, .10, .74), (.23, .16, .24), .06, 'cut')
    cap(G, HD, (-.46, .27, .52), (-.1, .30, .68), .10, .12, .08); cap(G, HD, (.46, .27, .52), (.1, .30, .68), .10, .12, .08)
    cap(G, HD, (0, .28, .68), (0, -.14, .88), .085, .15, .07)
    for s in (-1, 1):
        ell(G, HD, (s * .125, -.17, .76), (.10, .09, .10), .05); ell(G, HD, (s * .37, -.16, .50), (.21, .19, .18), .12)
        ell(G, HD, (s * LID[0][0], LID[0][1], LID[0][2] - .02), tuple(r * .9 for r in LID[1]), .02)      # the eyeballs; the lids lie over them as parts of their own
        if s < 0: ell(G, HD, (s * .74, .04, .02), (.09, .22, .17), .04)
    cap(G, HD, (-.2, -.40, .64), (.2, -.40, .64), .07, .07, .05); cap(G, HD, (-.15, -.53, .64), (.15, -.53, .64), .075, .075, .05); cap(G, HD, (-.23, -.465, .72), (.23, -.465, .72), .028, .028, .02, 'cut')
    ell(G, EF, (0, 0, .34), (.22, .50, .56), .08); ell(G, EF, (.18, -.04, .32), (.25, .34, .40), .05, 'cut')      # the ear the boulder rolls into
    for i in range(14):
        a0, a1 = (math.radians(-60 + 250 * (i + q) / 14) for q in (0, 1)); f_ = lambda a, ry, rz: (.14, ry * math.cos(a), .36 + rz * math.sin(a)); cap(G, EF, f_(a0, .44, .50), f_(a1, .44, .50), .075, .075, .03)
        if 3 < i < 11: cap(G, EF, f_(a0, .27, .32), f_(a1, .27, .32), .04, .04, .04)
    cap(G, EF, (.6, 0, .2), (-.6, 0, .2), .215, .19, .03, 'cut'); ell(G, EF, (.12, .30, .26), (.08, .08, .12), .04)
    ell(G, W, (HC[0], HC[1], .452), (.58, .58, .44), .05, 'cut')                                          # the hollow in the head, where its life is
    r = random.Random(3)
    for i in range(90):                                                                                  # beard, moustache, brows and hair: locks of moss
        u = r.uniform(-1, 1); p = np.array((u * .50, -.66 + .42 * abs(u) ** 1.5, .50 - .30 * u * u)); q = p + np.array((r.uniform(-.06, .06) - u * .12, -r.uniform(.3, .62) * (1.1 - .55 * abs(u)), r.uniform(-.06, .06))); cap(B, HD, p, q, .058, .018, .02)
    for s in (-1, 1):
        for i in range(5): cap(B, HD, (s * (.05 + .03 * i), -.315 - .01 * i, .76), (s * (.24 + .03 * i), -.50 - .07 * i, .60 - .02 * i), .04, .016, .015)
        for i in range(7): u = i / 6; p = np.array((s * (.12 + .34 * u), .33 + .015 * math.sin(i * 2), .80 - .18 * u * (.6 + .4 * u))); cap(B, HD, p, p + np.array((s * .07, .05 + .03 * (i % 2), -.03)), .052 - .012 * u, .022, .02)
    for i in range(150):
        th = r.uniform(.05, math.pi - .05); r0 = r.uniform(.92, 1.04); z_ = r.uniform(-.2, .30); p = np.array((.70 * math.cos(th) * r0, .22 + .84 * math.sin(th) * r0, z_)); q = p + np.array((math.cos(th) * .12, .10 + .08 * math.sin(th), -r.uniform(.15, .35))); cap(B, HD, p, q, .06, .025, .02)
    X, Y = np.meshgrid(gx, gy, indexing='ij')
    # (only the table's two edges cut it: the lanes it has to clear by its own shape, see land.test.js)
    box = np.maximum(-6.97 - X, -3.45 - Y)[:, :, None].astype(np.float32)
    G = np.maximum(G, box); B = np.maximum(B, box); F_.update(G=G, B=B)
    for F, name, rough in ((G, 'giant', .035), (B, 'beard', .03)):
        o = voxels(F, 'hi.' + name, M(name), 'high')
        for sc, st in ((.45, rough), (.12, rough * .45)):
            tx = bpy.data.textures.new('n', 'CLOUDS'); tx.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = tx; d.strength = st; d.mid_level = .5; d.texture_coords = 'GLOBAL'
    lids('hi.lids', 28, 48, M('giant'), 'high', True)
    obj('hi.floor', [(-7.5, -4, 0), (1.5, -4, 0), (1.5, .8, 0), (-7.5, .8, 0)], [(0, 1, 2, 3)], M('dark'))      # the ground it lies on: only there to shade its underside
    return {o: len(bpy.data.objects[o].data.polygons) for o in ('hi.giant', 'hi.beard')}
def voxels(F, name, m, where):
    import openvdb
    g = openvdb.FloatGrid(9.0); g.copyFromArray(F.astype(np.float32)); v, q = g.convertToQuads(0.0); v = v * H + np.array([X0, Y0, Z0])
    o = obj(name, v.tolist(), q[:, ::-1].tolist(), m, where, True); bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free(); return o
def lids(name, rings, seg, m, where, crease=False):
    """both closed eyelids: the front of an ellipsoid over each eyeball, with the crease where they meet"""
    V, F = [], []; A, o, sc = HD
    for s in (-1, 1):
        n = len(V)
        for j in range(rings + 1):
            t = math.radians(88) * j / rings
            for i in range(seg if j else 1):
                a = 2 * math.pi * i / seg; d = np.array((math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t))); k = 1.0
                if crease: x, y = LID[1][0] * d[0] * s, LID[1][1] * d[1]; e = abs(y - (-.055 + 1.6 * x * x)); k = 1 - .14 * max(0, 1 - e / .022)
                p = (np.array((s * LID[0][0], LID[0][1], LID[0][2])) + np.array(LID[1]) * d * k); V.append(np.array(o) + A @ (p * sc))
        ix = lambda j, i: n if j == 0 else n + 1 + (j - 1) * seg + i % seg
        for j in range(rings):
            for i in range(seg): F.append((ix(j, i), ix(j + 1, i), ix(j + 1, i + 1)) + ((ix(j, i + 1),) if j else ()))
    return obj(name, V, F, m, where, True)

def giant_low(tris=15500):
    """the light giant: stone and moss as one skin, thinned, cut off at the table; the face keeps the most"""
    o = voxels(np.minimum(F_['G'], F_['B']), 'lo.giant', None, 'low'); me = o.data
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    g = o.vertex_groups.new(name='keep'); d = np.linalg.norm(co - (HC + Zl * .8), axis=1); w = np.clip((1.6 - d) * 1.2, 0, 1) * .35      # (more in the face)
    for lo in np.linspace(0, .35, 15): g.add(np.nonzero(np.abs(w - lo) <= .01251)[0].tolist(), float(lo), 'REPLACE')
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -.05), plane_no=(0, 0, -1), clear_outer=True); bm.to_mesh(me); bm.free()
    n = sum(len(p.vertices) - 2 for p in me.polygons); m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = tris / n; m.use_collapse_triangulate = True; m.vertex_group = 'keep'; m.invert_vertex_group = True; m.vertex_group_factor = 1
    return n


# ---- the lane, as a straight piece whose picture repeats along it: worn slabs two across, kerb stones where the rails are
LEN = 9.0; OFF = dict(lane=(0, 9, 0), ground=(0, 22, 0), column=(-12, 9, 0), gate=(-14, 0, 0), shelf=(-20, 0, 0), stick=(-14, 4, 0), tray=(-15.5, 4, 0), stone=(-17, 4, 0), pine=(-18.5, 4, 0))
PROFILE = [(WALL, -DEEP), (WALL, TOP), (HALF, TOP), (HALF, 0), (-HALF, 0), (-HALF, TOP), (-WALL, TOP), (-WALL, -DEEP)]
ALONG = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(PROFILE, PROFILE[1:])])])       # the same corners, unrolled
def lane():
    x, y, z = OFF['lane']; W = Way([(x - 1, y, z), (x + LEN + 1, y, z)]); s = Soup('hi.lane'); r = random.Random(7)
    for n, ys in ((33, None), (30, -1), (30, 1)):
        T = [(r.uniform(-.13, .13), r.uniform(0, .006), r.uniform(0, .006)) for _ in range(n)]; L = LEN / n       # (the same stones again before the start and after the end)
        for i in range(-2, n + 2):
            a, b = 1 + L * i, 1 + L * (i + 1); m, p, q = T[i % n]
            if ys is None:
                for y0, y1, t in ((-HALF, m, p), (m, HALF, q)): W.stone(s, a + .007, b - .007, y0 + .006, y1 - .006, -.09, -t, M('slab'))
            else: W.stone(s, a + .009, b - .009, ys * (HALF + .001), ys * (WALL - 2 * p), -DEEP, TOP - q, M('kerb'))
    done(s, bevel=.014, seg=2); s = Soup('hi.lanegrout')                                                 # (the dark bottom of the gaps between the stones)
    W.stone(s, 0, LEN + 2, -HALF, HALF, -.09, -.022, M('grout'))
    for sd in (-1, 1): W.stone(s, 0, LEN + 2, sd * (HALF + .016), sd * (WALL - .03), -DEEP, TOP - .022, M('grout'))
    done(s); n = 8; P = [(x + (LEN if i else 0), y + p, z + h) for i in (0, 1) for p, h in PROFILE]
    out = [(0, 1, 0), (0, 0, 1), (0, -1, 0), (0, 0, 1), (0, 1, 0), (0, 0, 1), (0, -1, 0)]
    LOW.pop('lane', None); island('lane', P, [(j, j + 1, n + j + 1, n + j) for j in range(7)], [(LEN if i else 0, v) for i in (0, 1) for v in ALONG], out)

# ---- the ground: a square that repeats both ways (its edges are faded into each other after the bake)
TILE, OVER = 6.0, .6                                                                                     # the piece that repeats, and how much more is baked round it
def ground():
    r = random.Random(13); ox, oy, _ = OFF['ground']; h = TILE / 2 + OVER; w = h + .5; n = 90; W = [(ox - w + 2 * w * i / n, oy - w + 2 * w * j / n) for i in range(n + 1) for j in range(n + 1)]
    s = Soup('hi.ground'); s.add([(x, y, -.012 + r.uniform(-.01, .01)) for x, y in W], [(i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1) for i in range(n) for j in range(n)], M('ground'), True); done(s)
    s = Soup('hi.litter')                                                                                # grass, gravel and flat stones: geometry only here, a picture in the light version
    for c in range(16):
        x, y = ox + r.uniform(-w, w), oy + r.uniform(-w, w)
        for _ in range(r.randint(5, 22)): a, d = r.uniform(0, 6.3), abs(r.gauss(0, .3)); s.ball((x + d * math.cos(a), y + d * math.sin(a), .012), r.uniform(.012, .045), M('rock'), 7, 4, (1, r.uniform(.6, 1), .55))
    for _ in range(9500): tuft(s, r, ox + r.uniform(-w, w), oy + r.uniform(-w, w), .01, .05)
    done(s); LOW.pop('ground', None); C = [(-h, -h), (h, -h), (h, h), (-h, h)]; island('ground', [(ox + x, oy + y, 0) for x, y in C], [(0, 1, 2, 3)], C, (0, 0, 1))
def tuft(s, r, x, y, z, h):
    for _ in range(3): a = r.uniform(0, 6.3); dx, dy = math.cos(a), math.sin(a); w = .012; k = r.uniform(.5, 1.2); s.add([(x - dy * w, y + dx * w, z - .01), (x + dy * w, y - dx * w, z - .01), (x + dx * .06 * k, y + dy * .06 * k, z + h * k)], [(0, 1, 2)], M('grass'))

# ---- basalt columns: four of them, as the flat pictures of their six sides and tops (the page makes each as tall as the lane above it asks)
RC, TALL = .155, 1.6
def columns():
    LOW.pop('column', None); s = Soup('hi.column')
    for v in range(4):
        x, y = OFF['column'][0] + 1.2 * v, OFF['column'][1]; c = lambda k, r: (x + r * math.cos(math.pi / 3 * k), y + r * math.sin(math.pi / 3 * k))
        s.add([(*c(k, RC * .965), z) for z in (-TALL - .1, 0) for k in range(6)], [tuple(range(6, 12))] + [(k, (k + 1) % 6, 6 + (k + 1) % 6, 6 + k) for k in range(6)], M('basalt'))
        for k in range(6): a, b = c(k, RC), c(k + 1, RC); quad('column', (*a, 0), (*b, 0), (*b, -TALL), (*a, -TALL), (a[0] + b[0] - 2 * x, a[1] + b[1] - 2 * y, 0), 1.5)
        island('column', [(*c(k, RC), 0) for k in range(6)], [tuple(range(6))], [(c(k, RC)[0] - x, c(k, RC)[1] - y) for k in range(6)], (0, 0, 1), 1.5)
    done(s, bevel=.018, seg=1)

# ---- the gate, inside its physics box (10 cm wide, 5 cm high, 1.5 cm thick): posts, lintel, two doors with the eye's socket. Its origin is the
# lane's end, its x the way the boulder rolls
EYE = .205
def gate():
    e, F = Vector(OFF['gate']), I3; A = lambda x, y, z: e + F @ Vector((x, y, z)); s = Soup('hi.gate'); k = M('kerb'); r = random.Random(19)
    for sd in (-1, 1): s.box(A(.075, sd * .43, .2), (.15, .138, .40), F, k, .004)
    s.box(A(.075, 0, .452), (.15, 1.0, .096), F, k, .004); s.box(A(.075, 0, .003), (.15, .74, .012), F, k)
    hs = [done(s, bevel=.012, seg=2)]
    for sd, n in ((-1, 'R'), (1, 'L')):
        s = Soup('hi.door' + n); s.box(A(.075, sd * .179, .203), (.11, .35, .386), F, k, .004); d = done(s, bevel=.012, seg=2)
        s = Soup('hi.socket' + n); a0 = 0 if sd > 0 else math.pi; seg = 24
        for r0, r1, m, x in ((0, .155, 'dark', .0155), (.158, .178, 'grout', .0165)):                    # (the eye's dark socket and the groove round it, painted on)
            for i in range(seg // 2):
                q = [a0 - math.pi / 2 + math.pi * (i + t) / (seg // 2) for t in (0, 1)]; s.add([A(x, r * math.cos(w), EYE + r * math.sin(w)) for r, w in ((r0, q[0]), (r1, q[0]), (r1, q[1]), (r0, q[1]))], [(0, 1, 2, 3)], M(m))
        for i in range(5):                                                                               # short cracks
            x0, z0 = sd * r.uniform(.2, .34), r.uniform(.05, .36); an = r.uniform(0, 6.3); l = r.uniform(.05, .1); s.add([A(.0172, x0, z0), A(.0172, x0 + l * math.cos(an), z0 + l * math.sin(an)), A(.0172, x0 + l * .5 * math.cos(an) + .008, z0 + l * .5 * math.sin(an))], [(0, 1, 2)], M('grout'))
        hs += [d, done(s)]
    for n in ('gate', 'doorL', 'doorR'): LOW.pop(n, None)
    for sd in (-1, 1): slabside('gate', A(.075, sd * .43, .2), (.15, .14, .40), F, ('-z', '+z'), 1.4)
    slabside('gate', A(.075, 0, .45), (.15, 1.0, .10), F, (), 1.4); slabside('gate', A(.075, 0, .005), (.15, .72, .01), F, ('-z', '-y', '+y'))
    for sd, n in ((-1, 'R'), (1, 'L')): slabside('door' + n, A(.075, sd * .18, .205), (.11, .36, .39), F, (), 1.6)
def shelf():
    """a flat mossy ledge at the end of the table; its top is the physics' shelf"""
    s = Soup('hi.shelf'); r = random.Random(17); I = I3; X = OFF['shelf'][0]
    s.box((X, 0, -.104), (1.39, 3.19, .192), I, M('rock')); s.box((X + .02, 0, -.05), (1.36, 3.04, .1), I, M('ground'))
    a = done(s, bevel=.03, seg=2); s = Soup('hi.shelfmoss')
    for _ in range(900): x, y = X + r.uniform(-.68, .68), r.uniform(-1.58, 1.58); e = min(x - X + .7, 1.6 - abs(y)); e > .1 and tuft(s, r, x, y, -.004, .02)
    b = done(s); LOW.pop('shelf', None); V = lambda x, y, z: (x, y, z); t = [(X - .7, -1.6), (X + .7, -1.6), (X + .7, 1.6), (X - .7, 1.6)]
    island('shelf', [(*p, 0) for p in t], [(0, 1, 2, 3)], t, (0, 0, 1)); m = [(X - .7, -1.6, -.2), (X + .7, -1.6, -.2), (X + .7, 1.6, -.2), (X - .7, 1.6, -.2)]; w = [(X + .2, -1.25, -.62), (X + .7, -1.35, -.75), (X + .7, 1.35, -.75), (X + .2, 1.25, -.62)]
    for i, j, o in ((0, 1, (0, -1, 0)), (3, 0, (-1, 0, 0)), (2, 3, (0, 1, 0))):
        quad('shelf', (*t[i], 0), (*t[j], 0), m[j], m[i], o, .8); quad('shelf', m[i], m[j], w[j], w[i], Vector(o) + Vector((0, 0, -1)), .5)
    s = Soup('hi.shelfrock'); s.add([Vector(p) * 1 for p in m + w], [(0, 1, 5, 4), (3, 0, 4, 7), (2, 3, 7, 6), (4, 5, 6, 7)], M('rock')); c = done(s)

# ---- small pieces, made from a turned or tapered outline: the detailed one is the same shape with worn edges
def turned(part, m, rings, n, r, fine=1.0, jit=.0, caps=True):
    """rings: [(radius, height)] from the foot up, n sides; r: random numbers for uneven corners"""
    c = Vector(OFF[part]); K_ = [[r.uniform(1 - jit, 1 + jit) for _ in range(n)] for _ in rings]
    P = [[c + Vector((q * K_[j][i] * math.cos(2 * math.pi * i / n), q * K_[j][i] * math.sin(2 * math.pi * i / n), h)) for i in range(n)] for j, (q, h) in enumerate(rings)]; s = Soup('hi.' + part); LOW.pop(part, None)
    s.add([p for q in P for p in q], [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rings) - 1) for i in range(n)] + ([tuple(range((len(rings) - 1) * n, len(rings) * n))] if caps else []), M(m))
    for j in range(len(rings) - 1):
        for i in range(n):
            a, b, d, e = P[j][i], P[j][(i + 1) % n], P[j + 1][(i + 1) % n], P[j + 1][i]; mid = (a + b + d + e) / 4; nrm = (b - a).cross(e - a) if (b - a).length > 1e-6 else (d - a).cross(e - a); quad(part, a, b, d, e, nrm, fine)
    if caps: q = P[-1]; island(part, q, [tuple(range(n))], [(p.x, p.y) for p in q], (0, 0, 1), fine)
    done(s, bevel=.01, seg=2)
def small():
    r = random.Random(31)
    turned('stick', 'kerb', [(.125, 0), (.10, .07), (.062, .10), (.042, .50)], 6, r, 1.2, .08)             # a small standing stone; its glowing tip is a part of its own
    turned('tray', 'kerb', [(.40, 0), (.39, .045), (.33, .045), (.31, .010), (.0001, .008)], 10, r, 1.0, .02, False)
    turned('stone', 'rock', [(.20, -.03), (.17, .45), (.11, .92), (.05, 1.0)], 5, r, .8, .16)                # 1 unit tall: the page sets its size

# ---- pines: one tree, stood wherever there is room (they say how big the giants are); those on the giant are placed here, with it
TREES = []
def pine(x=0, y=0, z=0, h=1.0, turn=0.0, n=6):
    """-> [(points, faces, texture places)]: three skirts of n triangles and a trunk"""
    out = []
    for j, (z0, z1, r) in enumerate(((.12, .58, .27), (.36, .78, .21), (.58, 1.0, .145))):
        V, UV, F = [], [], []
        for i in range(n):
            a0, a1 = (turn + j * .5 + 2 * math.pi * (i + q) / n for q in (0, 1)); k = len(V); rr = r * (1 + .12 * math.sin(i * 2.4 + j))
            V += [(x + h * rr * math.cos(a0), y + h * rr * math.sin(a0), z + h * z0), (x + h * rr * math.cos(a1), y + h * rr * math.sin(a1), z + h * z0), (x, y, z + h * z1)]; F.append((k, k + 1, k + 2)); UV += [(i * .30, 0), (i * .30 + .29, 0), (i * .30 + .145, .5)]
        out.append((V, F, UV))
    V = [(x + h * .035 * math.cos(turn + 2.1 * i), y + h * .035 * math.sin(turn + 2.1 * i), z + q) for q in (-.04, h * .2) for i in range(3)]; out.append((V, [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)], [(.1 * (i % 3), q) for q in (0, .2) for i in range(3)])); return out
def pines(n=19):
    c = Vector(OFF['pine']); LOW.pop('pine', None); s = Soup('hi.pine')
    for j, (v, f, uv) in enumerate(pine(*c)):
        v = [Vector(p) for p in v]; mid = [sum((v[i] for i in q), Vector()) / len(q) - c for q in f]; island('pine', v, f, uv, [m - Vector((0, 0, .3)) if j < 3 else Vector((m.x, m.y, 0)) for m in mid], .9); s.add(v, f, M('pine' if j < 3 else 'bark'))
    done(s); r = random.Random(23); TREES.clear(); T = BVHTree.FromObject(bpy.data.objects['lo.giant'], bpy.context.evaluated_depsgraph_get()); hand = (-1.35, -1.75)
    for _ in range(4000):
        if len(TREES) >= n: break
        x, y = r.uniform(-4.2, .6), r.uniform(-3.25, -.3); p = T.ray_cast(Vector((x, y, 5)), Vector((0, 0, -1)))
        if not p[0] or p[0].z < .25 or p[1].z < .6 or math.hypot(x - hand[0], y - hand[1]) < .85 or math.hypot(x - HC[0], y - HC[1]) < 1.8 or any(math.hypot(x - a, y - b) < .28 for a, b, *_ in TREES): continue
        TREES.append((x, y, p[0].z - .01, r.uniform(.30, .60), r.uniform(0, 6.3)))
    s = Soup('hi.pines')
    for t in TREES:
        for V, F, _ in pine(*t, n=9): s.add(V, F, M('pine'))
    done(s); return len(TREES)

# ---- what glows: meshes of their own, in plain white times a brightness at each corner; the page gives them their side's colour
def glow():
    V, Fc, C = [], [], []                                                                                # the marks on the gate, in the defender's colour
    for P in [[(sd * .43 + q, z + w) for q, w in ((-.035, -.007), (.035, -.007), (.035, .007), (-.035, .007))] for sd in (-1, 1) for z in (.30, .34, .38)] + [[(q * .11 + a, .45 + b) for a, b in ((0, -.022), (.016, 0), (0, .022), (-.016, 0))] for q in range(-3, 4)]:
        i = len(V); V += [(-.002, *p) for p in P]; Fc.append((i + 3, i + 2, i + 1, i)); C += [.9] * 4
    colour(obj('glow.marks', V, Fc, glowing(), 'glow'), C)
    V = [(0, 0, .46)] + [(.075 * math.cos(math.pi / 3 * i), .075 * math.sin(math.pi / 3 * i), .575) for i in range(6)] + [(0, 0, .69)]      # the stick's tip, a crystal round the knob
    obj_ = obj('glow.stick_tip', V, [(0, (i + 1) % 6 + 1, i + 1) for i in range(6)] + [(7, i + 1, (i + 1) % 6 + 1) for i in range(6)], glowing(), 'glow'); colour(obj_, [.7] + [.85, 1] * 3 + [1])
    # the eye: the iris, round a hole where the dark socket shows as the pupil; its middle is its own origin, so it can look about
    V, Fc, C = [], [], []; n = 28
    for r_, x, b in ((.060, .0, .75), (.085, -.004, 1), (.128, 0, .8)):
        for i in range(n): V.append(Vector((x, r_ * math.cos(2 * math.pi * i / n), r_ * math.sin(2 * math.pi * i / n)))); C.append(b)
    for j in range(2): Fc += [(j * n + i, j * n + n + i, j * n + n + (i + 1) % n, j * n + (i + 1) % n) for i in range(n)]
    o = obj('glow.eye', V, Fc, glowing(), 'glow'); fix(o, Vector((-1, 0, 0))); colour(o, C)
    # the life stone, and its light on the walls of the hollow and of the way in (a skin just inside them, fading to the ear)
    V, Fc, C = [], [], []; n = 7; c = Vector((HC[0], HC[1], .34)); ring = [(-.28, .04), (-.1, .17), (.1, .19), (.3, .02)]
    for j in range(3):
        for i in range(n):
            P = [c + Vector((ring[j + p][1] * math.cos(2 * math.pi * (i + q) / n + ring[j + p][0] * 2), ring[j + p][1] * math.sin(2 * math.pi * (i + q) / n + ring[j + p][0] * 2), ring[j + p][0])) for p, q in ((0, 0), (0, 1), (1, 1), (1, 0))]
            k = len(V); V += P; Fc.append((k, k + 1, k + 2, k + 3)); C += [.72 + .28 * ((i * 5 + j * 3) % 7) / 6] * 4
    ax = Vector(EN); up = Vector((0, 0, 1)); sd = up.cross(ax); e0 = Vector(EF[1]) + up * .24; m = 16; k = len(V); T = BVHTree.FromObject(bpy.data.objects['lo.skin'], bpy.context.evaluated_depsgraph_get())
    far_ = (T.ray_cast(e0, -ax, 3)[3] or 1.6) * .95; st = [-.08, -.18, -.30, -.42, -.55, -.75, -.95, -1.2, -far_ + .12]
    for x in st:                                                                                         # (each point 8% short of the stone behind it)
        for i in range(m): w = 2 * math.pi * i / m; d = sd * math.cos(w) + up * math.sin(w); q = T.ray_cast(e0 + ax * x, d, 1)[3] or .24; p = e0 + ax * x + d * min(q * .92, .56); V.append(p); C.append(max(.02, min(.8, .9 - .95 * (p - c).length)) if x < -.1 else .04)
    n_ = len(st)
    for j in range(n_ - 1): Fc += [(k + j * m + i, k + j * m + (i + 1) % m, k + j * m + m + (i + 1) % m, k + j * m + m + i) for i in range(m)]
    V.append(e0 - ax * far_); C.append(.4); Fc += [(k + (n_ - 1) * m + i, k + (n_ - 1) * m + (i + 1) % m, len(V) - 1) for i in range(m)]
    o = obj('glow.life', V, Fc, glowing(), 'glow'); colour(o, C); inward(o, 21, c, (n_ - 1) * m)
def fix(o, out):
    for p in o.data.polygons:
        if p.normal.dot(out) < 0: p.flip()
    o.data.update()
def inward(o, first, c, tube):
    """the crystal's faces look out of it, the lit walls look at the way in"""
    ax = Vector(EN); e0 = Vector(EF[1]) + Vector((0, 0, .24))
    for i, p in enumerate(o.data.polygons):
        if i < first: want = p.center - c
        else: d = e0 - p.center; want = d - ax * d.dot(ax) if i < first + tube else ax
        if p.normal.dot(want) < 0: p.flip()
    o.data.update()
def colour(o, C):
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array([(b, b, b, 1) for b in C], np.float32).ravel()); o.data.color_attributes.active_color = a
def glowing():
    m = bpy.data.materials.get('glow')
    if m: return m
    m = bpy.data.materials.new('glow'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); e = n.new('ShaderNodeEmission'); a = n.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; l.new(a.outputs[0], e.inputs[0]); q = n.new('ShaderNodeOutputMaterial'); l.new(e.outputs[0], q.inputs[0]); return m

# ---- everything but the giant in one texture: the lane's piece across its whole width (it repeats along it), the ground's square, the rest round them
PARTS = ('lane', 'ground', 'column', 'gate', 'doorL', 'doorR', 'shelf', 'stick', 'tray', 'stone', 'pine')
PAD, BAND, GPX = 5, 8, 700                                                                               # edges kept free; pixels the repeating ground takes
def fit(rects, s, free):
    """-> the place and turn of each island at s pixels a unit, or None if they do not fit (best short side, the rest cut in two)"""
    R_ = sorted(((max(w, h) * s + 2 * PAD, min(w, h) * s + 2 * PAD, i, h > w) for i, (w, h) in enumerate(rects)), key=lambda r: (-r[1], -r[0])); out = {}; free = list(free)
    for w, h, i, t in R_:
        best = None
        for f in free:
            for a, b, turn in ((w, h, t), (h, w, not t)):
                if f[2] >= a and f[3] >= b: k = min(f[2] - a, f[3] - b); best = min(best, (k, f, a, b, turn)) if best else (k, f, a, b, turn)
        if not best: return None
        _, f, a, b, turn = best; free.remove(f); x, y, W, H_ = f; out[i] = (x, y, turn)
        free += [(x + a, y, W - a, b), (x, y + b, W, H_ - b)] if W - a < H_ - b else [(x + a, y, W - a, H_), (x, y + b, a, H_ - b)]
    return out
def pack():
    px_ = TEX / LEN; top = math.ceil(ALONG[-1] * px_) + 2 * BAND; s = LOW['lane'][0]; s['tex'] = (s['UV'] * px_ + (0, BAND)) / TEX
    g = LOW['ground'][0]; k = GPX / TILE; side = math.ceil((TILE + 2 * OVER) * k); g['tex'] = (g['UV'] * k + (0, top)) / TEX; GROUND.update(x=0, y=top, side=side, over=round(OVER * k))
    isl = [(p, s) for p in PARTS[2:] for s in LOW[p]]; rects = [s['size'] for _, s in isl]; free = [(side, top, TEX - side, TEX - top), (0, top + side, side, TEX - top - side)]; lo, hi = 20, 500
    for _ in range(18): m = (lo + hi) / 2; lo, hi = (m, hi) if fit(rects, m, free) else (lo, m)
    at = fit(rects, lo, free)
    for i, (_, s) in enumerate(isl):
        x, y, t = at[i]; q = s['UV'] * lo + PAD; q = np.stack([s['size'][1] * lo + 2 * PAD - q[:, 1], q[:, 0]], 1) if t else q; s['tex'] = (q + (x, y)) / TEX
    for p in PARTS: textured('lo.' + p, [(s['V'], s['F'], s['tex']) for s in LOW[p]], 'stone')
    return dict(px_mm_lane=px_ / 100, px_mm_rest=lo / 100)
GROUND = {}
def textured(name, isl, m, where='low'):
    V, F, U = [], [], []
    for v, f, uv in isl: n = len(V); V += v; F += [tuple(i + n for i in q) for q in f]; U += [uv[i] for q in f for i in q]
    o = obj(name, V, F, surface(m), where, True); l = o.data.uv_layers.new(name='UV'); l.data.foreach_set('uv', np.array(U, np.float32).ravel()); o.data.set_sharp_from_angle(angle=math.radians(38)); return o

# ---- the two surfaces of the light version: a colour and a normal texture each
def image(name, data):
    i = bpy.data.images.get(name)
    if not i: i = bpy.data.images.new(name, TEX, TEX, alpha=False, is_data=data); i.use_fake_user = True
    return i
def surface(name):
    n_ = 'tumble_' + name; m = bpy.data.materials.get(n_)
    if m: return m
    m = bpy.data.materials.new(n_); m.use_nodes = True; m.use_backface_culling = True; n, l = m.node_tree.nodes, m.node_tree.links; b = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = .9; b.inputs['Metallic'].default_value = 0
    for k, data in (('color', False), ('normal', True), ('ao', True), ('crease', True)): t = n.new('ShaderNodeTexImage'); t.name = k; t.image = image(f'kit_{name}_{k}', data)
    l.new(n['color'].outputs[0], b.inputs['Base Color']); q = n.new('ShaderNodeNormalMap'); l.new(n['normal'].outputs[0], q.inputs['Color']); l.new(q.outputs[0], b.inputs['Normal']); return m
def texels():
    """where on the giant each texel lies, which texels are used, and the faces that were laid over another place's texels"""
    me = bpy.data.objects['lo.skin'].data; me.calc_loop_triangles(); co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); uv = np.zeros(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2) * TEX - .5
    P = np.zeros((TEX, TEX, 3), np.float32); on = np.zeros((TEX, TEX), bool); over = set()
    for t in me.loop_triangles:
        a, b, c = uv[list(t.loops)]; det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(det) < 1e-9: continue
        x0, y0 = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); x1, y1 = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, TEX); x, y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1))
        u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / det; w = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / det; m = (u > -.02) & (w > -.02) & (u + w < 1.02); A, B, C = co[list(t.vertices)]
        x, y, p = x[m], y[m], A + u[m][:, None] * (B - A) + w[m][:, None] * (C - A)
        if (np.linalg.norm(p - P[y, x], axis=1)[on[y, x]] > .04).sum() > 2: over.add(t.polygon_index)
        P[y, x] = p; on[y, x] = True
    return P, on, over
def unwrap_giant():
    """the thinned giant and its light eyelids (kept apart by the face attribute 'lid'), laid out in their own texture"""
    with bpy.context.temp_override(window=window()):
        o = bpy.data.objects['lo.giant']; bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        V = [v.co.copy() for v in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; l = lids('lo.lids', 4, 12, None, 'low').data; n, k = len(V), len(F)
        V += [v.co.copy() for v in l.vertices]; F += [tuple(i + n for i in p.vertices) for p in l.polygons]; clear('lo.lids')
        o = obj('lo.skin', V, F, surface('giant'), 'low', True); o.data.attributes.new('lid', 'INT', 'FACE').data.foreach_set('value', [int(i >= k) for i in range(len(F))]); o.data.uv_layers.new(name='UV'); clear('lo.giant')
        for x in bpy.context.view_layer.objects: x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o
        over = range(len(F)); cut = 0
        while over and cut < 6:                                                                          # (smart_project lays a finger over the belly under it: what lies double gets a place of its own)
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in over: o.data.polygons[i].select = True
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(66), margin_method='FRACTION', island_margin=.0015, area_weight=.3); bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.0015, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
            over = texels()[2]; cut += 1
    uv = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); a = 0
    for p in o.data.polygons: q = uv[list(p.loop_indices)]; a += .5 * abs(sum(q[i][0] * q[i - 1][1] - q[i - 1][0] * q[i][1] for i in range(len(q))))
    return dict(tris=sum(len(p.vertices) - 2 for p in o.data.polygons), filled=float(a), lid=int(n), double=len(over), rounds=cut)
def moss_tufts():
    """grass on the giant's mossy parts: only in the detailed version, painted in the light one"""
    r = random.Random(29); s = Soup('hi.tufts'); T = BVHTree.FromObject(bpy.data.objects['hi.giant'], bpy.context.evaluated_depsgraph_get())
    for _ in range(7000):
        x, y = r.uniform(-6.9, .8), r.uniform(-3.4, .2)
        if math.hypot(x - HC[0], y - HC[1]) < 1.5 or math.hypot(x + 1.3, y + 1.95) < .7: continue
        p, n, *_ = T.ray_cast(Vector((x, y, 5)), Vector((0, 0, -1)))
        if p and p.z > .1 and n.z > .75: tuft(s, r, x, y, p.z, .035)
    done(s)

def save():
    """after every stage and every bake: Blender can crash (it did, on 2026-12-20, with nothing saved)"""
    for i in bpy.data.images:
        if i.name.startswith('kit_') and i.is_dirty: i.pack()
    with bpy.context.temp_override(window=window()): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'kit-full.blend'), compress=True)
def calm():
    """no outliner in the working window: it crashed Blender 5.3.1 while this script switched collections"""
    for a in window().screen.areas:
        if a.type == 'OUTLINER': a.type = 'PROPERTIES'
# ---- baking: each light part looks at its own detailed parts only, but is shaded by everything near it
JOBS = dict(giant=[('lo.skin', ('hi.giant', 'hi.beard', 'hi.lids', 'hi.tufts'), .09, .28)],
    stone=[('lo.lane', ('hi.lane', 'hi.lanegrout'), .05, .13), ('lo.ground', ('hi.ground', 'hi.litter'), .1, .3), ('lo.column', ('hi.column',), .05, .2), ('lo.gate', ('hi.gate',), .03, .09),
           ('lo.doorL', ('hi.doorL', 'hi.socketL'), .03, .09), ('lo.doorR', ('hi.doorR', 'hi.socketR'), .03, .09), ('lo.shelf', ('hi.shelf', 'hi.shelfmoss', 'hi.shelfrock'), .06, .2),
           ('lo.stick', ('hi.stick',), .02, .06), ('lo.tray', ('hi.tray',), .02, .05), ('lo.stone', ('hi.stone',), .04, .12), ('lo.pine', ('hi.pine',), .02, .06)])
def build():
    """every part, detailed and light, and the light ones laid out in their textures (about half a minute)"""
    calm()
    with bpy.context.temp_override(window=window()):
        for c in ('high', 'low', 'glow', 'kit', 'map'): col(c).hide_viewport = False
        bpy.context.view_layer.update()
        for o in [o for o in bpy.data.objects if o.name[:3] in ('hi.', 'lo.')]: bpy.data.objects.remove(o)
        giant(); giant_low(); bpy.context.view_layer.update(); n = pines(); lane(); ground(); columns(); gate(); shelf(); small(); moss_tufts(); p = pack(); u = unwrap_giant(); bpy.context.view_layer.update(); glow()
    save(); return dict(p, pines=n, **u)
QUEUE = []; LOG = []
NEAR = .35                                              # CREASE is AO that only looks 3.5 cm far: dark in the joints between stones and nowhere else (the giant's folds: folds())
def bake(*what, only=None):
    """what: ('stone', 'COLOR') ...; runs in the background of the open Blender, one after another. LOG says how far it is.
    only: just these light parts again, into the textures that are there"""
    for c in ('high', 'low', 'glow', 'kit', 'map'): col(c).hide_viewport = c in ('kit', 'map'); col(c).hide_render = c in ('glow', 'kit', 'map')
    for s in {s for s, k in what if only and k == 'COLOR'}:                                              # (back to the colour without the shade, or it would be shaded twice)
        raw = bpy.data.images.get(f'kit_{s}_raw'); i = bpy.data.images[f'kit_{s}_color']
        if raw: i.pixels.foreach_set(px(raw).ravel()); i.update()
    QUEUE.extend((s, k, j, i == 0 and not only) for s, k in what for i, j in enumerate(JOBS[s]) if not only or j[0] in only); bpy.app.timers.register(_next, first_interval=.5)
def _next():
    if bpy.app.is_job_running('OBJECT_BAKE'): return .5
    if LOG: save()
    if not QUEUE: LOG.append('all done'); return None
    s, kind, (low, highs, ext, ray), first = QUEUE.pop(0); sc = scene(); w = window()
    with bpy.context.temp_override(window=w, scene=sc):
        vl = bpy.context.view_layer
        for o in vl.objects:
            o.select_set(False)
            if o.name.startswith('lo.'): o.hide_render = o.name != low
        for h in highs: bpy.data.objects[h].select_set(True)
        o = bpy.data.objects[low]; o.select_set(True); vl.objects.active = o
        nt = surface(s).node_tree; nt.nodes.active = nt.nodes[kind.lower()]; sc.world.light_settings.distance = NEAR if kind == 'CREASE' else 1.2
        sc.cycles.samples = dict(COLOR=6, NORMAL=6, AO=48, CREASE=96)[kind]; sc.render.bake.margin = PAD + 1
        kw = dict(type='DIFFUSE', pass_filter={'COLOR'}) if kind == 'COLOR' else dict(type='AO' if kind == 'CREASE' else kind)
        r = bpy.ops.object.bake('INVOKE_DEFAULT', use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=ray, margin=PAD + 1, use_clear=first, **kw)
    if kind == 'COLOR' and bpy.data.images.get(f'kit_{s}_raw'): bpy.data.images.remove(bpy.data.images[f'kit_{s}_raw'])
    LOG.append(f'{s} {kind} {low} {r}'); return 1.0

# ---- the kit put together
def px(i): a = np.zeros(TEX * TEX * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(TEX, TEX, 4)
def repeat(c, flat):
    """the ground's square: its extra edge faded into the other side, so it goes on without a seam; the repeat also fills the edge round it"""
    x, y, n, v = (GROUND[k] for k in ('x', 'y', 'side', 'over')); q = c[y:y + n, x:x + n, :3].copy(); N = GPX; m = n - N; w = (np.arange(m) + .5) / m
    for ax in (0, 1):
        q = np.moveaxis(q, ax, 0); p = q[:N].copy(); p[:m] = q[:m] * w[:, None, None] + q[N:N + m] * (1 - w)[:, None, None]; q = np.moveaxis(p, 0, ax)
    i = (np.arange(n) - v) % N; q = np.roll(q, (-v, -v), (0, 1)); c[y:y + n, x:x + n, :3] = q[i][:, i]
    if flat: d = c[y:y + n, x:x + n, :3] * 2 - 1; c[y:y + n, x:x + n, :3] = d / np.linalg.norm(d, axis=2, keepdims=True) * .5 + .5
def fill(i, flat):
    """texels no detailed surface was found for (black) take their neighbours' colour, or lie flat"""
    c = px(i); e = c[:, :, :3].sum(2) == 0
    if flat:                                                                                             # (and in a tight gap the ray can land on the far wall: no texel may look into its own surface, it would draw black)
        c[e, :3] = flat; n = c[:, :, :3] * 2 - 1; n[:, :, 2] = np.maximum(n[:, :, 2], .35); c[:, :, :3] = n / np.linalg.norm(n, axis=2, keepdims=True) * .5 + .5
    else:
        for _ in range(60):
            if not e.any(): break
            S_ = np.zeros_like(c[:, :, :3]); n = np.zeros(e.shape, np.float32)
            for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): k = np.roll(~e, d, ax); S_ += np.roll(c[:, :, :3], d, ax) * k[:, :, None]; n += k
            h = e & (n > 0); c[h, :3] = S_[h] / n[h][:, None]; e &= ~h
    i.pixels.foreach_set(c.ravel()); i.update(); i.pack()
NAMES = dict(gate='gate', doorL='door_left', doorR='door_right', shelf='shelf', stick='stick', tray='tray', stone='stone', pine='pine')
HINGE = dict(doorL=(.075, .36, .01), doorR=(.075, -.36, .01)); CORNER = Vector((-7, -3.5, 0))             # (the giant's origin: the table's corner it lies in)
def folds():
    """the giant's creases (hand on chest, between fingers, under the beard, where it lies on the ground), 1 where two surfaces meet, 0 on anything flat or round.
    Going straight out from a flat or round place the nearest stone stays behind you; from a fold the other side comes nearer. AO is too weak and too speckled for this"""
    import openvdb
    F = np.minimum(F_['G'], F_['B']); g = openvdb.FloatGrid(9.0); g.copyFromArray(F.astype(np.float32)); v, q = g.convertToQuads(0.0); R = max(REACH)      # (the field the shapes were mixed in is no true distance further out)
    g = openvdb.FloatGrid.createLevelSetFromPolygons(v, quads=q, transform=openvdb.createLinearTransform(1.0), halfWidth=R / H + 3); D = np.full(F.shape, R + 3 * H, np.float32); g.copyToArray(D); D *= H
    D = np.minimum(D, (Z0 + H * np.arange(F.shape[2]))[None, None, :]); hi = np.array(D.shape) - 2
    def at(p):
        c = np.clip((p - (X0, Y0, Z0)) / H, 0, hi); k = c.astype(int); f = c - k; out = 0
        for a in (0, 1):
            for b in (0, 1):
                for d in (0, 1): out = out + D[k[:, 0] + a, k[:, 1] + b, k[:, 2] + d] * np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - d - f[:, 2])
        return out
    P, on, _ = texels()
    p = P[on]; n = np.stack([at(p + e) - at(p - e) for e in np.eye(3) * H * 1.5], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6); off = at(p); p = p - n * off[:, None]
    f = sum(np.clip(1 - at(p + n * h) / h, 0, 1) for h in REACH) / len(REACH); c = np.zeros((TEX, TEX), np.float32); c[on] = np.clip(np.maximum(f / FOLD, (off - .03) / .03), 0, 1) * (FACE + (1 - FACE) * np.clip((np.linalg.norm(p - np.array(HC), axis=1) - 1.1) / .6, 0, 1))                 # (a light triangle that hangs in the air spans a gap too narrow for it: dark)
    for _ in range(PAD + 1):                                                                             # (and a little past each piece's edge)
        k = ~on
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)): m = k & np.roll(on, d, ax); c[m] = np.roll(c, d, ax)[m]; on = on | m
    return c
REACH, FOLD, DEEPEST, FACE = (.08, .16, .28), .50, .34, .45         # how far out it looks (x 10 cm); how much nearer the other side must come for the deepest shade; the light left there; how much of it the head gets (it is all folds: in full it looks like a mask)
def shade(s):
    """how much light reaches each texel: a soft broad shade, and on top of it a deep one in the folds and in the joints between stones"""
    ao, t = (bpy.data.images[f'kit_{s}_{k}'] for k in ('ao', 'crease')); fill(ao, 0)
    if s == 'giant': t = 1 - folds()[:, :, None]
    else: fill(t, 0); t = np.clip(px(t)[:, :, :1] / .8, 0, 1)
    return (.36 + .64 * px(ao)[:, :, :1]) * (DEEPEST + (1 - DEEPEST) * t * t * (3 - 2 * t))
def finish():
    """the shade into the colour, the ground made to repeat, then every part by its name with its own origin"""
    for s in ('stone', 'giant'):
        raw = bpy.data.images.get(f'kit_{s}_raw')
        if not raw: raw = image(f'kit_{s}_raw', False); raw.pixels.foreach_set(px(bpy.data.images[f'kit_{s}_color']).ravel()); raw.update(); raw.pack()      # (image.copy() loses pixels that were never saved)
        fill(raw, 0); nm = bpy.data.images[f'kit_{s}_normal']; fill(nm, (.5, .5, 1)); c = px(raw)
        L = np.where(c[:, :, :3] > .04045, ((c[:, :, :3] + .055) / 1.055) ** 2.4, c[:, :, :3] / 12.92) * shade(s); c[:, :, :3] = np.where(L > .0031308, 1.055 * L ** (1 / 2.4) - .055, L * 12.92)
        if s == 'stone' and not nm.get('repeats'): q = px(nm); repeat(q, True); nm.pixels.foreach_set(q.ravel()); nm.update(); nm.pack(); nm['repeats'] = 1
        if s == 'stone': repeat(c, False)
        i = bpy.data.images[f'kit_{s}_color']; i.pixels.foreach_set(c.ravel()); i.update(); i.pack()
    k = col('kit')
    for o in list(k.objects): bpy.data.objects.remove(o)
    def put(name, src, at=(0, 0, 0), keep=None):
        me = bpy.data.objects[src].data.copy(); me.name = name
        if keep is not None:
            bm = bmesh.new(); bm.from_mesh(me); q = bm.faces.layers.int['lid']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[q] != keep], context='FACES'); bm.to_mesh(me); bm.free()
        me.transform(Matrix.Translation(-Vector(at))); me.validate(); o = bpy.data.objects.new(name, me); k.objects.link(o)
    put('giant', 'lo.skin', CORNER, 0); put('eyelids', 'lo.skin', CORNER, 1); put('life', 'glow.life', CORNER)
    for p, name in NAMES.items(): put(name, 'lo.' + p, Vector(OFF[p if p in OFF else 'gate']) + Vector(HINGE.get(p, (0, 0, 0))))
    for n in ('eye', 'marks', 'stick_tip'): put(n, 'glow.' + n)
    for n in ('high', 'low', 'glow'): col(n).hide_viewport = True
    save(); return {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in k.objects}

def affine(uv, tex):
    """the texture place of a flat piece's points, as [u, v, u and v for each metre along it, u and v for each metre across it] (glTF's v runs down)"""
    A = np.column_stack([np.ones(len(uv)), np.array(uv) / 10]); S_, *_ = np.linalg.lstsq(A, np.array(tex), rcond=None); S_[:, 1] *= -1; S_[0, 1] += 1; return [round(float(x), 6) for x in S_.ravel()]
def halved(i):
    """a normal texture at half its size: the headset unpacks every texture in full, and these look the same at 1024 (measured 2026-12-20)"""
    a = px(i).reshape(TEX // 2, 2, TEX // 2, 2, 4).mean((1, 3)); v = a[:, :, :3] * 2 - 1; a[:, :, :3] = v / np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6) / 2 + .5
    h = bpy.data.images.new(i.name + '_half', TEX // 2, TEX // 2, alpha=False, is_data=True); h.pixels.foreach_set(a.ravel()); h.update(); h.pack(); return h
def export():
    """kit.glb (metres, y up; the glowing parts unlit) and kit.js: where the repeating pictures lie in the texture, and the giant's outline, for land.js"""
    out = os.path.join(HERE, 'kit.glb'); k = col('kit'); ms = [o.data for o in k.objects]
    for m in ms: m.transform(Matrix.Scale(.1, 4))
    nodes = [bpy.data.materials['tumble_' + s].node_tree.nodes['normal'] for s in ('stone', 'giant')]; full = [n.image for n in nodes]
    try:
        for n in nodes: n.image = halved(n.image)
        k.hide_viewport = False
        with bpy.context.temp_override(window=window()):
            bpy.context.view_layer.update()
            for o in bpy.context.view_layer.objects: o.select_set(o.name in k.objects)
            bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_image_format='JPEG', export_image_quality=90, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False, export_extras=False, export_apply=False)
    finally:
        for n, i in zip(nodes, full):
            if n.image is not i: h = n.image; n.image = i; bpy.data.images.remove(h)
        for m in ms: m.transform(Matrix.Scale(10, 4))
    b = open(out, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); rest = b[20 + n:]
    for m in J['materials']:
        if m['name'] == 'glow': m.clear(); m.update(name='glow', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=1), extensions=dict(KHR_materials_unlit={}))
    J['extensionsUsed'] = sorted(set(J.get('extensionsUsed', [])) | {'KHR_materials_unlit'}); t = json.dumps(J, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(t) + len(rest)) + struct.pack('<I', len(t)) + b'JSON' + t + rest)
    px_ = TEX / LEN; cols = LOW['column']; sides = [[affine([(0, 0), (RC, 0), (RC, TALL), (0, TALL)], cols[v * 7 + k_]['tex']) for k_ in range(6)] for v in range(4)]
    tops = [affine([(RC * math.cos(math.pi / 3 * i), RC * math.sin(math.pi / 3 * i)) for i in range(6)], cols[v * 7 + 6]['tex']) for v in range(4)]
    k_ = GPX / TILE; g0 = np.array([GROUND['x'] + GROUND['over'], GROUND['y'] + GROUND['over']]); G_ = affine([(0, 0), (1, 0), (0, 1)], [g0 / TEX, (g0 + (k_, 0)) / TEX, (g0 + (0, k_)) / TEX])
    Z = int(round((.0 - Z0) / H)); foot = (np.minimum(F_['G'], F_['B'])[:, :, Z:] < 0).any(2); cell = 3; nx, ny = foot.shape[0] // cell, foot.shape[1] // cell      # (6 mm cells, seen from above)
    rows = [''.join('#' if foot[i * cell:(i + 1) * cell, j * cell:(j + 1) * cell].any() else '.' for i in range(nx)) for j in range(ny)]
    m_ = lambda v: [round(float(x) / 10, 5) for x in v]
    KIT = dict(lane=dict(len=LEN / 10, v=[round(1 - (BAND + a * px_) / TEX, 6) for a in ALONG]), ground=dict(size=TILE / 10, uv=G_), column=dict(r=RC / 10, tall=TALL / 10, sides=sides, tops=tops),
        gate=dict(left=m_(HINGE['doorL']), right=m_(HINGE['doorR']), eye=m_((.010, 0, EYE))),
        giant=dict(ear=m_((EF[1] - np.array(CORNER))[:2]), out=[round(float(x), 5) for x in EN[:2]], cell=cell * H / 10, at=m_((X0 + 7, Y0 + 3.5)), rows=rows, pines=[m_((x + 7, y + 3.5, z)) + [round(h, 3), round(t, 3)] for x, y, z, h, t in TREES]))
    with open(os.path.join(HERE, 'kit.js'), 'w', encoding='utf8', newline='\n') as f:
        f.write('// Written by build.py (export): do not edit. The places of the repeating pictures in kit.glb\'s texture, and the giant\'s outline from above.\n(function (T) {\n  T.KIT = {\n' + ''.join(f'    {a}: {json.dumps(v)},\n' for a, v in KIT.items()) + '  };\n})(typeof module !== \'undefined\' ? module.exports : (globalThis.TUMBLE = globalThis.TUMBLE || {}));\n')
    return dict(bytes=os.path.getsize(out), nodes=[q['name'] for q in J['nodes']], materials=[q['name'] for q in J['materials']])

def slim():
    """kit.blend: the light kit, its textures and the map put together, without the detailed versions and the raw bakes; the open file stays as it is"""
    out = os.path.join(HERE, 'kit.blend'); tmp = out + '.tmp.blend'
    save(); bpy.ops.wm.save_as_mainfile(filepath=tmp, copy=True, compress=True)
    code = f"import bpy\nfor n in ('high', 'low', 'glow'):\n    for o in list(bpy.data.collections[n].objects): bpy.data.objects.remove(o)\nfor m in ('tumble_stone', 'tumble_giant'): t = bpy.data.materials[m].node_tree; [t.nodes.remove(t.nodes[k]) for k in ('ao', 'crease')]\nfor i in list(bpy.data.images):\n    if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)\nbpy.data.orphans_purge(do_recursive=True)\nbpy.ops.wm.save_as_mainfile(filepath={out!r}, compress=True)"
    import subprocess; subprocess.run([bpy.app.binary_path, '--background', tmp, '--python-expr', code], check=True, capture_output=True, timeout=200); os.remove(tmp); return os.path.getsize(out)
def assemble(file):
    """a whole map from the kit, as the page puts it together (assemble.js wrote the file); without the page's extra shade where things touch"""
    L = json.load(open(file)); m = col('map')
    for o in list(m.objects): bpy.data.objects.remove(o)
    def own(name, q, mat_, C):
        P = np.array(q['p']).reshape(-1, 3) * 10; o = obj('map.' + name, P.tolist(), np.array(q['i']).reshape(-1, 3).tolist(), mat_, 'map')
        if 't' in q and q['t']: t = np.array(q['t'], np.float32).reshape(-1, 2); t[:, 1] = 1 - t[:, 1]; i = np.zeros(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', i); o.data.uv_layers.new(name='UV').data.foreach_set('uv', t[i].ravel()); o.data.normals_split_custom_set_from_vertices(np.array(q['n']).reshape(-1, 3).tolist())
        else: colour(o, (np.array(q['c']).reshape(-1, 3)[:, 0] * 1).tolist())
        return o
    side = []
    for k in (0, 1):
        n = ('orange', 'blue')[k]; a = bpy.data.materials.get('glow_' + n) or glowing().copy(); a.name = 'glow_' + n
        if 'tint' not in a.node_tree.nodes:
            t = a.node_tree.nodes.new('ShaderNodeVectorMath'); t.name = 'tint'; t.operation = 'MULTIPLY'; t.inputs[1].default_value = ((1, .13, 0), (0, .16, 1))[k]; v = next(x for x in a.node_tree.nodes if x.type == 'VERTEX_COLOR'); e = next(x for x in a.node_tree.nodes if x.type == 'EMISSION'); a.node_tree.links.new(v.outputs[0], t.inputs[0]); a.node_tree.links.new(t.outputs[0], e.inputs[0])
        side.append(a); own('glow_' + n, L['glow'][k], a, None)
    own('stone', L['stone'], surface('stone'), None)
    for i, q in enumerate(L['place'] + [dict(g, part=p, z=0, s=1) for g in L['giants'] for p in ('giant', 'eyelids')]):
        o = bpy.data.objects.new(f"map.{q['part']}.{i}", bpy.data.objects[q['part']].data); m.objects.link(o); o.location = (q['x'] * 10, q['y'] * 10, q['z'] * 10); o.rotation_euler[2] = q['yaw']; o.scale = [q['s']] * 3
        if q.get('glow') is not None: o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = side[q['glow']]
    for n in ('high', 'low', 'glow', 'kit', 'map'): col(n).hide_viewport = n != 'map'
    return len(m.objects)
