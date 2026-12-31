# Builds the moss bed and the swinging trunk (../STYLE.md; how the trunk hangs: ../trunk.js TRUNK; drawn by ../blocks-draw.js): extras.glb: the bed whole and torn once and twice, rolled up for a hand; the trunk's frame, the trunk with
# its ropes, and what is left of both when it breaks. Shaped in detail as fields on a grid, thinned, and their detail baked into one picture for all, as in blocks.py.
#   py -3 desk.py --name extras blender extras.py --get extras.glb extras.blend -- apps/tumblekeep/models      (on the faster computer)
# 1 unit is 1 cm, in the road's own frame: x along it, y across it, z up from its floor (the roll: about its middle; the trunk: about the point it hangs from). In extras.glb: metres.
import sys, os, math, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'art', 'concept')]
import numpy as np, bpy, bmesh, openvdb
from mathutils import Vector, Matrix, Quaternion
from common import mat, reset
ARGS = [os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('desk:')]; OUT = ARGS[0]; H, SIZE = .045, 1024; pi = math.pi; T0 = time.time()
def say(t): print(f'{time.time() - T0:.0f} s', t, flush=True)
class Grid:
    def __init__(g, hx, hy, z1):
        g.lo = np.array((-hx, -hy, -.25), np.float32); g.ax = [np.arange(a, b, H, np.float32) for a, b in zip(g.lo, (hx, hy, z1))]; g.X, g.Y, g.Z = np.meshgrid(*g.ax, indexing='ij'); g.P = (g.X, g.Y, g.Z)
        g.F = (g.X, -np.abs(g.Y), g.Z)                                                                  # (what is shaped on these is there on both sides)
    def noise(g, size, seed):
        r = np.random.default_rng(seed); out = np.zeros(g.X.shape, np.float32); v = r.uniform(-1, 1, [int((a[-1] - a[0]) / size) + 3 for a in g.ax]).astype(np.float32); I, F = [], []
        for a in g.ax: t = (a - a[0]) / size; i = t.astype(int); f = t - i; I.append(i); F.append((f * f * (3 - 2 * f)).astype(np.float32))
        for d in np.ndindex(2, 2, 2):
            w = [(f if k else 1 - f) for f, k in zip(F, d)]; out += v[np.ix_(*[i + k for i, k in zip(I, d)])] * w[0][:, None, None] * w[1][None, :, None] * w[2][None, None, :]
        return out
def box(g, c, h, r): q = [np.abs(a - m) - (b - r) for a, m, b in zip(g.P, c, h)]; return np.sqrt(sum(np.maximum(a, 0) ** 2 for a in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def ell(g, c, r): p = [x - q for x, q in zip(g.F, c)]; a = np.sqrt(sum((q / e) ** 2 for q, e in zip(p, r))); b = np.sqrt(sum((q / e ** 2) ** 2 for q, e in zip(p, r))); return a * (a - 1) / np.maximum(b, 1e-5)
def cap(g, a, b, ra, rb=None):
    rb = ra if rb is None else rb; a, b = np.array(a, np.float32), np.array(b, np.float32); ba = b - a; h = np.clip(sum((x - q) * e for x, q, e in zip(g.F, a, ba)) / max(ba @ ba, 1e-9), 0, 1)
    return np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip(g.F, a, ba))) - (ra + (rb - ra) * h)
def smin(a, b, k): h = np.clip(.5 + .5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)
def strokes(a, b, lines, w):
    d = np.full(a.shape, 9, np.float32)
    for l in lines:
        for p, q in zip(l, l[1:]): v = np.array(q) - p; h = np.clip(((a - p[0]) * v[0] + (b - p[1]) * v[1]) / max(v @ v, 1e-9), 0, 1); d = np.minimum(d, np.hypot(a - p[0] - h * v[0], b - p[1] - h * v[1]))
    return d - w
def rod(g, pts, r):
    """a round rope through these points"""
    d = np.full(g.X.shape, 9, np.float32)
    for a, b in zip(pts, pts[1:]):
        a, b = np.array(a, np.float32), np.array(b, np.float32); v = b - a; h = np.clip(sum((x - q) * e for x, q, e in zip(g.P, a, v)) / (v @ v), 0, 1); d = np.minimum(d, np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip(g.P, a, v))))
    return d - r
def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)

def mesh(g, F, m, at, name, M=None):
    F = F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6
    if F.min() > -.01: return None
    v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0); p = p * H + g.lo
    if M is not None: mid = p.mean(0); p = (p - mid) @ np.array(M).T; p[:, 2] -= p[:, 2].min() + .03
    me = bpy.data.meshes.new(name); me.from_pydata((p + np.array(at)).tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); me.update(); bm = bmesh.new(); bm.from_mesh(me)
    loose = sorted(islands(bm), key=len) if name == 'hi' else []; [bmesh.ops.delete(bm, geom=i, context='VERTS') for i in loose[:-1] if len(i) < 60]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); link(o); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 2; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); return o
def islands(bm):
    left, out = set(bm.verts), []
    while left:
        i, todo = [], [left.pop()]
        while todo:
            v = todo.pop(); i.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w in left: left.remove(w); todo.append(w)
        out.append(i)
    return out
PARTS = {}                                                                                              # name -> (the thin mesh, the detailed ones it is baked from, its middle)
def thin(name, src, tris, highs, at, mid):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); [bm.from_mesh(o.data) for o in src]; bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); link(o); n = sum(len(p.vertices) - 2 for p in me.polygons); bpy.context.view_layer.objects.active = o
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); PARTS[name] = (o, [h for h in highs if h], Vector(at) + Vector(mid)); say(f'{name} {n} -> {len(me.polygons)}'); return o


TOP, ROPE, HIGH = 5.35, 4.2, 6.25; LONG, THICK = 3.0, .8                                               # (../trunk.js, cm)
TRIS = dict(moss=900, moss_2=800, moss_1=640, moss_roll=320, frame=440, trunk=520, trunk_worn=560, base=150, ruin=380)
reset(); link = bpy.context.scene.collection.objects.link
rock = mat('rock', (.40, .385, .35), .9, noise=(.25, .245, .225), bump=.6, bscale=5, moss=(.05, .12, .02), mossy=-.02)
soft = mat('soft', (.045, .109, .018), 1, noise=(.095, .215, .036), bump=1.0, bscale=9); bark = mat('bark', (.135, .088, .052), .95, noise=(.07, .046, .028), bump=.9, bscale=7, moss=(.05, .12, .02), mossy=.10)
wood = mat('wood', (.47, .33, .185), .9, noise=(.36, .24, .125), bump=.5, bscale=8); root = mat('root', (.20, .135, .075), .95, noise=(.11, .073, .04), bump=.8, bscale=9); LIT = mat('lit', (.02, .02, .02), 1, emit=(1, 1, 1), es=1)
floor = lambda g: -g.Z - .05

# ---- the bed: soft cushions of moss from wall to wall. Torn: a boulder's track pulled out of it, its edge ragged; the second one leaves only what lay at the walls and between
g = Grid(4.35, 4.15, 1.05); N = np.random.default_rng(5); at = np.stack([N.uniform(-3.9, 3.9, 95), N.uniform(-3.95, 3.95, 95)], 1); R_ = N.uniform(.5, 1.25, 95); X, Y = g.X[:, :, 0], g.Y[:, :, 0]
low = np.zeros(X.shape, np.float32)
for (a, b), r in zip(at, R_): low = np.maximum(low, .13 + .42 * r ** .7 * np.sqrt(np.clip(1 - ((X - a) ** 2 + (Y - b) ** 2) / (r * r), 0, 1)))
flat = lambda size, seed: g.noise(size, seed)[:, :, 4]
low += flat(.32, 3) * .05 + flat(.13, 4) * .055; edge = 3.93 + flat(.8, 7) * .20 + flat(.25, 8) * .12 - np.abs(X); whole = low * step(-.05, .32, edge) - .12 * (edge < 0)
wild = lambda s: flat(.9, 20 + s) * .42 + flat(.3, 30 + s) * .22
gone1 = np.minimum(.95 - np.abs(Y + .55 - .35 * np.sin(X * .6)) + wild(1), 3.0 - np.abs(X - .5) + wild(2))
gone2 = np.maximum(np.maximum(gone1 + .15, 1.05 - np.abs(Y - 1.75 + .25 * np.sin(X * .8 + 1)) + wild(3)), 1.0 - np.hypot((X + 2.9) / 1.2, Y + 2.7) + wild(4))
for i, (name, gone) in enumerate((('moss', None), ('moss_2', gone1), ('moss_1', gone2))):
    h = whole if gone is None else np.where(gone > .1, -.12, whole + .16 * np.exp(-(gone / .22) ** 2)) * 1.0
    if gone is not None: h = np.where((gone > -.12) & (gone <= .1), whole * step(.1, -.12, gone) + .1 * step(.1, -.02, gone), h)
    o = mesh(g, np.maximum((g.Z - h[:, :, None]) * .75, floor(g)), soft, (12 * i, 0, 0), name + '_'); thin(name, [o], TRIS[name], [o], (12 * i, 0, 0), (0, 0, 0))
# ---- rolled up
g = Grid(1.35, 2.75, 2.5); at = (36, 0, 0); r = np.hypot(g.X, g.Z - 1.1); t = np.arctan2(g.Z - 1.1, g.X) / (2 * pi); wide = .50; turnd = np.abs(np.mod(r / wide - t, 1) - .5)
F = np.maximum(r - (.98 + .10 * np.mod(t, 1) + g.noise(.5, 11) * .10 + g.noise(.17, 12) * .07), np.abs(g.Y) - (2.42 + g.noise(.4, 13) * .10)); F = np.maximum(F, -np.maximum((turnd - .10) * wide, 1.95 - np.abs(g.Y) + (r > .82) * 9))
o = mesh(g, F, soft, at, 'roll_'); thin('moss_roll', [o], TRIS['moss_roll'], [o], at, (0, 0, 1.1))
# ---- the frame: two standing stones on the road's walls, a third across them, with runes in its side's light on both faces
def stones(g, broken=None):
    F = np.full(g.X.shape, 9, np.float32)
    for s in (-1, 1):
        p = box(g, (0, s * 4.62, 3.95), (.72 - .05 * s, .66, 1.52), .20) + g.noise(.8, 50 + s) * .07 + g.noise(.25, 60 + s) * .03
        if broken is not None: p = np.maximum(p, g.Z - broken)
        F = np.minimum(F, p)
    if broken is None: F = np.minimum(F, box(g, (0, 0, 5.80), (.60, 5.26, .43), .17) + g.noise(.9, 71) * .06 + g.noise(.28, 72) * .035)
    return F
g = Grid(1.0, 5.55, 6.6); g.Z += 0; at = (48, 0, 0); F = stones(g); runes = [[(s * 4.62 + a, b) for a, b in l] for s in (-1, 1) for l in ([(0, 3.15), (0, 4.7)], [(-.30, 4.55), (0, 4.0), (.30, 4.55)])] + [[(-3.3, 5.8), (-1.5, 5.8)], [(1.5, 5.8), (3.3, 5.8)]]
c = strokes(g.Y, g.Z, runes, .06); G_ = np.maximum(F, -np.maximum(c, -(F + .10))); L = np.maximum(np.maximum(c - .02, F + .045), -(F + .11))
hi = mesh(g, G_, rock, at, 'frame_'); lit = mesh(g, L, LIT, at, 'lit_'); thin('frame', [hi], TRIS['frame'], [hi, lit], at, (0, 0, 0))
# ---- the trunk: bark with long furrows, pale broken ends, two stubs, moss on its back; two twisted roots tie it to the stone above. z here: from the road, it hangs straight down
g = Grid(3.35, 1.25, 6.35); at = (60, 0, 0); z0 = TOP - ROPE; r = np.hypot(g.Y, g.Z - z0); a = np.arctan2(g.Z - z0, g.Y); bend = .05 * np.sin(g.X * 1.1)
furrow = np.abs(np.sin(a * 6.5 + g.noise(.9, 80) * 1.4 + .5 * g.X)) ** .6; ring = r + bend - THICK + .07 - .10 * (furrow - .6) - g.noise(.5, 81) * .05
B = np.maximum(ring, np.abs(g.X) - (2.72 + g.noise(.35, 82) * .16))
for p, q, w in (((1.1, .35, z0 + .3), (1.45, .85, z0 + .72), .19), ((-1.3, -.3, z0 - .3), (-1.62, -.78, z0 - .52), .15)): B = smin(B, np.maximum(rod(g, [p, q], w), 0 * r - 9), .10)
C = np.maximum(r + bend - THICK + .19 + .03 * np.abs(np.sin(r * 24)), np.abs(g.X) - (LONG - .12 + g.noise(.22, 83) * .16 + .10 * np.cos(a * 3)))
ropes = np.full(g.X.shape, 9, np.float32)
for s in (-1, 1):
    foot = s * 1.95; k = 40; T_ = np.linspace(0, 1, k)
    for ph in (0, pi): ropes = np.minimum(ropes, rod(g, [(s * .30 + (foot - s * .30) * u + .085 * math.cos(9 * u * 2 + ph) , .085 * math.sin(9 * u * 2 + ph), TOP + .02 + (z0 + THICK - .05 - TOP) * u) for u in T_], .085))
    for e in (-.10, .10): ropes = np.minimum(ropes, rod(g, [(foot + e, (THICK + .02) * math.cos(v), z0 + (THICK + .02) * math.sin(v)) for v in np.linspace(0, 2 * pi, 25)], .10))
bites = np.full(g.X.shape, 9, np.float32)                                                                 # (worn: pieces broken out of its bark, down to the pale wood)
for x, v, w in ((-.9, .3, .62), (.8, 2.6, .70), (2.5, -.4, .55), (-2.6, 2.9, .55), (.1, -1.7, .5)): bites = np.minimum(bites, np.sqrt(((g.X - x) / 1.7) ** 2 + (g.Y - THICK * math.cos(v)) ** 2 + (g.Z - z0 - THICK * math.sin(v)) ** 2) - w + g.noise(.25, 85) * .16)
for name, x, bark_, wood_ in (('trunk', 60, B, C), ('trunk_worn', 84, np.maximum(B, -bites), np.maximum(C, -(bites + .22)))):
    at = (x, 0, 0); hs = [mesh(g, bark_, bark, at, 'bark_'), mesh(g, wood_, wood, at, 'wood_'), mesh(g, ropes, root, at, 'root_')]; o = mesh(g, np.minimum(np.minimum(bark_, wood_), ropes), bark, at, 'all_'); thin(name, [o], TRIS[name], hs, at, (0, 0, TOP)); bpy.data.objects.remove(o)
g = Grid(3.3, 5.6, 2.9); g.Z -= .5; at = (96, 0, 0); F = box(g, (0, 0, -.28), (3.05, 4.1, .27), .1)
for s in (-1, 1):
    for x in (-1.55, 1.55): F = np.minimum(F, box(g, (x, s * 4.62, .95), (1.49, .66, 1.5), .14))
F += g.noise(.8, 99) * .05 + g.noise(.25, 98) * .025; o = mesh(g, F, rock, (at[0], 0, -.5), 'base_'); thin('base', [o], TRIS['base'], [o], (at[0], 0, 0), (0, 0, 0))
# ---- what is left: the stumps of its stones on the walls, splinters of the trunk along them; nothing in the way
g = Grid(3.2, 5.55, 3.6); at = (72, 0, 0); F = stones(g, 2.95 + g.noise(.5, 90) * .28 + g.noise(.18, 91) * .12 + g.X * .25); hi = [mesh(g, F, rock, at, 'stump_')]; W = np.full(g.X.shape, 9, np.float32)
for x, y, a, l, w in ((-1.7, 3.25, .25, .95, .24), (1.2, 3.45, -.12, 1.15, .27), (-.7, -3.35, .16, 1.25, .26), (1.9, -3.1, -.5, .6, .20), (.2, 2.6, 1.1, .38, .15), (-2.3, -2.9, .8, .35, .14)):
    u, v = (g.X - x) * math.cos(a) + (g.Y - y) * math.sin(a), -(g.X - x) * math.sin(a) + (g.Y - y) * math.cos(a); n = g.noise(.3, 95) * .12; W = np.minimum(W, np.maximum(np.hypot(v, (g.Z - .05) * 1.0) * .8 - w * (1 - .55 * np.clip(np.abs(u) / l, 0, 1)) + n * .4, np.abs(u) - l + n))
hi.append(mesh(g, np.maximum(W, floor(g)), bark, at, 'splinter_')); hi = [h for h in hi if h]; thin('ruin', hi, TRIS['ruin'], hi, at, (0, 0, 0))
# ---- one picture for all: unwrap, bake, and bring each into its own frame
low = [p[0] for p in PARTS.values()]; [o.data.validate() for o in low]; bpy.ops.object.select_all(action='DESELECT')
for o in low: o.data.uv_layers.new(name='uv'); o.select_set(True)
bpy.context.view_layer.objects.active = low[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, area_weight=.3); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.005); bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene; import addon_utils; addon_utils.enable('cycles'); sc.render.engine = 'CYCLES'; import desk_blender; say(desk_blender.gpu(sc)); sc.cycles.use_denoising = False
world = bpy.data.worlds.new('w'); sc.world = world; PIX = {}
skin = bpy.data.materials.new('extras'); skin.use_nodes = True; nt = skin.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
for o in low: o.data.materials.clear(); o.data.materials.append(skin)
def bake(kind, **kw):
    im = bpy.data.images.new(kind, SIZE, SIZE); im.colorspace_settings.name = 'sRGB' if kind in ('DIFFUSE',) else 'Non-Color'; node.image = im; first = True; sc.cycles.samples = 24 if kind == 'AO' else 4; say(kind)
    for o, highs, _ in PARTS.values():
        for x in bpy.data.objects: x.hide_render = x is not o and x not in highs
        bpy.ops.object.select_all(action='DESELECT'); [x.select_set(True) for x in highs]; o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=.16, max_ray_distance=.65, margin=5, use_clear=first, **kw); first = False
    PIX[kind] = np.array(im.pixels[:], np.float32).reshape(-1, 4); return im
colour = bake('DIFFUSE', pass_filter={'COLOR'}); normal = bake('NORMAL'); lit = bake('EMIT'); bake('AO')
p = PIX['DIFFUSE'].copy(); p[:, :3] *= (.35 + .65 * PIX['AO'][:, :3].mean(1, keepdims=True) ** .8); p[:, 3] = 1; colour.pixels.foreach_set(p.ravel()); colour.update()
B = next(x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'); B.inputs['Roughness'].default_value = .9; nt.links.new(node.outputs[0], B.inputs['Base Color']); node.image = colour
t = nt.nodes.new('ShaderNodeTexImage'); t.image = normal; m = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(t.outputs[0], m.inputs['Color']); nt.links.new(m.outputs[0], B.inputs['Normal'])
t = nt.nodes.new('ShaderNodeTexImage'); t.image = lit; nt.links.new(t.outputs[0], B.inputs['Emission Color']); B.inputs['Emission Strength'].default_value = 1
for im in (colour, normal, lit): im.pack()
for o in [o for o in bpy.data.objects if o not in low]: bpy.data.objects.remove(o)
for name, (o, _, mid) in PARTS.items(): o.data.transform(Matrix.Scale(.01, 4) @ Matrix.Translation(-Vector(mid))); o.location = (0, 0, 0)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in low]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'extras.glb'), use_selection=True, export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_apply=True, export_animations=False, export_extras=False)
for i, n in enumerate(('moss', 'moss_2', 'moss_1', 'moss_roll', 'frame', 'trunk', 'ruin', 'trunk_worn', 'base')): PARTS[n][0].location = (.1 * i if i < 4 else .4 + .13 * (i - 4), 0, .011 if n == 'moss_roll' else .0535 if n == 'trunk' else 0)      # (in the .blend side by side, the trunk in its frame's place, to look at)
PARTS['trunk'][0].location.x = .4; PARTS['trunk_worn'][0].location.z = .02
for im in list(bpy.data.images):
    if not im.users: bpy.data.images.remove(im)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'extras.blend'), compress=True)
print('PARTS', {o.name: len(o.data.polygons) for o in low}, os.path.getsize(os.path.join(OUT, 'extras.glb')))
# a look at them
if len(ARGS) > 1:
    nt.links.remove(B.inputs['Emission Color'].links[0]); B.inputs['Emission Color'].default_value = (0, 0, 0, 1); bpy.ops.mesh.primitive_plane_add(size=3, location=(.3, 0, -.001)); p = bpy.context.object; p.data.materials.append(mat('road', (.45, .43, .39), .9)); sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.7, .3, .4); link(sun)
    world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .7, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .6
    for o in bpy.data.objects: o.hide_render = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); sc.camera = cam; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1600, 800; cam.data.lens = 40; cam.data.clip_start = .01
    os.makedirs(ARGS[1], exist_ok=True)
    for name, eye, to in (('a', (.40, -.70, .45), (.40, 0, 0)), ('b', (.58, -.20, .14), (.43, 0, .025)), ('c', (.04, -.17, .13), (.06, 0, 0))):
        cam.location = eye; cam.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(ARGS[1], f'extras-{name}.png'); bpy.ops.render.render(write_still=True)
