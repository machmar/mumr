# The double spiral's boulder is made by the giant's OTHER hand, asleep in the rock, that comes up beside the foot of its side's stone screw (the design doc, "The boulder is made by the giant's hand").
# In the game: `game` makes giant_hand_spiral.glb, and giant-hand-spiral.js moves it (the poses there are the ones found here, moved clear of more tables); the rest of this file is the pictures Marek chose it by.
# It borrows giant_hand.py's bones, bending, grips and pictures.
#   py -3 desk.py --name rock-spiral blender rock_hand_spiral.py --file spiral.blend -- <what>        what is one of:
#   game [limb]               the arm and the rock over it for the game (with --get giant_hand_spiral.glb; limb: build and bake them anew first)
#   limb                      the arm itself, built and baked (tmp/rock-hand-spiral/limb-spiral.blend); first of all
#   fit [low|rest] [step]     looks for the poses (FOUND);   via <low|rest> <leg ...>   for the ways between them (VIA)
#   check <0..7>              every pose and every way on that table of TABLES, no pictures
#   steps <long> <wide> <height> [steps|all] [blue] [wide] [cut] [save] [tag=x]        the scene, one step a frame, with pictures
import os, sys, math, json, random
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import giant_hand as g
from giant_hand import V, unit, about, align, on, still, fingers, reach, turn, bent, skin, tree, ball, boulder, rubble, mist, dots, only_on, material
g.TMP = TMP = os.path.join(HERE, 'tmp', 'rock-hand-spiral')
NODE0 = g.NODE

# ---- the hand: the giant's left one (the visible one is at its right side), as big as that one: a palm with its four bones, the ball of the thumb, the heel of the hand and a hollow between them
O = V(0, 3, 1)                                                                                           # (where it is shaped: it lies there as it sleeps, palm down, so moss grows on its back)
def arm_rock(shoulder=(-3.4, 0, 0)):
    P = lambda f, t, up: O + V(f, -t, up); a = g.Arm(P(*shoulder), P(-2.0, 0, 0), P(0, 0, 0), (1, 0, 0), (0, 0, -1), (0, -1, 0)); a.H = P(.48, 0, 0)
    a.cap('upper', a.S, a.E, .42, .40, .2); a.cap('fore', a.E, P(-1.0, 0, 0), .40, .345, .15)
    for t in (-1, 1): a.cap('fore', P(-1.0, t * .03, 0), P(-.02, t * .085, 0), .32, .20, .12)            # (a wrist is wider than it is thick)
    a.ell('hand', P(.45, 0, .015), (.50, .36, .155), .12)
    K = ((.90, .335, .0), (.95, .115, .045), (.90, -.115, .035), (.80, -.325, -.015)); a.knuckles = [P(*k) for k in K]
    for (f, t, u), r in zip(K, (.145, .145, .135, .125)): a.cap('hand', P(.06, t * .42, 0), P(f - .06, t, u), .15, r, .07)
    a.ell('hand', P(.36, .27, -.115), (.31, .165, .155), .09, np.stack([unit(V(.86, -.5, 0)), unit(V(.5, .86, 0)), V(0, 0, 1)], 1)); a.ell('hand', P(.36, -.25, -.095), (.36, .135, .135), .09)
    for i, n in enumerate(('index', 'middle', 'ring', 'little')):
        f, t, u = K[i]; l, w, s = (.94, 1.04, .97, .78)[i], (1, 1, .97, .86)[i], (.05, .01, -.03, -.07)[i]; q = [P(f, t, u)]
        for d, down in zip((.37, .26, .21), (.10, .24, .36)): q.append(q[-1] + l * d * V(math.cos(down), -s, -math.sin(down)))
        a.fingers.append(a.chain(n, q, [.128 * w, .117 * w, .102 * w, .078 * w], [.05, .03, .02]))
    a.thumb = a.chain('thumb', [P(.20, .24, -.10), P(.50, .50, -.17), P(.74, .63, -.215), P(.93, .69, -.235)], [.155, .132, .115, .086], [.08, .04, .02]); a.root = 'ground'; return a
def bind(a): return fingers(a, still(), {**{B[0][:-1]: ((1.5 - i) * .13, .05, 0, 0) for i, B in enumerate(a.fingers)}, 'thumb': (0, 0, 0, 0, 0)})
g.bind = bind; g.ARMS['spiral'] = (arm_rock, (0, 0, 0), 'giant'); g.TRIS['spiral'] = 2700

NODE1 = NODE0.replace("return L;};", "for(const q of [0,1].map((k)=>SC.screwOf(c,k))){const [x,y]=q.rods[0],p=L.stone.p,on=(i)=>Math.hypot(p[3*i]-x,p[3*i+1]-y)<.0065;const I=[];for(let i=0;i<L.stone.i.length;i+=3){const t=L.stone.i.slice(i,i+3);if(!t.every(on))I.push(...t);}L.stone.i=I;}return L;};")
def table(l, w, h):
    """giant_hand's world for any course height, the visible arms as they are and a hidden one beside each screw; of the two posts of a screw only the one its boulder leans on (between two a boulder cannot get in: they are 2.5 cm apart)"""
    from mathutils import Matrix
    g.NODE = NODE1.replace("hy:w/2},map,1)", f"hy:w/2}},map,{h})").replace("String(w),'1'", f"String(w),'{h}'"); more, arms = g.world('spiral', (), l, w)
    for A, s in zip(arms, more['screws']):
        turned = V(-math.sin(s['yaw']), math.cos(s['yaw']), 0) @ [math.cos(s['at']), math.sin(s['at']), 0] < 0      # (a big table's flicking hand stands on the other side of its screw, and so does the boulder: there the hand comes up towards the table's end, else towards its side)
        G = np.eye(4); G[:3, :3] = about((0, 0, 1), s['yaw'] - math.pi / 2 * turned); G[:3, 3] = V(s['x'], s['y'], 0) * 10; A['G'], A['s'] = G, 1.0; A['rig'].matrix_world = Matrix(G.tolist())
    return more, arms

def look(l, w, h):
    more, arms = table(l, w, h); c = V(more['screws'][0]['x'], more['screws'][0]['y'], 0) * 10
    for A in arms: A['mesh'].hide_render = True
    for i, (at, to, lens) in enumerate(((c + V(.3, -8.5, 3), c + V(-.2, -.8, .8), 60), (c + V(2.5, -8, 2.5), c + V(-.2, -.8, .8), 60))): g.shot(f'look-{l}-{h}-{i}.png', at, to, lens, (900, 640), 48)
def shape():
    """the hand alone, from its back, its palm and its side, open and holding the boulder"""
    import bpy, build as b
    with bpy.data.libraries.load(os.path.join(TMP, 'limb-spiral.blend')) as (_, q): q.objects = ['arm_spiral', 'bones_spiral']
    o, r = q.objects; m = b.col('map'); [bpy.data.objects.remove(x) for x in list(m.objects)]; m.objects.link(o); m.objects.link(r); a = arm_rock(); A = dict(rig=r, mesh=o, G=np.eye(4), arm=a, B={n: np.linalg.inv(M) for n, M in bind(a).items()}, ride=[])
    for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = n != 'map'
    q = g.grips('spiral', a, WANT); print({k: (round(v['err'], 4), g.touch(a, fingers(a, still(), v['g']), np.array(v['c']), WANT[k][0])) for k, v in q.items()}, flush=True)
    sun = bpy.data.lights.new('under', 'SUN'); sun.energy = 1.5; s = bpy.data.objects.new('under', sun); s.rotation_euler = (2.6, 0, .4); m.objects.link(s)
    for n in ('open', *WANT):
        p = q.get(n); bent(A, fingers(a, still(), p['g'] if p else OPEN)); own = [ball('b', p['c'], WANT[n][0], 0)] if p else []; c = O + V(.6, 0, -.1)
        for j, d in enumerate((V(0, -.6, 3), V(.2, -.8, -3), V(.3, -3.2, -.4), V(3, -1, -1))): g.shot(f'shape-{n}-{j}.png', c + d * 1.6, c, 55, (520, 460), 32)
        for x in own: bpy.data.objects.remove(x)

# ---- the poses, all told from the screw's axis at the grass (x: the way its start goes, 1 = 10 cm), so that they are the same on every table and for both sides
HOLE = V(-.10, -1.0, 0); WIDE = .60                                                                      # where the rock splits, and how far from there
def pose(a, q, at, yaw, tilt, roll=0, open_=None):
    """the hand of grip q with its ball at `at`: the palm looks along yaw (degrees, 0: x), the fingers point up, leaning `tilt` degrees towards where the palm looks; roll: and to the side of the thumb"""
    y, t = np.radians(yaw), np.radians(tilt); d = V(math.cos(y), math.sin(y), 0); f, p = d * math.sin(t) + V(0, 0, math.cos(t)), d * math.cos(t) - V(0, 0, math.sin(t))
    if roll: K = about(p, math.radians(roll)); f = K @ f
    R = turn(a, f, p); W = np.array(at, float) + R @ (a.W - np.array(q['c'])); low = np.array([HOLE[0], HOLE[1], -2.3]); e = unit(W - low); E = W - e * np.linalg.norm(a.W - a.E); return reach(a, W, R, E, open_ or q['g'], E - V(0, 0, 1) * np.linalg.norm(a.E - a.S) * .98)
class Skin:
    """an arm's points without Blender's bones: fast enough to try thousands of poses"""
    def __init__(s, A):
        o = A['mesh']; s.P = np.array([v.co for v in o.data.vertices]); names = [v.name for v in o.vertex_groups]; s.W = np.zeros((len(s.P), len(names))); s.names, s.B = names, A['B']
        for v in o.data.vertices:
            for x in v.groups: s.W[v.index, x.group] = x.weight
        s.H = np.c_[s.P, np.ones(len(s.P))]
    def at(s, T): return np.einsum('nb,bij,nj->ni', s.W, np.stack([T[n] @ s.B[n] for n in s.names])[:, :3], s.H)
TABLES = [(1.4, .7, .5), (1.4, .7, 1), (1.4, .7, 1.5), (2.4, 1, .5), (2.4, 1, 1), (2.4, 1, 1.5), (1.2, .6, .5), (1.2, .6, 1)]
def inside(more, arms, pines=False, far=3.0):
    """what stands near the screw's foot, seen from it: (points, faces)"""
    import build as b
    P, F = [], []; inv = np.linalg.inv(arms[0]['G'])
    for o in b.col('map').objects:
        k = o.name.split('.')[1]
        if o.type != 'MESH' or k in ('arm', 'bones', 'wood') or (k == 'pine') != pines: continue
        p, f = skin(o); p = p @ inv[:3, :3].T + inv[:3, 3]; ok = (np.linalg.norm(p[:, :2], axis=1) < far) & (p[:, 2] < 3)
        for q in f:
            if ok[list(q)].any() and max(p[i][2] for i in q) > .02: F.append([i + len(P) for i in q])
        P += p.tolist()
    return P, F
def merge(L):
    from mathutils.bvhtree import BVHTree
    P, F = [], []
    for p, f in L: F += [[i + len(P) for i in q] for q in f]; P += p
    return BVHTree.FromPolygons(P, F)
def room(P, t, every=1):
    up = P[P[:, 2] > .03][::every]; return min((9 if (d := t.find_nearest(p, .4)[3]) is None else d) for p in up.tolist()) if len(up) else 9
def land_(which):
    """what stands there, for a look at it from above (tmp/rock-hand-spiral/land.json)"""
    out = []
    for l, w, h in TABLES: more, arms = table(l, w, h); out.append(inside(more, arms, far=1.9))
    json.dump([dict(t=t, P=np.round(p, 3).tolist(), F=f) for t, (p, f) in zip(TABLES, out)], open(os.path.join(TMP, 'land.json'), 'w'))
def over(P, t, every=3):
    """how many of its points hang over something higher than the screw's foot (a road where a boulder may roll)"""
    return sum(1 for p in P[P[:, 2] > .2][::every].tolist() if (q := t.ray_cast(p, (0, 0, -1))[0]) and q.z > .15 and math.hypot(q.x, q.y) > .5)
def through(P): q = P[np.abs(P[:, 2]) < .1]; return float(np.linalg.norm(q[:, :2] - HOLE[:2], axis=1).max()) if len(q) else 0
# what `fit` found, for a low course and for the others: the ball's place, the palm's way, the fingers' lean, the roll (as in `pose`)
FOUND = dict(
    rise=dict(low=(0.438, -0.872, 0.433, 10.58, 1.508, -6.865), rest=(0.43, -1.038, 0.713, -10.176, 5.848, -2.784)),
    scoop=dict(low=(0.436, -0.743, 0.23, 23.42, 28.341, 8.613), rest=(0.442, -0.978, 0.23, 0.785, 27.608, 0.048)),
    show=dict(low=(0.349, -0.868, 0.769, 2.641, 3.509, -17.572), rest=(0.311, -1.041, 1.241, -13.453, 10.313, -1.776)),
    draw=dict(low=(0.342, -0.832, 0.817, 4.886, 2.479, -5.898), rest=(0.342, -1.027, 1.233, -15.3, 10.76, 1.218)),
    blow=dict(low=(0.207, -0.831, 0.908, 2.287, -7.175, -27.952), rest=(0.305, -1.075, 1.267, -22.656, 9.3, -2.383)),
    set=dict(low=(-0.019, -0.52, 0.585, 91.989, 10.265, 4.168), rest=(-0.019, -0.52, 0.585, 91.989, 10.265, 4.168)),
    sink=dict(low=(-0.01, -0.745, 0.094, 91.729, 15.038, 8.161), rest=(0.07, -0.7, 0.002, 90.711, 1.174, 6.178)))
def fit(which):
    """for each step: the pose nearest to what is wanted that leaves 4 mm round it on every table"""
    import time
    L = []; t0 = time.time()
    for l, w, h in TABLES[:6]: more, arms = table(l, w, h); L.append(inside(more, arms))
    T = dict(low=merge([L[0], L[3]]), rest=merge(L[1:3] + L[4:6])); A = arms[0]; a = A['arm']; S = Skin(A); q = g.grips('spiral', a, WANT); print(f'{time.time() - t0:.0f} s', flush=True); sc = np.array((.2, .2, .2, 25, 15, 15))
    for name, (grip_, want0, free, *fist) in SEARCH.items():
        if [x for x in which if x in SEARCH] and name not in which: continue
        for n, t in T.items():
            if (n == 'rest' and 'low' in which) or (n == 'low' and 'rest' in which): continue
            want = want0
            if n == 'low': want = LOW.get(name, want)
            rnd = np.random.default_rng(1); want_, free_ = np.array(want, float), np.array(free, float); t1 = time.time(); best = None
            def score(c, every=1): P = S.at(pose(a, q[grip_], c[:3], *c[3:], *fist)); r = room(P, t, every); return 60 * min(0, r - .06) + 8 * min(0, WIDE - .02 - through(P)) - .12 * (((c - want_) / sc) ** 2).sum() - .03 * max(0, a.bend - 45) - .5 * over(P, t), r
            tops = [(score(want_)[0], want_)] + [(score(c)[0], c) for c in (want_ + free_ * rnd.normal(0, 1, (36, 6)))]; tops.sort(key=lambda x: -x[0])
            for v, c in tops[:3]:
                w = .5
                while w > .04 and time.time() - t1 < 6:
                    hit = 0
                    for _ in range(12):
                        d = c + free_ * rnd.normal(0, w, 6) * (rnd.random(6) < .6); u = score(d)[0]
                        if u > v: v, c, hit = u, d, hit + 1
                    if hit < 2: w *= .6
                if best is None or v > best[0]: best = (v, c)
            c = best[1]; P = S.at(pose(a, q[grip_], c[:3], *c[3:], *fist)); print(f'{name:6} {n:6}', [round(float(x), 2) for x in c[:3]], [round(float(x)) for x in c[3:]], 'room %.1f mm, through %.2f, top %.2f, wrist bent %.0f, score %.2f' % (room(P, t) * 100, through(P), P[:, 2].max(), a.bend, best[0]), flush=True); print('   ', name, n, tuple(round(float(x), 3) for x in c), flush=True)
def stub(A):
    """the low stones (under 1.5 cm) that stand where the rock splits: it is that rock, so they are left out"""
    import bmesh, build as b
    inv = np.linalg.inv(A['G']); n = 0
    for o in [o for o in b.col('map').objects if o.type == 'MESH' and o.name.split('.')[1] == 'stone']:
        m = bmesh.new(); m.from_mesh(o.data); M = inv @ np.array(o.matrix_world); m.verts.ensure_lookup_table(); P = np.array([v.co for v in m.verts]) @ M[:3, :3].T + M[:3, 3]; out = [f for f in m.faces for p in [P[[v.index for v in f.verts]]] if .015 < p[:, 2].max() < .15 and np.linalg.norm(p[:, :2].mean(0) - HOLE[:2]) < .8 and np.linalg.norm(p[:, :2], axis=1).max() > .36]      # (not the screw's own foot)
        if out: n += len(out); bmesh.ops.delete(m, geom=out, context='FACES'); m.to_mesh(o.data)
        m.free()
    return n
def mix(x, y, u): return [p + (r_ - p) * u for p, r_ in zip([*x, *[0] * (6 - len(x))], [*y, *[0] * (6 - len(y))])]
def between(x, y, u):
    """a key between the keys x and y: (the ball's place and the hand's turn, the grip's ball, the bends)"""
    return mix(x[0], y[0], u), mix(x[1], y[1], u)[:3], {n: mix(x[2].get(n, ()), y[2].get(n, ()), u)[:5 if n == 'thumb' else 4] for n in {*x[2], *y[2]}}
def posed(a, k): return pose(a, dict(c=k[1], g=k[2]), k[0][:3], *k[0][3:])
def keys(q, kind):
    """the whole way: a key for each step, and those between them where it cannot go straight -> [(step or None, key)]"""
    hid = ((.10, -.95, -1.6, 0, 0, 0), q['carry']['c'], FIST); st = [hid] + [(FOUND[n][kind], q[v[0]]['c'], (*v[3:], q[v[0]]['g'])[0]) for n, v in SEARCH.items()] + [hid]; out = [(1, hid)]
    for i, (x, y) in enumerate(zip(st, st[1:])):
        via = VIA[kind].get(i + 1, ()); out += [(None, (c, *between(x, y, (j + 1) / (len(via) + 1))[1:])) for j, c in enumerate(via)] + [(i + 2, y)]
    return out
def free(S, a, t, x, y, n=9, every=1, ball_=False):
    """the least room on the way from key x to key y"""
    m = 9
    for u in np.linspace(0, 1, n):
        k = between(x, y, u); T = posed(a, k); P = S.at(T); OVER.append(over(P, t) if every == 1 else 0); m = min(m, room(P, t, every), 9 if not ball_ or (d := t.find_nearest(on(T['hand'], np.array(k[1])))[3]) is None else d - .15)
        if m < 1e-4: break
    return m
def ways(l, w, h):
    """is it also free on its way from each step to the next one, with the boulder in it?"""
    more, arms = table(l, w, h); A = arms[0]; a = A['arm']; S = Skin(A); q = g.grips('spiral', a, WANT); stub(A); t = merge([inside(more, [A])]); K = keys(q, 'low' if h < .8 else 'rest'); say, at = [], 1; m = 9
    for (_, x), (i, y) in zip(K, K[1:]):
        m = min(m, free(S, a, t, x, y, 13, 1, at in (4, 5, 6)))
        if i: say.append(f'{at}-{i}: {"free" if m > 8 else "%.1f" % (m * 100)}'); at, m = i, 9
    print(f'{l} x {w}, {h}: room on the way (mm):', ', '.join(say), '; points over a road, at most', max(OVER), flush=True); OVER.clear()
def via(which):
    """for `kind leg`: the keys between two steps with which it touches nothing on any table"""
    import time
    kind, legs = which[0], [int(x) for x in which[1:]]; L = []; 
    for l, w, h in [T for T in TABLES[:6] if (T[2] < .8) == (kind == 'low')]: more, arms = table(l, w, h); stub(arms[0]); L.append(inside(more, arms))
    t = merge(L); A = arms[0]; a = A['arm']; S = Skin(A); q = g.grips('spiral', a, WANT); K = [k for k in keys(q, kind) if k[0]]; rnd = np.random.default_rng(2); scale = np.array((.12, .12, .12, 18, 10, 8))
    for i in legs:
        x, y = K[i - 1][1], K[i][1]; best = None; t0 = time.time(); n = {6: 3 if kind == 'low' else 2}.get(i, 1); ball_ = i in (4, 5, 6)
        c0 = np.array([mix(x[0], y[0], (j + 1) / (n + 1)) for j in range(n)]); c0[:, 1] -= .12; c0[:, 2] -= .30 * (kind == 'low' and i == 6)      # (under the hanging rock it goes round low, half in its hole)
        if len(VIA[kind].get(i, ())) == n: c0 = np.array(VIA[kind][i])
        def score(C, e=5):
            ks = [x] + [(tuple(c), *between(x, y, (j + 1) / (n + 1))[1:]) for j, c in enumerate(C)] + [y]; r = [min(.035, free(S, a, t, p, s_, 6, e, ball_)) for p, s_ in zip(ks, ks[1:])]; V_ = [S.at(posed(a, k)) for k in ks[1:-1]]; hole = max(map(through, V_)); return 100 * min(r) - .5 * sum(over(p, t) for p in V_) + 20 * sum(r) - 6 * max(0, hole - .64) - .10 * (((C - c0) / scale) ** 2).sum()
        while time.time() - t0 < 48 / len(legs):
            w = 0 if best is None else rnd.choice((.25, .6, 1.2)) if best[0] > 0 else 1.6; C = (c0 if best is None or w > 1.5 else best[1]) + w * scale * rnd.normal(0, 1, (n, 6)); v = score(C)
            if best is None or v > best[0]: best = (v, C)
        ks = [x] + [(tuple(c), *between(x, y, (j + 1) / (n + 1))[1:]) for j, c in enumerate(best[1])] + [y]
        print(kind, i, 'room %.1f mm' % (100 * min(free(S, a, t, p, s_, 13, 1, ball_) for p, s_ in zip(ks, ks[1:]))), 'score %.1f' % best[0], tuple(tuple(round(float(v), 3) for v in c) for c in best[1]), flush=True)
OVER = []
VIA = dict(low={1: ((.269, -1.031, -.584, 5.29, .754, -3.433),), 2: ((.427, -.796, .321, 22.359, 9.335, 1.579),), 3: ((.302, -.938, .312, -5.107, 6.958, -12.211),), 6: ((.32, -.875, .532, 15.207, -10.038, -27.781), (.3, -.693, .292, 72.732, -17.367, 6.891), (.194, -.627, .159, 73.732, 7.372, -10.817))},
           rest={3: ((.382, -1.123, .724, -6.443, 17.672, -5.496),), 6: ((.357, -.884, 1.128, 15.938, 9.402, -5.492), (.11, -.868, .94, 82.268, -11.092, .041))})
# step: (grip, what is wanted: the ball's place, palm's way, fingers' lean, roll; how far each may be from it; the fingers, if they hold nothing)
FIST = dict(index=(.03, .35, .5, .2), middle=(0, .3, .45, .2), ring=(-.03, .4, .5, .25), little=(-.05, .5, .55, .3), thumb=(0, 0, 0, .25, .2))
SEARCH = dict(
    rise=('lump', (.44, -1.0, .72, -12, 6, 0), (.12, .12, .05, 20, 8, 5), FIST),
    scoop=('scoop', (.43, -.97, .23, 0, 28, 0), (.15, .15, .0, 20, 12, 5)),
    show=('lump', (.30, -1.02, 1.24, -14, 14, 0), (.15, .15, .15, 20, 10, 6)),
    draw=('draw', (.30, -1.02, 1.24, -14, 14, 0), (.15, .15, .15, 20, 10, 6)),
    blow=('carry', (.30, -1.02, 1.28, -26, 10, 0), (.15, .15, .15, 20, 10, 6)),
    set=('carry', (-.13, -.52, .60, 62, 5, 0), (.05, .012, .03, 10, 10, 10)),
    sink=('carry', (.10, -.70, .08, 90, 5, 0), (.1, .1, .03, 20, 8, 5), FIST))

# on a low course the mountain hangs 13 to 19 cm over the grass there: the hand stays deeper in the rock
LOW = dict(rise=(.40, -.90, .50, 0, 6, 0), scoop=(.40, -.80, .23, 15, 30, 0), show=(.38, -.96, 1.0, -5, 14, 0), draw=(.35, -.90, .80, 0, 6, -8), blow=(.35, -.88, .85, -8, 4, -8))
# ---- the rock it sleeps under: a low dome of broken stones, dark below, with a rune on one of them
OUT = np.array(((-.66, -1.02), (-.60, -1.36), (-.36, -1.58), (.02, -1.62), (.36, -1.52), (.55, -1.24), (.57, -.92), (.44, -.62), (.20, -.45), (-.12, -.42), (-.42, -.50), (-.60, -.74)))
IN = np.array(((-.36, -.98), (-.24, -1.28), (.04, -1.34), (.28, -1.16), (.26, -.84), (.02, -.66), (-.24, -.74)))
STONES = [[OUT[0], OUT[1], IN[1], IN[0]], [OUT[1], OUT[2], OUT[3], IN[2], IN[1]], [OUT[3], OUT[4], IN[3], IN[2]], [OUT[4], OUT[5], OUT[6], IN[4], IN[3]], [OUT[6], OUT[7], OUT[8], IN[5], IN[4]], [OUT[8], OUT[9], IN[5]], [OUT[9], OUT[10], IN[6], IN[5]], [OUT[10], OUT[11], OUT[0], IN[0], IN[6]],
          [IN[0], IN[1], V(-.02, -1.0)], [IN[1], IN[2], IN[3], V(-.02, -1.0)], [IN[3], IN[4], V(-.02, -1.0)], [IN[4], IN[5], IN[6], V(-.02, -1.0)], [IN[6], IN[0], V(-.02, -1.0)]]
RUNE_ON, EDGE = 1, 8                                                                                     # (the rune is on the second stone, which faces who looks in; the first eight are the rim, the others the middle)
def stone(name, poly, seed):
    """one of them: a thick shard with its cracked edges, moss on what looks up. Its middle is its origin"""
    import bpy, build as b
    from mathutils import noise, Vector
    c = np.mean(poly, 0); Q = []; n = len(poly)
    for i in range(n):                                                                                   # (its edge: a little in from its neighbours', and not straight)
        p, e = np.array(poly[i]), np.array(poly[(i + 1) % n]); m = max(2, int(np.linalg.norm(e - p) / .05))
        for j in range(m): x = p + (e - p) * j / m; w = noise.noise_vector(Vector((x[0] * 6, x[1] * 6, 3))); Q.append(x + np.array(w[:2]) * .035)
    Q = np.array(Q); d = Q - c; Q = c + d * (1 - .014 / np.maximum(.1, np.linalg.norm(d, axis=1)))[:, None]; H = lambda x: .035 + .06 * max(0, 1 - ((x[0] - HOLE[0]) / .62) ** 2 * .8 - ((x[1] - HOLE[1]) / .62) ** 2 * .8) + .022 * noise.noise(Vector((x[0] * 5, x[1] * 5, seed)))
    P, F, moss = [], [], []; m = len(Q); rings = (1, .93, .75, .5, .25)
    for z in (-.10, None): P += [(*(q - c), z if z is not None else H(q) - .02) for q in Q]
    for r in rings[1:]: P += [(*(x - c), H(x) + .012 * noise.noise(Vector((x[0] * 16, x[1] * 16, 1)))) for q in Q for x in [c + (q - c) * r]]
    P += [(0, 0, H(c)), (0, 0, -.10)]; k = len(P) - 2
    for r in range(5): F += [(r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i) for i in range(m)]
    F += [(5 * m + i, 5 * m + (i + 1) % m, k) for i in range(m)] + [((i + 1) % m, i, k + 1) for i in range(m)]
    o = b.obj(name, P, F, None, 'map'); m_ = bpy.data.materials.get('shard')
    if not m_:
        m_ = b.mat('shard', (.23, .225, .205), .9, noise=(.13, .13, .12), bump=.8, bscale=12); N, L = m_.node_tree.nodes, m_.node_tree.links; pr = next(x for x in N if x.type == 'BSDF_PRINCIPLED'); was = pr.inputs['Base Color'].links[0].from_socket; t, at_, n1, ad, mr, n2, g1, mx = (N.new('ShaderNode' + x) for x in ('TexCoord', 'VertexColor', 'TexNoise', 'Math', 'MapRange', 'TexNoise', 'ValToRGB', 'Mix')); at_.layer_name = 'moss'
        n1.inputs['Scale'].default_value, n2.inputs['Scale'].default_value = 9, 26; mx.data_type = 'RGBA'; mr.inputs[1].default_value, mr.inputs[2].default_value = .98, 1.06; g1.color_ramp.elements[0].color, g1.color_ramp.elements[1].color = (.035, .09, .014, 1), (.10, .20, .035, 1); L.new(t.outputs['Object'], n1.inputs['Vector']); L.new(t.outputs['Object'], n2.inputs['Vector']); L.new(at_.outputs[0], ad.inputs[0]); L.new(n1.outputs[0], ad.inputs[1]); L.new(ad.outputs[0], mr.inputs[0]); L.new(n2.outputs[0], g1.inputs[0]); L.new(mr.outputs[0], mx.inputs[0]); L.new(was, mx.inputs[6]); L.new(g1.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], pr.inputs['Base Color'])
    o.data.materials.clear(); o.data.materials.append(m_); C = o.data.color_attributes.new('moss', 'FLOAT_COLOR', 'POINT')
    for i, (v, w) in enumerate(zip(P, C.data)): x = np.array(v) + (*c, 0); y = 0 if i < m or i == len(P) - 1 else .5 + .9 * noise.noise(Vector((x[0] * 3.6, x[1] * 3.6, 7))) - (.22 if seed == RUNE_ON else 0) - (.12 if m <= i < 2 * m else 0); w.color = (y, y, y, 1)
    o['mid'] = [float(c[0]), float(c[1])]; return o, H
def rune(o, H, side):
    """its side's rune on that stone, in its side's light"""
    import bpy, build as b
    c = np.array(o['mid']); P, F = [], []; at = c + (.06, .02)
    for x0, y0, x1, y1 in b.RUNES[(0, 3)[side]]:
        p, e = np.array((x0, y0 - 11)) * .0125, np.array((x1, y1 - 11)) * .0125; n = np.array((-(e - p)[1], (e - p)[0])); n = n / np.linalg.norm(n) * .0125; m = 8
        for j in range(m + 1): x = p + (e - p) * j / m; k = len(P); P += [(*(at + x + s_ * n - c), H(at + x + s_ * n) + .016) for s_ in (-1, 1)]; F += [(k, k + 1, k + 3, k + 2)] if j < m else []
    r = b.obj(o.name + '.rune', P, F, bpy.data.materials['glow_' + ('orange', 'blue')[side]], 'map'); b.colour(r, [1.0] * len(P)); r.parent = o; return r
def rock(A, k):
    """the rock over side k's hand, shut; -> its stones"""
    import bpy, build as b
    from mathutils import Matrix
    G = Matrix(A['G'].tolist()); d = b.obj(f'map.hole.{k}', [(*(HOLE[:2] + (np.array(q) - HOLE[:2]) * .97), .03) for q in OUT], [tuple(range(len(OUT)))], b.M('dark'), 'map'); d.matrix_world = G; out = []
    for i, q in enumerate(STONES): o, H = stone(f'map.shard{k}.{i}', q, i); o.matrix_world = G @ Matrix.Translation((*o['mid'], 0)); out.append(o); i == RUNE_ON and rune(o, H, k)
    return out
def local(o): return np.array([v.co for v in o.data.vertices])
def opened(A, stones, arm, solid, frame, seed, used=1.0):
    """the stones pushed aside by the arm that comes through (its points and faces `arm`, seen from the screw): each one the least it has to tilt and slide so that it touches neither the arm, nor the map, nor another one. used: of the middle ones, how many still lie about"""
    from mathutils import Matrix
    from mathutils.bvhtree import BVHTree
    G = Matrix(A['G'].tolist()); rnd = random.Random(seed); T = [BVHTree.FromPolygons(*arm), solid]; say = []
    for i, o in enumerate(stones):
        P = local(o); F = [tuple(p.vertices) for p in o.data.polygons]; c = V(*o['mid'], 0); d = unit(c - HOLE); far = max((P @ d).max(), .1); rim = i < EDGE; put = None
        ways = [(math.radians(t), s, u) for s in (0, .04, .08, .13, .18, .24) for t in (8, 18, 28, 38, 50, 62, 74) for u in ((0,) if rim else (0,))] if rim else []
        if not rim and i - EDGE < used * 5: ways = [(rnd.uniform(-.7, .7), rnd.uniform(.62, 1.05), rnd.uniform(0, 6.283)) for _ in range(160)]
        for t, s, u in ways:
            if rim: M = Matrix.Translation(c + d * (far + s)) @ Matrix(g.about(np.cross(d, (0, 0, 1)), -t).tolist()).to_4x4() @ Matrix.Translation(V(0, 0, .02) - d * far)
            else: q = HOLE + V(math.cos(u), math.sin(u), 0) * s; M = Matrix.Translation((q[0], q[1], .13)) @ Matrix.Rotation(u * 3, 4, 'Z') @ Matrix.Rotation(t, 4, 'X')
            X = [M @ __import__('mathutils').Vector(p) for p in P]; top = max(x.z for x in X)
            if not rim: M = Matrix.Translation((0, 0, -min(x.z for x in X) - .015)) @ M; X = [M @ __import__('mathutils').Vector(p) for p in P]
            t_ = BVHTree.FromPolygons(X, F); up = [f for f in F if min(X[j].z for j in f) > .02]
            hit = [j for j, q in enumerate(T) if (BVHTree.FromPolygons(X, up) if j == 1 and up else t_).overlap(q)]      # (under the grass nothing is in its way)
            if hit: continue
            put = M; T.append(t_); break
        o.matrix_world = G @ (put if put is not None else Matrix.Translation((c[0], c[1], -.5))); say.append('-' if put is None else ('%.0f' % math.degrees(t) if rim else 'o'))
    return say
def key(o, frame): [o.keyframe_insert(x, frame=frame) for x in ('location', 'rotation_quaternion' if o.rotation_mode == 'QUATERNION' else 'rotation_euler')]
def steps(l, w, h, which=(), tag='', blue=True, save=False):
    """the map with both hands, all eight steps, one a frame: measured, and drawn"""
    import bpy, build as b
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    more, arms = table(l, w, h); a = arms[0]['arm']; m = b.col('map'); [stub(A) for A in arms]; q = g.grips('spiral', a, WANT); kind = 'low' if h < .8 else 'rest'; S = Skin(arms[0]); I = [inside(more, [A]) for A in arms]; solid = [merge([i]) for i in I]; F = [tuple(p.vertices) for p in arms[0]['mesh'].data.polygons]
    def at(n): c = FOUND[n][kind]; return pose(a, q[SEARCH[n][0]], c[:3], *c[3:], *SEARCH[n][3:])
    hidden = pose(a, q['carry'], (.10, -.95, -1.6), 0, 0, 0, FIST); P_ = {1: hidden, 2: at('rise'), 3: at('scoop'), 4: at('show'), 5: at('draw'), 6: at('blow'), 7: at('set'), 8: at('sink')}
    # pines that stand where the hand works are left out
    inv = [np.linalg.inv(A['G']) for A in arms]; gone = 0; pts = np.concatenate([p[p[:, 2] > .02] for n, T in P_.items() if n > 1 for p in [S.at(T)]])
    for o in [o for o in m.objects if o.name.startswith('map.pine.')]:
        for v in inv:
            p = on(v, o.location); r = .32 * o.scale[0]; high = 1.0 * o.scale[0]
            if np.linalg.norm(p[:2] - HOLE[:2]) < (.95 if l < 2 else 1.25) + r * .5 or (np.linalg.norm(pts[pts[:, 2] < high + .05][:, :2] - p[:2], axis=1).min() < r + .03): bpy.data.objects.remove(o); gone += 1; break
    print(f'{l} x {w}, height {h}: {gone} pines left out', flush=True); rocks_ = [rock(A, k) for k, A in enumerate(arms)]; rest_ = [[x.matrix_world.copy() for x in R] for R in rocks_]
    s = more['screws'][0]; turn0 = s['at'] - math.atan2(arms[0]['G'][1, 0], arms[0]['G'][0, 0]); z0, pitch = s['z0'] * 10, s['pitch'] * 10; ride = lambda up, back=0.0: V(.199 * math.cos(turn0 + back), .199 * math.sin(turn0 + back), z0 + up + pitch * back / (2 * math.pi) + .15); D = V(math.cos(turn0), math.sin(turn0), 0)
    sun = [bpy.data.lights.new('lamp', 'SPOT') for _ in arms]
    for A, lamp in zip(arms, sun): lamp.energy = (220 if h > .8 else 110) * (1 if l < 2 else 1.6); lamp.shadow_soft_size = .25; lamp.spot_size = math.radians(56); lamp.spot_blend = .5; o = bpy.data.objects.new('lamp', lamp); o.location = on(A['G'], (-.05, -3.1, 1.5 if h > .8 else .7) if l < 2 else (.9, -3.0, 1.6)); o.rotation_euler = (Vector(on(A['G'], (.1, -.8, .8))) - o.location).to_track_quat('-Z', 'Y').to_euler(); m.objects.link(o)      # (only for the pictures: it is dark in there)
    AIR = ((-1.05, -1.42, .95), (-.40, -1.42, 1.1), None) if l < 2 else ((-.3, -3.4, .55), (-.1, -1.9, 1.0), None)      # (the sleeping giant's breath, from its mouth to the hand)
    for A in arms: lamp = bpy.data.lights.new('lamp2', 'POINT'); lamp.energy = 9; lamp.shadow_soft_size = .15; o = bpy.data.objects.new('lamp2', lamp); o.location = on(A['G'], (.72, -.16, 1.12)); m.objects.link(o); only_on(7, [o])
    for i in range(1, 9):
        if which and i not in which: continue
        T = P_[i]; say = []
        for k, A in enumerate(arms):
            bent(A, T, i); own = []; G = A['G']; w_ = lambda p: on(G, p); X = S.at(T); turned = lambda R: G[:3, :3] @ R; name = f'{i}.{k}'; ball_ = lambda gr: on(T['hand'], q[gr]['c'])
            if i in (1, 8) and i == 1: [setattr(o, 'matrix_world', r) for o, r in zip(rocks_[k], rest_[k])]
            else: say.append(' '.join(opened(A, rocks_[k], (X.tolist(), F), solid[k], i, 5, (1, 1, .4, .4, .4, .4, .4, 1)[i - 1])))
            [key(o, i) for o in rocks_[k]]; flat = BVHTree.FromPolygons([Vector(w_(v)) for v in ((-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0))], [(0, 1, 2, 3)])
            if i == 2: own += rubble(f'bits{name}', w_(V(*HOLE[:2], .85)), 30, .55, .035, 4 + k, up=.55) + rubble(f'low{name}', w_(HOLE), 40, .85, .045, 8 + k, flat)
            if i == 3: c = ball_('scoop'); own += [ball(f'lump{name}', w_(c), .165, .55, None, 3, parts=3)] + rubble(f'bits{name}', w_(c * (1, 1, 0) + V(.03, -.05, 0)), 46, .36, .055, 5, flat) + rubble(f'far{name}', w_(HOLE), 40, .85, .04, 8 + k, flat)
            if i in (4, 5, 6, 7): own += rubble(f'far{name}', w_(HOLE), 44, .85, .042, 8 + k, flat)
            if i == 4: c = ball_('lump'); own += [ball(f'lump{name}', w_(c), .147, .20, None, 7, parts=4)] + rubble(f'bits{name}', w_(c - V(0, 0, .36)), 12, .2, .028, 9, up=.2)
            if i == 5:
                roll = w_(ball_('draw')); tip = w_(on(T['index3'], a.bones['index3'][2])); d = unit(tip - roll); x = unit(np.cross(V(0, 0, 1), d)); f2 = math.sin(.42) * d + math.cos(.42) * unit(np.cross(d, x)); pole = f2; e1 = unit(d - pole * (d @ pole)); u0 = 3.1; e2 = np.cross(pole, e1); Xx = e1 * math.cos(u0) - e2 * math.sin(u0); see = unit(w_(V(1.0, -6, 1.6)) - roll); side_ = lambda e: (math.cos(u0 + e) * Xx + math.sin(u0 + e) * np.cross(pole, Xx)) @ see
                own += [boulder(f'boulder{name}', roll, k, more['marble'], lit=((u0, u0 + 2.2) if side_(.8) > side_(-.8) else (u0 - 2.2, u0), (0, 9)), turn_=np.stack([Xx, np.cross(pole, Xx), pole], 1))]; g.glow_tip(A, ('orange', 'blue')[k], i)
                q_ = bpy.data.lights.new('spark', 'POINT'); q_.color = ((1, .35, .05), (.1, .4, 1))[k]; q_.energy = .5; q_.shadow_soft_size = .05; o = bpy.data.objects.new('spark', q_); o.location = tip + d * .05 + see * .12; m.objects.link(o); own.append(o)
            if i == 6: c = ball_('carry'); own += [boulder(f'boulder{name}', w_(c), k, more['marble'], turn_=about((1, .3, .2), .9))] + [o for j, (p, e) in enumerate(zip(AIR, AIR[1:])) for o in mist(f'breath{name}.{j}', w_(V(*p)), w_(V(*e) if e else c + V(-.2, -.1, 0)), 9, (.17, .13)[j], (.13, .08)[j], see=5, spread=.03)] + mist(f'dust{name}', w_(c + V(.17, .04, -.02)), w_(c + V(.35, .55, -.45)), 22, .06, .20, spread=.10) + rubble(f'grit{name}', w_(c + V(.28, .2, -.3)), 16, .2, .016, 3, up=.25)
            if i == 7: c = ball_('carry'); az = math.atan2(c[1], c[0]) % (2 * math.pi); back = (az - turn0) % (2 * math.pi); own += [boulder(f'boulder{name}', w_(c), k, more['marble'], turn_=about((1, .3, .2), .9)), ball(f'aim{name}', w_(ride(0)), .149, 0, material('ghost', (1, 1, 1), 1, .25, .25))] + dots(f'way{name}', np.array([w_(p) for p in [c + (ride(0, back) - c) * t for t in np.linspace(.6, 1, 5)] + [ride(0, back * t) for t in np.linspace(1, 0, 40)]]), .12, .016); say.append(f'the step there {back / 2 / math.pi * pitch * 10 + z0 * 10:.1f} cm high, the boulder {c[2] * 10 - 1.5:.1f}')
            if i == 8: own += [boulder(f'boulder{name}', w_(ride(pitch)), k, more['marble'], turn_=about((1, .3, .2), .9))] + rubble(f'far{name}', w_(HOLE), 30, .85, .04, 8 + k, flat)
            only_on(i, own); bpy.context.view_layer.update()
            loc = BVHTree.FromPolygons(X.tolist(), F); up = [f for f in F if min(X[j][2] for j in f) > .02]; over = BVHTree.FromPolygons(X.tolist(), up) if up else None; hits = len(over.overlap(solid[k])) if over else 0
            ones = [o for o in own if o.type == 'MESH' and o.name.startswith(('boulder', 'lump'))]
            Y = X[X[:, 2] > .02]; low = X[X[:, 2] < .1]; hole = float(np.abs(low[low[:, 2] > -.1][:, :2] - HOLE[:2]).max()) if i > 1 and ((low[:, 2] > -.1).any()) else 0
            below = [h_[0] for p in Y.tolist() if (h_ := solid[k].ray_cast(p, (0, 0, -1)))[0] and h_[0].z > .15]; under = f'{len(below)} points, up to {max(b_.z for b_ in below) * 10:.1f} cm high, {min(math.hypot(b_.x, b_.y) for b_ in below) * 10:.1f} to {max(math.hypot(b_.x, b_.y) for b_ in below) * 10:.1f} cm from the screw' if below else 'no'
            print(f'  step {i} side {k}: into the map {hits} faces; room {room(X, solid[k]) * 100:.1f} mm; {X[:, 2].max() * 10 if len(Y) else 0:.1f} cm high, wrist at {T["hand"][:3, :3] @ a.W @ [0, 0, 1] * 10 + T["hand"][2, 3] * 10:.1f} cm, bent {a.log.get(id(T), (0,))[0]:.0f}; hole {hole * 10:.1f} cm; over something {under}', '; '.join(say), flush=True); say = []
        for n, c in ({} if 'nopic' in sys.argv else CAMS(l, h, i)).items():
            for k in ((0, 1) if blue else (0,)): g.shot(f'{tag}{n}-{i}{"" if not k else "b"}.png', on(arms[k]['G'], c[0]), on(arms[k]['G'], c[1]), *c[2:])
        if 'wide' in sys.argv and i == 5:
            for n, c in WIDES(l, w, h).items(): g.shot(f'{tag}wide-{n}.png', *c)
    sc = b.scene(); sc.frame_start, sc.frame_end = 1, 8; sc.frame_set(4)
    if save: g.keep(save)
    if 'cut' in sys.argv: sc.frame_set(5); cut(l, w)
    return more, arms
def WIDES(l, w, h):
    k = l / 1.4; return dict(side=((-2.2 * k, -21 * k, 4.6 * k), (0, 0, 2.5), 38, (1700, 1000), 64), other=((2.2 * k, 21 * k, 4.6 * k), (0, 0, 2.5), 38, (1700, 1000), 64)) if l < 2 else dict(side=((-30, -5, 7), (0, 0, 2.6), 44, (1700, 1000), 64))
def cut(l, w, z=1.95):
    """the map sawn off above the hands, seen from above: the only way to see both at once"""
    import bpy, bmesh, build as b
    for o in list(b.col('map').objects):
        if o.type != 'MESH' or o.name.split('.')[1] in ('arm', 'bones', 'wood') or o.name.startswith(('arm_', 'boulder')): continue
        M = o.matrix_world.copy(); zs = [(M @ v.co).z for v in o.data.vertices]
        if not zs or max(zs) < z: continue
        o.data = o.data.copy(); m = bmesh.new(); m.from_mesh(o.data); inv = M.inverted(); at = inv @ __import__('mathutils').Vector((0, 0, z)); n = (M.to_3x3().transposed() @ __import__('mathutils').Vector((0, 0, 1))).normalized()
        r = bmesh.ops.bisect_plane(m, geom=m.verts[:] + m.edges[:] + m.faces[:], dist=1e-5, plane_co=at, plane_no=n, clear_outer=True); bmesh.ops.holes_fill(m, edges=[e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)], sides=40); m.to_mesh(o.data); m.free()
    k = l / 1.4; g.shot(f'cut-{l}.png', (-2.5 * k, -10 * k, 15.5 * k), (0, -.25, 0), 42, (1700, 1000), 72)
def CAMS(l, h, i):
    A = ((.02, -4.6, 1.5), (.06, -.8, .74), 50) if l < 2 else ((-.15, -5.0, 1.9), (.08, -.8, .75), 55)
    if h < .8: A = ((.02, -4.4, .8), (.08, -.8, .5), 56) if l < 2 else ((.35, -5.0, 1.1), (.1, -.8, .55), 60)
    if i == 3 and l < 2: A = ((A[0][0] + .3, -4.3, A[0][2] * .72), A[1], A[2])
    out = dict(a=(*A, (1200, 860), 64))
    if i == 7 and h > .8: out['c'] = ((.80, .10, .95), (-.02, -.50, .55), 23, (1200, 860), 64)
    return out

OPEN = dict(index=(.05, .05, .1, .05), middle=(0, .05, .1, .05), ring=(-.04, .1, .15, .05), little=(-.1, .15, .15, .05), thumb=(0, 0, 0, 0, 0))
CURL = dict(ring=(0, .7, 1.0, .5), little=(-.05, .8, 1.0, .5))
WANT = dict(lump=(.15, ['index', 'middle'], CURL, []), draw=(.15, ['middle', 'ring'], dict(little=(-.05, .9, 1.0, .5)), [('index', .004)]), carry=(.15, ['index', 'middle'], dict(ring=(0, .95, 1.1, .6), little=(-.05, 1.0, 1.1, .6)), []), scoop=(.22, ['index', 'middle', 'ring', 'little'], {}, []))

# ---- for the game: the arm and the rock over it as one light mesh (giant_hand_spiral.glb); how they move: ../giant-hand-spiral.js. Its places are the poses' own (from the screw's axis at the grass) + AT:
# there the arm, as it is shaped, lies 26 cm under the grass, where the page does not draw it
AT = V(.1, 4.0, 3.6); RADII = (.06, .09, .12, .15); arm_game = lambda: arm_rock((-2.9, 0, -1.1))      # (its elbow a little bent: the page works out how to bend it from there)
def light(poly, seed, step=.17, rings=(1, .74, .34)):
    """one stone of the rock (stone()) with few points: seen from its own middle -> middle, points, faces"""
    from mathutils import noise, Vector
    c = np.mean(poly, 0); Q = []; n = len(poly)
    for i in range(n):
        p, e = np.array(poly[i]), np.array(poly[(i + 1) % n]); m = max(1, round(np.linalg.norm(e - p) / step))
        for j in range(m): x = p + (e - p) * j / m; w = noise.noise_vector(Vector((x[0] * 6, x[1] * 6, 3))); Q.append(x + np.array(w[:2]) * .035)
    Q = np.array(Q); d = Q - c; Q = c + d * (1 - .014 / np.maximum(.1, np.linalg.norm(d, axis=1)))[:, None]; m = len(Q)
    H = lambda x: .035 + .06 * max(0, 1 - ((x[0] - HOLE[0]) / .62) ** 2 * .8 - ((x[1] - HOLE[1]) / .62) ** 2 * .8) + .022 * noise.noise(Vector((x[0] * 5, x[1] * 5, seed)))
    P = [(*(q - c), -.10) for q in Q] + [(*(c + (q - c) * r - c), H(c + (q - c) * r) - (.012 if r == 1 else 0)) for r in rings for q in Q] + [(0, 0, H(c)), (0, 0, -.10)]; k = len(P) - 2
    F = [(r * m + i, r * m + (i + 1) % m, (r + 1) * m + (i + 1) % m, (r + 1) * m + i) for r in range(len(rings)) for i in range(m)] + [(len(rings) * m + i, len(rings) * m + (i + 1) % m, k) for i in range(m)] + [((i + 1) % m, i, k + 1) for i in range(m)]
    return c, P, F, H
def rocks(a, T):
    """for limb(): the thirteen stones, the dark under them, and the two sides' runes, each on a bone of its own, shut"""
    import bpy, build as b
    out = []; put = lambda P, c=(0, 0): [tuple(np.array(p, float) + (*c, 0) + AT) for p in P]
    def high(o): b.adopt(o, 'high'); return o.name
    for i, q in enumerate(STONES):
        o, _ = stone(f'hi.stone{i}', q, i); o.location = V(*o['mid'], 0) + AT; c, P, F, H = light(q, i); out.append(dict(V=put(P, c), F=F, bone=f'stone{i}', highs=(high(o),)))
        if i == RUNE_ON:
            for k in (0, 1):
                P, F = [], []
                for x0, y0, x1, y1 in b.RUNES[(0, 3)[k]]:
                    p, e = np.array((x0, y0 - 11)) * .0125, np.array((x1, y1 - 11)) * .0125; n = np.array((-(e - p)[1], (e - p)[0])); n = n / np.linalg.norm(n) * .0125; at = c + (.06, .02)
                    for j in range(5): x = at + p + (e - p) * j / 4; z = len(P); P += [(*(x + s_ * n), H(x + s_ * n) + .022) for s_ in (1, -1)]; F += [(z, z + 1, z + 3, z + 2)] if j < 4 else []
                o = b.obj(f'hi.rune{k}', put(P), F, b.M('dark')); out.append(dict(V=put(P), F=F, bone=f'rune{k}', highs=(o.name,)))
    P = [(*(HOLE[:2] + (np.array(q) - HOLE[:2]) * .97), .03) for q in OUT]; F = [tuple(range(len(OUT)))]; o = b.obj('hi.dark', put(P), F, b.M('dark')); out.append(dict(V=put(P), F=F, bone='hole', highs=(o.name,)))
    return out
def game(what):
    import build as b
    g.ARMS['spiral'] = (arm_game, tuple(AT), 'rock')
    if 'limb' in what: g.limb('spiral', rocks)
    # (drawing, the thumb and the middle finger hold it: with the ring finger too, the thumb would have to go through the boulder to get there)
    b.use('spiral'); a = arm_game(); g.export_arm('spiral', a, g.grip_set(a, RADII, hold_=('middle',), curl=CURL, curl_draw=dict(ring=(.05, .62, .85, .45), little=(-.05, .9, 1.0, .5)), turn_=.24))

if __name__ == '__main__' and '--' in sys.argv:
    what, *rest_ = [x for x in sys.argv[sys.argv.index('--') + 1:] if not x.startswith('desk:')]
    os.makedirs(TMP, exist_ok=True)
    if what == 'look': look(*map(float, rest_))
    elif what == 'game': game(rest_)
    elif what == 'shape': shape()
    elif what == 'fit': fit(rest_)
    elif what == 'steps': steps(*map(float, rest_[:3]), [int(x) for x in rest_[3].split(',')] if len(rest_) > 3 and rest_[3] != 'all' else (), next((x[4:] for x in rest_ if x.startswith('tag=')), ''), blue='blue' in rest_, save='rock_hand_spiral.blend' if 'save' in rest_ else False)
    elif what == 'check':
        sys.argv.append('nopic')
        for i in rest_: ways(*TABLES[int(i)]); steps(*TABLES[int(i)])
    elif what == 'via': via(rest_)
    elif what == 'land': land_(rest_)
