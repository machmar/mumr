# Builds the giant's arm that holds the main display (../STYLE.md, ../stand.js): arm.glb, one piece: a forearm out of the floor, and a hand behind the slab with its fingers over the top.
#   import sys; sys.path.insert(0, 'apps/tumblekeep/models'); import desk_blender as d, arm as a
#   a.build(); a.bake(); a.finish(); a.export(); a.save()          (desk.py blender ... --get arm.glb arm.blend)
# Its origin is the middle of the slab's front, the slab upright in x and leaning back by LEAN as the board does; it reaches 1.75 m down: the page cuts it off at the floor (stand.js).
# Shaped in the giants' own way (build.py). The numbers here are cm in the slab's own frame: x right, u up along the slab, f out of its front; 1 unit is 10 of them.
import os, math, random, bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
import build as b
from build import obj, col, clear, Soup

LEAN, TOP, ZC = .15, 21.2, 17.8                                                                          # the board's pitch, the slab's top edge over its middle, the middle over the bottom of the arm (units)
def P(x, u, f): c, s = math.cos(LEAN), math.sin(LEAN); return (x / 10, -(-u * s + f * c) / 10, ZC + (u * c + f * s) / 10)
SKIN = 'arm'; W = b.Clay.W
# each finger from its knuckle: where it goes over the edge, how thick it is, how far it hangs down in front
FINGERS = [(-7.7, 1.95, 3.6), (-2.7, 2.3, 5.4), (2.7, 2.4, 5.9), (8.0, 2.25, 4.7)]                          # little to index: a right hand, seen from its palm's side
ARM = [((0, -9, -11.8), 6.2), ((.8, -20, -13.0), 6.9), ((2.6, -36, -15.2), 9.6), ((4.6, -52, -17.2), 11.6), ((6.4, -68, -19.4), 10.6), ((7.2, -82, -21.0), 9.4), ((5.6, -100, -20.6), 11.2), ((3.2, -125, -19.4), 13.0), ((1.5, -178, -18.4), 14.6)]

def shape():
    b.H = .03; b.X0, b.X1, b.Y0, b.Y1, b.Z0, b.Z1 = -2.0, 2.6, -.8, 5.4, 0, 20.9; b.TEX = 2048; b.HC = np.array((99., 0, 0)); b.SKIN = SKIN; c = b.Clay(); G = c.G; r = random.Random(23)
    def cap(a, e, ra, re, k=.05, op='add'): c.cap(G, W, P(*a), P(*e), ra / 10, re / 10, k, op)
    def ball(a, R, k=.1, op='add'): c.ell(G, W, P(*a), (R / 10,) * 3, k, op)
    def ring(at, axis, R, t):
        w = np.array(P(*at)); n = np.array(P(*(np.array(at) + axis))) - w; n /= np.linalg.norm(n); R, t = R / 10, t / 10
        def fn(X, Y, Z): q = [X - w[0], Y - w[1], Z - w[2]]; a = sum(q[i] * n[i] for i in range(3)); d = np.sqrt(np.maximum(sum(v * v for v in q) - a * a, 0)); return np.sqrt((d - R) ** 2 + a * a) - t
        m = R + t + .05; c.put(G, fn, w - m, w + m, .03, 'cut')
    for (a, ra), (e, re) in zip(ARM, ARM[1:]): cap(a, e, ra, re, .35)
    # what makes it an arm: the two muscles of the forearm, the elbow, the bones of the wrist
    cap((-3.0, -28, -14), (-2.0, -54, -16), 5.0, 7.2, .5); cap((-2.0, -54, -16), (2.5, -84, -19), 7.2, 5.5, .5); cap((8.6, -34, -14.5), (12.0, -60, -18), 5.0, 6.8, .45); ball((8.6, -83, -28.5), 5.6, .5); ball((12.8, -80, -20), 4.8, .4); ball((-5.4, -13.5, -13.4), 2.5, .25); ball((5.8, -12.5, -13.8), 2.2, .25)
    # the palm behind the slab, and its fingers over the edge
    for (x, R, over) in FINGERS: cap((x * .55, -7, -11.2), (x * .84, TOP - 7.0, -8.8), 4.6, R * 1.28, .3)
    cap((-6.0, -2, -10.6), (5.6, -1, -10.8), 4.4, 5.0, .4); cap((-4, 8, -10), (5, 8.5, -10), 3.6, 4.0, .4)
    for x, R, over in FINGERS:
        J = [np.array(q, float) for q in ((x * .84, TOP - 7.0, -8.4), (x * .97, TOP + R * 1.02, -5.9), (x * 1.02, TOP + R * .98, 1.6), (x * 1.05, TOP - over, R * 1.0))]; S = (1.26, 1.10, 1.02, .88)
        for i in range(3): cap(J[i], J[i + 1], R * S[i], R * S[i + 1], .05)
        for i, bk in ((1, (0, .75, -.65)), (2, (0, .72, .68))):                                          # a knuckle on its back, between two creases
            ball(J[i] + np.array(bk) * R * .22, R * .98, .10); u, v = J[i] - J[i - 1], J[i + 1] - J[i]; u /= np.linalg.norm(u); v /= np.linalg.norm(v)
            ring(J[i] - u * R * .80, u, R * S[i] * 1.10, .40); ring(J[i] + v * R * .75, v, R * S[i] * 1.08, .36)
        ball(J[0] + np.array((0, .5, -1.0)) * R * .55, R * 1.12, .22)
        ring(J[3] + np.array((0, -R * .05, R * .72)), np.array((0, 0, 1.0)), R * .56, .30)                          # the edge of its nail
        ring(J[3] + np.array((0, over * .42, 0)), np.array((0, 1.0, 0)), R * .99, .30)
    T_ = [(4.2, -7, -12), (10.4, 0, -11.2), (13.6, 6.5, -8.4), (13.2, 12.0, -6.2)]                             # the thumb, flat on the slab's back
    for i, (p, q) in enumerate(((3.6, 3.1), (3.1, 2.7), (2.7, 2.3))): cap(T_[i], T_[i + 1], p, q, .15 if not i else .05)
    ring((10.4, 0.4, -11.1), np.array((3.2, 6.5, 2.8)), 3.2, .28)
    # folds at the wrist, sinews, and cracks that follow the stone
    for u, R in ((-14.5, 6.9), (-17, 7.1)): ring((.4, u, -12.6), np.array((.06, 1, .1)), R, .22)
    for x in (-1.9, .2, 2.4): cap((x, -13, -6.3), (x * 1.7 + .8, -34, -6.7), .75, .4, .10)
    org = np.array((b.X0, b.Y0, b.Z0)); hi = np.array(G.shape) - 1
    def crack(a, e, way, n=12, wide=.42):
        a, e = np.array(P(*a)), np.array(P(*e)); w = np.array(P(*way)) - np.array(P(0, 0, 0)); w /= np.linalg.norm(w); L = []
        for i in range(n + 1):
            p = a + (e - a) * i / n + np.array([r.uniform(-.10, .10) for _ in range(3)])
            for s in range(200):
                q = p + w * (2.4 - s * .02)
                if G[tuple(np.clip(((q - org) / b.H).round().astype(int), 0, hi))] < 0: L.append(q); break
        for i, (p, q) in enumerate(zip(L, L[1:])):
            if np.linalg.norm(q - p) < .9: f = 1 - abs(2 * i / max(1, len(L) - 1) - 1); c.cap(G, W, p, q, wide * (.4 + f) / 10, k=.02, op='cut')
    front, left, right, back = (0, 0, 1), (-1, 0, .3), (1, 0, .3), (0, 0, -1)
    crack((-5, -27, -14), (4, -60, -17), front, 16); crack((0, -44, -14), (9, -49, -14), front, 7, .3); crack((9, -56, -16), (-2, -92, -18), front, 16, .5); crack((-6, -96, -16), (8, -128, -16), front, 16, .55); crack((3, -112, -16), (12, -108, -16), front, 7, .35)
    crack((0, -30, -14), (0, -74, -18), left, 16); crack((0, -88, -20), (0, -130, -20), left, 14, .5); crack((4, -40, -15), (6, -100, -20), right, 20, .5); crack((0, -22, -13), (6, -90, -20), back, 20, .5); crack((-6, 4, -12), (5, -8, -12), back, 9, .35)
    crack((-2.7, 14, -10), (0, 2, -12), back, 8, .3)
    b.F_.update(G=G, B=np.full_like(G, 9)); return c

def stone():
    """the giants' stone, mossier the lower it is; only a little moss on the hand"""
    m = bpy.data.materials.get('giant_arm')
    if m: bpy.data.materials.remove(m)
    return b.mat('giant_arm', (.30, .29, .26), .9, noise=(.17, .17, .155), bump=.9, bscale=6, moss=b.MOSS, mossy=.78, bare=((P(0, 23, 1.5), 1.15), (P(0, 8, -12), .5)))
def build(tris=3000):
    b.setup(); b.calm()
    with bpy.context.temp_override(window=b.window()):
        for c in ('high', 'low', 'glow', 'kit', 'map'): col(c).hide_viewport = False
        for o in [o for o in bpy.data.objects if o.name[:3] in ('hi.', 'lo.')]: bpy.data.objects.remove(o)
        shape(); o = b.voxels(b.F_['G'], 'hi.arm', stone(), 'high'); plain = o.data.copy()
        for sc, st in ((.9, .10), (.45, .05), (.13, .02)):
            t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = st; d.mid_level = .5; d.texture_coords = 'GLOBAL'
        bpy.context.view_layer.update(); l = bpy.data.objects.new('lo.arm', plain); col('low').objects.link(l); k = sum(len(p.vertices) - 2 for p in l.data.polygons)
        m = l.modifiers.new('thin', 'DECIMATE'); m.ratio = tris / k; m.use_collapse_triangulate = True
        bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(l.evaluated_get(bpy.context.evaluated_depsgraph_get())); clear('lo.arm')
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().z < .05 and f.normal.z < -.5], context='FACES'); bm.to_mesh(me); bm.free()
        V = [v.co.copy() for v in me.vertices]; F = [tuple(p.vertices) for p in me.polygons]; o = obj('lo.skin', V, F, b.surface(SKIN), 'low', True); o.data.uv_layers.new(name='UV'); bpy.context.view_layer.update()
        for x in bpy.context.view_layer.objects: x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o; over = range(len(F)); cut = 0
        while over and cut < 6:
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in over: o.data.polygons[i].select = True
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), margin_method='FRACTION', island_margin=.003, area_weight=.3); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.003, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); over = b.texels()[2]; cut += 1
        b.JOBS[SKIN] = [('lo.skin', ('hi.arm',), .12, .35)]
    return dict(triangles=len(F), double=len(over), rounds=cut)

def bake():
    import desk_blender as d; d.gpu(b.scene()); b.WAIT = True; b.save = lambda: None; b.bake(*[(SKIN, k) for k in ('COLOR', 'NORMAL', 'AO')])
    while b.QUEUE: b.step(); print(' ', b.LOG[-1], flush=True)
    b.WAIT = False
    for o in bpy.data.objects:
        if o.name.startswith('hi.'): o.hide_render = False
def finish():
    b.folds = lambda: np.zeros((b.TEX, b.TEX), np.float32)      # (made for giants that lie in one piece: here it takes the arm's flat front for a fold; the soft shade is enough)
    b.shaded(SKIN); k = col('kit')
    for o in list(k.objects): bpy.data.objects.remove(o)
    me = bpy.data.objects['lo.skin'].data.copy(); me.name = 'arm'; me.transform(Matrix.Translation(-Vector(P(0, 0, 0)))); me.validate(); k.objects.link(bpy.data.objects.new('arm', me))
def export(): return b.write_glb('arm', ['arm'], (SKIN,))
def save(name='arm.blend'):
    """the file for the repo: the light piece only"""
    for n in ('high', 'low', 'glow'):
        for o in list(col(n).objects): bpy.data.objects.remove(o)
    for i in list(bpy.data.images):
        if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)
    bpy.data.orphans_purge(do_recursive=True)
    for i in bpy.data.images:
        if i.name.startswith('kit_') and i.is_dirty: i.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(b.HERE, name), compress=True)
