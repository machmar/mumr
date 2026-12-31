# The switchbacks: the sleeping giant's OTHER hand (its left) rises out of the rock behind each start pad, makes the boulder there, sets it on the pad and sinks back (the design doc, "The
# boulder is made by the giant's hand"). In the game: ../giant-hand-switchbacks.js moves it and opens the rock; `export` writes its arm. The bending, the grips and the baking are giant_hand.py's; new here: this hand's shape
# (a real palm, the thumb on a left hand's side).
#   py -3 desk.py --name rock-switchbacks blender rock_hand_switchbacks.py -- limb                              the arm with its bones, light and baked -> tmp/rock-hand-switchbacks/limb-rock.blend
#   ... --file tmp/rock-hand-switchbacks/limb-rock.blend --get giant_hand_switchbacks.glb rock_hand_switchbacks.py -- export      the game's file (10 s)
#   ... --file switchbacks.blend rock_hand_switchbacks.py -- scene [4 5] [table=2.4x1.0] [high=1.5]      the map with the game's own hand and rock at eight moments (frames 1 to 8) -> rock_hand_switchbacks.blend, and pictures of the frames named
# Units: 1 = 10 cm. Everything is measured from the pad (the middle of a boulder that lies on it), in side 0's directions: x to the right wall, y the way the boulder rolls, z up; the other side is
# the same, turned half round. So one set of poses serves every table and course height: the rock behind the start has the same steps everywhere.
import os, sys, math, json, subprocess
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import giant_hand as g
from giant_hand import V, unit, about, on, rigid, turn, fingers, still, seg
TMP = g.TMP = os.path.join(HERE, 'tmp', 'rock-hand-switchbacks'); os.makedirs(TMP, exist_ok=True)

# ---- the arm: a left one, palm down, its fingers along y, the thumb towards +x
def arm_rock():
    a = g.Arm((0, -5.4, 0), (0, -3.4, 0), (0, 0, 0), (0, 1, 0), (0, 0, -1), (1, 0, 0)); a.H = V(0, .46, 0); a.root = None; a.rock = True; r = 1.0
    cut = lambda bone, p, e, ra, rb=None, k=.03: a.cap(bone, p, e, -ra, -(ra if rb is None else rb), k)      # (a radius below 0 is taken away: see limb)
    a.cap('upper', (0, -3.8, 0), a.E, .24, .25, .2)      # (longer than an arm is: its end must stay under the rim of the broken rock when the hand is up high)
    a.cap('fore', a.E, (0, -2.1, 0), .25, .345, .15); a.cap('fore', (0, -2.1, 0), (.02, -1.35, .01), .345, .34, .15); a.cap('fore', (.02, -1.35, .01), (0, -.10, 0), .34, .25, .15)
    a.cap('fore', (.16, -1.9, .06), (.10, -.9, .05), .24, .195, .15); a.cap('fore', (-.13, -1.8, -.05), (-.10, -.8, -.03), .245, .185, .15)      # its muscles
    a.cap('hand', (0, -.10, 0), (0, .14, 0), .25, .22, .15)
    a.ell('hand', (0, .46, 0), (.42, .44, .165), .12); a.ell('hand', (.02, .12, -.02), (.30, .22, .20), .12)
    K = [V(.375, .80, .02), V(.125, .87, .05), V(-.125, .83, .035), V(-.355, .71, -.02)]; L = [(.38, .25, .20), (.42, .28, .21), (.39, .26, .20), (.30, .20, .17)]; D = [.07, .02, -.04, -.12]
    R = [(.135, .125, .110, .088), (.138, .128, .112, .090), (.130, .120, .106, .086), (.115, .106, .094, .076)]
    for k in K: a.cap('hand', (k[0] * .5, .12, .02), k, .155, .14, .12)                                  # the bones of the palm, spread from the wrist to the knuckles
    a.cap('hand', (.15, .15, -.09), (.41, .42, -.12), .17, .165, .10); a.cap('hand', (-.20, .17, -.08), (-.31, .56, -.07), .15, .125, .10)      # the ball of the thumb, and the edge of the hand
    a.cap('hand', (.35, .74, -.06), (-.33, .65, -.08), .095, .085, .08); a.cap('hand', (.30, .60, -.05), (.47, .50, -.10), .085, .10, .14)       # the pads under the fingers, and the web to the thumb
    cut('hand', (.03, .34, -.33), (-.02, .56, -.32), .16, .15, .14)                                      # the hollow of the palm
    for x0, x1 in ((.12, .25), (0, 0), (-.11, -.24)): cut('hand', (x0, .34, .215), (x1, .74, .235), .035, .05, .09)      # between the sinews on its back
    cut('hand', (.27, .66, -.205), (.12, .50, -.185), .016); cut('hand', (.12, .50, -.185), (.07, .20, -.225), .016); cut('hand', (.22, .73, -.195), (-.30, .52, -.225), .016)      # the lines in it
    for i, k in enumerate(K):
        P = [k]; [P.append(P[-1] + unit(V(D[i], 1, z)) * l) for l, z in zip(L[i], (-.02, -.08, -.14))]; name = ('index', 'middle', 'ring', 'little')[i]; a.fingers.append(a.chain(name, P, R[i], [.05, .025, .02]))
        a.ell('hand', k + V(0, -.02, .055), (.115, .13, .10), .08); joints(a, a.fingers[-1], P, R[i], V(0, 0, 1), cut)
    P = [V(.21, .13, -.09), V(.47, .40, -.14), V(.63, .66, -.17), V(.71, .88, -.18)]; q = (.185, .155, .128, .098); a.thumb = a.chain('thumb', P, q, [.08, .035, .02]); joints(a, a.thumb, P, q, unit(V(.55, -.35, .75)), cut); return lift(a, V(0, 0, 3.5))
def lift(a, d):
    """shaped this high over the ground, which would shade it (build.py folds)"""
    a.S, a.E, a.W, a.H = (v + d for v in (a.S, a.E, a.W, a.H)); a.bones = {n: (p, h + d, e + d) for n, (p, h, e) in a.bones.items()}; a.shapes = [(b_, 'cap', q[0] + d, q[1] + d, *q[2:]) if k == 'cap' else (b_, k, q[0], q[1] + d, *q[2:]) for b_, k, *q in a.shapes]; return a
def joints(a, B, P, R, back, cut):
    """knuckles, creases and a nail"""
    for i in (1, 2):
        u = unit(P[i + 1] - P[i]); n = unit(back - u * (back @ u)); s = np.cross(u, n); r = R[i]; a.ell(B[i], P[i] + n * r * .28, (r * .92,) * 3, .05)
        for d in (-.055, .03): cut(B[i], P[i] + u * d + n * r * 1.13 - s * r * .45, P[i] + u * d + n * r * 1.13 + s * r * .45, .016, k=.02)
        cut(B[i], P[i] - n * r * 1.02 - s * r * .55, P[i] - n * r * 1.02 + s * r * .55, .02, k=.03)
    u = unit(P[-1] - P[-2]); n = unit(back - u * (back @ u)); a.ell(B[-1], P[-1] + n * R[-1] * .80 - u * .005, (R[-1] * .62, R[-1] * .86, R[-1] * .30), .012, np.stack([np.cross(u, n), u, n], 1))
SPREAD = dict(index=(.17,), middle=(.05,), ring=(-.06,), little=(-.18,)); bind_ = g.bind
g.bind = lambda a: fingers(a, still(), SPREAD) if getattr(a, 'rock', False) else bind_(a)
g.ARMS['rock'] = (arm_rock, (0, 0, 0), 'arm'); g.TRIS['rock'] = 2700
def limb():
    import build as b
    b.GIANTS['rock'] = dict(b.GIANTS['switchbacks'], bare=(((.10, 1.42, 3.5), .66), ((.62, .70, 3.35), .34)))      # (moss on its arm and the back of its hand, not on the fingers)
    cap = b.Clay.cap
    b.Clay.cap = lambda s, F, Q, p, e, ra, rb=None, k=.12, op='add': cap(s, F, Q, p, e, abs(ra), None if rb is None else abs(rb), k, 'cut' if ra < 0 else op)
    g.limb('rock')

# ---- the game's file: the same arm, but so long that its end is always under the table, where the page draws nothing; at rest it lies down there (ORIGIN: the pad, seen from the resting arm)
ORIGIN, LONG, RADII, LOOSE = (0, 0, 14.0), 5.4, (.085, .10, .115, .13, .15), .018      # (loose: the soft tips are a little fuller than the bones the grip is worked out for)
def long(a):
    a.S = a.E + unit(V(0, -1, -.27)) * LONG      # (never quite straight: a straight arm cannot be bent)
    p, _, e = a.bones['upper']; a.bones['upper'] = (p, a.S, e); i = next(k for k, q in enumerate(a.shapes) if q[0] == 'upper'); q = a.shapes[i]; a.shapes[i] = (*q[:2], a.S, *q[3:]); a.shapes = [q for q in a.shapes if q[1] != 'cap' or q[4] > 0]; return a
def longer(o, a, x0=-3.7, x1=-2.0, n=3):
    """the drawn arm goes on as long: mirrored copies of its own forearm, slim, so the same picture serves (it shows on a high course, down to the table)"""
    import bmesh
    m = bmesh.new(); m.from_mesh(o.data); all_ = lambda: m.verts[:] + m.edges[:] + m.faces[:]; go = unit(a.S - a.E); Z = a.E[2]; up = m.verts.layers.deform.verify(); g_ = o.vertex_groups['upper'].index
    bmesh.ops.bisect_plane(m, geom=all_(), plane_co=(0, x0, 0), plane_no=(0, 1, 0), clear_inner=True); bmesh.ops.bisect_plane(m, geom=all_(), plane_co=(0, x1, 0), plane_no=(0, 1, 0))
    part = [f for f in m.faces if f.calc_center_median().y < x1]
    for i in range(n):
        new = bmesh.ops.duplicate(m, geom=part)['geom']; far = (x1 - x0) * i
        for v in (e for e in new if isinstance(e, bmesh.types.BMVert)):
            t = max(0, (v.co.y + 3.4) / 1.3); k = 1 - .28 * min(1, t); s = far + (v.co.y - x0 if i % 2 == 0 else x1 - v.co.y); y = x0 - s; v.co = (v.co.x * k, y, Z + (v.co.z - Z) * k + (y - x0) * go[2] / go[1]); v[up].clear(); v[up][g_] = 1
        if i % 2 == 0: bmesh.ops.reverse_faces(m, faces=[e for e in new if isinstance(e, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(m, verts=m.verts[:], dist=.002); m.to_mesh(o.data); m.free(); o.data.update(); print('triangles of the long arm', sum(len(p.vertices) - 2 for p in o.data.polygons))
def export():
    import bpy, build as b
    b.use('switchbacks'); b.col('map'); a = long(arm_rock()); longer(bpy.data.objects['arm_rock'], a)
    g.ARMS['rock'] = (arm_rock, ORIGIN, 'rock'); q = g.grip_set(a, [r + LOOSE for r in RADII], use=('index', 'middle', 'ring'), curl=dict(little=(-.05, .85, 1.05)), turn_=.25); q['R'] = list(RADII); g.export_arm('rock', a, q, map_='switchbacks')      # (three fingers knead, two hold it while the first draws: so the thumb hardly has to move in between; small turns, so it does not sink in on the way)

# ---- the game's own hand and rock in the map, to look at: every place comes from ../giant-hand-switchbacks.js, frame by frame
GAME = """const [H,l,w,h,at]=JSON.parse(process.argv[process.argv.length-1]),T=require(H+'/../land.js'),G=require(H+'/../giant-hand.js'),Q=require(H+'/../../../engine/client/index.js').physics.quat,mv=G.handMoves('switchbacks');
const L=T.landscape({hx:l/2,hy:w/2},'switchbacks',h),a=G.makeArm(require(H+'/glb.js')(H+'/giant_hand_switchbacks.glb').extras('arm')),P=[0,1].map((k)=>G.planHand(a,mv,L,L.course,k)),X=[[1,0,0],[0,1,0],[0,0,1]];
console.log(JSON.stringify({marble:require(H+'/../marble.js').marble(3).sections,pads:P.map((p)=>[p.x*10,p.y*10,p.z*10]),steps:at.map((s)=>P.map((p)=>{const t=s<0?-s*(G.landAt(40)-mv.tail):s,m=G.handAt(p,t,40),o=G.poseHand(p,m),up=mv.lifts(m,p.x_);
 const T4=Object.fromEntries(Object.entries(o.bones).map(([n,b])=>[n,X.map((e,i)=>[...X.map((v)=>Q.rotate(b.q,v)[i]),b.p[i]])]));
 const S=T.pillars(mv.stones(p.x_).map((q)=>({...q,top:q.top+up[q.set],foot:q.foot+up[q.set]})).filter((q)=>q.top>0.002).map((q)=>({...q,foot:Math.max(q.foot,-0.01)})));
 return {T:T4,ball:m.rest||!m.size?null:{p:o.ball?[o.at[0],o.at[1],o.at[2]]:null,size:m.size,rough:m.rough,lit:[0,1].map((b)=>m.lit(b,3.1)&&m.lit(b,0.1))},p:S.p,i:S.i,t:S.t};}))}));"""
STEPS = [0, -.045, -.12, -.35, -.62, -.9, 38.6, 41.6]      # (below 0: that share of the making; else seconds, of 40)
def node(code, *args): return json.loads(subprocess.run(['node', '-e', code, *args], check=True, capture_output=True, text=True).stdout)
def when(objs, frames):
    """these are there on these steps only"""
    for o in objs:
        for f in range(1, len(STEPS) + 1): o.hide_render = o.hide_viewport = f not in frames; o.keyframe_insert('hide_render', frame=f); o.keyframe_insert('hide_viewport', frame=f)
def scene(args):
    import bpy, build as b
    from mathutils import Matrix
    opt = lambda n, d: next((x[len(n) + 1:] for x in args if x.startswith(n + '=')), d); l, w = (float(v) for v in opt('table', '1.4x0.7').split('x')); h = float(opt('high', '1'))
    b.use('switchbacks'); b.TEX = 2048; f = os.path.join(TMP, 'map.json'); subprocess.run(['node', os.path.join(HERE, 'assemble.js'), f, 'switchbacks', str(l), str(w), str(h)], check=True); b.assemble(f); m = b.col('map'); more = node(GAME, json.dumps([HERE.replace('\\', '/'), l, w, h, STEPS]))
    for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = n != 'map'
    with bpy.data.libraries.load(os.path.join(TMP, 'limb-rock.blend')) as (_, z): z.objects = ['arm_rock', 'bones_rock']
    mesh, rig = z.objects; a = long(arm_rock()); longer(mesh, a); B = {n: np.linalg.inv(M) for n, M in g.bind(a).items()}
    for k in (0, 1):
        r, o = (rig, mesh) if not k else (rig.copy(), mesh.copy()); r.name, o.name = f'map.bones.{k}', f'map.arm.{k}'; m.objects.link(r); m.objects.link(o); o.parent = r; o.modifiers['bones'].object = r; G = Matrix.Translation(more['pads'][k]) @ Matrix.Rotation(k * math.pi, 4, 'Z'); r.matrix_world = G; X = dict(rig=r, mesh=o, G=np.array(G), arm=a, B=B, ride=[])
        for i, s in enumerate(more['steps'], 1):
            s = s[k]; T = {n: np.array([*q, [0, 0, 0, 1]], float) for n, q in s['T'].items()}
            for M in T.values(): M[:3, 3] -= ORIGIN
            g.bent(X, T, i); p, ix = np.array(s['p']).reshape(-1, 3) * 10, np.array(s['i']).reshape(-1, 3); e = b.obj(f'map.rock.{k}{i}', p.tolist(), ix.tolist(), b.surface('stone'), 'map'); t = np.array(s['t'], np.float32).reshape(-1, 2); t[:, 1] = 1 - t[:, 1]
            c = np.zeros(len(e.data.loops), np.int32); e.data.loops.foreach_get('vertex_index', c); e.data.uv_layers.new(name='UV').data.foreach_set('uv', t[c].ravel()); own = [e]; q = s['ball']
            if q: c = np.array(q['p']) - ORIGIN if q['p'] else V(0, 0, 0); c = on(X['G'], c); own.append(g.ball(f'lump.{k}{i}', c, .15 * q['size'], .45 * q['rough'], None, 3) if q['rough'] > .1 else g.boulder(f'boulder.{k}{i}', c, k, more['marble'], lit=[(0, 9) if v else (9, 9) for v in q['lit']]))
            when([x for e in own for x in (e, *e.children)], (i,))
    sc = b.scene(); sc.frame_start, sc.frame_end = 1, len(STEPS); pad = V(*more['pads'][0])
    for i in [int(x) for x in args if x.isdigit()]: sc.frame_set(i); g.shot(f'game-{i}.png', pad + V(-3.6, -4.4, 2.6), pad + V(.1, -.3, .2), 40, (1400, 900), 48)
    sc.frame_set(4); [i.pack() for i in bpy.data.images if i.is_dirty]; bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'rock_hand_switchbacks.blend'), compress=True)
CLAW = dict(index=(.10, .25, .55, .30), middle=(.02, .15, .50, .30), ring=(-.05, .25, .55, .30), little=(-.16, .35, .60, .30), thumb=(0, 0, 0, .15, .2)); FLAT = dict(index=(-.02, .10, .10, .05), middle=(0, .08, .10, .05), ring=(.02, .10, .10, .05), little=(.06, .12, .10, .05), thumb=(-.15, 0, .65, .25, .1))
def look():
    """the hand alone: its palm, its back, its thumb's side"""
    import bpy, build as b, desk_blender as d
    with bpy.data.libraries.load(os.path.join(TMP, 'limb-rock.blend')) as (_, z): z.objects = ['arm_rock', 'bones_rock']
    s = bpy.context.scene; [bpy.data.objects.remove(o) for o in list(s.objects)]; [s.collection.objects.link(o) for o in z.objects]; mesh, rig = z.objects; a = arm_rock(); A = dict(rig=rig, mesh=mesh, arm=a, G=np.eye(4), ride=[], B={n: np.linalg.inv(M) for n, M in g.bind(a).items()}); b.scene = lambda: s
    for n, (R, w) in dict(palm=(np.stack([V(-1, 0, 0), V(0, 0, 1), V(0, 1, 0)], 1), CLAW), back=(np.stack([V(1, 0, 0), V(0, 0, 1), V(0, -1, 0)], 1), FLAT), side=(np.stack([V(0, -1, 0), V(0, 0, 1), V(-1, 0, 0)], 1), CLAW)).items():
        T = still(); T = {k: rigid(R, a.W, (0, 0, 0)) for k in T}; g.bent(A, fingers(a, T, w)); d.picture(os.path.join(TMP, f'hand-{n}.png'), (.6, -7, 1.4), (0, 0, .15), 60, (700, 800), 48, s)


if __name__ == '__main__' and '--' in sys.argv:
    what, *rest_ = [x for x in sys.argv[sys.argv.index('--') + 1:] if not x.startswith('desk:')]
    if what == 'limb': limb()
    elif what == 'look': look()
    elif what == 'export': export()
    elif what == 'scene': scene(rest_)
