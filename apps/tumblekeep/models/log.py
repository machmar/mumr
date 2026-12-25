# Builds the double spiral's hollow trees (../STYLE.md; where they lie and how a boulder goes through them: ../log.js TREES; drawn by ../model.js): log.glb: 'short', 'sides', 'long' (its near part, up to where it is deep in the rock) and
# 'end' (where the long one's far limb comes out of the rock again). Shaped in detail as fields on a grid, thinned, and the detail baked into one picture for all, with the baking of extras.py.
#   py -3 desk.py --name log blender log.py --get log.glb log.blend tmp/log-a.png tmp/log-b.png -- apps/tumblekeep/models apps/tumblekeep/models/tmp      (on the faster computer)
# 1 unit is 1 cm, in the tree's own frame: x along the road from where the trunk begins ('end': from its far end), y across it (+: the mountain), z up from the road's floor. In log.glb: metres.
# One sees into it only as far as DEEP, less than to where the ways part; behind that it is black. The knot holes are pits: what is white in the emission picture shines in the colour of the boulder that is behind it (../model.js).
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(HERE, 'extras.py'), encoding='utf8').read()
exec(src.split('\nTOP, ROPE, HIGH')[0]); H, SIZE = .08, 1536; TRIS = dict(short=950, sides=1300, long=1080, end=260); DEEP = 4.6
reset(); link = bpy.context.scene.collection.objects.link
bark = mat('bark', (.185, .125, .078), .95, noise=(.095, .064, .040), bump=.8, bscale=9, moss=(.05, .12, .02), mossy=.26); pale = mat('pale', (.52, .37, .21), .9, noise=(.34, .23, .125), bump=.5, bscale=10); dark = mat('dark', (.13, .08, .045), .95, noise=(.07, .045, .025), bump=.7, bscale=8)
for m in (bark, pale, dark):                                                                            # (their grain was made for a unit of 10 cm)
    N, K = m.node_tree.nodes, m.node_tree.links; s = N.new('ShaderNodeVectorMath'); s.operation = 'SCALE'; s.inputs['Scale'].default_value = .1; geo = next(x for x in N if x.type == 'NEW_GEOMETRY'); [K.new(s.outputs[0], l.to_socket) for l in list(geo.outputs['Position'].links)]; K.new(geo.outputs['Position'], s.inputs[0])
    for x in N:
        if x.type == 'BUMP': x.inputs['Distance'].default_value = .4
black = mat('black', (.003, .002, .001), 1); LIT = mat('lit', (.012, .008, .005), 1, emit=(1, 1, 1), es=1)
# half its width, the height of its middle, from there to its top: outside and inside
R1, V1 = (5.3, 1.2, 5.2), (4.02, 1.2, 3.7); R2, V2 = (2.95, 1.75, 2.75), (1.95, 1.75, 1.95); TOP = pi / 2
HOLES = [(1.9, TOP + .45, .75, .32), (3.4, TOP - .5, 1.3, .30), (4.6, TOP + .15, 1.0, .5), (6.0, TOP - .95, .8, .38), (6.6, TOP + .75, 1.2, .28), (8.2, TOP - .25, 1.2, .34), (2.6, TOP - 1.05, .6, .42), (8.6, TOP - .85, .7, .3), (9.4, TOP + .45, .8, .3)]      # (how far along, round, how long, how wide)
def curve(P):
    P = np.array(P, float)
    for _ in range(3): Q = np.empty((2 * len(P) - 2, 2)); Q[0::2] = P[:-1] * .75 + P[1:] * .25; Q[1::2] = P[:-1] * .25 + P[1:] * .75; P = np.vstack([P[:1], Q, P[-1:]])
    return P
# (path, outside, inside, (is its beginning open, is its end open), seed, holes, does it lie over the road and its walls)
trunk = lambda end: (curve([(0, 0), (end / 2, .1), (end, 0)]), R1, V1, (True, False), 1, [q for q in HOLES if q[0] < end - 2], True)
limb = lambda P, seed, over=False, ends=(False, True): (curve(P), R2, V2, ends, seed, [], over)
PLAN = dict(
    short=((-1.5, -7, -3), (23, 12, 6.6), [trunk(8.6), limb([(5, -1.7), (8, -2.05), (13.5, -2.1)], 2, True), limb([(5, 1.5), (8, 2.2), (10.8, 5.4), (13.6, 7), (16.4, 6.2), (19.6, 3.4)], 3)]),
    sides=((-1.5, -12, -3), (33, 13, 6.6), [trunk(13.6), limb([(7.5, -1.5), (11.5, -1.8), (14.6, -4.2), (17.4, -7.4), (20.4, -7.4), (22.8, -5.2), (24.6, -3.4)], 2), limb([(7.5, 1.5), (12, 1.7), (15.5, 4.6), (19, 8.6), (24.5, 8.6), (27.5, 5.6), (29.8, 3.4)], 3)]),
    long=((-1.5, -7, -3), (25, 15, 6.6), [trunk(13.6), limb([(7.5, -1.7), (11, -2.05), (19, -2.1)], 2, True), limb([(7.5, 1.5), (12, 1.7), (15.5, 4.8), (19.5, 11.3), (22.5, 11.3)], 3, ends=(False, False))]),
    end=((-16, -1, -3), (3, 15, 6.6), [limb([(-14, 11.3), (-10, 11.3), (-4.8, 7.4), (0, 3.4)], 4)]))

def grid(lo, hi): g = Grid.__new__(Grid); g.lo = np.array(lo, np.float32); g.ax = [np.arange(a, b, H, np.float32) for a, b in zip(lo, hi)]; g.X, g.Y, g.Z = np.meshgrid(*g.ax, indexing='ij'); return g
def on(P, S, D):
    """how far along a path each place is, how far to its left, and how far before its beginning and behind its end"""
    best = np.full(S.shape, 1e9); T, L = np.zeros(S.shape), np.zeros(S.shape); t = 0
    for a, c in zip(P, P[1:]):
        v = c - a; n = np.hypot(*v)
        if n < 1e-6: continue
        v = v / n; x, y = S - a[0], D - a[1]; w = np.clip(x * v[0] + y * v[1], 0, n); e = np.hypot(x - v[0] * w, y - v[1] * w); m = e < best; best = np.where(m, e, best); T = np.where(m, t + w, T); L = np.where(m, y * v[0] - x * v[1], L); t += n
    a, c = (P[1] - P[0]) / np.hypot(*(P[1] - P[0])), (P[-1] - P[-2]) / np.hypot(*(P[-1] - P[-2])); return T, L, -((S - P[0, 0]) * a[0] + (D - P[0, 1]) * a[1]), (S - P[-1, 0]) * c[0] + (D - P[-1, 1]) * c[1], t
def shape(g, limbs):
    """-> its wood, its pits' floors, and what each place is (0 bark, 1 pale: a broken end, 2 dark: inside, 3 black)"""
    S, D, h = g.X[:, :, 0], g.Y[:, :, 0], g.ax[2][None, None, :]; n1, n2, n3 = g.noise(2.2, 3), g.noise(.8, 4), g.noise(.3, 5); big = lambda: np.full(g.X.shape, 9, np.float32); out, hole, every, pit = big(), big(), big(), big(); end = np.zeros(g.X.shape, bool); shut = big()
    for P, r, v, ends, seed, holes, over in limbs:
        T, L, E0, E1, long = (x[..., None].astype(np.float32) if np.ndim(x) else x for x in on(P, S, D)); w, c, up = r; x, y = L / w, (h - c) / up; rad = np.sqrt(x * x + y * y); a = np.arctan2(y, x)
        fur, fin = np.abs(np.sin(a * 6.5 + n1 * .9 + .10 * T + seed)) ** .6, np.abs(np.sin(a * 17 + n2 * 1.2 + .1 * T)) ** .6; F = (rad - 1) * min(w, up) - .42 * (fur - .75) - .13 * fin - n2 * .08 - n3 * .05 - n1 * .20
        if over: F = np.maximum(F, np.where(h < 2.45, np.abs(D)[..., None] - 4.72, -9)); F = np.maximum(F, -.9 - h)
        body = F
        for i, (E, o) in enumerate(((E0, ends[0]), (E1, ends[1]))): F = np.maximum(F, E + (.55 * np.sin(a * 3 + seed + i) + n2 * .35 + n3 * .12 if o else 0))
        end = np.where(F < out, (F > body + .02) & (np.maximum(E0 if ends[0] else -9, E1 if ends[1] else -9) > -1.5), end); out = smin(out, F, .5)
        w, c, up = v; x, y = L / w, np.maximum(h - c, 0) / up; V = np.maximum((np.sqrt(x * x + y * y) - 1) * min(w, up) + n2 * .10, (.02 if not over else -.35) - h); V = np.maximum(V, (np.abs(D)[..., None] > 4.95) * (.02 - h))
        for E, o in ((E0, ends[0]), (E1, ends[1])): V = np.maximum(V, E - (3 if o else -1.5))
        every = np.minimum(every, V); far = np.minimum(-E0 if ends[0] else 99, -E1 if ends[1] else 99) - DEEP; hole = np.minimum(hole, np.maximum(V, far)); shut = np.where(V < .25, np.minimum(shut, -far), shut)
        for t0, a0, lt, la in holes: e = np.sqrt(((T - t0 + n2 * .25) / lt) ** 2 + ((a - a0) * 4.4 / la) ** 2); pit = np.minimum(pit, np.maximum((e - 1) * min(lt, la), -y * 4))
    F = np.maximum(out, -hole); floor = np.maximum(np.maximum(pit - .06, out + .62), -(out + .86)); F = np.maximum(F, -np.maximum(pit, -(out + .66))); kind = np.where(shut < .12, 3, np.where((hole < .16), 2, np.where(end | (pit < .12), 1, 0)))
    return F, floor, kind
def surface(g, F, name, mats, kind=None):
    F = F.copy(); F[0], F[-1], F[:, 0], F[:, -1], F[:, :, 0], F[:, :, -1] = (1,) * 6
    v = openvdb.FloatGrid(9.0); v.copyFromArray(F.astype(np.float32)); p, q = v.convertToQuads(0.0); a, b_, c = p[q[:, 0]], p[q[:, 1]], p[q[:, 2]]; q = q if (np.cross(a, b_) * c).sum() > 0 else q[:, ::-1]      # (outwards)
    me = bpy.data.meshes.new(name); me.from_pydata((p * H + g.lo).tolist(), [], q.tolist()); [me.materials.append(m) for m in mats]
    if kind is not None: i = np.clip(p[q].mean(1).round().astype(int), 0, np.array(F.shape) - 1); me.polygons.foreach_set('material_index', kind[i[:, 0], i[:, 1], i[:, 2]].astype(np.int32))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.update()
    o = bpy.data.objects.new(name, me); link(o); s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 2; bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='s'); return o
for name, (lo, hi, limbs) in PLAN.items():
    g = grid(lo, hi); F, L, kind = shape(g, limbs); o = surface(g, F, name + '_', [bark, pale, dark, black], kind); lit = surface(g, L, name + '_lit', [LIT]) if limbs[0][5] else None; thin(name, [o], TRIS[name], [o, lit], (0, 0, 0), (0, 0, 0)); del g, F, L, kind
    # (what lies in the road's floor or under it nobody sees; and the light one must not come up through the road where the detailed one does not)
    bm = bmesh.new(); bm.from_mesh(PARTS[name][0].data); bmesh.ops.delete(bm, geom=[f for f in bm.faces if max(v.co.z for v in f.verts) < -.55 and name != 'sides'], context='FACES'); [bmesh.ops.delete(bm, geom=i, context='VERTS') for i in sorted(islands(bm), key=len)[:-1] if len(i) < 14]; bm.to_mesh(PARTS[name][0].data); bm.free()
end = src.split('# ---- one picture for all')[1].split('\n', 1)[1].split("for i, n in enumerate(('moss'")[0].replace("'extras.glb'", "'log.glb'").replace("new('extras')", "new('log')").replace('cage_extrusion=.16, max_ray_distance=.65', 'cage_extrusion=.5, max_ray_distance=1.5'); exec(end)
for i, (o, _, _) in enumerate(PARTS.values()): o.location = (0, -.24 * i, 0)                                # (in the .blend side by side)
for im in list(bpy.data.images):
    if not im.users: bpy.data.images.remove(im)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'log.blend'), compress=True); print('PARTS', {o.name: len(o.data.polygons) for o in low}, os.path.getsize(os.path.join(OUT, 'log.glb')))
if len(ARGS) > 1:                                                                                       # a look at them
    os.makedirs(ARGS[1], exist_ok=True); nt.links.remove(B.inputs['Emission Color'].links[0])
    B.inputs['Emission Color'].default_value = (0, 0, 0, 1); sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.7, .3, .5); link(sun); world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .7, 1)
    for o in bpy.data.objects: o.hide_render = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); sc.camera = cam; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1500, 1100; cam.data.lens = 40; cam.data.clip_start = .01
    for name, eye, to in (('a', (-.45, -.95, .62), (.12, -.34, 0)), ('b', (.75, -.85, .55), (.14, -.34, 0))): cam.location = eye; cam.rotation_euler = (Vector(to) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(ARGS[1], f'log-{name}.png'); bpy.ops.render.render(write_still=True)
