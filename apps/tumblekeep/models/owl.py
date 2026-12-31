# Builds the two stone owls and the carved stone on their pedestals (../STYLE.md; what they do: ../owl.js; drawn by ../owl-draw.js): owl.glb: the sleeper whole and hit once and twice, the screecher, the pedestal's cap with its ring of light.
# Shaped in detail as fields on a grid (the shapes: ../art/concept/owls.py), thinned, and their detail baked into one picture for all, as in extras.py.
#   py -3 desk.py --name owl blender owl.py --get owl.glb owl.blend -- apps/tumblekeep/models      (on the faster computer; a second folder after it: pictures, --get them too)
# 1 unit is 1 cm: an owl looks along x and stands on z = 0, the cap's top is z = 0. In owl.glb: metres. What gives light is white in the emissive picture: the game gives it its side's colour.
import sys, os, math, time; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, os.path.join(HERE, '..', 'art', 'concept')]
import numpy as np, bpy, bmesh, openvdb
from mathutils import Vector, Matrix
from common import mat, reset
ARGS = [os.path.abspath(a) for a in sys.argv[sys.argv.index('--') + 1:] if not a.startswith('desk:')]; OUT = ARGS[0]; H, SIZE = .04, 1024; pi = math.pi; T0 = time.time()
def say(t): print(f'{time.time() - T0:.0f} s', t, flush=True)
frac = lambda x: x - np.floor(x)
class Grid:
    """a field F (below 0: stone), shaped by adding to it and cutting from it; what is given a y > 0 with both=True, and every cap, is there on both sides"""
    def __init__(g, lo, hi): g.lo = np.array(lo, np.float32); g.ax = [np.arange(a, c, H, np.float32) for a, c in zip(lo, hi)]; g.X, g.Y, g.Z = np.meshgrid(*g.ax, indexing='ij'); g.A = np.abs(g.Y); g.F = np.full(g.X.shape, 9, np.float32)
    def ell(g, c, r, both=False): p = [x - q for x, q in zip((g.X, g.A if both else g.Y, g.Z), c)]; a = np.sqrt(sum((q / e) ** 2 for q, e in zip(p, r))); e = np.sqrt(sum((q / e ** 2) ** 2 for q, e in zip(p, r))); return a * (a - 1) / np.maximum(e, 1e-5)
    def cap(g, a, c, ra, rb=None):
        rb = ra if rb is None else rb; a, c = np.array(a, np.float32), np.array(c, np.float32); v = c - a; h = np.clip(sum((x - q) * e for x, q, e in zip((g.X, g.A, g.Z), a, v)) / max(v @ v, 1e-9), 0, 1)
        return np.sqrt(sum((x - q - h * e) ** 2 for x, q, e in zip((g.X, g.A, g.Z), a, v))) - (ra + (rb - ra) * h)
    def add(g, D, k=.2): h = np.clip(.5 + .5 * (g.F - D) / k, 0, 1); g.F = g.F * (1 - h) + D * h - k * h * (1 - h); return g
    def cut(g, D, k=.1): h = np.clip(.5 - .5 * (g.F + D) / k, 0, 1); g.F = g.F * (1 - h) - D * h + k * h * (1 - h); return g
    def noise(g, size, seed):
        r = np.random.default_rng(seed); out = np.zeros(g.X.shape, np.float32); v = r.uniform(-1, 1, [int((a[-1] - a[0]) / size) + 3 for a in g.ax]).astype(np.float32); I, F = [], []
        for a in g.ax: t = (a - a[0]) / size; i = t.astype(int); q = t - i; I.append(i); F.append((q * q * (3 - 2 * q)).astype(np.float32))
        for o in np.ndindex(2, 2, 2): w = [(q if k else 1 - q) for q, k in zip(F, o)]; out += v[np.ix_(*[i + k for i, k in zip(I, o)])] * w[0][:, None, None] * w[1][None, :, None] * w[2][None, None, :]
        return out
    def worn(g, a=.05): g.F += g.noise(.9, 3) * a + g.noise(.3, 4) * a * .5; return g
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
def strokes(a, b, lines, w):
    d = np.full(a.shape, 9, np.float32)
    for l in lines:
        for p, q in zip(l, l[1:]): v = np.array(q) - p; h = np.clip(((a - p[0]) * v[0] + (b - p[1]) * v[1]) / max(v @ v, 1e-9), 0, 1); d = np.minimum(d, np.hypot(a - p[0] - h * v[0], b - p[1] - h * v[1]))
    return d - w
def mesh(g, F, m, at, name):
    F = F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6; v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0)
    me = bpy.data.meshes.new(name); me.from_pydata((p * H + g.lo + np.array(at)).tolist(), [], q[:, ::-1].tolist()); me.materials.append(m); bm = bmesh.new(); bm.from_mesh(me); [bmesh.ops.delete(bm, geom=i, context='VERTS') for i in sorted(islands(bm), key=len)[:-1]]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); link(o); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); return o
def ball(c, r, m, at, squash=(1, 1, 1), turn=Matrix.Identity(4)):
    me = bpy.data.meshes.new('ball'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=16, radius=r); bm.to_mesh(me); bm.free(); me.materials.append(m); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.transform(Matrix.Translation(Vector(c) + Vector(at)) @ turn @ Matrix.Diagonal((*squash, 1))); o = bpy.data.objects.new('ball', me); link(o); return o
# (what is thinned has its eyes in it, so that the light in them lies on its skin)
def sockets(g, balls): return np.minimum.reduce([g.ell(b[:3], [b[3] * e for e in b[4]]) for b in balls])
PARTS = {}                                                                                              # name -> (the thin mesh, the detailed ones it is baked from, its place)
def thin(name, src, tris, highs, at):
    me = src.data.copy(); me.name = name; o = bpy.data.objects.new(name, me); link(o); n = 2 * len(me.polygons); bpy.context.view_layer.objects.active = o
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d'); PARTS[name] = (o, highs, Vector(at)); say(f'{name} {n} -> {len(me.polygons)}')
def scales(g, z0, z1, w=.62, h=.50, deep=.085):
    """rows of overlapping breast feathers on what looks forward, their tips standing off"""
    s = frac((g.Z + .17 * np.abs(np.cos(pi * g.Y / w))) / h); on = np.clip((g.X - .15) / .5, 0, 1) * np.clip((g.Z - z0) / .3, 0, 1) * np.clip((z1 - g.Z) / .3, 0, 1); g.F -= deep * (1 - s) * on
def feet(g, x, y):
    for e in (-.30, 0, .30): g.add(g.cap((x - .5, y + e * .5, .22), (x + .28, y + e, .12), .19, .15), .06)

TRIS = dict(sleeper=690, sleeper_2=690, sleeper_1=690, screecher=690, cap=250); reset(); link = bpy.context.scene.collection.objects.link
stone = mat('stone', (.37, .355, .32), .9, noise=(.23, .225, .205), bump=.7, bscale=5, moss=(.045, .11, .018), mossy=.22); BLACK = mat('black', (.012, .012, .012), .9); LIT = mat('lit', (.02, .02, .02), 1, emit=(1, 1, 1), es=1)
# ---- the sleeper: a round one, its brows down over its eyes, its beak a little open
g = Grid((-2.5, -2.6, -.2), (2.7, 2.6, 5.2)); g.add(g.ell((0, 0, 2.15), (1.95, 2.02, 2.15))).add(g.ell((-.05, 0, 3.15), (1.72, 1.80, 1.55)), .5); g.add(g.cap((.55, .95, 4.25), (.20, 1.30, 4.85), .36, .16), .3); scales(g, .3, 2.1, .75, .55, .10)
w = g.ell((-.15, 1.72, 1.75), (1.35, .48, 1.45), True) + .08 * np.abs(np.sin((g.X * .8 + g.Z * .5) * 4.6)) ** .5 * np.clip((1.9 - g.Z) / .5, 0, 1); g.add(w, .08); feet(g, 1.45, .72)
g.add(g.ell((1.32, .78, 2.78), (.62, .70, .52), True), .16); g.add(g.cap((1.62, .25, 3.62), (1.05, 1.42, 3.92), .20, .15), .16); g.cut(g.ell((1.95, .74, 3.36), (.42, .40, .15), True), .05); g.cut(g.ell((2.05, 0, 2.72), (.55, .27, .24)), .06); g.add(g.cap((1.70, 0, 3.62), (2.28, 0, 2.98), .27, .10), .10); g.add(g.cap((1.70, 0, 2.34), (2.12, 0, 2.40), .24, .12), .08); g.worn(.06)
whole = np.maximum(g.F, -g.Z - .03)
def eyes(at, which=(-1, 1)): return [ball((1.50, s * .74, 3.37), .30, LIT, at, (.8, 1.18, .42)) for s in which] + [ball((1.50, 0, 2.72), .22, BLACK, at)]
# (each thrown block breaks a piece off it, and the cracks run on: first its one ear and a wing, then a side of its head with the eye)
bite = lambda c, r, s: g.ell(c, r) + g.noise(.5, s) * .22 + g.noise(.2, s + 1) * .08
once = np.minimum(bite((.3, 1.55, 4.75), (.95, .75, .85), 20), bite((-.2, 2.35, 1.4), (1.2, .62, 1.0), 22)); twice = np.minimum(np.minimum(once, bite((.75, -1.45, 4.15), (1.45, 1.0, 1.05), 24)), bite((1.65, 1.0, 1.0), (.75, .8, .6), 26))
LINES = [[(1.25, 4.2), (.98, 3.75), (1.2, 3.05), (1.0, 2.5), (1.3, 1.95), (1.05, 1.4)], [(1.0, 2.5), (.55, 2.05), (.45, 1.5)]]; MORE = [[(-.75, 3.5), (-.95, 2.9), (-.55, 2.3), (-.85, 1.6), (-.6, .9)], [(-.55, 2.3), (.05, 1.95), (.45, 1.5)], [(-.85, 1.6), (-1.5, 1.35)]]
for i, (name, off, lines, which) in enumerate((('sleeper', None, [], (-1, 1)), ('sleeper_2', once, LINES, (-1, 1)), ('sleeper_1', twice, LINES + MORE, (1,)))):
    at = (8 * i, 0, 0); F = whole if off is None else np.maximum(whole, -off); c = strokes(g.Y + g.noise(.3, 9) * .10, g.Z, lines, .055) if lines else 9; cracked = np.maximum(F, -np.maximum(np.maximum(c, .4 - g.X), -(F + .16)))
    hi = mesh(g, cracked, stone, at, name + '_'); src = mesh(g, np.minimum(F, sockets(g, [(1.50, s * .74, 3.37, .30, (.8, 1.18, .42)) for s in which] + [(1.50, 0, 2.72, .22, (1, 1, 1))])), stone, at, 'src'); thin(name, src, TRIS[name], [hi] + eyes(at, which), at); bpy.data.objects.remove(src)
# ---- the screecher: its wings thrown up, its beak wide open
g = Grid((-2.4, -3.3, -.2), (3.3, 3.3, 7.2)); at = (24, 0, 0); g.add(g.cap((-.55, 0, 1.0), (.55, 0, 3.3), 1.15, .95)).add(g.ell((.95, 0, 4.15), (1.25, 1.20, 1.0)), .3).add(g.cap((-.9, 0, .8), (-1.5, 0, .1), .5, .3), .3); scales(g, .7, 3.1, .60, .52, .09); feet(g, .95, .60)
y, z = g.A, g.Z; f = (y - .85) / .42; top = 3.5 + 1.5 * np.sqrt(np.clip((y - .8) / 2.0, 0, 1)) + 1.5 * np.clip((y - .8) / 2.0, 0, 1); low = .9 + .62 * np.floor(f) + .34 * np.abs(frac(f) - .5) * 1.6
wing = np.maximum(np.maximum(np.abs(g.X + .25 + .10 * (y - 1)) - (.38 - .045 * (y - .9)), z - top), np.maximum(low - z, np.maximum(y - 2.92, .3 - y))) + .07 * np.exp(-((frac(f)) * (1 - frac(f)) / .05)) * (z < top - .95); g.add(wing * .8, .12)
g.add(g.cap((1.95, .10, 4.75), (.55, 1.28, 5.55), .24, .13), .14); g.add(g.cap((1.75, 0, 4.62), (2.75, 0, 4.12), .42, .10), .14); g.add(g.cap((1.45, 0, 3.25), (2.45, 0, 2.85), .40, .15), .12); g.cut(g.cap((1.30, 0, 3.85), (2.9, 0, 3.50), .30, .36), .06); g.cut(g.ell((1.98, .72, 4.45), (.34, .34, .20), True), .05); g.worn(.055)
F = np.maximum(g.F, -g.Z - .03); hi = mesh(g, F, stone, at, 'screecher_'); src = mesh(g, np.minimum(F, sockets(g, [(1.70, s * .68, 4.44, .25, (.8, 1.15, .62)) for s in (-1, 1)] + [(1.22, 0, 3.80, .30, (1, 1, 1))])), stone, at, 'src'); thin('screecher', src, TRIS['screecher'], [hi] + [ball((1.70, s * .68, 4.44), .25, LIT, at, (.8, 1.15, .62), Matrix.Rotation(s * .35, 4, 'X')) for s in (-1, 1)] + [ball((1.22, 0, 3.80), .30, LIT, at)], at); bpy.data.objects.remove(src)
# ---- the cap: a round carved stone, a ring of light in a groove round it
g = Grid((-2.3, -2.3, -1.0), (2.3, 2.3, .3)); at = (32, 0, 0); r = np.hypot(g.X, g.Y); g.F = np.maximum(r - 2.0 + .06 * np.abs(np.sin(np.arctan2(g.Y, g.X) * 6)) ** 8, np.abs(g.Z + .43) - .43); g.worn(.03); solid = g.F.copy(); g.cut(np.hypot(r - 2.02, g.Z + .42) - .13, .04)
hi = mesh(g, g.F, stone, at, 'cap_'); base = mesh(g, solid, stone, at, 'base_'); lit = mesh(g, np.hypot(r - 1.92, g.Z + .42) - .075, LIT, at, 'ring_'); thin('cap', base, TRIS['cap'], [hi, lit], at); bpy.data.objects.remove(base)
# ---- one picture for all: unwrap, bake, and bring each into its own frame
low = [p[0] for p in PARTS.values()]; [o.data.validate() for o in low]; bpy.ops.object.select_all(action='DESELECT')
for o in low: o.data.uv_layers.new(name='uv'); o.select_set(True)
bpy.context.view_layer.objects.active = low[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.004, area_weight=.3); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.005); bpy.ops.object.mode_set(mode='OBJECT')
sc = bpy.context.scene; import addon_utils; addon_utils.enable('cycles'); sc.render.engine = 'CYCLES'; import desk_blender; say(desk_blender.gpu(sc)); sc.cycles.use_denoising = False
world = bpy.data.worlds.new('w'); sc.world = world; PIX = {}
skin = bpy.data.materials.new('owls'); skin.use_nodes = True; nt = skin.node_tree; node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
for o in low: o.data.materials.clear(); o.data.materials.append(skin)
def bake(kind, **kw):
    im = bpy.data.images.new(kind, SIZE, SIZE); im.colorspace_settings.name = 'sRGB' if kind == 'DIFFUSE' else 'Non-Color'; node.image = im; first = True; sc.cycles.samples = 24 if kind == 'AO' else 4; say(kind)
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
for o, _, mid in PARTS.values(): o.data.transform(Matrix.Scale(.01, 4) @ Matrix.Translation(-mid)); o.location = (0, 0, 0)
bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in low]
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'owl.glb'), use_selection=True, export_image_format='JPEG', export_jpeg_quality=88, export_yup=True, export_apply=True, export_animations=False, export_extras=False)
for i, o in enumerate(low[:4]):                                                                          # (in the .blend side by side on their caps, to look at)
    o.location = (0, .08 * i, 0); c = PARTS['cap'][0] if not i else bpy.data.objects.new(f'cap.{i}', PARTS['cap'][0].data); c.location = o.location
    if i: link(c)
for im in list(bpy.data.images):
    if not im.users: bpy.data.images.remove(im)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'owl.blend'), compress=True)
print('PARTS', {o.name: len(o.data.polygons) for o in low}, os.path.getsize(os.path.join(OUT, 'owl.glb')))
# a look at them
if len(ARGS) > 1:
    os.makedirs(ARGS[1], exist_ok=True); L = B.inputs['Emission Color'].links[0].from_socket; mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs[0].default_value = 1; nt.links.new(L, mix.inputs[6]); mix.inputs[7].default_value = (0, .16, 1, 1); nt.links.new(mix.outputs[2], B.inputs['Emission Color']); B.inputs['Emission Strength'].default_value = 2.5
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.5, .6, .4); link(sun); world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .7, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .6
    for o in bpy.data.objects: o.hide_render = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); sc.camera = cam; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1700, 640; cam.data.lens = 60; cam.data.clip_start = .01
    for name, eye in (('front', (.60, .06, .12)), ('back', (-.55, .20, .22))):
        cam.location = eye; cam.rotation_euler = (Vector((0, .12, .026)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(ARGS[1], f'owl-{name}.png'); bpy.ops.render.render(write_still=True)
