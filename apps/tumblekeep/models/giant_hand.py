# The sleeping giant's own hand, made bendable, and the pictures of it making a boulder (the design doc, "The boulder is made by the giant's hand"). Only pictures so far: nothing in the
# game uses this file yet.
#   py -3 desk.py --name giant-hand blender giant_hand.py -- limb s        an arm with its bones, light and baked -> tmp/giant-hand/limb-s.blend   (s, switchbacks, spiral, fork, crossing)
#   py -3 desk.py --name giant-hand blender giant_hand.py -- body          the S's giant without that arm         -> tmp/giant-hand/body-s.blend
#   ... --file kit.blend (or switchbacks.blend ...) giant_hand.py -- scene s [4 5]      that map with its poses, measured and drawn (all of them, or only these)
# An arm is a list of round sticks and blobs, the very ones build.py shapes the giant from, each on a bone. They are shaped with the fingers spread (`bind`), so that no finger grows
# together with its neighbour, and then bent back to where they lie now (`rest`). Units and places are build.py's (1 = 10 cm).
import os, sys, math, random, json, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); TMP = os.path.join(HERE, 'tmp', 'giant-hand')
V = lambda *a: np.array(a, float)
unit = lambda v: np.array(v, float) / max(1e-9, np.linalg.norm(v))

# ---- turning
def about(axis, a):
    x, y, z = unit(axis); c, s = math.cos(a), math.sin(a); K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]]); return np.eye(3) + s * K + (1 - c) * K @ K
def rotvec(v): a = np.linalg.norm(v); return about(v, a) if a > 1e-9 else np.eye(3)
def align(a, b):
    """the smallest turn that brings a's way to b's"""
    a, b = unit(a), unit(b); c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-9 else about(c, math.atan2(s, a @ b))
def rigid(R, p, to): M = np.eye(4); M[:3, :3] = R; M[:3, 3] = np.array(to) - R @ np.array(p); return M      # turned by R, and p comes to lie at `to`
def on(M, p): return M[:3, :3] @ np.array(p, float) + M[:3, 3]

# ---- the arms as they lie now
class Arm:
    """bones: { name: (parent, from, to) }; shapes: [(bone, 'cap', a, b, ra, rb, k) or (bone, 'ell', axes, centre, radii, k)]. The hand's frame at rest: f the way its fingers point, p the
    way its palm looks, t its thumb's side. fingers: the bones of each, the index first; thumb: its bones"""
    def __init__(s, shoulder, elbow, wrist, f, p, t): s.bones, s.shapes, s.fingers, s.thumb, s.r, s.log = {}, [], [], [], {}, {}; s.S, s.E, s.W, s.f, s.p, s.t = V(*shoulder), V(*elbow), V(*wrist), unit(f), unit(p), unit(t); s.bones['upper'] = (None, s.S, s.E); s.bones['fore'] = ('upper', s.E, (s.E + s.W) / 2); s.bones['twist'] = ('fore', (s.E + s.W) / 2, s.W); s.bones['hand'] = ('twist', s.W, s.W + s.f * .5)
    def cap(s, bone, a, b, ra, rb=None, k=.12): s.shapes.append((bone, 'cap', V(*a), V(*b), ra, ra if rb is None else rb, k))
    def ell(s, bone, c, r, k=.12, A=None): s.shapes.append((bone, 'ell', np.eye(3) if A is None else np.array(A, float), V(*c), r, k))
    def chain(s, name, P, R, k):
        """a finger or a thumb through the points P, as thick as R there: one bone a piece"""
        out = []
        for i in range(len(P) - 1): n = f'{name}{i + 1}'; s.bones[n] = (out[-1] if out else 'hand', V(*P[i]), V(*P[i + 1])); s.cap(n, P[i], P[i + 1], R[i], R[i + 1], k[i] if isinstance(k, (list, tuple)) else k); s.r[n] = (R[i], R[i + 1]); out.append(n)
        return out
    def open(s, at, to, sc=1.0, left=False):
        """build.py's Clay.hand: an open hand lying on something, its thumb on the right of its fingers (left: on their left)"""
        h, d = V(*at), unit((*to, 0)); n = V(-d[1], d[0], 0) * (-1 if left else 1); s.H = h; P = lambda a, b, c: h + (d * a + n * b) * sc + V(0, 0, c * sc)
        s.ell('hand', h, tuple(v * sc for v in (.36, .33, .15)), .1, np.stack([d, n, V(0, 0, 1)], 1))
        for i in range(4): o = (i - 1.5) * .165; l = (.42, .5, .48, .36)[i]; s.fingers.append(s.chain(('index', 'middle', 'ring', 'little')[i], [P(.24, o, .02), P(.24 + l * .55, o, .07), P(.24 + l, o, -.08)], [.088 * sc, .08 * sc, .066 * sc], [.035, .03]))
        a, e = P(-.05, -.25, 0), P(.28, -.48, -.03); s.thumb = s.chain('thumb', [a, a * .45 + e * .55, e], [.1 * sc, .0863 * sc, .075 * sc], [.05, .03]); return s

def arm_s():
    """the S's: the arm along its near side, its hand on its belly"""
    a = Arm((-3.3, -2.9, .35), (-2.2, -3.1, .45), (-1.6, -2.4, .92), (.35, .9, 0), (0, 0, -1), (.9, -.35, 0)); a.cap('upper', a.S, a.E, .42, .36, .2); a.cap('fore', a.E, a.W, .34, .24, .15); a.open((-1.4, -2.2, .98), (.35, .9)); a.root = None; return a
def arm_crossing():
    """the crossing's: a forearm out of the ground in the middle of the table (made at build.py's ARM['reach'])"""
    x, y = 7.2, 0; a = Arm((x + .1, y - 1.35, -1.3), (x + .25, y - .95, -.35), (x + .98, y - .24, .14), (1, .08, 0), (0, 0, -1), (.08, -1, 0)); a.cap('fore', a.E, (x + .60, y - .58, .10), .40, .34, .2); a.cap('fore', (x + .60, y - .58, .10), a.W, .34, .24, .2); a.cap('upper', a.S, a.E, .42, .40, .2); a.open((x + 1.24, y - .10, .20), (1, .08)); a.root = 'ground'; return a
def arm_hold(o, deep):
    """build.py's hold(): a forearm that rises out of the ground, its open hand under a road. (Its palm ends inside the road's floor, as there)"""
    P = lambda *q: V(*o) + V(*q); a = Arm(P(0, .5, -deep - 1.75), P(0, -.28, -deep - .35), P(.02, -.14, -.88), (0, 1, 0), (0, 0, 1), (-1, 0, 0)); a.H = P(0, 0, -.25)
    a.cap('upper', a.S, a.E, .44, .42, .2); a.cap('fore', a.E, P(0, -.24, -1.5), .42, .37, .15); a.cap('fore', P(0, -.24, -1.5), a.W, .37, .26, .15); a.cap('hand', a.W, P(0, -.06, -.45), .26, .34, .2)
    a.ell('hand', P(0, -.12, -.38), (.44, .40, .24), .15); a.shapes.append(('hand', 'box', P(-.50, -.46, -.42), P(.50, .50, -.065), .15, .1))
    for i in range(4): x, l = (-.39, -.13, .13, .38)[i], (.17, .21, .20, .13)[i]; a.fingers.append(a.chain(('index', 'middle', 'ring', 'little')[i], [P(x * .9, .30, -.30), P(x, .60, -.24), P(x * 1.01, .635, -.02), P(x * .97, .602, l)], [.135, .13, .112, .085], [.06, .03, .02]))
    a.thumb = a.chain('thumb', [P(-.22, -.22, -.36), P(-.33, -.60, -.27), P(-.27, -.645, 0), P(-.20, -.612, .17)], [.17, .135, .112, .085], [.08, .04, .02]); a.root = 'ground'; return a
def arm_fork():
    """the fork's cradle: far out of the grass, the open hand under the edge of the plaza"""
    o = V(3.0, 1.2, 2.2); P = lambda *q: o + V(*q); a = Arm(P(-2.3, -1.0, -3.6), P(-2.2, -1.42, -2.4), P(-1.26, -.16, -.55), (1, 0, 0), (0, 0, 1), (0, -1, 0)); a.H = P(-.76, .22, -.24)
    a.cap('upper', a.S, a.E, .42, .40, .15); a.cap('fore', a.E, P(-2.02, -1.18, -1.72), .40, .37, .15); a.cap('fore', P(-2.02, -1.18, -1.72), P(-1.62, -.66, -1.02), .37, .31, .15); a.cap('fore', P(-1.62, -.66, -1.02), a.W, .31, .22, .15); a.cap('hand', a.W, P(-1.0, .14, -.32), .22, .27, .15)
    a.ell('hand', P(-.76, .22, -.255), (.42, .40, .19), .1); a.ell('hand', P(-1.00, .30, -.27), (.24, .26, .20), .12); a.ell('hand', P(-.98, .02, -.26), (.27, .20, .20), .1); r = random.Random(17)
    for i in range(16): t = i / 15; q, w = r.uniform(-1.2, 1.3), .36 + .06 * t; a.ell('fore', P(-1.45 - .72 * t + .74 * w * math.sin(q) * .8, -.42 - .95 * t - .68 * w * math.sin(q) * .8, -.80 - 1.25 * t + w * math.cos(q) * .72), (r.uniform(.13, .24), r.uniform(.13, .24), r.uniform(.10, .17)), .14)
    for i in range(4):
        y, q, l = (-.055, .145, .335, .50)[i], (-.47, -.42, -.45, -.54)[i], (-.03, -.012, -.02, -.10)[i]; m = (q + l) / 2 + .02; w = (.108, .112, .106, .09)[i]
        a.fingers.append(a.chain(('index', 'middle', 'ring', 'little')[i], [P(q - .12, y, -.225), P(m, y * .96, -.20), P(l - w * .8, y * .92, -.165)], [w * 1.05, w, w * .82], [.04, .025]))
    a.thumb = a.chain('thumb', [P(-1.02, -.02, -.28), P(-.76, -.20, -.18), P(-.56, -.185, -.01), P(-.43, -.125, .15)], [.15, .125, .105, .078], [.08, .04, .02]); a.root = 'ground'; return a
# at: build.py's origin of that part; part: what the game draws there now; box: how much room round the arm its field needs
ARMS = dict(s=(arm_s, (-7, -3.5, 0), 'giant'), crossing=(arm_crossing, (7.2, 0, 0), 'reach'), switchbacks=(lambda: arm_hold((3.5, 0, 1.85), 1.95), (3.5, 0, 1.85), 'arm'), spiral=(lambda: arm_hold((3.5, 0, 2.3), 2.4), (3.5, 0, 2.3), 'arm'), fork=(arm_fork, (3.0, 1.2, 2.2), 'cradle'))

# ---- bending. A pose is, for every bone, where it takes the points that lie on it at rest: { bone: 4 x 4 }
def fingers(a, T, g):
    """the fingers on a hand that is at T['hand']. g: { finger's name: (spread, bend, bend, ...) }, thumb: (turn x, y, z in the hand's frame, bend, ...): radians, 0 as at rest"""
    axis = np.cross(a.f, a.p); F = np.stack([a.f, a.p, a.t], 1)
    for B in [*a.fingers, a.thumb]:
        q = g.get(B[0][:-1], ()); q = list(q) + [0] * (len(B) + 3 - len(q)); th = B is a.thumb
        for i, b in enumerate(B):
            par, h, e = a.bones[b]
            if th: R = rotvec(F @ np.array(q[:3])) if i == 0 else about(np.cross(e - h, a.f * .6 + a.p), q[2 + i])
            else: R = about(axis, q[1 + i]) @ (about(a.p, -q[0] if (axis @ a.t) > 0 else q[0]) if i == 0 else np.eye(3))
            T[b] = T[par] @ rigid(R, h, h)
    return T
def still(): return {b: np.eye(4) for b in ('upper', 'fore', 'twist', 'hand')}
def rest(a): return {b: np.eye(4) for b in a.bones}
def reach(a, wrist, R, pole, g=None, shoulder=None):
    """the wrist at `wrist`, the hand turned by R from how it lies at rest, the elbow towards `pole`; shoulder: moved there (an arm that sleeps in the ground)"""
    S = a.S if shoulder is None else np.array(shoulder, float); l1, l2 = np.linalg.norm(a.E - a.S), np.linalg.norm(a.W - a.E); v = np.array(wrist, float) - S; d = np.linalg.norm(v); a.short = max(0, d - .995 * (l1 + l2)); d = min(d, .995 * (l1 + l2)); d = max(d, abs(l1 - l2) + .05); u = unit(v)
    x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); q = np.array(pole, float) - S; q = unit(q - u * (q @ u)); E = S + u * x + q * math.sqrt(max(0, l1 * l1 - x * x)); W = S + u * d
    U0, w, best = align(a.E - a.S, E - S), unit(W - E), None                                             # (the wrist's turn is shared: the shoulder rolls, the rest is spread along the forearm, as in a real arm)
    for r in np.radians(np.arange(-150, 151, 10)):
        U = about(E - S, r) @ U0; F = align(U @ (a.W - a.E), W - E) @ U; D = R @ F.T; D = align(D @ w, w) @ D; k = math.atan2(w @ V(D[2, 1] - D[1, 2], D[0, 2] - D[2, 0], D[1, 0] - D[0, 1]) / 2, (np.trace(D) - 1) / 2)
        if best is None or k * k + .3 * r * r < best[0]: best = (k * k + .3 * r * r, U, F, k, r)
    _, U, F, k, r = best; Y = about(w, .85 * k) @ F
    T = dict(upper=rigid(U, a.S, S), fore=rigid(F, a.E, E), twist=rigid(Y, a.E, E), hand=rigid(R, a.W, W)); a.bend = math.degrees(math.acos(np.clip(w @ (R @ unit(a.H - a.W)), -1, 1))); a.elbow = E; a.log[id(T)] = (a.bend, a.short, math.degrees(k), math.degrees(r)); return fingers(a, T, g or {})
def turn(a, f, p):
    """the hand's turn that points its fingers along f and its palm along p"""
    f = unit(f); p = np.array(p, float); p = unit(p - f * (p @ f)); s = np.sign(np.cross(a.f, a.p) @ a.t); return np.stack([f, p, np.cross(f, p) * s], 1) @ np.stack([a.f, a.p, np.cross(a.f, a.p) * s], 1).T
def bind(a):
    """how it is shaped: as at rest, but the fingers a little apart and only half as bent, the thumb away from them"""
    g = {B[0][:-1]: ((1.5 - i) * (.17 if a.root is None or len(B) == 2 else .13), *((0, 0) if len(B) == 2 else (.25, -.70, -.10))) for i, B in enumerate(a.fingers)}; g['thumb'] = (0, .25 * np.sign(np.cross(a.p, a.f) @ a.t), 0, 0, 0) if len(a.thumb) == 2 else (0, 0, 0, -.35, 0); return fingers(a, still(), g)

# ---- fingers that really hold a ball: solved, not guessed
def seg(p, a, b): t = np.clip((p - a) @ (b - a) / max(1e-9, (b - a) @ (b - a)), 0, 1); return np.linalg.norm(p - a - t * (b - a)), t
def grip(a, R, use=('index', 'middle'), curl=(), start=None, away=(), pinch=1.0):
    """-> the bends g and the ball's middle c (at rest's place of the hand) with which the thumb and the fingers in `use` touch a ball of radius R and nothing goes into it. curl: other
    fingers as given; away: (finger, distance) whose tip stays that far off the ball"""
    names = [B[0][:-1] for B in a.fingers]; free = [n for n in names if n in use or n in dict(away)]; base = dict(curl); hand = still(); L = {B[0][:-1]: B for B in [*a.fingers, a.thumb]}; nb = len(a.fingers[0]); nt = len(a.thumb) - 1; palm = a.H + a.p * .3 + a.f * .35 + a.t * .1
    def unpack(x):
        g, i = dict(base), 3
        for n in free: s, u, v = x[i:i + 3]; i += 3; g[n] = (s, u, v, *([.55 * v] if nb == 3 else []))
        g['thumb'] = (*x[i:i + 3], *x[i + 3:i + 3 + nt]); return x[:3] + palm, g
    def res(x):
        c, g = unpack(x); T = fingers(a, dict(hand), g); out = []; ways = {}
        for n in ('thumb', *free):
            for b in L[n]:
                _, h, e = a.bones[b]; ra, rb = a.r[b]; p, q = on(T[b], h), on(T[b], e); d, t = seg(c, p, q); r = ra + (rb - ra) * t; out.append(6 * min(0, d - R - r + .004))
                if b == L[n][-1]: z = p + (q - p) * .84; w = z - c; far = dict(away).get(n, 0); out.append(8 * (np.linalg.norm(w) - R - ra - (rb - ra) * .84 + .004 - far)); ways[n] = unit(w)
        F = unit(sum(ways[n] for n in use)); out += list(1.0 * pinch * (F + ways['thumb'])); out.append(4 * min(0, (c - a.H) @ a.p - R - .17))
        i = 3
        for n in free: s, u, v = x[i:i + 3]; i += 3; out += [.35 * s, .06 * (u - .5), .06 * (v - .7), 2 * min(0, u + .5), 2 * max(0, u - 1.5), 2 * min(0, v + .15), 2 * max(0, v - 1.9)]
        out += [.05 * v for v in x[i:i + 3]] + [.07 * v for v in x[i + 3:]] + [2 * max(0, abs(v) - 1.25) for v in x[i:]]; k = [n for n in names if n in free]
        for m, n in zip(k, k[1:]): p, q = (on(T[L[j][-1]], a.bones[L[j][-1]][2]) for j in (m, n)); out.append(3 * min(0, np.linalg.norm(p - q) - a.r[L[m][-1]][1] - a.r[L[n][-1]][1]))
        return np.array(out)
    best = None; rnd = np.random.default_rng(3); n = 3 + 3 * len(free) + 3 + nt
    for trial in range(8):
        x = np.zeros(n); x[3:3 + 3 * len(free)] = np.tile((0, .6, .8), len(free)); x[3 + 3 * len(free):] = rnd.normal(0, .5, 3 + nt); x[:3] = rnd.normal(0, .08, 3); lam = .05; r = res(x)
        for _ in range(60):
            J = np.stack([(res(x + d) - r) / 1e-5 for d in np.eye(n) * 1e-5], 1); s = np.linalg.solve(J.T @ J + lam * np.eye(n), -J.T @ r); y = x + np.clip(s, -.3, .3); q = res(y)
            if q @ q < r @ r:
                small = r @ r - q @ q < 1e-4 * (r @ r); x, r, lam = y, q, lam * .5
                if small: break
            else: lam *= 3
            if lam > 1e6: break
        if best is None or r @ r < best[0]: best = (r @ r, x)
        if best[0] < .003: break
    c, g = unpack(best[1]); return dict(g=g, c=c, err=float(best[0]))
def touch(a, T, c, R):
    """how far each finger's surface is from a ball at c: about 0 where it holds it, never less"""
    return {B[0][:-1]: round(min((lambda d: d[0] - a.r[b][0] - (a.r[b][1] - a.r[b][0]) * d[1])(seg(c, on(T[b], a.bones[b][1]), on(T[b], a.bones[b][2]))) for b in B) - R, 3) for B in [*a.fingers, a.thumb]}

# ---- in Blender: the arm's shape, light and detailed, its bones, its texture
TRIS = dict(s=2600, crossing=2600, switchbacks=2700, spiral=2700, fork=2600)
def limb(name, extra=None):
    """an arm as it is bent in `bind`: thinned, on its bones, with its own texture baked from the detailed one (the giants' own stone and moss, at the places it has at rest).
    extra(a, T) -> more stone for the same mesh and texture, made once the arm's own detailed shape ('hi.giant') is there: [dict(V, F: its light points and faces, highs: the detailed objects
    it is baked from, bone: a new bone of its own that it hangs on, or like: for every point the place (at rest) of the arm's skin it moves with, field: (G, x0, y0, z0) the field it was shaped in, to shade its folds)]"""
    import bpy, bmesh, build as b, desk_blender as d
    from mathutils import Vector, Matrix
    a = ARMS[name][0](); T = bind(a); b.use(name); b.setup(); b.calm(); b.save = lambda: None; b.SKIN, b.TEX, b.HC = 'limb_' + name, 1024, np.array((99., 0, 0)); b.H = .015
    P = np.array([on(T[q[0]], v) + V(*w) * .62 for q in a.shapes for v in ((q[2], q[3]) if q[1] in ('cap', 'box') else (q[3],)) for w in ((1, 1, 1), (-1, -1, -1))]); lo, hi = P.min(0), P.max(0)
    if a.root: lo[2] = max(lo[2], a.E[2] - .75)
    b.X0, b.Y0, b.Z0 = (math.floor(v / b.H) * b.H for v in lo); b.X1, b.Y1, b.Z1 = hi; c = b.Clay(); G = c.G
    for bone, kind, *q in a.shapes:                                                                      # (all that is not a finger first: a finger grows out of the palm, not into its neighbour)
        M = T[bone]
        if kind == 'cap': p, e, ra, rb, k = q; c.cap(G, c.W, on(M, p), on(M, e), ra, rb, k)
        elif kind == 'ell': ax, m, r, k = q; c.ell(G, (M[:3, :3] @ ax, on(M, m), 1), (0, 0, 0), r, k)
        else: p, e, r, k = q; c.box(G, c.W, p, e, r, k)
    b.F_.update(G=G, B=np.full_like(G, 9))
    with bpy.context.temp_override(window=b.window()):
        for q in ('high', 'low', 'glow', 'kit', 'map'): b.col(q).hide_viewport = False
        o = b.voxels(G, 'hi.giant', b.M('giant'), 'high'); plain = o.data.copy()
        for sc, st in ((.45, .035), (.12, .016)): t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = sc; m = o.modifiers.new('d', 'DISPLACE'); m.texture = t; m.strength = st; m.mid_level = .5; m.texture_coords = 'GLOBAL'
        l = bpy.data.objects.new('lo.thin', plain); b.col('low').objects.link(l); co = np.zeros(len(plain.vertices) * 3, np.float32); plain.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
        joints = np.array([on(T[n], a.bones[n][1]) for B in [*a.fingers, a.thumb] for n in B]); w = np.clip(1.4 - np.min([np.linalg.norm(co - j, axis=1) for j in joints], 0) / .3, 0, 1) * .5; vg = l.vertex_groups.new(name='keep')
        for v in np.linspace(0, .5, 11): vg.add(np.nonzero(np.abs(w - v) <= .0251)[0].tolist(), float(v), 'REPLACE')
        n = sum(len(p.vertices) - 2 for p in plain.polygons); m = l.modifiers.new('thin', 'DECIMATE'); m.ratio = TRIS[name] / n; m.use_collapse_triangulate = True; m.vertex_group = 'keep'; m.invert_vertex_group = True; m.vertex_group_factor = 1
        bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(l.evaluated_get(bpy.context.evaluated_depsgraph_get())); VV = [tuple(v.co) for v in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; b.clear('lo.thin'); more, own = extra(a, T) if extra else [], (len(VV), len(F))
        for q in more: q['v'], q['f'] = (len(VV), len(VV) + len(q['V'])), (len(F), len(F) + len(q['F'])); F += [tuple(i + len(VV) for i in p) for p in q['F']]; VV += [tuple(p) for p in q['V']]
        o = b.obj('lo.skin', VV, F, b.surface(b.SKIN), 'low', True); o.data.uv_layers.new(name='UV')
        bpy.context.view_layer.update(); [x.select_set(False) for x in list(bpy.context.view_layer.objects) if x]
        o.select_set(True); bpy.context.view_layer.objects.active = o; over = range(len(F)); cut = 0
        while over and cut < 6:                                                                          # (as unwrap_giant: what lies double gets a place of its own)
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in over: o.data.polygons[i].select = True
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), margin_method='FRACTION', island_margin=.003, area_weight=.3); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.003, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); over = b.texels()[2]; cut += 1
        if name in ('s', 'crossing'): b.moss_tufts()
        b.JOBS[b.SKIN] = [('lo.skin', ('hi.giant', *(('hi.tufts',) if name in ('s', 'crossing') else ())), .09, .28)]
        if more: pieces(b, o, more, own)
    d.gpu(b.scene()); b.WAIT = True; b.bake(*[(b.SKIN, k) for k in ('COLOR', 'NORMAL', 'AO')])
    while b.QUEUE: b.step(); print(' ', b.LOG[-1], flush=True)
    b.shaded(b.SKIN); o = bpy.data.objects['lo.skin']; o.name = o.data.name = 'arm_' + name; b.adopt(o, 'map')
    # its weights: a point goes with the bone whose shape is nearest, and shares near a joint with that bone's neighbours
    co = np.array([v.co for v in o.data.vertices]); near = {}
    for bone, kind, *q in a.shapes:
        if kind != 'cap': continue
        p, e, ra, rb, _ = q; p, e = on(T[bone], p), on(T[bone], e); t = np.clip((co - p) @ (e - p) / ((e - p) @ (e - p)), 0, 1); near[bone] = np.minimum(near.get(bone, 9), np.linalg.norm(co - p - t[:, None] * (e - p), axis=1) - ra - (rb - ra) * t)
    ax, m, r, k = next(q[2:] for q in a.shapes if q[0] == 'hand' and q[1] == 'ell'); p = (co - m) @ ax; k0 = np.linalg.norm(p / np.array(r), axis=1); near['hand'] = np.minimum(near.get('hand', 9), k0 * (k0 - 1) / np.maximum(1e-6, np.linalg.norm(p / np.array(r) ** 2, axis=1)))
    names = list(a.bones); near['twist'] = near['fore'] + .02; new = [q['bone'] for q in more if q.get('bone')]; D = np.stack([near[n] for n in names], 1); first = D.argmin(1); W = np.zeros_like(D)
    for i, n in enumerate(names):
        kin = [j for j, x in enumerate(names) if x != 'twist' and (x == n or a.bones[x][0] == n or a.bones[n][0] == x or {x, n} == {'fore', 'hand'})]; rows = first == i; s = .035 if n[:-1] in ('index', 'middle', 'ring', 'little', 'thumb') else .06
        for j in kin: W[rows, j] = np.exp(-np.maximum(0, D[rows, j] - D[rows, i]) / s)
    W[W < .04] = 0; W /= W.sum(1, keepdims=True); f, t = names.index('fore'), names.index('twist'); u = np.clip(((co - a.E) @ unit(a.W - a.E) / np.linalg.norm(a.W - a.E) - .12) / .80, 0, 1); all_ = W[:, f] + W[:, t]; W[:, f], W[:, t] = all_ * (1 - u), all_ * u
    for _ in range(2):                                                                                   # (evened out with their neighbours: no crease where one bone's share ends)
        S = W.copy(); c_ = np.ones(len(W)); E = np.array([e.vertices for e in o.data.edges]); np.add.at(S, E[:, 0], W[E[:, 1]]); np.add.at(S, E[:, 1], W[E[:, 0]]); np.add.at(c_, E[:, 0], 1); np.add.at(c_, E[:, 1], 1); S /= c_[:, None]
        for i in np.nonzero((S > 0).sum(1) > 4)[0]: S[i, np.argsort(S[i])[:-4]] = 0
        W = S / S.sum(1, keepdims=True)
    names += new; W = np.pad(W, ((0, 0), (0, len(new)))); arm0 = co[:own[0]]
    for q in more:
        k, e = q['v']; w = np.zeros((e - k, len(names)))
        if q.get('bone'): w[:, names.index(q['bone'])] = 1
        else: w = np.array([W[np.linalg.norm(arm0 - np.array(p), axis=1).argmin()] for p in q['like']])
        W[k:e] = w
    for j, n in enumerate(names):
        g = o.vertex_groups.new(name=n)
        for i in np.nonzero(W[:, j] > 0)[0]: g.add([int(i)], float(W[i, j]), 'REPLACE')
    arm = bpy.data.armatures.new('bones_' + name); r = bpy.data.objects.new('bones_' + name, arm); b.col('map').objects.link(r); arm.display_type = 'STICK'
    with bpy.context.temp_override(window=b.window()):
        bpy.context.view_layer.update(); [x.select_set(False) for x in list(bpy.context.view_layer.objects) if x]
        r.select_set(True); bpy.context.view_layer.objects.active = r; bpy.ops.object.mode_set(mode='EDIT')
        for n, (par, h, e) in a.bones.items():
            q = arm.edit_bones.new(n); q.head, q.tail = Vector(on(T[n], h)), Vector(on(T[n], e))
            if par: q.parent = arm.edit_bones[par]
        for i, n in enumerate(new): q = arm.edit_bones.new(n); q.head, q.tail = Vector(a.S) + Vector((0, 0, -.4 - .1 * i)), Vector(a.S) + Vector((0, 0, -.1 - .1 * i))
        bpy.ops.object.mode_set(mode='OBJECT')
    o.parent = r; m = o.modifiers.new('bones', 'ARMATURE'); m.object = r
    for q in ('high', 'low', 'glow', 'kit'):
        for x in list(b.col(q).objects): bpy.data.objects.remove(x)
    for i in list(bpy.data.images):
        if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)
    bpy.data.orphans_purge(do_recursive=True); print('arm', name, len(o.data.vertices), 'points', sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles', len(names), 'bones', 'double', len(over), flush=True)
    os.makedirs(TMP, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, f'limb-{name}.blend'), compress=True)

def pieces(b, o, more, own):
    """for limb(): the arm and its extra pieces baked one after another into the same texture, none shading another; each one's folds are looked for in its own field"""
    import bpy
    uv = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2); V = [tuple(v.co) for v in o.data.vertices]; P = [(tuple(p.vertices), tuple(p.loop_indices)) for p in o.data.polygons]
    low, highs, ext, ray = b.JOBS[b.SKIN][0]; todo = [dict(f=(0, own[1]), v=(0, own[0]), highs=highs), *more]; jobs = []
    for i, q in enumerate(todo):
        F, (k, e) = P[q['f'][0]:q['f'][1]], q['v']; n = f'lo.p{i}'; c = b.obj(n, V[k:e], [tuple(j - k for j in f) for f, _ in F], b.surface(b.SKIN), 'low', True); c.data.uv_layers.new(name='UV').data.foreach_set('uv', uv[[j for _, l in F for j in l]].ravel()); q['low'] = n; jobs.append((n, tuple(q['highs']), q.get('ext', ext), q.get('ray', ray)))
    b.JOBS[b.SKIN] = jobs; b.near = lambda *_: False; folds = b.folds
    def each():
        out = 0; o.name = 'lo.whole'; was = b.F_['G'], b.F_['B'], b.X0, b.Y0, b.Z0
        for i, q in enumerate(todo):
            if i and not q.get('field'): continue
            if i: G, b.X0, b.Y0, b.Z0 = q['field']; b.F_.update(G=G, B=np.full_like(G, 9))
            c = bpy.data.objects[q['low']]; c.name = 'lo.skin'; out = np.maximum(out, folds()); c.name = q['low']; b.F_.update(G=was[0], B=was[1]); b.X0, b.Y0, b.Z0 = was[2:]
        o.name = 'lo.skin'; return out
    b.folds = each

# ---- the fingers on a ball of any size, and how they turn it: what giant-hand.js moves them with
def on_ball(a, R, use, g0, c0, curl, aim=None, gap=0.0, air=None, free_c=False):
    """the thumb and the fingers in `use` on a ball of radius R (gap: that far off it), as near to the bends g0 as they can. aim: { finger: the way from the ball's middle its tip lies }; air: { finger: how far
    its tip stays off the ball }; free_c: the ball may move in the hand too -> (bends, the ball's middle, { finger: the way its tip lies }, how badly it fits)"""
    air = air or {}; L = {B[0][:-1]: B for B in [*a.fingers, a.thumb]}; names = [n for n in L if n != 'thumb' and (n in use or n in air)]; nb = len(a.fingers[0]); nt = len(a.thumb) + 2; c0 = np.array(c0, float)
    x0 = np.concatenate([np.zeros(3), *[(list(g0.get(n, ())) + [0] * 4)[:3] for n in names], (list(g0.get('thumb', ())) + [0] * 6)[:nt]])
    def unpack(x):
        g, i = {**curl}, 3
        for n in names: q, u, v = x[i:i + 3]; i += 3; g[n] = (q, u, v, *([.55 * v] if nb == 3 else []))
        g['thumb'] = tuple(x[i:]); return c0 + (x[:3] if free_c else 0), g
    def res(x):
        c, g = unpack(x); T = fingers(a, dict(still()), g); out = []; ways = {}
        for n in ('thumb', *names):
            for b in L[n]:
                _, h, e = a.bones[b]; ra, rb = a.r[b]; p, q = on(T[b], h), on(T[b], e); d, t = seg(c, p, q); out.append(6 * min(0, d - R - ra - (rb - ra) * t + .004))
                if b == L[n][-1]: z = p + (q - p) * .84; w = z - c; out.append((8 if n in use or n == 'thumb' else 3) * (np.linalg.norm(w) - R - ra - (rb - ra) * .84 + .004 - air.get(n, gap))); ways[n] = unit(w)
        if aim: out += [v for n, w in aim.items() for v in 1.2 * (ways[n] - w)]
        else: out += list(unit(sum(ways[n] for n in use)) + ways['thumb'])
        out += list(.12 * (x - x0)) + ([.6 * v for v in x[:3]] if free_c else []); i = 3
        for n in names: q, u, v = x[i:i + 3]; i += 3; out += [.25 * q, 2 * min(0, u + .5), 2 * max(0, u - 1.5), 2 * min(0, v + .15), 2 * max(0, v - 1.9)]
        out += [2 * max(0, abs(v) - 1.3) for v in x[i:]]; k = [n for n in L if n in names]
        for m, n in zip(k, k[1:]): p, q = (on(T[L[j][-1]], a.bones[L[j][-1]][2]) for j in (m, n)); out.append(3 * min(0, np.linalg.norm(p - q) - a.r[L[m][-1]][1] - a.r[L[n][-1]][1]))
        return np.array(out), ways
    x, lam = x0.copy(), .02; r, ways = res(x)
    for _ in range(40):
        J = np.stack([(res(x + d)[0] - r) / 1e-5 for d in np.eye(len(x)) * 1e-5], 1); y = x + np.clip(np.linalg.solve(J.T @ J + lam * np.eye(len(x)), -J.T @ r), -.25, .25); q, w = res(y)
        if q @ q < r @ r:
            small = r @ r - q @ q < 1e-5 * (r @ r); x, r, ways, lam = y, q, w, lam * .5
            if small: break
        else: lam *= 4
        if lam > 1e6: break
    c, g = unpack(x); return {n: tuple(map(float, v)) for n, v in g.items()}, c, ways, float(max(abs(v) for v in touch(a, fingers(a, dict(still()), g), c, R).values() if v < .1))
def grip_set(a, radii, use=('index', 'middle'), hold_=('middle', 'ring'), curl=None, curl_draw=None, turn_=.35):
    """what giant-hand.js needs of the fingers, for balls of these radii (smallest first; .15 is the boulder on a giant of size 1): kneading (the thumb and `use`, rolled about the thumb's side) and drawing (the
    thumb and `hold_` turn it on, the index fingertip stays over the band): each still, turned ahead, turned back, and let go a little (off)"""
    curl = curl or dict(ring=(0, .75, 1.0), little=(-.05, .85, 1.05)); curl_draw = curl_draw or dict(little=(-.05, .9, 1.1)); out = dict(R=list(radii), turn=turn_, knead=dict(c=[], still=[], ahead=[], back=[], off=[]), draw=dict(still=[], ahead=[], back=[], off=[], tip=[]))
    first = grip(a, radii[-1], use, curl); g, c = first['g'], first['c']; d = None; put = lambda o, k, v: o[k].insert(0, v)
    for R in reversed(radii):
        g, c, w, e = on_ball(a, R, use, g, c, curl, free_c=True); say = [e]; K = out['knead']; put(K, 'c', [float(v) for v in c]); put(K, 'still', g); swing_ = lambda ax, t, w_, ns: {n: about(ax, t) @ w_[n] for n in ns}
        for k, t in (('ahead', turn_), ('back', -turn_)): q = on_ball(a, R, use, g, c, curl, swing_(a.t, t, w, ('thumb', *use))); put(K, k, q[0]); say.append(q[3])
        q = on_ball(a, R, use, g, c, curl, {n: w[n] for n in ('thumb', *use)}, .05); put(K, 'off', q[0]); D = out['draw']
        d0 = d or {**g, 'ring': g['middle']}; q = on_ball(a, R, hold_, d0, c, curl_draw, None, 0, dict(index=.004)); d = q[0]; w2 = q[2]; put(D, 'still', d); put(D, 'tip', [float(v) for v in w2['index']]); say.append(q[3]); ax = unit(a.t - w2['index'] * (a.t @ w2['index']))
        for k, t, gp in (('ahead', turn_, 0), ('back', -turn_, 0), ('off', 0, .05)): q = on_ball(a, R, hold_, d, c, curl_draw, {**swing_(ax, t, w2, ('thumb', *hold_)), 'index': w2['index']}, gp, dict(index=.004)); put(D, k, q[0]); say.append(q[3] - gp)
        print('grips for a ball of', R, 'off by', np.round(say, 3), 'tip', np.round(w2['index'], 2), 'thumb', np.round(w['thumb'], 2), flush=True)
    return out
def export_arm(name, a, grips_, map_=None, cut=(), pines=(), out=None):
    """the arm limb() made, in the open file -> giant_hand_<map>.glb: the skinned mesh in metres round the part's own origin, and on it, as notes, all that giant-hand.js needs to bend it"""
    import bpy, struct, build as b
    from mathutils import Matrix, Vector
    _, origin, part = ARMS[name]; o, r = bpy.data.objects['arm_' + name], bpy.data.objects['bones_' + name]; M = Matrix.Scale(.1, 4) @ Matrix.Translation([-v for v in origin]); out = out or os.path.join(HERE, f'giant_hand_{map_ or name}.glb'); B = bind(a); I = np.eye(4)
    nodes = b.surface('limb_' + name).node_tree.nodes['normal']; full = nodes.image; b.TEX = full.size[0]; nodes.image = b.halved(full); [x.data.transform(M) for x in (o, r)]
    try:
        b.col('map').hide_viewport = b.col('map').hide_render = False
        with bpy.context.temp_override(window=b.window()):
            bpy.context.view_layer.update()
            for x in bpy.context.view_layer.objects: x.select_set(x in (o, r))
            bpy.context.view_layer.objects.active = r
            bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, use_active_scene=True, export_yup=True, export_image_format='JPEG', export_image_quality=90, export_animations=False, export_skins=True, export_all_influences=False, export_morph=False, export_cameras=False, export_lights=False, export_extras=False, export_apply=False, export_vertex_color='NONE')
    finally: h = nodes.image; nodes.image = full; bpy.data.images.remove(h); [x.data.transform(M.inverted()) for x in (o, r)]
    n_ = lambda v: [round(float(x), 5) for x in v]; row = lambda g: {k: n_(v) for k, v in g.items()}
    def turn7(m): q = Matrix(m[:3, :3].tolist()).to_quaternion(); return n_((q.x, q.y, q.z, q.w, *m[:3, 3]))
    caps = [[s_[0], n_(s_[2]), n_(s_[3]), round(s_[4], 3), round(s_[5], 3)] for s_ in a.shapes if s_[1] == 'cap']; ells = [[s_[0], n_(s_[3] + s_[2] @ (V(u, v, 0) * np.array(s_[4]) * .6)), n_(s_[3] + s_[2] @ (V(u, -v, 0) * np.array(s_[4]) * .6)), round(s_[4][2] * .9, 3), round(s_[4][2] * .9, 3)] for s_ in a.shapes if s_[1] == 'ell' for u, v in ((-1, 1), (0, 1), (1, 1))]
    note = dict(map=map_ or name, part=part, origin=list(origin), **{k: n_(getattr(a, k)) for k in 'SEWHfpt'}, bones=[[k, p, n_(h), n_(e)] for k, (p, h, e) in a.bones.items()], extra=[x.name for x in r.data.bones if x.name not in a.bones], fingers=a.fingers, thumb=a.thumb, radii={k: list(v) for k, v in a.r.items()}, bind={k: turn7(np.array(m)) for k, m in B.items()}, shapes=caps + ells,
        grips=dict(R=grips_['R'], turn=grips_['turn'], knead={k: [n_(q) if k == 'c' else row(q) for q in v] for k, v in grips_['knead'].items()}, draw={k: [n_(q) if k == 'tip' else row(q) for q in v] for k, v in grips_['draw'].items()}), cut=list(map(int, cut)), pines=[n_(p) for p in pines])
    w = open(out, 'rb').read(); n = struct.unpack('<I', w[12:16])[0]; J = json.loads(w[20:20 + n]); rest_ = w[20 + n:]; k = next(q for q in J['nodes'] if 'mesh' in q); k['name'] = 'arm'; k['extras'] = note; t = json.dumps(J, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(t) + len(rest_)) + struct.pack('<I', len(t)) + b'JSON' + t + rest_); print('wrote', os.path.basename(out), os.path.getsize(out), 'bytes', [q['name'] for q in J['nodes']], flush=True)

def body():
    """the S's giant as it is, but without the arm that moves: what lay under it is there too"""
    import bpy, build as b, desk_blender as d
    def shape(c, h):
        cap, hand = c.cap, c.hand; arm = [(-3.3, -2.9, .35), (-2.2, -3.1, .45)]
        c.cap = lambda F, Q, p, *q, **k: None if tuple(p) in arm else cap(F, Q, p, *q, **k); c.hand = lambda at, to, sc=1.0: None if at == (-1.4, -2.2, .98) else hand(at, to, sc); b.s_giant(c, h)
    b.GIANTS['body'] = dict(b.GIANTS['s'], shape=shape, skin='body', tris=14000); b.JOBS['body'] = b.JOBS['giant']; b.CLOSE = False; b.use('body'); b.setup(); b.save = lambda: None; b.build(); d.bake(); b.finish()
    for q in ('high', 'low', 'glow'):
        for x in list(b.col(q).objects): bpy.data.objects.remove(x)
    for i in list(bpy.data.images):
        if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)
    bpy.data.orphans_purge(do_recursive=True); print({o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in b.col('kit').objects}); os.makedirs(TMP, exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, 'body-s.blend'), compress=True)

# ---- the map it lies on, as the page builds it
NODE = """const [H,out,map,l,w,drop,posts]=JSON.parse(process.argv[process.argv.length-1]),fs=require('node:fs');const T=require(H+'/../land.js'),K=require(H+'/../course.js'),SC=require(H+'/../screw.js'),Mb=require(H+'/../marble.js');
const f=T.landscape;T.landscape=(...a)=>{const L=f(...a),c=K.fitCourse({cx:0,cy:0,ang:0,z:0,hx:l/2,hy:w/2},map,1);fs.writeFileSync(out+'.more',JSON.stringify({giants:L.giants,pads:[0,1].map((k)=>K.padAt(c,k,.015)),screws:[0,1].map((k)=>SC.screwOf(c,k)),lanes:c.lanes.map((q)=>[q.main,q.side].filter(Boolean)),floor:K.C.FLOOR_T,plazas:c.plazas,marble:Mb.marble(3).sections,pillars:posts.map((P)=>T.pillars(P.map((p)=>{const g=L.giants.find((q)=>q.part===(drop||'giant')&&q.side===p.side),X=(g.flip?-1:1)*g.s*p.at[0]/10,Y=g.s*p.at[1]/10,x=g.x+Math.cos(g.yaw)*X-Math.sin(g.yaw)*Y,y=g.y+Math.sin(g.yaw)*X+Math.cos(g.yaw)*Y,r=.0155;
if(p.along===undefined){const pz=c.plazas.find((q)=>Math.abs(q.u-x)<q.size[0]/2&&Math.abs(q.v-y)<q.size[1]/2);return {x,y,r,yaw:0,top:pz.z-K.C.FLOOR_T-.0004,foot:0,broken:false,v:p.v};}
const M=c.lanes[p.side].main,D=[0],roof=g.z+g.s*(p.z||0)/10;for(let i=1;i<M.length;i++)D.push(D[i-1]+Math.hypot(M[i][0]-M[i-1][0],M[i][1]-M[i-1][1]));const at=(d)=>{let i=1;while(i<M.length-1&&D[i]<d)i++;const t=(d-D[i-1])/(D[i]-D[i-1]);return M[i].map((v,j)=>M[i-1][j]+(v-M[i-1][j])*t);};
let best=[9];for(let d=0;d<D[D.length-1];d+=.002){const q=at(d),e=Math.hypot(q[0]-x,q[1]-y)+Math.abs(q[2]-g.z)*.5;if(e<best[0])best=[e,d];}
const d=best[1]+p.along/10,q=at(d),a=at(d-.004),b=at(d+.004),n=Math.hypot(b[0]-a[0],b[1]-a[1]),X2=q[0]-(b[1]-a[1])/n*p.off/10,Y2=q[1]+(b[0]-a[0])/n*p.off/10;return {x:X2,y:Y2,r,yaw:Math.atan2(b[1]-a[1],b[0]-a[0])+Math.PI/6,top:Math.min(...[-1.1,0,1.1].map((t)=>at(d+t*r)[2]))-K.C.FLOOR_T-.0004,foot:0,broken:false,v:p.v};
})))}));L.giants=L.giants.filter((q)=>q.part!==drop);return L;};
process.argv=[process.argv[0],'assemble.js',out,map,String(l),String(w),'1'];require(H+'/assemble.js');"""
def world(name, posts=(), l=1.4, w=.7):
    """the map in the open file, each side's giant with the arm that moves -> what the page knows about it, and the two arms: { rig, mesh, G (from build.py's places to the table's), arm }"""
    import bpy, build as b
    from mathutils import Matrix
    make, origin, part = ARMS[name]; f = os.path.join(TMP, f'{name}.json').replace('\\', '/'); os.makedirs(TMP, exist_ok=True); b.use(name); b.TEX = 2048
    subprocess.run(['node', '-e', NODE, json.dumps([HERE.replace('\\', '/'), f, name, l, w, part if part != 'giant' else '', list(posts)])], check=True); b.assemble(f); more = json.load(open(f + '.more')); m = b.col('map')
    for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = n != 'map'
    if name == 's':
        with bpy.data.libraries.load(os.path.join(TMP, 'body-s.blend')) as (_, q): q.objects = ['giant']
        old = next(o for o in m.objects if o.name.startswith('map.giant.')).data; more['old'] = old
        for o in m.objects:
            if o.name.startswith('map.giant.'): o.data = q.objects[0].data
    with bpy.data.libraries.load(os.path.join(TMP, f'limb-{name}.blend')) as (_, q): q.objects = ['arm_' + name, 'bones_' + name]
    mesh, rig = q.objects; arms = []
    if make().root:
        k = mesh.data.materials[0]; N, L = k.node_tree.nodes, k.node_tree.links; out = next(x for x in N if x.type == 'OUTPUT_MATERIAL' and x.is_active_output); was = out.inputs[0].links[0].from_socket; g_, x_, c_, t_, m_ = (N.new('ShaderNode' + n) for n in ('NewGeometry', 'SeparateXYZ', 'Math', 'BsdfTransparent', 'MixShader')); c_.operation = 'LESS_THAN'; c_.inputs[1].default_value = -.02
        L.new(g_.outputs['Position'], x_.inputs[0]); L.new(x_.outputs[2], c_.inputs[0]); L.new(c_.outputs[0], m_.inputs[0]); L.new(was, m_.inputs[1]); L.new(t_.outputs[0], m_.inputs[2]); L.new(m_.outputs[0], out.inputs[0])
    for k in (0, 1):
        g = next(x for x in more['giants'] if x['side'] == k and x['part'] == part); r, o = (rig, mesh) if not k else (rig.copy(), mesh.copy()); r.name, o.name = f'map.bones.{k}', f'map.arm.{k}'; m.objects.link(r); m.objects.link(o); o.parent = r; o.modifiers['bones'].object = r; r.hide_render = False
        G = Matrix.LocRotScale((g['x'] * 10, g['y'] * 10, g['z'] * 10), Matrix.Rotation(g['yaw'], 3, 'Z').to_quaternion(), (-g['s'] if g.get('flip') else g['s'], g['s'], g['s'])) @ Matrix.Translation([-v for v in origin]); r.matrix_world = G; a = make(); arms.append(dict(rig=r, mesh=o, G=np.array(G), arm=a, B={n: np.linalg.inv(M) for n, M in bind(a).items()}, s=g['s'], ride=[], side=k))
    REST = []                                                                                            # (pines that stand on the arm ride on it, with the very skin they stand on)
    for A in arms: bent(A, rest(A['arm'])); REST.append((skin(A['mesh'])[0] - A['G'][:3, 3]) @ np.linalg.inv(A['G'][:3, :3]).T)
    for A in arms:
        inv = np.linalg.inv(A['G'])
        for o in m.objects:
            if o.name.startswith('map.pine.') and name == 's':
                p = on(inv, o.location); d = {i: seg(p, q[2], q[3]) for i, q in enumerate(A['arm'].shapes) if q[1] == 'cap' and q[0] in ('upper', 'fore')}; i, (e, t) = min(d.items(), key=lambda x: x[1][0] - A['arm'].shapes[x[0]][4]); q = A['arm'].shapes[i]
                if e < q[4] + (q[5] - q[4]) * t + .04 and p[2] > .3: bpy.context.view_layer.update(); n = int(np.linalg.norm(REST[A['side']] - p, axis=1).argmin()); A['ride'].append((o, {A['mesh'].vertex_groups[g_.group].name: g_.weight for g_ in mesh.data.vertices[n].groups}, np.array(o.matrix_world)))
    more['posts'] = []
    for i, q in enumerate(more['pillars']):
        P = np.array(q['p']).reshape(-1, 3) * 10; o = b.obj(f'map.pillar.{i}', P.tolist(), np.array(q['i']).reshape(-1, 3).tolist(), b.surface('stone'), 'map'); t = np.array(q['t'], np.float32).reshape(-1, 2); t[:, 1] = 1 - t[:, 1]; ix = np.zeros(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', ix); o.data.uv_layers.new(name='UV').data.foreach_set('uv', t[ix].ravel()); more['posts'].append(o)
    bpy.context.view_layer.update(); return more, arms
def bent(A, T, frame=None):
    """bends an arm (its bones, and the pines that stand on it) into the pose T"""
    import bpy
    from mathutils import Matrix
    import build as b
    if frame is not None: b.scene().frame_set(frame)
    r = A['rig']; M = lambda m: Matrix([list(x) for x in m]); D = {n: M(T[n] @ A['B'][n]) for n in T}
    for n, (par, *_) in A['arm'].bones.items():
        q = r.pose.bones[n]; l = q.bone.matrix_local; now = D[n] @ l
        q.matrix_basis = (l.inverted() @ now) if not par else ((r.data.bones[par].matrix_local.inverted() @ l).inverted() @ (D[par] @ r.data.bones[par].matrix_local).inverted() @ now)
        if frame is not None: q.rotation_mode = 'QUATERNION'; [q.keyframe_insert(x, frame=frame) for x in ('location', 'rotation_quaternion')]
    inv = np.linalg.inv(A['G'])
    for o, share, W in A['ride']:
        K = sum(T[n] * w for n, w in share.items()) / sum(share.values()); u, _, v = np.linalg.svd(K[:3, :3]); K = rigid(u @ v, on(inv, W[:3, 3]), on(K, on(inv, W[:3, 3]))); o.matrix_world = M(A['G'] @ K @ inv @ W)
        if frame is not None: o.rotation_mode = 'QUATERNION'; [o.keyframe_insert(x, frame=frame) for x in ('location', 'rotation_quaternion')]
    bpy.context.view_layer.update()
def skin(o):
    """an object's faces as they are now, on the table"""
    import bpy
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); W = np.array(o.matrix_world); P = np.array([v.co for v in me.vertices]) @ W[:3, :3].T + W[:3, 3]; F = [tuple(p.vertices) for p in me.polygons]; e.to_mesh_clear(); return P, F
def tree(*objs, over=-9):
    from mathutils.bvhtree import BVHTree
    P, F = [], []
    for o in objs: p, f = skin(o); f = f if over < -8 else [q for q in f if min(p[i][2] for i in q) > over]; F += [tuple(i + len(P) for i in q) for q in f]; P += p.tolist()
    return BVHTree.FromPolygons(P, F)

# ---- what the hand works on
def material(name, col, rough=.9, emit=0, see=1.0):
    import bpy
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; q = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); q.inputs['Base Color'].default_value = (*col, 1); q.inputs['Roughness'].default_value = rough; q.inputs['Alpha'].default_value = see
    if emit: q.inputs['Emission Color'].default_value = (*col, 1); q.inputs['Emission Strength'].default_value = emit
    return m
def ball(name, at, R, rough=0.0, m=None, seed=1, flat=(1, 1, 1), parts=4):
    """a round stone, or (rough) a lump of one"""
    import bpy, bmesh, build as b
    from mathutils import noise, Vector
    b.clear(name); me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=parts, radius=1)
    for v in bm.verts: n = v.co.normalized(); v.co = Vector(n[i] * flat[i] for i in range(3)) * R * (1 + rough * (noise.noise(n * 1.6 + Vector((seed * 7.1, 0, 0))) * 1.1 + .55 * noise.noise(n * 4 + Vector((0, seed * 3.3, 0))) - .15))
    bm.to_mesh(me); bm.free(); me.materials.append(m or b.M('rock')); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new(name, me); o.location = at; b.col('map').objects.link(o); return o
def boulder(name, at, side, marble, R=.15, lit=((0, 9), (0, 9)), turn_=None):
    """the game's boulder: a carved stone marble with two bands in ten uneven pieces (../marble.js); lit: from where to where round it (radians) each band is drawn already"""
    import bpy, build as b
    from mathutils import Matrix
    m = bpy.data.materials.get('marble') or b.mat('marble', (.36, .345, .31), .9, noise=(.22, .215, .195), bump=.35, bscale=16); s = ball(name, at, R, .02, m, parts=5); P, F, C = [], [], []
    for q in marble:
        n = max(2, math.ceil((q['to'] - q['from']) / .1)); lat = (-1 if q['band'] else 1) * .42; k = len(P)
        for i in range(n + 1):
            u = q['from'] + (q['to'] - q['from']) * i / n; w = .055 if i in (0, n) else .08
            for e in (-w, w): P.append(tuple(R * 1.016 * x for x in (math.cos(lat + e) * math.cos(u), math.cos(lat + e) * math.sin(u), math.sin(lat + e)))); C.append(1.0 if lit[q['band']][0] <= u % (2 * math.pi) <= lit[q['band']][1] else .02)
        F += [(k + 2 * i, k + 2 * i + 1, k + 2 * i + 3, k + 2 * i + 2) for i in range(n)]
    g = b.obj(name + '.bands', P, F, bpy.data.materials['glow_' + ('orange', 'blue')[side]], 'map'); b.colour(g, C); g.parent = s; s.rotation_mode = 'QUATERNION'
    if turn_ is not None: s.rotation_quaternion = Matrix([list(x) for x in turn_]).to_quaternion()
    return s
def rubble(name, at, n, wide, size, seed=2, tr=None, up=0.0):
    """loose stones and tufts of moss round a place (lying on the surface `tr` if given)"""
    import bpy, build as b
    from mathutils import Vector
    r = random.Random(seed); out = []; moss = bpy.data.materials.get('moss_bit') or b.mat('moss_bit', (.045, .11, .018), 1, noise=(.09, .19, .03), bump=1, bscale=14)
    for i in range(n):
        q, d = r.uniform(0, 6.283), wide * math.sqrt(r.random()); p = V(at[0] + d * math.cos(q), at[1] + d * math.sin(q), at[2] + r.uniform(-up, up)); s = size * r.uniform(.5, 1.25)
        if tr: h = tr.ray_cast(Vector((p[0], p[1], 6)), Vector((0, 0, -1)))[0]; p[2] = (h.z if h else 0) + s * .35
        out.append(ball(f'{name}.{i}', p, s, .42, moss if r.random() < .45 else None, seed * 50 + i, (1, r.uniform(.7, 1), r.uniform(.6, .9)), 3))
    return out
def mist(name, a, e, n, r0, r1, see=7.0, seed=4, spread=.3):
    """dust that is blown along from a to e"""
    import bpy
    r = random.Random(seed); m = bpy.data.materials.get('mist')
    if not m:
        m = bpy.data.materials.new('mist'); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); t, l, q, w, v, o = (N.new('ShaderNode' + k) for k in ('TexCoord', 'VectorMath', 'MapRange', 'Math', 'VolumeScatter', 'OutputMaterial')); l.operation = 'DISTANCE'; l.inputs[1].default_value = (.5, .5, .5)
        q.inputs[1].default_value, q.inputs[2].default_value, q.inputs[3].default_value, q.inputs[4].default_value = .1, .5, 1, 0; w.operation = 'MULTIPLY'; w.inputs[1].default_value = see; v.inputs[0].default_value = (.95, .93, .88, 1); L.new(t.outputs['Generated'], l.inputs[0]); L.new(l.outputs['Value'], q.inputs[0]); L.new(q.outputs[0], w.inputs[0]); L.new(w.outputs[0], v.inputs['Density']); L.new(v.outputs[0], o.inputs['Volume'])
    a, e = np.array(a, float), np.array(e, float)
    out = [ball(f'{name}.{i}', a + (e - a) * t + np.array([r.gauss(0, 1) for _ in range(3)]) * spread * t, r0 + (r1 - r0) * t * r.uniform(.6, 1.2), .06, m, i, parts=4) for i in range(n) for t in [(i + r.random()) / n]]
    for o in out: o.visible_shadow = False
    return out
def arc(a, e, high, n=60): a, e = np.array(a, float), np.array(e, float); return np.array([a + (e - a) * t + V(0, 0, 4 * high * t * (1 - t)) for t in np.linspace(0, 1, n)])
def dots(name, P, gap=.16, r=.022):
    """a dotted line along P: only drawn on the picture, nothing of the game's"""
    m = material('dots', (1, 1, 1), 1, 1.6); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); return [ball(f'{name}.{i}', [np.interp(x, d, P[:, j]) for j in range(3)], r, 0, m, parts=2) for i, x in enumerate(np.arange(gap * .5, d[-1] - .1, gap))]
def clear_of(P, T, r=.15):
    """the least room between a boulder that flies along P and the map (less than 0: it would hit), leaving out its last 5 cm"""
    from mathutils import Vector
    L = np.linalg.norm(P - P[-1], axis=1); return min((T.find_nearest(Vector(p))[3] - r for p, l in zip(P, L) if l > .5), default=9)
def glow_tip(A, side, frame):
    """the index finger's end lights up in its side's colour, on this frame only, fading into the stone"""
    a = A['arm']; o = A['mesh']; o.data = o.data.copy(); b2 = a.fingers[0][-1]; T = bind(a); h, e = (on(T[b2], v) for v in a.bones[b2][1:]); z = unit(e - h); C = o.data.color_attributes.new('tip', 'FLOAT_COLOR', 'POINT'); ix = o.vertex_groups[b2].index
    for v, c in zip(o.data.vertices, C.data): w = sum(g.weight for g in v.groups if g.group == ix); x = float(np.clip(((np.array(v.co) - e) @ z + .10) / .13, 0, 1)) * (w > .5); c.color = (x * x, 0, 0, 1)
    m = o.data.materials[0] = o.data.materials[0].copy(); N, L = m.node_tree.nodes, m.node_tree.links; q = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); t, y = N.new('ShaderNodeVertexColor'), N.new('ShaderNodeMath'); t.layer_name = 'tip'; y.operation = 'MULTIPLY'; s = N.new('ShaderNodeSeparateColor'); L.new(t.outputs[0], s.inputs[0]); L.new(s.outputs[0], y.inputs[0]); L.new(y.outputs[0], q.inputs['Emission Strength']); q.inputs['Emission Color'].default_value = (*((1, .13, 0) if side == 'orange' else (0, .16, 1)), 1)
    for f, v in ((frame - 1, 0), (frame, 1.15), (frame + 1, 0)): y.inputs[1].default_value = v; y.inputs[1].keyframe_insert('default_value', frame=f)
    for c in m.node_tree.animation_data.action.layers[0].strips[0].channelbags[0].fcurves if hasattr(m.node_tree.animation_data.action, 'layers') else m.node_tree.animation_data.action.fcurves:
        for k in c.keyframe_points: k.interpolation = 'CONSTANT'
def only_on(frame, objs):
    """these are there on this frame (step) only"""
    for o in [c for o in objs for c in o.children] + list(objs):
        for f, gone in ((frame - 1, True), (frame, False), (frame + 1, True)): o.hide_render = o.hide_viewport = gone; o.keyframe_insert('hide_render', frame=f); o.keyframe_insert('hide_viewport', frame=f)
def shot(path, at, to, lens=45, size=(1400, 900), samples=72):
    import bpy, build as b, desk_blender as d
    if not bpy.data.objects.get('map.wood'):
        m = bpy.data.materials.new('wood'); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; p = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); p.inputs['Roughness'].default_value = .7
        w = n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 3; g = n.new('ShaderNodeMapping'); g.inputs['Scale'].default_value = (.25, 3, 1); t = n.new('ShaderNodeTexCoord'); r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (.03, .011, .004, 1); r.color_ramp.elements[1].color = (.10, .040, .014, 1)
        l.new(t.outputs['Object'], g.inputs[0]); l.new(g.outputs[0], w.inputs['Vector']); l.new(w.outputs[0], r.inputs[0]); l.new(r.outputs[0], p.inputs['Base Color']); b.obj('map.wood', [(-40, -40, -.3), (40, -40, -.3), (40, 40, -.3), (-40, 40, -.3)], [(0, 1, 2, 3)], m, 'map')
    d.picture(os.path.join(TMP, path), at, to, lens, size, samples, b.scene())
def keep(name):
    import bpy, build as b
    for i in bpy.data.images:
        if i.is_dirty: i.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(TMP, name), compress=True)
def grips(name, a, want):
    """the grips of an arm, worked out once (tmp/giant-hand/grips-<map>.json)"""
    f = os.path.join(TMP, f'grips-{name}.json'); old = json.load(open(f)) if os.path.exists(f) else {}
    for k, w in want.items():
        key = json.dumps(w); q = old.get(k)
        if not q or q['key'] != key: R, use, curl, away = w; g = grip(a, R, tuple(use), {n: tuple(v) for n, v in curl.items()}, away=tuple(tuple(v) for v in away)); old[k] = dict(key=key, g={n: [float(x) for x in v] for n, v in g['g'].items()}, c=list(map(float, g['c'])), err=g['err'])
    json.dump(old, open(f, 'w')); return {k: old[k] for k in want}
def hold(a, q, at, f, p, pole, shoulder=None):
    """the arm bent so that the ball of grip q lies at `at`, the fingers pointing along f and the palm looking along p"""
    R = turn(a, f, p); return reach(a, np.array(at, float) + R @ (a.W - np.array(q['c'])), R, pole, q['g'], shoulder)

CURL = dict(ring=(0, .75, 1.0), little=(-.05, .85, 1.05))
WANT = dict(s=dict(lump=(.145, ['index', 'middle'], CURL, []), draw=(.15, ['middle', 'ring'], dict(little=(-.05, .9, 1.1)), [('index', .004)]), carry=(.15, ['index', 'middle', 'ring'], dict(little=(-.05, .9, 1.0)), []), scoop=(.21, ['index', 'middle', 'ring', 'little'], {}, [])),
            **{n: dict(carry=(R, ['index', 'middle', 'ring'], dict(little=(-.05, .7, .8, .5)), [])) for n, R in dict(switchbacks=.15 / 1.0, spiral=.15 / 1.0, fork=.15 / 1.12, crossing=.15 / 1.3).items()})
R6 = 1.7321 * .155                                                                                       # (from one column's middle to the next one's)
ROAD = lambda off, *along: [[dict(side=k, at=(0, 0), along=d, off=off, v=i + 1) for i, d in enumerate(along)] for k in (0, 1)]      # (columns under the held road, beside the hand, where `stand` found that the giant is not in their way)
POSTS = dict(switchbacks=ROAD(.22, .76, .76 + R6, .76 + 2 * R6), spiral=ROAD(0, 1.02, 1.02 + R6), fork=[[dict(side=k, at=(-.70, .82), v=1), dict(side=k, at=(-.70 + R6 * .866, .82 + R6 * .5), v=2), dict(side=k, at=(-.70 - R6 * .866, .82 + R6 * .5), v=3)] for k in (0, 1)])
def look(name, which):
    """how much room there is: the map without its arms, from a few sides, and at rest beside today's"""
    import bpy
    more, arms = world(name, POSTS.get(name, ())); A = arms[0]; g = lambda *p: on(A['G'], np.array(ARMS[name][1]) + V(*p)); print(name, 'hand', g(0, 0, 0).round(2), 'x', (A['G'][:3, :3] @ V(1, 0, 0)).round(2), 'y', (A['G'][:3, :3] @ V(0, 1, 0)).round(2), 'pad', (V(*more['pads'][0]) * 10).round(2), 'screw', more['screws'][0], flush=True)
    for X in arms: bent(X, rest(X['arm']))
    for i, (at, to, hide) in enumerate(LOOK[name]):
        for X in arms: X['mesh'].hide_render = hide
        shot(f'{name}-look{i}.png', g(*at), g(*to), 38, (1000, 640), 48)
LOOK = dict(switchbacks=(((2.2, 6.5, 2.2), (0, 0, -.6), False), ((2.2, 6.5, 2.2), (0, 0, -.6), True), ((-1.5, -7, 6), (0, -.8, -.6), False), ((0, -1.5, 9), (0, -1.2, 0), True)),
            fork=(((.6, -6.5, 1.6), (-.8, .3, -.4), False), ((.6, -6.5, 1.6), (-.8, .3, -.4), True), ((-3.5, -7, 4), (-1.0, 0, -.4), False), ((-.9, -1.5, 9), (-.9, -.5, 0), True)),
            crossing=(((1, -4.5, 3), (.8, -.3, .2), False), ((1, -4.5, 3), (.8, -.3, .2), True), ((5, 2, 3.5), (.8, -.3, .2), False), ((.6, -.4, 9), (.8, -.3, 0), False)),
            spiral=(((1.5, -7, 1.5), (0, 0, -.8), False), ((1.5, -7, 1.5), (0, 0, -.8), True), ((-5, -7, 2), (0, 0, -.8), True)))
OPEN = dict(index=(.05, -.1, -1.2, -.35), middle=(0, -.1, -1.2, -.35), ring=(0, -.1, -1.2, -.35), little=(-.05, -.1, -1.2, -.35), thumb=(0, 0, 0, 0, -1.2, -.35)); FLAT = dict(thumb=(0, 0, 0, 0))
def solid(name, more, arms, leave=()):
    """all that the hand must not go through: the roads, columns, giants and gates (not the grass, not the pines), and the other side's arm at rest"""
    import build as b
    for X in arms: bent(X, rest(X['arm']))
    return tree(*[o for o in b.col('map').objects if o.type == 'MESH' and o.name.split('.')[1] not in ('arm', 'bones', 'wood', 'pine', *leave) and o.name != arms[0]['mesh'].name] + [arms[1]['mesh']], over=.06)
def way(name, which):
    """can this map's hand get from where it lies to where it makes and throws a boulder without going through anything? Searched by number: from its resting place, step by step (2 cm or an
    eighth of a turn), over every place its arm can reach"""
    import build as b, itertools, collections, time
    from mathutils import Vector
    long, wide = next(((float(x) for x in y[6:].split('x')) for y in which if y.startswith('table=')), (1.4, .7)); t0 = time.time(); more, arms = world(name, POSTS.get(name, ()), long, wide); A = arms[0]; a = A['arm']; S = A['s']; print(name, 's', round(S, 3), sorted({o.name.split('.')[1] for o in b.col('map').objects}), flush=True)
    T = solid(name, more, arms); own = solid(name, more, arms, ('limbs',)) if name == 'crossing' else T; G = A['G'];      # (the crossing's forearm grows out of the ground against its own arch, as now: only its hand must stay off that)
    q = grips(name, a, WANT[name])['carry']; l1, l2 = np.linalg.norm(a.E - a.S), np.linalg.norm(a.W - a.E); ground = -G[2, 3] / S; R0 = .15 / S
    def body_points(g, c):
        F = fingers(a, still(), g); P = [(on(F[n], a.bones[n][1]) * (1 - t) + on(F[n], a.bones[n][2]) * t - a.W, a.r[n][0] * (1 - t) + a.r[n][1] * t) for B in [*a.fingers, a.thumb] for n in B for t in (.15, .6, 1)]
        for s_ in a.shapes:
            if s_[0] == 'hand' and s_[1] == 'ell': e = np.array(s_[4]); P += [(s_[3] + s_[2] @ (V(u, v, 0) * e * .6) - a.W, e[2] * .9) for u in (-1, 0, 1) for v in (-1, 0, 1)]
        if c is not None: P.append((np.array(c) - a.W, R0))
        return np.array([x for x, _ in P]), np.array([x for _, x in P])
    flat = OPEN if len(a.fingers[0]) == 3 else FLAT; held, free = body_points(q['g'], q['c']), body_points(flat, None); let = [body_points({n: tuple(x * t for x in v) for n, v in flat.items()}, None) for t in np.linspace(0, 1, 7)]; cf = [(s_[2], s_[3], s_[4], s_[5]) for s_ in a.shapes if s_[1] == 'cap' and s_[0] == 'fore']
    def bones(W, up):
        S_ = a.S + V(0, 0, up); v = W - S_; d = np.linalg.norm(v)
        if d > .995 * (l1 + l2): return None
        d = max(d, abs(l1 - l2) + .05); u = v / np.linalg.norm(v); x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); w = a.E + V(0, 0, up) - S_; w = unit(w - u * (w @ u)); return S_ + u * x + w * math.sqrt(max(0, l1 * l1 - x * x))
    hole = lambda E, W: E + (W - E) * np.clip((ground - E[2]) / max(1e-6, W[2] - E[2]), 0, 1); hole0 = hole(a.E, a.W); opt = lambda n, d: float(next((x[len(n) + 1:] for x in which if x.startswith(n + '=')), d)); drift = opt('drift', .6); edge = wide * 5 + .02      # (where the arm comes out of the grass, and how far out its skin is there: the land ends at half the table's width)
    def rim(E, W): c_ = on(G, hole(E, W)); u = unit(G[:3, :3] @ (W - E)); y = abs(u[1]); return abs(c_[1]) + .38 * S / max(.2, math.sqrt(1 - y * y) if y < .999 else .2)
    rim0 = rim(a.E, a.W)
    def room(W, R, pts, limit=.02):
        bend = 99
        for u_ in ((0, -.3, -.6, .3, .6) if a.root else (0,)):
            e_ = bones(W, u_)
            if e_ is None or a.root and (np.linalg.norm((hole(e_, W) - hole0)[:2]) > drift or rim(e_, W) > max(edge, rim0 + .02)): continue      # (it stays in the hole it comes out of, and on the table)
            k_ = math.degrees(math.acos(np.clip(unit(W - e_) @ (R @ unit(a.H - a.W)), -1, 1)))
            if k_ < bend - 5: E, up, bend = e_, u_, k_
        if bend > 65: return -1, None
        P = pts[0] @ R.T + W; best = 9
        if (P[:, 2] - pts[1]).min() < ground: return -1, None
        for p, ra, t_ in [*[(p, ra, T) for p, ra in zip(P, pts[1])], *[(E + (W - E) * t, .36 - .12 * t, own) for t in (.35, .55, .75, .95) if (E + (W - E) * t)[2] > ground]]:
            h = t_.find_nearest(Vector(on(G, p)))[3] / S - ra; best = min(best, h)
            if best < limit: return best, None
        return best, (E, up, bend)
    Rs = []
    for f in [V(math.cos(y) * math.cos(e), math.sin(y) * math.cos(e), math.sin(e)) for e in (-math.pi / 4, 0, math.pi / 4) for y in np.arange(8) * math.pi / 4] + [V(0, 0, 1)]:
        x = unit(np.cross(f, V(0, 0, 1)) if abs(f[2]) < .9 else V(1, 0, 0)); y = np.cross(x, f)
        for k in range(8): Rs.append(turn(a, f, math.cos(k * math.pi / 4) * x + math.sin(k * math.pi / 4) * y))
    Rs = np.array(Rs); near = [[j for j in range(len(Rs)) if j != i and np.trace(Rs[i].T @ Rs[j]) > 1 + 2 * math.cos(math.radians(50))] for i in range(len(Rs))]; r0 = int(np.argmax(np.einsum('kii->k', Rs)))
    if 'why' in which:                                                                                   # (what is in the way while it goes straight down or up)
        parts = {o.name: tree(o, over=.06) for o in b.col('map').objects if o.type == 'MESH' and o.name.split('.')[1] in ('stone', 'giant', 'limbs', 'pillar', 'gate', 'hand')}
        for dz in (0, -.2, -.4, -.5, -.6, -.8) if name != 'crossing' else (0, .2, .4, .6, .8, 1.0):
            L = [(round(h[3] / S - ra, 2), n, np.round(np.linalg.inv(G)[:3, :3] @ np.array(h[0]) + np.linalg.inv(G)[:3, 3] - np.array(ARMS[name][1]), 2).tolist(), np.round(p + a.W + V(0, 0, dz) - np.array(ARMS[name][1]), 2).tolist()) for p, ra in zip(*free) for n, t in parts.items() for h in [t.find_nearest(Vector(on(G, p + a.W + V(0, 0, dz))))] if h[0]]; print('  dz', dz, sorted(L, key=lambda x: x[0])[:4])
        return
    # letting go: the fingers open (first, or while it moves off), and the hand moves off in a straight line; nothing may be deeper in anything than it is at rest
    touch0 = min(0, room(a.W, np.eye(3), let[0], -9)[0]); seeds = []; best = {}
    for o in sorted(itertools.product(np.arange(-.8, .81, .2), repeat=3), key=lambda o: np.linalg.norm(o)):
        h, info = room(a.W + V(*o), np.eye(3), free)
        if not info: best[tuple(np.round(o, 1).tolist())] = h; continue
        for first in (True, False):
            P = [(a.W, x) for x in let] + [(a.W + V(*o) * t, free) for t in np.linspace(0, 1, 9)] if first else [(a.W + V(*o) * t, let[i]) for i, t in enumerate(np.linspace(0, 1, 7))]
            low = min(room(w, np.eye(3), x, -9)[0] for w, x in P)
            if low > touch0 - .03: seeds.append(tuple(np.round(o, 1).tolist())); break
        if len(seeds) > 12: break
    print('  at rest', round(touch0 * S * 100), 'mm deep; it lets go towards', seeds[:6], len(seeds), 'ways', '' if seeds else sorted(best.items(), key=lambda x: -x[1])[:5], f'{time.time() - t0:.0f} s', flush=True)
    step = .2; base = a.W; both = []
    for pts, until in ((free, 26), (held, 46)):
        seen = {}; line = collections.deque([((*(round(v / step) for v in o), r0), None) for o in seeds] if not both else [(n, None) for n, v in both[0].items() if v[1]])
        while line and time.time() - t0 < until:
            n, par = line.popleft()
            if n in seen: continue
            h, info = room(base + V(*n[:3]) * step, Rs[n[3]], pts); seen[n] = (h, info, par)
            if not info: continue
            for d in range(3):
                for e in (-1, 1): m = list(n); m[d] += e; line.append((tuple(m), n))
            line.extend(((*n[:3], j), n) for j in near[n[3]])
        both.append(seen); print('  places', len(seen), 'free', sum(1 for v in seen.values() if v[1]), 'not looked at', len(line), f'{time.time() - t0:.0f} s', flush=True)
    good = {n: v for n, v in seen.items() if v[1]}; print('  looked at', len(seen), 'free', len(good), 'left', len(line), f'{time.time() - t0:.0f} s', flush=True)
    if not good: return
    cs = {n: on(G, base + V(*n[:3]) * step + Rs[n[3]] @ (np.array(q['c']) - a.W)) for n in good}; sc = more['screws'][0]; pad = V(*more['pads'][0]) * 10; print('  the boulder gets as high as', round(max(c[2] for c in cs.values()) * 10, 1), 'cm; reaches from', np.min(list(cs.values()), 0).round(1), 'to', np.max(list(cs.values()), 0).round(1), flush=True)
    aim = pad if name != 'spiral' else V(*SCREW(sc)); order = sorted(cs, key=lambda n: np.linalg.norm(cs[n] - aim) - 1.0 * good[n][0] + 1.5 * max(0, abs(cs[n][1]) - 3.3) + .01 * good[n][1][2]); cells = {}
    for n in order: cells.setdefault(tuple((cs[n] / .4).round().astype(int)), n)
    found = []
    for n in list(cells.values())[:400]:
        for hi in (.1, .2, .3, .45, .6, 1.0, 1.6, 2.4, 3.2):
            c = clear_of(arc(cs[n], aim, hi, 40), T)
            if c > .05: found.append((np.linalg.norm(cs[n] - aim) + hi + 1.5 * max(0, abs(cs[n][1]) - 3.3) - 12 * min(c, .15) + .01 * good[n][1][2], hi, round(c, 2), n)); break
        if time.time() - t0 > 56: break
    found.sort(key=lambda x: x[0]); f_ = lambda n: dict(ball=cs[n].round(2).tolist(), W=(base + V(*n[:3]) * step).round(2).tolist(), f=(Rs[n[3]] @ a.f).round(2).tolist(), p=(Rs[n[3]] @ a.p).round(2).tolist(), E=good[n][1][0].round(2).tolist(), up=good[n][1][1], bend=round(good[n][1][2]), room=round(good[n][0], 2))
    print('  throws that clear everything:', len(found), 'of', min(400, len(cells)), 'pad', aim.round(2), flush=True)
    for x in found[:6]: print('   ', round(np.linalg.norm(cs[x[3]] - aim) * 10), 'cm, arc', x[1], 'room', x[2], f_(x[3]))
    top_, had = sorted(cs, key=lambda n: -cs[n][2] - 1.0 * min(good[n][0], .3) + .012 * good[n][1][2] + max(0, abs(cs[n][1]) - 3.3)), []; print('  highest:')
    for n in top_:
        if all(np.linalg.norm(cs[n] - cs[o]) > .5 for o in had): had.append(n); print('   ', f_(n))
        if len(had) > 5: break
    json.dump([dict(f_(n)) for n in good], open(os.path.join(TMP, f'way-{name}.json'), 'w')); print('  done', f'{time.time() - t0:.0f} s')
def stand(name, which):
    """where a column can stand under the held road without going through the giant, its arm or the road below: how much room each place has"""
    import build as b
    from mathutils import Vector
    more, arms = world(name); [bent(X, rest(X['arm'])) for X in arms]; A = arms[0]; m = b.col('map'); own = tree(A['mesh'], *[o for o in m.objects if o.type == 'MESH' and o.name.split('.')[1] in ('giant', 'limbs', 'eyelids')]); stone = tree(bpy_('map.stone'), over=.06)
    for li, L in enumerate(more['lanes'][0][:1]):
        M_ = np.array(L)[:, :3] * 10; D = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(M_[:, :2], axis=0), axis=1))]); at = lambda d: V(*[np.interp(d, D, M_[:, j]) for j in range(3)]); h = on(A['G'], np.array(ARMS[name][1])); d0 = min(np.arange(0, D[-1], .02), key=lambda d: np.linalg.norm(at(d)[:2] - h[:2]) + .5 * abs(at(d)[2] - h[2])); print(name, 'hand', h.round(2), 'road there', at(d0).round(2), 'way', (at(d0 + .1) - at(d0 - .1)).round(2))
        for a_ in [x * s_ for s_ in (1, -1) for x in np.arange(.6, 2.3, .1)]:
            row = []
            for off in (-.25, 0, .25):
                p, w = at(d0 + a_), at(d0 + a_ + .05) - at(d0 + a_ - .05); n = unit(V(-w[1], w[0], 0)); p = p + n * off; zs = np.arange(.1, p[2] - .15, .1); row.append((round(min(own.find_nearest(Vector((p[0], p[1], z)))[3] for z in zs) - .155, 2), round(min(stone.find_nearest(Vector((p[0], p[1], z)))[3] for z in zs[:-2]) - .155, 2)))
            print('  along %.1f' % a_, at(d0 + a_).round(2).tolist(), 'giant/stone room for off -.25, 0, .25:', row)
def bpy_(n):
    import bpy
    return bpy.data.objects[n]
def SCREW(q): return [q['ride'][0] * 10, q['ride'][1] * 10, q['z0'] * 10 + .15]
def scene(name, which):
    import build as b
    globals()['scene_' + name](which)
EASY = dict(index=(.08, .15, -.35, -.10), middle=(0, .2, -.25, -.05), ring=(-.05, .3, -.15, 0), little=(-.12, .4, -.05, 0), thumb=(0, 0, 0, 0, -.5, -.2)); LOOSE = dict(index=(.08, .1, .25), middle=(0, .15, .3), ring=(-.05, .25, .35), little=(-.12, .35, .4), thumb=(0, .1, 0, .1))
# the maps whose hand holds something. lift, throw: (its wrist, the way its fingers point, its palm looks, how far its shoulder comes up): found by `way`; high: of the throw's arc
HELD = dict(
    switchbacks=dict(lift=((3.92, 1.46, 1.37), (0, -.71, .71), (0, .71, .71), .6), throw=((3.52, 1.06, 1.37), (-.71, 0, .71), (.71, 0, .71), .3), high=2.4,
        cams={1: [((10.4, -2.3, 2.5), (4.9, .45, 1.2), 50), ((8.0, -.95, 1.75), (4.3, .28, .72), 42)], 7: [((3, -15, 9), (-.3, -.5, 2.6), 42)], 8: [((10.4, -2.3, 2.5), (4.9, .45, 1.2), 50), ((8.0, -.95, 1.75), (4.3, .28, .72), 42), ((-8.5, -7, 6.5), (-5.3, -1.6, 3.1), 50)]}, lamp=(5.9, -.75, 1.05)),
    fork=dict(lift=((1.94, .64, 2.25), (.5, .5, .71), (.15, -.85, .5), .3), throw=((1.14, 1.04, 1.85), (0, .71, .71), (-.71, -.5, .5), 0), high=.6, cams={}),
    spiral=dict(gone=2.4, lift=((3.52, -.94, 1.82), (0, .71, .71), (0, -.71, .71), .6), throw=((3.32, -1.14, 1.02), (.71, 0, .71), (-.5, -.71, .5), .3), high=.3, cams={}))
def scene_held(name, which):
    """the switchbacks, the fork, the spiral: both giants' hands at once, and the pillars that hold meanwhile"""
    import build as b
    from mathutils import Vector
    H = HELD[name]; H['cams'].setdefault(2, H['cams'].get(1, CAM0[name])); more, arms = world(name, POSTS[name]); a = arms[0]['arm']; S = arms[0]['s']; m = b.col('map'); q = grips(name, a, WANT[name])['carry']; pads = [V(*p) * 10 for p in more['pads']]; aims = pads if name != 'spiral' else [V(*SCREW(x)) for x in more['screws']]; T = solid(name, more, arms); still_ = [o for o in m.objects if o.type == 'MESH' and o.name.split('.')[1] not in ('arm', 'bones', 'wood', 'pine')]; fixed = tree(*still_, over=.06)
    go = lambda X, w, g: (lambda A_: reach(A_, V(*w[0]), turn(A_, w[1], w[2]), A_.E + V(0, 0, w[3]), g, A_.S + V(0, 0, w[3])))(X['arm'])
    poses = {1: rest(a), 2: None, 7: None, 8: rest(a)}
    if 'lamp' in H:                                                                                      # (only for the picture: it is dark under those roads)
        import bpy
        l = bpy.data.lights.new('lamp', 'POINT'); l.energy = 14; l.shadow_soft_size = .25; o = bpy.data.objects.new('lamp', l); o.location = H['lamp']; m.objects.link(o)
    for i in (1, 2, 7, 8):
        if which and str(i) not in which: continue
        own = []; f = {1: 0, 2: 1, 7: 1, 8: .45}[i]; say = []
        for k, X in enumerate(arms):
            P = rest(X['arm']) if i in (1, 8) else go(X, H['lift'], EASY if len(a.fingers[0]) == 3 else LOOSE) if i == 2 else go(X, H['throw'], {n: tuple(v * .3 for v in w) for n, w in q['g'].items()}); bent(X, P, i)
            if i == 7: c = on(X['G'], on(P['hand'], q['c'])); fly = arc(c, aims[k], H['high']); j_ = int(np.argmax(np.linalg.norm(fly - c, axis=1) > H.get('gone', .75))); at = fly[j_]; own += [boulder(f'boulder{i}.{k}', at, k, more['marble'], turn_=about((1, .3, .2), .9)), ball(f'aim{i}.{k}', aims[k], .15, 0, material('ghost', (1, 1, 1), 1, .25, .25))] + dots(f'way{i}.{k}', fly[j_ + 1:]); say.append(f'throw {np.linalg.norm(fly[-1] - fly[0]) * 10:.0f} cm (level {np.linalg.norm((fly[-1] - fly[0])[:2]) * 10:.0f}, up {(fly[-1] - fly[0])[2] * 10:.0f}), least room on its way {clear_of(fly, fixed) * 100:.0f} mm')
            if i == 8: own.append(boulder(f'boulder{i}.{k}', pads[k], k, more['marble'], turn_=about((1, .3, .2), .9)))
            say.append(f'side {k}: wrist bent {X["arm"].log.get(id(P), (0,))[0]:.0f}, short {X["arm"].log.get(id(P), (0, 0))[1] * 100:.0f} mm')
        for o in more['posts']: h_ = max(v.co.z for v in o.data.vertices); o.location.z = -h_ * (1 - f) - (.2 if not f else 0); o.keyframe_insert('location', frame=i)
        import bpy
        bpy.context.view_layer.update(); A_ = [tree(X['mesh']) for X in arms]; post = tree(*more['posts']); print(f'{name} step {i}:', '; '.join(say), '| arm into roads, columns, giants: faces', [len(t.overlap(fixed)) for t in A_], 'into the pillars', [len(t.overlap(post)) for t in A_], 'into each other', len(A_[0].overlap(A_[1])), '| pillars', [np.round(np.mean([np.array(v.co) for v in o.data.vertices], 0), 2).tolist() + [round(max(v.co.z for v in o.data.vertices), 2)] for o in more['posts'][:3]], 'in the giants', len(post.overlap(tree(*[o for o in still_ if 'giant' in o.name or 'limbs' in o.name]))), flush=True)
        for cam_ in H['cams'].get(i, CAM0[name])[:2]: e = unit(np.array(cam_[1]) - cam_[0]); x_ = unit(np.cross(e, (0, 0, 1))); y_ = np.cross(x_, e); q_ = V(*more['posts'][0].location) + np.mean([np.array(v.co) for v in more['posts'][0].data.vertices], 0) - cam_[0]; print('  pillar in the picture at', (q_ @ x_ / (q_ @ e) * cam_[2] / 36 * 1400 + 700).round(), (450 - q_ @ y_ / (q_ @ e) * cam_[2] / 36 * 1400).round())
        for j, c in enumerate(H['cams'].get(i, CAM0[name])): shot(f'{name}-{i}{"abcd"[j] if j else ""}.png', *c)
        only_on(i, own)
    sc = b.scene(); sc.frame_start, sc.frame_end = 1, 8; sc.frame_set(2); keep(f'scene-{name}.blend')
CAM0 = dict(switchbacks=[((11.5, .4, 4.4), (4.6, .3, 1.5), 45)], fork=[((0, -11.5, 3.2), (0, -1.2, 1.35), 42), ((-.2, -8.4, 1.1), (-.55, -1.0, 1.05), 62)], spiral=[((-3.0, -9.6, 1.35), (-3.5, -2.3, 1.05), 45)])
def scene_switchbacks(which): scene_held('switchbacks', which)
def scene_fork(which): scene_held('fork', which)
def scene_spiral(which): scene_held('spiral', which)
def scene_s(which):
    """the S: every step"""
    import bpy, build as b
    more, arms = world('s'); A, B = arms; a = A['arm']; m = b.col('map'); want = lambda n: not which or str(n) in which; body_ = tree(next(o for o in m.objects if o.name.startswith('map.giant.'))); land = tree(bpy.data.objects['map.stone'], over=.03)
    for X in arms: bent(X, rest(X['arm']))
    if want(0):                                                                                          # is it as it was? every point of today's giant, to the nearest one of the new two
        from mathutils import Vector
        P, F = skin(A['mesh']); both = tree(A['mesh'], next(o for o in m.objects if o.name.startswith('map.giant.'))); O = np.array([v.co for v in more['old'].vertices]) + V(-7, -3.5, 0); off = np.array([both.find_nearest(Vector(p))[3] for p in O]); near = np.array([min(seg(p, q[2], q[3])[0] - q[4] for q in a.shapes if q[1] == 'cap') < .15 for p in O]); print('at rest, mm off today\'s giant: arm mean %.2f, 95%% under %.2f, most %.2f; elsewhere mean %.2f' % (off[near].mean() * 100, np.percentile(off[near], 95) * 100, off[near].max() * 100, off[~near].mean() * 100), 'pines on the arm', len(A['ride']), flush=True)
        shot('s-0-new.png', (-.2, -8.2, 4.8), (-2.1, -2.0, .9), size=(1000, 640)); d_ = next(o for o in m.objects if o.name.startswith('map.giant.')); n = d_.data; d_.data = more['old']; A['mesh'].hide_render = True; shot('s-0-today.png', (-.2, -8.2, 4.8), (-2.1, -2.0, .9), size=(1000, 640)); d_.data = n; A['mesh'].hide_render = False

    # where things are: the table's places are build.py's here, for side 0
    q = grips('s', a, WANT['s']); pad = V(*more['pads'][0]) * 10; top = lambda x, y: (lambda h: h.z if h else 0)(body_.ray_cast(Vector((x, y, 6)), Vector((0, 0, -1)))[0]); from mathutils import Vector; h = b.GIANTS['s']['head']; mouth = h.HC + h.HD[0] @ (V(0, -.465, .74) * h.size); out = unit(h.HD[0] @ V(0, -.35, 1))
    print('grips', {k: (round(v['err'], 4), touch(a, fingers(a, still(), v['g']), np.array(v['c']), WANT['s'][k][0])) for k, v in q.items()}, 'mouth', mouth.round(2), 'pad', pad.round(2), flush=True)
    poses, made = {1: rest(a), 8: rest(a)}, {}
    poses[2] = reach(a, (-1.95, -2.75, 1.70), turn(a, (.75, .45, -.35), (-.3, -.25, -.9)), (-2.4, -4.2, 2.2), dict(index=(.05, -.1, .25), middle=(0, .05, .3), ring=(0, .15, .35), little=(-.08, .25, .4), thumb=(0, .15, 0, .1)))
    dig = V(-1.45, -2.62, 0); dig[2] = top(*dig[:2]) + .19; poses[3] = hold(a, q['scoop'], dig, (.8, .25, -.40), (-.40, -.35, -.8), (-2.0, -4.6, 2.6))
    roll = V(-2.0, -3.0, 2.30); poses[4] = hold(a, q['lump'], roll, (.8, .25, .30), (.02, -.75, -.55), (-2.4, -4, 0)); poses[5] = hold(a, q['draw'], roll, (.8, .20, .30), (.05, -.75, -.55), (-2.4, -4, 0))
    puff = V(-4.45, -1.92, 2.14); out = unit(puff - mouth); poses[6] = hold(a, q['carry'], puff, (-.36, .89, .27), (.78, .44, .44), (-2.4, -4.4, 2.0))
    go = unit(pad - V(-3.3, -2.9, 0)) * V(1, 1, 0); wrist = V(-3.3, -2.9, .35) + unit(go + V(.55, -.15, 1.0)) * 2.02; poses[7] = reach(a, wrist, turn(a, go + V(0, 0, .45), go * .45 + V(0, 0, -1)), (-1.8, -3.2, 2.2), dict(index=(.12, -.15, .1), middle=(.02, -.1, .12), ring=(-.08, -.05, .15), little=(-.2, 0, .2), thumb=(0, .35, 0, 0)))
    away = on(poses[7]['middle2'], a.bones['middle2'][2]) + unit(go) * .12 + V(0, 0, .20); fly = arc(away, pad, 1.1)
    everything = tree(*[o for o in m.objects if o.type == 'MESH' and o.name.split('.')[1] in ('stone', 'gate', 'giant', 'hand', 'hinge', 'index', 'tip')])
    cams = {1: ((-.2, -8.2, 4.8), (-2.1, -2.0, .9), 45), 2: ((-.2, -8.2, 4.8), (-2.1, -2.0, 1.1), 45), 3: ((-1.3, -7.2, 3.3), (-1.75, -2.5, 1.15), 55), 4: ((-.6, -8.2, 3.9), (-2.35, -2.6, 1.65), 55), 5: ((-.9, -7.2, 3.6), (-2.25, -2.8, 1.95), 65), 6: ((-5.8, -7.4, 4.0), (-4.3, -2.0, 1.75), 50), 7: ((3.0, -6.6, 5.6), (-3.9, -.1, 1.6), 42), 8: ((3.0, -6.6, 5.6), (-3.9, -.1, 1.4), 42)}
    for i in range(1, 9):
        if not want(i): continue
        T = poses[i]; bent(A, T, i); own = []
        if i == 3: own = [ball(f'lump{i}', dig + V(.02, .02, -.02), .15, .55, None, 3, parts=3)] + rubble(f'bits{i}', dig, 34, .50, .06, 5, body_)
        if i == 4: own = [ball(f'lump{i}', roll, .145, .20, None, 7, parts=4)] + rubble(f'bits{i}', roll + V(0, 0, -.30), 9, .22, .034, 9, up=.12)
        if i == 5:
            tip = on(T['index2'], a.bones['index2'][2]); d = unit(tip - roll); x = unit(np.cross(V(0, 0, 1), d)); f2 = math.sin(.42) * d + math.cos(.42) * unit(np.cross(d, x)); pole = f2; e1 = unit(d - pole * (d @ pole)); u0 = 3.1; e2 = np.cross(pole, e1); X = e1 * math.cos(u0) - e2 * math.sin(u0); see = unit(V(*cams[5][0]) - roll); more_ = (math.cos(u0 + .8) * X + math.sin(u0 + .8) * np.cross(pole, X)) @ see > (math.cos(u0 - .8) * X + math.sin(u0 - .8) * np.cross(pole, X)) @ see; own = [boulder(f'boulder{i}', roll, 0, more['marble'], lit=((u0, u0 + 1.95) if more_ else (u0 - 1.95, u0), (0, 9)), turn_=np.stack([X, np.cross(pole, X), pole], 1))]
            glow_tip(A, 'orange', i)
            l = bpy.data.lights.new('spark', 'POINT'); l.color = (1, .35, .05); l.energy = .5; l.shadow_soft_size = .05; s_ = bpy.data.objects.new('spark', l); s_.location = tip + d * .05 - V(0, .12, 0); m.objects.link(s_); own.append(s_)
        if i == 6: own = [boulder(f'boulder{i}', puff, 0, more['marble'], turn_=about((1, .3, .2), .9))] + mist('breath', mouth + out * .05, puff - out * .08, 9, .05, .15, spread=.02) + mist('dust', puff + out * .16, puff + out * .75 + V(.50, -.25, .1), 20, .10, .24, spread=.16) + rubble(f'bits{i}', puff + out * .45 + V(.15, 0, 0), 14, .3, .022, 3, up=.25)
        if i == 7: own = [boulder(f'boulder{i}', fly[2], 0, more['marble'], turn_=about((1, .3, .2), .9))] + dots('way', fly[4:]) + [ball('aim', pad, .15, 0, material('ghost', (1, 1, 1), 1, .25, .25))]
        if i == 8: own = [boulder(f'boulder{i}', pad, 0, more['marble'], turn_=about((1, .3, .2), .9))]
        P, F = skin(A['mesh']); arm_ = tree(A['mesh']); hit = lambda t: len(arm_.overlap(t)); c = {3: dig, 4: roll, 5: roll, 6: puff}.get(i); from_hand = [n for n in range(len(P)) if any(A['mesh'].vertex_groups[g_.group].name not in ('upper', 'fore') and g_.weight > .5 for g_ in A['mesh'].data.vertices[n].groups)]
        deep = [(lambda r: (Vector(P[n]) - r[0]).dot(r[1]))(body_.find_nearest(Vector(P[n]))) for n in from_hand]
        far = [(round(x, 2), P[n].round(2).tolist()) for x, n in sorted(zip(deep, from_hand))[:1] + sorted(zip(deep, from_hand))[20:21]]; print('  deepest', far, 'elbow', a.elbow.round(2))
        print(f'step {i}: road {hit(land)} faces touched; hand to body, least {min(deep) * 100:.0f} mm; wrist bent {a.log.get(id(T), (0, 0))[0]:.0f} deg, turned {a.log.get(id(T), (0, 0, 0))[2]:.0f}; out of reach by {a.log.get(id(T), (0, 0))[1] * 100:.0f} mm' + (f'; to the ball {touch(a, T, c, .15)}' if c is not None else '') + (f'; throw {np.linalg.norm(fly[-1] - fly[0]) * 10:.0f} cm, least room on its way {clear_of(fly, everything) * 100:.0f} mm' if i == 7 else ''), flush=True)
        shot(f's-{i}.png', *cams[i]); only_on(i, own)
    sc = b.scene(); sc.frame_start, sc.frame_end = 1, 8; sc.frame_set(4); keep('scene-s.blend')

if __name__ == '__main__' and '--' in sys.argv:
    what, *rest_ = [x for x in sys.argv[sys.argv.index('--') + 1:] if not x.startswith('desk:')]
    if what == 'limb': limb(rest_[0])
    elif what == 'body': body()
    elif what == 'scene': scene(rest_[0], rest_[1:])
    elif what in ('look', 'way', 'stand'): globals()[what](rest_[0], rest_[1:])
