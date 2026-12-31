# The fork: the giants' own hands, which carry the big plaza ('cradle' in build.py), made bendable, so that they can let go of it and make the boulders (the design doc, "The boulder is made by the
# giant's hand"). How they move: ../giant-hand-fork.js. The bones, the baking and the pictures are giant_hand.py's; new here: the shape as it is today down to its creases, a real palm (at rest it is
# hidden in the plaza's floor), and the file for the game.
#   py -3 desk.py --name gh-fork blender giant_hand_fork.py --get tmp/giant-hand-fork/limb-fork.blend -- limb                  the arm with its bones, light and baked
#   py -3 desk.py --name gh-fork blender giant_hand_fork.py --file fork.blend -- rest                                          at rest beside today's: how far off, and pictures of both
#   py -3 desk.py --name gh-fork blender giant_hand_fork.py --file tmp/giant-hand-fork/limb-fork.blend --get giant_hand_fork.glb -- export          the game's file
# Units and places are build.py's (1 = 10 cm); `o`: the middle of the plaza's long edge, at its floor's surface.
import os, sys, math, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import giant_hand as g
from giant_hand import V, unit, on
g.TMP = TMP = os.path.join(HERE, 'tmp', 'giant-hand-fork'); os.makedirs(TMP, exist_ok=True)
O = V(3.0, 1.2, 2.2)

old_arm = g.arm_fork
def arm_fork():
    a = old_arm(); P = lambda *q: O + V(*q); add = lambda bone, p, e, ra, rb=None, k=.06: a.shapes.append((bone, 'cap', P(*p), P(*e), ra, ra if rb is None else rb, k)); cut = lambda bone, p, e, ra, rb=None, k=.02: add(bone, p, e, -ra, -(ra if rb is None else rb), k)      # (a radius below 0 is taken away: see limb)
    # (build.py's own: the two sinews of its wrist, a crease at each joint, the gaps between the knuckles)
    for d in (-.07, .08): add('hand', (-1.18 + d, -.10 - d, -.29), (-1.26 + d, -.206 - d, -.365), .035, .036); add('fore', (-1.26 + d, -.206 - d, -.365), (-1.66 + d, -.74 - d, -.74), .036, .045)
    for i in range(4):
        y, q, l = (-.055, .145, .335, .50)[i], (-.47, -.42, -.45, -.54)[i], (-.03, -.012, -.02, -.10)[i]; m = (q + l) / 2 + .02; n = ('index', 'middle', 'ring', 'little')[i]
        for x, b in ((q + .02, n + '1'), (m + .01, n + '2'), ((m + l) / 2 - .02, n + '2')): cut(b, (x, y - .09, -.335), (x, y + .09, -.335), .022, k=.025)
        # new, on the side that lies against the floor: the same joints from inside
        for x, b in ((q + .03, n + '1'), (m, n + '2')): cut(b, (x, y - .07, -.085), (x, y + .07, -.085), .018, k=.025)
    cut('thumb2', (-.575, -.30, -.01), (-.47, -.245, -.09), .024, k=.02)                                  # (the notch at the thumb's joint)
    # the palm: the balls of the thumb and of the little finger and the pads under the fingers stay, between them it is hollow, with its lines
    cut('hand', (-.84, .22, .135), (-.66, .20, .145), .20, .19, .10); cut('hand', (-.98, .20, .10), (-.84, .22, .10), .13, .15, .10)
    cut('hand', (-.98, .06, -.055), (-.74, .06, -.075), .016); cut('hand', (-.74, .06, -.075), (-.60, -.03, -.085), .016); cut('hand', (-.62, .44, -.085), (-.70, .02, -.085), .016)
    return a
def bind(a):
    """shaped with the index finger as it lies at rest and the others spread away from it, the thumb a little off: so nothing grows together, and bent back it is today's hand"""
    return g.fingers(a, g.still(), dict(index=(.03,), middle=(-.08,), ring=(-.19,), little=(-.31,), thumb=(0, TH * np.sign(np.cross(a.p, a.f) @ a.t), 0, 0, 0)))
TH = .22; g.bind = bind
PILLAR = V(-.9, 2.6, -.3)                                                                               # (the middle of its top, from O; the page moves it to where there is room: ../giant-hand-fork.js)
def pillar(a, T):
    """the basalt column that comes up out of the ground and holds this giant's half of the plaza while its hand is away: on a bone of its own"""
    import build as b
    b.HC, b.FACE = O + V(-1.7, -.7, -.9), 0                                                             # (no deep shade of folds round the wrist, as build.py does for a head: its shallow hollows came out as dark smudges)
    R, TALL = .17, 1.5; x, y, z = O + PILLAR; ring = lambda r, h: [(x + r * math.cos(math.pi / 3 * k), y + r * math.sin(math.pi / 3 * k), z + h) for k in range(6)]; side = lambda i, j: [(i + k, i + (k + 1) % 6, j + (k + 1) % 6, j + k) for k in range(6)]
    s = b.Soup('hi.pillar'); s.add(ring(R * .97, -TALL - .1) + ring(R * .97, 0), [tuple(range(6, 12)), *side(0, 6)], b.M('basalt')); b.done(s, bevel=.022, seg=2)
    return [dict(V=ring(R, -TALL) + ring(R, -.02) + ring(R * .9, 0), F=[tuple(range(12, 18)), *side(0, 6), *side(6, 12)], bone='pillar', highs=('hi.pillar',))]
def limb():
    import build as b, desk_blender as d
    gpu = d.gpu
    def tufts(s): d.gpu = gpu; b.moss_tufts(); b.JOBS[b.SKIN] = [(lo, (*hi, 'hi.tufts'), *q) for lo, hi, *q in b.JOBS[b.SKIN]]; return gpu(s)      # (as build.py bakes the fork's giant: tufts in its moss)
    d.gpu = tufts; cap = b.Clay.cap; b.Clay.cap = lambda s, F, Q, p, e, ra, rb=None, k=.12, op='add': cap(s, F, Q, p, e, abs(ra), None if rb is None else abs(rb), k, 'cut' if ra < 0 else op); g.limb('fork', pillar)
g.arm_fork = arm_fork; g.ARMS['fork'] = (arm_fork, tuple(O), 'cradle'); g.TRIS['fork'] = 3000

def rest():
    """how far every point of today's hand that shows is from the new one, and the two from the same places"""
    import bpy
    from mathutils import Vector
    more, arms = g.world('fork'); m = __import__('build').col('map'); A = arms[0]
    for X in arms: g.bent(X, g.rest(X['arm']))
    was = json.load(open(os.path.join(TMP, 'today.json'))); T = g.tree(A['mesh']); G = A['G']; Q = np.array(was['p']).reshape(-1, 3) * 10; show = np.array([p for p in Q if p[1] < .005 or p[2] < -.11]); W = [on(G, O + p) for p in show]; off = np.array([T.find_nearest(Vector(p))[3] / A['s'] for p in W])
    print(f'today\'s points: {len(show)} that show; off the new one, mm: mean {off.mean() * 100:.2f}, 95 of 100 under {np.percentile(off, 95) * 100:.2f}, most {off.max() * 100:.2f} at {show[off.argmax()].round(2)}', flush=True)
    for lo, hi, n in ((-9, -1.26, 'forearm'), (-1.26, -.6, 'palm'), (-.6, 9, 'fingers')): k = (show[:, 0] >= lo) & (show[:, 0] < hi); t = show[:, 1] < -.03; print(' ', n, *(f'{w}: mean {off[k & z].mean() * 100:.2f}, 95 of 100 under {np.percentile(off[k & z], 95) * 100:.2f};' for w, z in (('outside the plaza', t), ('under it', ~t)) if (k & z).any()), flush=True)
    import build as b
    o = b.obj('map.today', [on(G, O + p).tolist() for p in Q], np.array(was['i']).reshape(-1, 3).tolist(), None, 'map', True); t = np.array(was['t'], np.float32).reshape(-1, 2); t[:, 1] = 1 - t[:, 1]; ix = np.zeros(len(o.data.loops), np.int32); o.data.loops.foreach_get('vertex_index', ix); o.data.uv_layers.new(name='UV').data.foreach_set('uv', t[ix].ravel()); o.data.materials.append(next(q for q in m.objects if q.name.startswith('map.giant.')).data.materials[0])
    for n, new in (('today', False), ('new', True)):
        A['mesh'].hide_render = not new; o.hide_render = new
        for i, (at, to) in enumerate((((-1.0, -6.5, 1.2), (-1.0, 0, -.4)), ((-3.2, -4.5, 1.5), (-1.1, -.2, -.5)), ((.3, -3.4, -.3), (-.7, 0, -.25)))): g.shot(f'rest-{n}-{i}.png', on(G, O + V(*at)), on(G, O + V(*to)), 60, (900, 640), 48)
def look():
    """the hand alone, open: its palm, its back, its thumb's side"""
    import bpy, desk_blender as d
    with bpy.data.libraries.load(os.path.join(TMP, 'limb-fork.blend')) as (_, z): z.objects = ['arm_fork', 'bones_fork']
    import build as b
    s = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(s.objects)]; [s.collection.objects.link(o) for o in z.objects]; mesh, rig = z.objects; a = arm_fork(); A = dict(rig=rig, mesh=mesh, arm=a, G=np.eye(4), ride=[], B={n: np.linalg.inv(M) for n, M in g.bind(a).items()}); b.scene = lambda: s
    for n, (f, p) in dict(palm=((0, 0, 1), (0, -1, 0)), back=((0, 0, 1), (0, 1, 0)), side=((0, 0, 1), (1, 0, 0))).items():
        R = g.turn(a, f, p); T = {k: g.rigid(R, a.W, (0, 0, 0)) for k in g.still()}; g.bent(A, g.fingers(a, T, g.LOOSE)); d.picture(os.path.join(TMP, f'hand-{n}.png'), (.3, -7, 1.0), (0, 0, .3), 70, (700, 800), 48, s)
RADII = (.055, .07, .085, .10, .125, .15)                                                                # (the boulder is .088 to .15 here: this hand is 1 to 1.7 times as big as it was made)
def export():
    import build as b
    b.use('fork'); a = arm_fork(); a.shapes = [q for q in a.shapes if q[1] != 'cap' or q[4] > 0]
    g.export_arm('fork', a, g.grip_set(a, RADII, turn_=.2))                                                                    # (nothing to cut: the page leaves out the whole of today's part 'cradle')
if __name__ == '__main__' and '--' in sys.argv:
    what, *more_ = [x for x in sys.argv[sys.argv.index('--') + 1:] if not x.startswith('desk:')]; globals()[what](*more_)
