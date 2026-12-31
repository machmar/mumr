# Builds the giant's hand that flicks the boulders (../STYLE.md, ../post.js, ../hand.js): hand.glb, one hand for all maps, drawn big and small, and in a mirror for the other side.
#   import sys; sys.path.insert(0, 'apps/tumblekeep/models'); import desk_blender as d, hand as h
#   h.build(); h.bake(); h.finish(); h.export(); h.save()          (desk.py blender ... --get hand.glb hand.blend)
# Four pieces: 'hand' (wrist, palm, thumb and three fingers; its origin is where the index finger's tip is at rest), 'index' and 'tip' (its glowing end; both turn on the knuckle, their
# origin), 'hinge' (the round stone it turns on: its origin is on the upright axis, where the wrist goes through it). x: the way it flicks, y: from the tip out to the hinge, z up.
# Shaped in the giants' own way (build.py: a field of small cubes, thinned, baked). The numbers here are mm at the big size: x forward, r from the hinge towards the lane, h over the road;
# 1 unit is 15 of them. What the fingers must stay clear of, and how far they swing: hand.test.js.
# To let it make the boulder one day: every finger is a stick of its own in BONES, so a finger can become a piece like 'index' (its own FIELD place, its own node, its own origin).
import os, math, random, bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
import build as b
from build import M, obj, col, clear, Soup

TIP, KNUCKLE, WRIST, U, ZO = (4.5, 66, 18), (-3, 33, 38), (0, 0, 37), 15, 3.0                             # ZO: it is shaped this high over the ground, which would shade it
AT = dict(hand=0.0, index=3.0, hinge=6.0)                                                                # each piece is shaped apart from the others (x)
def P(x, r, h, piece='hand'): return ((x - TIP[0]) / U + AT[piece], (TIP[1] - r) / U, (h - TIP[2]) / U + ZO)
INDEX = [(KNUCKLE, (-1, 50, 31), 6, 5.4), ((-1, 50, 31), TIP, 5.4, 5.2)]
# (each finger lies a little higher and further back than the one below it, so the index finger comes past them when it is pulled back)
BONES = dict(middle=[((-11.5, 34, 29), (-16, 52, 24.5), 6, 5.3), ((-16, 52, 24.5), (-16, 67, 20), 5.3, 4.8)],
    ring=[((-19, 33, 25), (-25, 50, 22), 5.6, 5), ((-25, 50, 22), (-26, 63, 19), 5, 4.6)],
    little=[((-27.5, 30, 20.5), (-34, 44, 19.5), 5, 4.6), ((-34, 44, 19.5), (-36, 55, 18), 4.6, 4.2)],
    thumb=[((-3, 12, 42), (2, 21, 56), 6.5, 5.6), ((2, 21, 56), (7, 25, 68), 5.6, 4.8)])
PALM = [((.5, -6, 37), (0, 0, 37), 6.5, 8.5), (WRIST, (-2, 14, 36.5), 9, 8), ((-1, 8, 38), (-4, 31, 37.5), 8, 6.5), ((-3, 10, 36), (-11.5, 34, 29), 7.5, 6.3), ((-4, 11, 35), (-19, 33, 25), 7, 6), ((-5, 12, 34), (-27.5, 30, 20.5), 6.5, 5.5)]
SKIN = 'hand'; W = b.Clay.W

def shape():
    b.H = .025; b.X0, b.X1, b.Y0, b.Y1, b.Z0, b.Z1 = -3.3, 6.9, -.7, 5.1, .4, 7.0; b.TEX = 1024; b.HC = np.array((99., 0, 0)); b.SKIN = SKIN; c = b.Clay(); G = c.G; r = random.Random(17)
    def cap(a, e, ra, re, k, op='add', piece='hand', F=G): c.cap(F, W, P(*a, piece), P(*e, piece), ra / U, re / U, k, op)
    def ring(at, axis, R, t, piece='hand'):                                                              # a crease round a finger
        w = np.array(P(*at, piece)); n = np.array((axis[0], -axis[1], axis[2]), float); n /= np.linalg.norm(n); R, t = R / U, t / U
        def fn(X, Y, Z): q = [X - w[0], Y - w[1], Z - w[2]]; a = sum(q[i] * n[i] for i in range(3)); d = np.sqrt(np.maximum(sum(v * v for v in q) - a * a, 0)); return np.sqrt((d - R) ** 2 + a * a) - t
        m = R + t + .05; c.put(G, fn, w - m, w + m, .03, 'cut')
    def finger(seg, piece='hand', nail=True):
        for a, e, ra, re in seg: cap(a, e, ra, re, .05, piece=piece)
        (a, m, ra, rm), (_, e, _, re) = seg; way = lambda p, q: np.array(q, float) - np.array(p, float); u, v = way(a, m), way(m, e); f = way(a, e); f /= np.linalg.norm(f)
        back = np.array((-.8, 0, .6)) if piece == 'index' or seg is not BONES['thumb'] else np.array((-1., 0, .1)); back -= f * (back @ f); back /= np.linalg.norm(back)      # the back of the hand
        c.ell(G, W, P(*(np.array(m) + back * 1.4), piece), [(rm * .95) / U] * 3, .05); ring(np.array(m) - u * .11, u, rm * 1.12, .8, piece); ring(np.array(m) + v * .11, v, rm * 1.10, .5, piece)      # a knuckle between two creases
        if nail:
            w = v / np.linalg.norm(v); bk = back - w * (back @ w); bk /= np.linalg.norm(bk); s = np.cross(w, bk); A = np.stack([w, s, bk], 1); A[1] *= -1
            c.ell(G, (A, P(*(np.array(e) + bk * re * .84 + w * 1.4), piece), 1), (0, 0, 0), (re * .95 / U, re * .78 / U, re * .34 / U), .012)
    for q in PALM: cap(*q, .16)
    cap((-18, 23, 28.5), (-4, 17, 36), 6.2, 6.8, .2)                                                          # the palm between its bones
    cap((-4, 9, 37), (0, 17, 48), 7.5, 6.5, .2)                                                         # the ball of the thumb
    for n, seg in BONES.items(): finger(seg)
    for n in ('middle', 'ring', 'little'): a, e, *_ = BONES[n][0]; c.ell(G, W, P(a[0] - 2.2, a[1] - 1, a[2] + 2.4), (4.6 / U,) * 3, .10)      # the knuckles on its back
    c.ell(G, W, P(*KNUCKLE), (6.4 / U,) * 3, .02, 'cut'); cap(KNUCKLE, (1.5, 50, 36), 6.4, 6.2, .02, 'cut'); cap(KNUCKLE, (-9, 44, 45), 6.3, 6.2, .05, 'cut')      # the socket the index finger turns in, open the way it goes
    finger(INDEX, 'index', nail=False); c.ell(G, W, P(*KNUCKLE, 'index'), (6.3 / U,) * 3, .04)
    for a, e in ((5, 30), (9, 27), (13, 22)): cap((-8 - a, 12 + a * .3, 40 - a * .5), (-11 - a, e, 38.5 - a * .8), .9, .5, .06, 'cut')      # the sinews on its back
    # the hinge: a round foot, a groove, a barrel, and the pin's head
    def drum(z0, z1, R, round_=.6):
        o = P(0, 0, 37, 'hinge'); z0, z1, R, q = o[2] + z0 / U, o[2] + z1 / U, R / U, round_ / U
        def fn(X, Y, Z): d, z = np.hypot(X - o[0], Y - o[1]) - R + q, np.abs(Z - (z0 + z1) / 2) - (z1 - z0) / 2 + q; return np.hypot(np.maximum(d, 0), np.maximum(z, 0)) + np.minimum(np.maximum(d, z), 0) - q
        c.put(G, fn, np.array((o[0] - R, o[1] - R, z0)) - .05, np.array((o[0] + R, o[1] + R, z1)) + .05, .012)
    drum(-20, -13, 10.5); drum(-13.6, -11, 8.8, .2); drum(-12, 8.5, 9.8, 1.4); drum(5, 12.5, 5, 1.6)
    for i in range(3): z = (-7.5, -.5, 5)[i]; o = P(0, 0, 37 + z, 'hinge'); R = 9.9 / U; t = (.45, .6, .4)[i] / U; c.put(G, lambda X, Y, Z: np.sqrt((np.hypot(X - o[0], Y - o[1]) - R) ** 2 + (Z - o[2]) ** 2) - t, np.array(o) - 1, np.array(o) + 1, .02, 'cut')
    # cracks: broken lines that follow the stone
    def crack(piece, a, e, way, n=9, wide=.75, deep=.2):
        a, e = np.array(P(*a, piece)), np.array(P(*e, piece)); w = np.array((way[0], -way[1], way[2]), float); w /= np.linalg.norm(w); L = []; org = np.array((b.X0, b.Y0, b.Z0)); hi = np.array(G.shape) - 1
        for i in range(n + 1):
            p = a + (e - a) * i / n + np.array([r.uniform(-.045, .045) for _ in range(3)])
            for s in range(120):
                q = p + w * (1.0 - s * .02)
                if G[tuple(np.clip(((q - org) / b.H).round().astype(int), 0, hi))] < 0: L.append(q); break
        for i, (p, q) in enumerate(zip(L, L[1:])):
            if np.linalg.norm(q - p) < .4: f = 1 - abs(2 * i / max(1, len(L) - 1) - 1); c.cap(G, W, p + w * deep / U, q + w * deep / U, (wide * (.45 + f)) / U, k=.012, op='cut')
    up, back, front, side = (0, 0, 1), (-.8, 0, .6), (.8, 0, -.6), (.3, -.2, 1)
    crack('hand', (-6, 6, 40), (-17, 29, 30), back); crack('hand', (-12, 17, 38), (-24, 21, 28), back, 6); crack('hand', (4, 9, 32), (-8, 30, 24), front); crack('hand', (-2, 25, 30), (-15, 15, 22), front, 6); crack('hand', (4, 2, 45), (-5, 22, 45), up)
    crack('hinge', (-10, 0, 36), (-7, 0, 27), (-1, .3, 0), 5); crack('hinge', (7, -7, 44), (8, -6, 28), (.7, -.7, 0), 7); crack('index', (-6, 36, 46), (-5, 44, 42), back, 4, .45)
    b.F_.update(G=G, B=np.full_like(G, 9)); return c

def stone():
    """the giants' stone, with moss on the wrist and the back of the hand only"""
    m = bpy.data.materials.get('giant_hand')
    if m: bpy.data.materials.remove(m)
    m = b.mat('giant_hand', (.30, .29, .26), .9, noise=(.17, .17, .155), bump=1.0, bscale=9, moss=b.MOSS, mossy=.27, bare=(((-1.5, .1, 3.3), 1.6), ((2.8, 1, 3.6), 1.5), ((0, 2.9, 6), .9)))
    # as worn as the stones it stands on: pale where it sticks out, dark in its creases, specks, and patches of lichen
    n, l = m.node_tree.nodes, m.node_tree.links; to = next(x for x in n if x.type == 'BSDF_PRINCIPLED').inputs['Base Color']; cur = to.links[0].from_socket; geo = n.new('ShaderNodeNewGeometry')
    def noise(scale): t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 6; l.new(geo.outputs['Position'], t.inputs['Vector']); return t.outputs[0]
    def ramp(src, *v): r = n.new('ShaderNodeMapRange'); l.new(src, r.inputs[0]); [setattr(r.inputs[i + 1], 'default_value', x) for i, x in enumerate(v)]; return r.outputs[0]
    def mix(kind, fac, a, c):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = kind; l.new(a, x.inputs[6]); x.clamp_result = False
        if isinstance(fac, float): x.inputs[0].default_value = fac
        else: l.new(fac, x.inputs[0])
        if isinstance(c, tuple): x.inputs[7].default_value = (*c, 1)
        else: l.new(c, x.inputs[7])
        return x.outputs[2]
    cur = mix('MIX', ramp(noise(5.5), .60, .66, 0, .55), cur, (.40, .40, .30)); cur = mix('MULTIPLY', 1.0, cur, ramp(geo.outputs['Pointiness'], .455, .545, .30, 1.75)); l.new(mix('MULTIPLY', 1.0, cur, ramp(noise(38), .35, .65, .70, 1.25)), to); return m
def build(tris=dict(hand=860, index=240)):
    """the detailed pieces and the light ones, laid out in one texture of their own"""
    b.setup(); b.calm()
    with bpy.context.temp_override(window=b.window()):
        for c in ('high', 'low', 'glow', 'kit', 'map'): col(c).hide_viewport = False
        for o in [o for o in bpy.data.objects if o.name[:3] in ('hi.', 'lo.') or o.name.startswith('glow.tip')]: bpy.data.objects.remove(o)
        shape(); o = b.voxels(b.F_['G'], 'hi.hand', stone(), 'high'); plain = o.data.copy()
        for sc, st in ((.45, .03), (.12, .016)):
            t = bpy.data.textures.new('n', 'CLOUDS'); t.noise_scale = sc; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = st; d.mid_level = .5; d.texture_coords = 'GLOBAL'
        bpy.context.view_layer.update(); V, F, part = [], [], []
        for i, n in enumerate(('hand', 'index')):                                                        # thinned, each on its own
            l = bpy.data.objects.new('lo.' + n, plain.copy()); col('low').objects.link(l); bm = bmesh.new(); bm.from_mesh(l.data); x0 = AT[n] - 3.3; x1 = AT[n] + (1.4 if n == 'index' else 1.0)
            if n == 'index': x0 = 1.4
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not x0 < v.co.x < x1], context='VERTS')
            near = [v for v in bm.verts if n == 'hand' and (v.co - Vector(P(*WRIST))).length < 6 / U and v.co.y > P(0, 1, 0)[1]]; bmesh.ops.delete(bm, geom=near, context='VERTS')      # (the end of the wrist, inside the hinge)
            bm.to_mesh(l.data); bm.free(); k = sum(len(p.vertices) - 2 for p in l.data.polygons); m = l.modifiers.new('thin', 'DECIMATE'); m.ratio = tris[n] / k; m.use_collapse_triangulate = True
            bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(l.evaluated_get(bpy.context.evaluated_depsgraph_get())); clear('lo.' + n); s = len(V)
            if n == 'index': me = tip(me)
            V += [v.co.copy() for v in me.vertices]; F += [tuple(q + s for q in p.vertices) for p in me.polygons]; part += [i] * len(me.polygons)
        o_ = Vector(P(0, 0, 37, 'hinge')); s = len(V); N = 10; rings = [(10.5, -18), (10.5, -13), (9.7, -12), (9.8, 7.8), (5, 8.8), (5, 11.8)]
        for R, z in rings: V += [o_ + Vector((R * math.cos(2 * math.pi * k / N), R * math.sin(2 * math.pi * k / N), z)) / U * 1.02 for k in range(N)]
        V.append(o_ + Vector((0, 0, 12.6 / U))); f = [(s + j * N + k, s + j * N + (k + 1) % N, s + j * N + N + (k + 1) % N, s + j * N + N + k) for j in range(len(rings) - 1) for k in range(N)] + [(len(V) - 1 - N + k, len(V) - 1 - N + (k + 1) % N, len(V) - 1) for k in range(N)]
        F += f; part += [2] * len(f); o = obj('lo.skin', V, F, b.surface(SKIN), 'low', True); o.data.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', part); o.data.uv_layers.new(name='UV')
        bpy.context.view_layer.update()
        for x in bpy.context.view_layer.objects: x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o; over = range(len(F)); cut = 0
        while over and cut < 6:                                                                          # (as unwrap_giant: what lies double gets a place of its own)
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
            for i in over: o.data.polygons[i].select = True
            bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.smart_project(angle_limit=math.radians(60), margin_method='FRACTION', island_margin=.003, area_weight=.3); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
            bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=.003, shape_method='AABB'); bpy.ops.object.mode_set(mode='OBJECT'); over = b.texels()[2]; cut += 1
        s = Soup('hi.tufts'); T = BVHTree.FromObject(bpy.data.objects['hi.hand'], bpy.context.evaluated_depsgraph_get()); r = random.Random(31)
        for _ in range(900):                                                                             # grass where the moss is: painted, like the giants'
            x, y = P(r.uniform(-24, 3), r.uniform(-4, 30), 0)[:2]; p, n, *_ = T.ray_cast(Vector((x, y, 9)), Vector((0, 0, -1)))
            if p and n.z > .8 and p.z < P(0, 0, 50)[2]: b.tuft(s, r, x, y, p.z, .05)
        b.done(s); b.JOBS[SKIN] = [('lo.skin', ('hi.hand', 'hi.tufts'), .09, .28)]
    return dict(hand=part.count(0), index=part.count(1), hinge=len(rings) * 2 * N - N, glow=sum(len(p.vertices) - 2 for p in bpy.data.objects['glow.tip'].data.polygons), double=len(over), rounds=cut)

def tip(me):
    """cuts the glowing end off the thinned index finger -> the rest of it. The light runs back into the stone in a few cracks: thin triangles just over it"""
    a, e = (Vector(P(*p, 'index')) for p in ((-1, 50, 31), TIP)); ax = (e - a).normalized(); at = e - ax * 2.6 / U; T = BVHTree.FromPolygons([v.co for v in me.vertices], [tuple(p.vertices) for p in me.polygons]); out = []
    for keep in (0, 1):
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at, plane_no=ax if not keep else -ax, clear_outer=True); m = bpy.data.meshes.new('index'); bm.to_mesh(m); bm.free(); out.append(m)
    cap = out[1]; V = [v.co.copy() for v in cap.vertices]; F = [tuple(p.vertices) for p in cap.polygons]; C = [.72 + .28 * min(1, max(0, (v - at).dot(ax)) * U / 4) for v in V]
    s = ax.orthogonal().normalized(); t = ax.cross(s); r = random.Random(5)
    def on(d, w): o = at - ax * d / U; n = s * math.cos(w) + t * math.sin(w); h = T.ray_cast(o + n * 1.0, -n, 2)[0]; return (h if h else o + n * .35) + n * .012
    for i in range(6):
        w, L, k = i / 6 * 6.283 + r.uniform(-.25, .25), r.uniform(3.5, 7.5), len(V); w1 = w + r.uniform(-.3, .3); w2 = w1 + r.uniform(-.35, .35)
        V += [on(-.3, w - .20), on(-.3, w + .20), on(L * .5, w1 - .08), on(L * .5, w1 + .08), on(L, w2)]; C += [.8, .8, .62, .62, .4]; F += [(k, k + 1, k + 3, k + 2), (k + 2, k + 3, k + 4)]
    o = obj('glow.tip', V, F, b.glowing(), 'glow', True); b.colour(o, C)
    for p in o.data.polygons[len(cap.polygons):]:
        if p.normal.dot(p.center - (at + ax * (p.center - at).dot(ax))) < 0: p.flip()
    return out[0]

def bake():
    import desk_blender as d; d.gpu(b.scene()); b.WAIT = True; b.save = lambda: None; b.bake(*[(SKIN, k) for k in ('COLOR', 'NORMAL', 'AO')])
    while b.QUEUE: b.step(); print(' ', b.LOG[-1], flush=True)
    b.WAIT = False
    for o in bpy.data.objects:
        if o.name.startswith('hi.'): o.hide_render = False

def finish():
    """the shade into the colour, and the pieces by their names, in metres at the small size, each with its own origin"""
    b.shaded(SKIN); k = col('kit')
    for o in list(k.objects): bpy.data.objects.remove(o)
    for name, src, i, at in (('hand', 'lo.skin', 0, P(*TIP)), ('index', 'lo.skin', 1, P(*KNUCKLE, 'index')), ('hinge', 'lo.skin', 2, P(*WRIST, 'hinge')), ('tip', 'glow.tip', None, P(*KNUCKLE, 'index'))):
        me = bpy.data.objects[src].data.copy(); me.name = name
        if i is not None: bm = bmesh.new(); bm.from_mesh(me); q = bm.faces.layers.int['part']; bmesh.ops.delete(bm, geom=[f for f in bm.faces if f[q] != i], context='FACES'); bm.to_mesh(me); bm.free()
        me.transform(Matrix.Scale(.1, 4) @ Matrix.Translation(-Vector(at))); me.validate(); k.objects.link(bpy.data.objects.new(name, me))      # (1 unit here = 10 cm again, as in every other file)
def export(): return b.write_glb('hand', ['hand', 'index', 'tip', 'hinge'], (SKIN,))
def save(name='hand.blend', slim=True):
    """the file for the repo (build.py's assemble() takes the hands of every map from it): the light pieces only"""
    if slim:
        for n in ('high', 'low', 'glow'):
            for o in list(col(n).objects): bpy.data.objects.remove(o)
        for i in list(bpy.data.images):
            if i.name.endswith(('_ao', '_crease', '_raw')): bpy.data.images.remove(i)
        bpy.data.orphans_purge(do_recursive=True)
    for i in bpy.data.images:
        if i.name.startswith('kit_') and i.is_dirty: i.pack()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(b.HERE, name), compress=True)
