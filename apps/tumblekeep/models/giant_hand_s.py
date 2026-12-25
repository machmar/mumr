# The S's giant and its own hand that makes the boulder, for the game (giant-hand.js, giant-hand-s.js): giant_hand_s.glb. Built on giant_hand.py, which has the arm, its bones and its bake.
#   py -3 desk.py --name gh-s blender giant_hand_s.py --get tmp/giant-hand/limb-s.blend giant_hand_s.glb -- limb export      the arm, what lies under it, the pines on it, their texture; then the .glb
#   py -3 desk.py --name gh-s blender giant_hand_s.py --file tmp/giant-hand/limb-s.blend --get giant_hand_s.glb -- export     only the .glb (its notes: the grips)
# It is always this arm that is drawn, also at rest. The map's own model (s.glb) stays as it is: `cut` says which of its giant's triangles are the old arm, the page leaves those out; under
# them, and as far round them as the old arm's shade is painted on the giant (SHADE), lies a patch of the body, on a bone that never moves ('still'); giant-hand-draw.js darkens it while the hand is there.
import os, sys, math, random, json, struct
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import giant_hand as gh
from giant_hand import V, unit, on

def arm_s():
    """as giant_hand.py's, but it is the giant's right hand: its thumb lies towards its head"""
    a = gh.Arm((-3.3, -2.9, .35), (-2.2, -3.1, .45), (-1.6, -2.4, .92), (.35, .9, 0), (0, 0, -1), (-.9, .35, 0)); a.cap('upper', a.S, a.E, .42, .36, .2); a.cap('fore', a.E, a.W, .34, .24, .15); a.open((-1.4, -2.2, .98), (.35, .9), left=True); a.root = None; return a
gh.ARMS['s'] = (arm_s, (-7, -3.5, 0), 'giant'); RADII = (.06, .09, .12, .15)
BOX = (-4.35, -.35, -3.62, -1.2, -.35, 1.75); ORIGIN = V(-7, -3.5, 0)

def fields(b):
    """the giant's body round the arm, with the old arm and without it, in the squares BOX"""
    was = b.X0, b.X1, b.Y0, b.Y1, b.Z0, b.Z1; b.X0, b.X1, b.Y0, b.Y1, b.Z0, b.Z1 = BOX; out = []
    for bare in (False, True):
        c = b.Clay(); cap, hand = c.cap, c.hand; arm = [(-3.3, -2.9, .35), (-2.2, -3.1, .45)]
        if bare: c.cap = lambda F, Q, p, *q, **k: None if tuple(p) in arm else cap(F, Q, p, *q, **k); c.hand = lambda at, to, sc=1.0: None if at == (-1.4, -2.2, .98) else hand(at, to, sc)
        b.s_giant(c, b.GIANTS['s']['head']); out.append(np.minimum(c.G, c.B))
    b.X0, b.X1, b.Y0, b.Y1, b.Z0, b.Z1 = was; return out
def value(F, P, h):
    """the field at these places"""
    c = np.clip((np.array(P) - V(BOX[0], BOX[2], BOX[4])) / h, 0, np.array(F.shape) - 1.001); k = c.astype(int); f = c - k; out = 0
    for i in (0, 1):
        for j in (0, 1):
            for l in (0, 1): out = out + F[k[:, 0] + i, k[:, 1] + j, k[:, 2] + l] * np.abs(1 - i - f[:, 0]) * np.abs(1 - j - f[:, 1]) * np.abs(1 - l - f[:, 2])
    return out
def old_giant():
    """the map's giant as the page has it: its points (build.py's places) and triangles, in the .glb's own order"""
    w = open(os.path.join(HERE, 's.glb'), 'rb').read(); n = struct.unpack('<I', w[12:16])[0]; J = json.loads(w[20:20 + n]); d = w[28 + n:]; m = J['meshes'][next(q for q in J['nodes'] if q['name'] == 'giant')['mesh']]['primitives'][0]
    def typed(i, t, k): A = J['accessors'][i]; v = J['bufferViews'][A['bufferView']]; at = v.get('byteOffset', 0) + A.get('byteOffset', 0); return np.frombuffer(d, t, A['count'] * k, at).reshape(-1, k)
    p = typed(m['attributes']['POSITION'], np.float32, 3).astype(float); i = typed(m['indices'], np.uint32 if J['accessors'][m['indices']]['componentType'] == 5125 else np.uint16, 1).reshape(-1, 3); return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1) * 10 + ORIGIN, i.astype(int)
def pines_on(a):
    """the giant's pines that stand on this arm: [x, y, z (metres, as in giants.js), height, turn]"""
    t = open(os.path.join(HERE, 'giants.js'), encoding='utf8').read(); t = t[t.index('\n  s: ') if '\n  s: ' in t else t.index('s:'):]; P = json.loads(t[t.index('pines'):].split(':', 1)[1].strip()[:t[t.index('pines'):].split(':', 1)[1].strip().index(']]') + 2]); out = []
    for q in P:
        p = V(*q[:3]) * 10 + ORIGIN; d = min((lambda r: r[0] - s[4] - (s[5] - s[4]) * r[1])(gh.seg(p, s[2], s[3])) for s in a.shapes if s[1] == 'cap' and s[0] in ('upper', 'fore'))
        if d < .05 and p[2] > .3: out.append(q)
    return out
CUT, SHADE = .02, .55
def off_arm(a, P):
    """how far these places are from the resting hand and forearm"""
    P = np.array(P, float); d = np.full(len(P), 9.)
    for bone, kind, *q in a.shapes:
        if bone == 'upper': continue
        if kind == 'cap': p, e, ra, rb = q[0], q[1], q[2], q[3]; t = np.clip(((P - p) @ (e - p)) / max((e - p) @ (e - p), 1e-9), 0, 1); d = np.minimum(d, np.linalg.norm(P - p - t[:, None] * (e - p), axis=1) - ra - (rb - ra) * t)
        elif kind == 'ell': ax, m, rr = q[0], q[1], np.array(q[2]); u = (P - m) @ ax; l = np.linalg.norm(u / rr, axis=1); d = np.minimum(d, (l - 1) * np.linalg.norm(u, axis=1) / np.maximum(l, 1e-6))
    return d
def off_ground(b):
    """the arm without the shade of the ground it lies on: it leaves it (giant-hand-draw.js gives it that shade while it lies there). The patch, in BOX, keeps its own"""
    folds, texels = b.folds, b.texels
    def up():
        if b.X0 == BOX[0]: return folds()
        b.Z0 += 9; b.texels = lambda: (lambda P, *q: (P + np.array((0, 0, 9.)), *q))(*texels())
        try: return folds()
        finally: b.Z0 -= 9; b.texels = texels
    b.folds = up
def extra(a, T):
    import bpy, bmesh, build as b
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    off_ground(b); full, bare = fields(b); was = b.X0, b.Y0, b.Z0; b.X0, b.Y0, b.Z0 = BOX[0], BOX[2], BOX[4]; o = b.voxels(bare, 'hi.body', b.M('giant'), 'high'); b.X0, b.Y0, b.Z0 = was; plain = o.data.copy()
    for sc, st in ((.45, .035), (.12, .016)): t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = sc; m = o.modifiers.new('d', 'DISPLACE'); m.texture = t; m.strength = st; m.mid_level = .5; m.texture_coords = 'GLOBAL'
    # what lay under the old arm, and a little more: thinned, its rim sunk under the skin that stays
    bm = bmesh.new(); bm.from_mesh(plain); co = np.array([v.co for v in bm.verts]); f = value(full, co, b.H); near = value(bare, co, b.H); inside = ((f < -.006) | (off_arm(a, co) < SHADE)) & (co[:, 0] > BOX[0] + .05) & (co[:, 1] > -3.44) & (co[:, 2] > -.03)
    for _ in range(7):
        grow = inside.copy()
        for e in bm.edges: i, j = e.verts[0].index, e.verts[1].index; grow[i] |= inside[j]; grow[j] |= inside[i]
        inside = grow
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not inside[v.index]], context='VERTS'); me = bpy.data.meshes.new('patch'); bm.to_mesh(me); bm.free(); l = bpy.data.objects.new('lo.patch0', me); b.col('low').objects.link(l); n = sum(len(p.vertices) - 2 for p in me.polygons); m = l.modifiers.new('thin', 'DECIMATE'); m.ratio = 1000 / n; m.use_collapse_triangulate = True
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(l.evaluated_get(bpy.context.evaluated_depsgraph_get())); PV = np.array([v.co for v in me.vertices]); PN = np.array([v.normal for v in me.vertices]); PF = [tuple(p.vertices) for p in me.polygons]; k = np.where(value(full, PV, b.H) < -.02, 0, np.clip((off_arm(a, PV) - SHADE + .15) / .15, 0, 1)); PV -= PN * (k * .015)[:, None]; b.clear('lo.patch0')
    s = b.Soup('hi.under'); tr = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get()); r = random.Random(29)
    for _ in range(2600):                                                                                # (grass where moss is, as on the rest of the giant)
        x, y = r.uniform(BOX[0], BOX[1]), r.uniform(-3.4, BOX[3])
        if any(math.hypot(x - q[0], y - q[1]) < q[2] for q in b.NOW['bald']): continue
        p, n_, *_ = tr.ray_cast(Vector((x, y, 5)), Vector((0, 0, -1)))
        if p and p.z > .1 and n_.z > .75: b.tuft(s, r, x, y, p.z, .035)
    b.done(s); out = [dict(V=PV.tolist(), F=PF, bone='still', highs=('hi.body', 'hi.under'), field=(bare, BOX[0], BOX[2], BOX[4]))]
    # the pines on the arm, each as stiff as it is
    s = b.Soup('hi.ride'); PV, PF, like = [], [], []
    for x, y, z, h, t in pines_on(a):
        at = V(x, y, z) * 10 + ORIGIN
        for j, (v, F, _) in enumerate(b.pine(*at, h, t)):
            v = [Vector(p) for p in v]; mid = [sum((v[i] for i in q), Vector()) / len(q) - Vector(at) for q in F]; G = []
            for q, m_ in zip(F, mid): w = m_ - Vector((0, 0, .3)) if j < 3 else Vector((m_.x, m_.y, 0)); n_ = (v[q[1]] - v[q[0]]).cross(v[q[2]] - v[q[0]]); G.append(tuple(q) if n_.dot(w) >= 0 else tuple(q)[::-1])
            s.add(v, G, b.M('pine' if j < 3 else 'bark')); PF += [tuple(i + len(PV) for i in q) for q in G]; PV += [tuple(p) for p in v]; like += [at] * len(v)
    b.done(s); out.append(dict(V=PV, F=PF, like=like, highs=('hi.ride',), ext=.02, ray=.06)); print('patch', len(out[0]['F']), 'triangles; pines', len(pines_on(a)), flush=True); return out
def cut(b, a):
    P, I = old_giant(); shade = (off_arm(a, P) < SHADE) & (P[:, 2] > .05) & (np.abs(value(fields(b)[1], P, b.H)) < .08); f = value(fields(b)[1], P, b.H); m = ((P > V(BOX[0], BOX[2], BOX[4])) & (P < V(BOX[1], BOX[3], BOX[5]))).all(1); f = np.where(m, f, 0); out = np.nonzero((f[I].max(1) > CUT) | shade[I].all(1))[0]; print('of the old giant', len(I), 'triangles, left out', len(out), flush=True); return out

if __name__ == '__main__':
    what = sys.argv[sys.argv.index('--') + 1:]
    import build as b
    if 'limb' in what: gh.limb('s', extra)
    if 'export' in what:
        b.use('s'); b.H = .015; a = arm_s(); gh.export_arm('s', a, gh.grip_set(a, RADII), cut=cut(b, a), pines=pines_on(a))
