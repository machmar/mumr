# Builds the two blocks (../STYLE.md, ../art/block-5.jpg, drawn by ../blocks-draw.js): blocks.glb: sleeping faces, one on each side. The fixed one whole, cracked, badly cracked, the foot that stays, and the pieces it falls into; the
# loose one only whole (it never breaks). Each is shaped in detail as a field on a grid, so that it breaks along rough faces; then thinned, and its detail baked into one picture for all.
#   py -3 desk.py --name blocks blender blocks.py --get blocks.glb blocks.blend -- apps/tumblekeep/models      (on the faster computer; a second folder after it: also the detailed shapes, before the bake)
# Shaped as in the concept: 1 unit is 1 cm, x along the wide side, the face looks to -y (and one to +y), z up from the road. In blocks.glb: metres, the block's own frame (rules.js BLOCK: x its thin way), about its middle.
import sys, os, math, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'art', 'concept')]
import numpy as np, bpy, bmesh, openvdb
from mathutils import Vector, Matrix, Quaternion
from common import mat, reset
ARGS = [os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('desk:')]; OUT = ARGS[0]; H, SIZE = .034, 1024; pi = math.pi; T0 = time.time()
def say(t): print(f'{time.time() - T0:.0f} s', t, flush=True)
TRIS = dict(whole=300, cracked=300, worn=380, foot=360, loose=260, bit=44); LOW, REST = .60, 9      # (LOW: how high the foot is at its edge: a boulder rolls over it; REST: how many pieces it falls into)
reset(); link = bpy.context.scene.collection.objects.link
rock = mat('rock', (.40, .385, .35), .9, noise=(.25, .245, .225), bump=.6, bscale=5); moss = mat('moss', (.40, .385, .35), .9, noise=(.25, .245, .225), bump=.6, bscale=5, moss=(.05, .12, .02), mossy=-.02)
pale = mat('pale', (.66, .61, .50), .85, noise=(.48, .44, .36), bump=.5, bscale=5); LIT = {k: mat(f'lit{k}', (.02, .02, .02), 1, emit=(k, k, k), es=1) for k in (1.0, .6, .10)}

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
def strokes(g, lines, w):
    d = np.full(g.X.shape, 9, np.float32)
    for l in lines:
        for a, b in zip(l, l[1:]): ba = np.array(b) - a; h = np.clip(((g.X - a[0]) * ba[0] + (g.Z - a[1]) * ba[1]) / max(ba @ ba, 1e-9), 0, 1); d = np.minimum(d, np.hypot(g.X - a[0] - h * ba[0], g.Z - a[1] - h * ba[1]))
    return d - w
def carve(g, F, lines, w, deep): c = strokes(g, lines, w); return np.maximum(F, -np.maximum(c, -(F + deep))), np.maximum(np.maximum(c - .015, F + deep - .055), -(F + deep + .06))      # -> the stone, and the light on the ground of the lines

def face(g, awake):
    """the fixed block: -> its stone, its eyes' light. It fills 5 x 1.6 x 3; the nose and the brow stand out a millimetre"""
    F = box(g, (0, 0, 1.45), (2.46, .68, 1.53), .34); F = smin(F, ell(g, (0, -.52, 1.28), (.34, .40, .48)), .14); F = smin(F, ell(g, (0, -.42, 1.75), (.22, .34, .55)), .14)
    for s in (-1, 1): F = smin(F, cap(g, (s * .26, -.58, 2.24), (s * 1.8, -.50, 2.12), .21, .17), .13); F = smin(F, ell(g, (s * 1.0, -.44, 1.76), (.48, .28, .23)), .05); F = smin(F, ell(g, (s * 1.5, -.42, 1.02), (.55, .32, .38)), .22)
    for z, w, r in ((.80, .62, .125), (.52, .50, .135), (.20, .75, .15)): F = smin(F, cap(g, (-w, -.60, z), (w, -.60, z), r), .09)
    F = F + g.noise(.9, 1) * .045 + g.noise(.3, 2) * .02; F = np.maximum(F, -np.maximum(strokes(g, [[(-.78, .68), (0, .65), (.78, .68)]], .035), -(F + .16))); return carve(g, F, [[(s * .60, 1.72), (s * 1.0, 1.62 if not awake else 1.68), (s * 1.42, 1.75)] for s in (-1, 1)], .125 if awake else .068, .13)
def cube(g):
    F = box(g, (0, 0, 1.25), (1.2, 1.12, 1.24), .36); F = smin(F, ell(g, (0, -1.02, 1.08), (.22, .30, .30)), .12); F = smin(F, cap(g, (-.78, -1.0, 1.70), (.78, -1.0, 1.70), .15), .12); F = smin(F, cap(g, (-.38, -1.02, .54), (.38, -1.02, .54), .11), .08)
    for s in (-1, 1): F = smin(F, ell(g, (s * .50, -.98, 1.33), (.27, .17, .14)), .04)
    F = F + g.noise(.9, 4) * .045 + g.noise(.3, 5) * .02; return carve(g, F, [[(s * .26, 1.37), (s * .50, 1.29), (s * .76, 1.38)] for s in (-1, 1)], .075, .11)
def cells(g, S, seed):
    w = [g.noise(.55, seed + i) * .15 + g.noise(.2, seed + 5 + i) * .05 for i in range(3)]; D = np.stack([np.sqrt(sum((p + a - q) ** 2 for p, a, q in zip(g.P, w, s))) for s in S]); own = D.argmin(0); D.sort(0); return own, (D[1] - D[0]) * .5

def mesh(g, F, m, at, name, M=None):
    F = F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6
    if F.min() > -.01: return None
    v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0); p = p * H + g.lo
    if M is not None: mid = p.mean(0); p = (p - mid) @ np.array(M).T; p[:, 2] -= p[:, 2].min() + .03
    me = bpy.data.meshes.new(name); me.from_pydata((p + np.array(at)).tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); me.update(); bm = bmesh.new(); bm.from_mesh(me)
    loose = sorted(islands(bm), key=len) if name == 'hi' and len(bm.verts) < 15000 else []; [bmesh.ops.delete(bm, geom=i, context='VERTS') for i in loose[:-1] if len(i) < 60]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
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

# ---- the fixed one: whole; cracked: its eyes are open, light in fine cracks; worn: wide cracks and pieces gone; its foot; its pieces
G = Grid(2.75, 1.2, 3.2); MID = (0, 0, 1.5); floor = -G.Z; N = np.random.default_rng(12)
F, L = face(G, False); F = np.maximum(F, floor); h = mesh(G, F, moss, (0, 0, 0), 'hi'); thin('whole', [h], TRIS['whole'], [h, mesh(G, L, LIT[1.0], (0, 0, 0), 'hl')], (0, 0, 0), MID)
F, L = face(G, True); F = np.maximum(F, floor); n = 26; S = np.stack([N.uniform(-2.4, 2.4, n), N.uniform(-.7, .7, n), N.uniform(.1, 2.9, n)], 1); own, edge = cells(G, S, 50)
for name, x, w0, off, k in (('cracked', 8, .020, (), 1.0), ('worn', 16, .042, ((1.5, -.6, 2.8), (-2.2, .5, 2.4), (-.3, .6, 2.9)), 1.0)):
    at = (x, 0, 0); far = np.sqrt((G.X - .9) ** 2 + (G.Z - 2.3) ** 2); w = np.clip(w0 - far * .007, .006, w0); crack = edge - w; F1 = np.maximum(F, -np.maximum(crack, -(F + .30))); gone = [int(np.linalg.norm(S - np.array(o), axis=1).argmin()) for o in off]
    if gone: chip = np.maximum(np.where(np.isin(own, gone), -edge - .01, .3), -(F + .42)); F1 = np.maximum(F1, -chip)
    a = mesh(G, F1, moss, at, 'hi'); base = np.maximum(F, -np.maximum(np.where(np.isin(own, gone), -edge - .01, .3), -(F + .42))) if gone else F; low = mesh(G, base, moss, at, 'base')
    heat = np.maximum(np.maximum(F + .20, -(F + .50)), np.maximum(crack + .008, np.where(np.isin(own, gone), .3, -9))); thin(name, [low], TRIS[name], [a, mesh(G, heat, LIT[k], at, 'hl'), mesh(G, np.maximum(L, np.where(np.isin(own, gone), .3, -9)), LIT[.6 if gone else 1.0], at, 'hl')], at, MID); bpy.data.objects.remove(low)
at = (24, 0, 0); n = 30; S2 = np.stack([N.uniform(-2.4, 2.4, n), N.uniform(-.7, .7, n), N.uniform(.1, .9, n)], 1); own2, edge2 = cells(G, S2, 80); rim = np.clip(np.maximum(np.abs(G.X) / 2.4, np.abs(G.Y) / .68), 0, 1)
tall = (LOW + G.noise(.4, 70) * .16 + G.noise(.16, 71) * .09 + np.tile((-.46, .16, -.12, .10, -.34), n)[:n].astype(np.float32)[own2]) * (.26 + .46 * rim ** 4); foot = mesh(G, np.maximum(F, G.Z - tall), rock, at, 'hi'); hi, R = [foot], np.random.default_rng(97)
S3 = np.stack([N.uniform(-2.3, 2.3, REST), N.uniform(-.25, .25, REST), np.tile((1.0, 1.9, 2.6), REST)[:REST]], 1); S3[:, 0] = [(i // 3 - 1) * 1.6 + N.uniform(-.4, .4) for i in range(REST)]; own3, edge3 = cells(G, S3, 90)
for i, (a, b_) in enumerate(((-2.2, 1.25), (-.9, -1.3), (.5, 1.35), (1.7, -1.2), (2.5, 1.0), (-2.6, -1.0), (.3, -1.55))): hi.append(mesh(G, np.maximum(F, np.where(own == (i * 3 + 1) % 26, -edge + .015, .3)), rock, (at[0] + a, b_, 0), 'hi', Quaternion(R.normal(size=4)).normalized().to_matrix() * .38))
hi = [o for o in hi if o]; f = thin('foot_', [foot], TRIS['foot'], [], at, MID); lows = [thin(f'c{i}', [o], 14, [], at, MID) for i, o in enumerate(hi[1:])]; thin('foot', [f] + lows, 9999, hi, at, MID)
for q in [f] + lows: PARTS.pop(q.name); bpy.data.objects.remove(q)
above = np.maximum(F, tall - G.Z)
for i in range(REST): at = (32 + 7 * i, 0, 0); o = mesh(G, np.maximum(above, np.where(own3 == i, -edge3 + .012, .3)), rock, at, 'hi'); c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices); thin(f'bit{i}', [o], TRIS['bit'], [o], (0, 0, 0), c)
# ---- the loose one
g = Grid(1.6, 1.6, 2.8); F, L = cube(g); at = (-8, 0, 0); h = mesh(g, np.maximum(F, floor[:1, :1, :1] * 0 - g.Z), pale, at, 'hi'); thin('loose', [h], TRIS['loose'], [h, mesh(g, L, LIT[1.0], at, 'hl')], at, (0, 0, 1.25))

if len(ARGS) > 1: os.makedirs(ARGS[1], exist_ok=True); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ARGS[1], 'blocks-high.blend'), copy=True); say('high saved')
# ---- one picture for all: unwrap, bake, and bring each into its own frame
low = [p[0] for p in PARTS.values()]; bpy.ops.object.select_all(action='DESELECT')
for o in low: o.data.uv_layers.new(name='uv'); o.select_set(True)
bpy.context.view_layer.objects.active = low[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, area_weight=.3); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.005); bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene; import addon_utils; addon_utils.enable('cycles'); sc.render.engine = 'CYCLES'; import desk_blender; say(desk_blender.gpu(sc)); sc.cycles.use_denoising = False
world = bpy.data.worlds.new('w'); sc.world = world; PIX = {}
skin = bpy.data.materials.new('blocks'); skin.use_nodes = True; nt = skin.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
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
turn = Matrix.Rotation(pi / 2, 4, 'Z') @ Matrix.Identity(4)
for name, (o, _, mid) in PARTS.items():
    c = Vector(mid) if not name.startswith('bit') else Vector(mid); o.data.transform(Matrix.Scale(.01, 4) @ turn @ Matrix.Translation(-c)); o.location = (0, 0, 0)
    if name.startswith('bit'): q = Vector((32 + 7 * int(name[3:]), 0, 1.5)); o.location = Matrix.Scale(.01, 4) @ turn @ (c - q)         # (where it is in the whole block)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in low]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'blocks.glb'), use_selection=True, export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_apply=True, export_animations=False, export_extras=False)
for i, n in enumerate(('whole', 'cracked', 'worn', 'foot', 'loose')): PARTS[n][0].location = (0, .07 * i, .015)                     # (in the .blend side by side, to look at)
for o in low:
    if o.name.startswith('bit'): o.location += Vector((.06, .07, .015))
for im in list(bpy.data.images):
    if not im.users: bpy.data.images.remove(im)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'blocks.blend'), compress=True)
print('PARTS', {o.name: len(o.data.polygons) for o in low}, os.path.getsize(os.path.join(OUT, 'blocks.glb')))
