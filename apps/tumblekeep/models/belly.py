# Builds the giant's belly on the switchbacks, on which the road lies (../STYLE.md; how it rises: ../belly.js; drawn by ../model.js): belly.glb: 'belly', asleep, its origin in the middle of the road's surface over it, x along the road, y to
# the table's edge. Shaped, thinned and baked with build.py, like the giants. It is deeper than the lowest road asks: what comes to lie under the table is left out (../land.js bellies).
#   py -3 desk.py --name belly blender belly.py --get belly.glb belly.blend tmp/belly.png tmp/belly-low.png -- quick      (quick: only the shape, no bake)
# 1 unit is 10 cm. ROAD: how high the road is here; LIE: the ground's height where the belly lies on it on a usual table; under that its sides go straight down.
import sys, math; sys.path.insert(0, 'apps/tumblekeep/models')
import bpy, numpy as np, build as b, desk_blender as d
ROAD, LIE = 1.95, .98; quick = 'quick' in sys.argv; b.TEX = 1024
def belly(c, h):
    G, W, ell, cap, o = c.G, c.W, c.ell, c.cap, LIE
    ell(G, W, (0, -.12, o), (1.88, 1.0, .96 / .84), .2)
    ell(G, W, (-1.72, -.12, o - .05), (.74, .66, .56), .3); ell(G, W, (-2.12, .22, o - .1), (.42, .4, .42), .2); ell(G, W, (-2.05, -.42, o - .1), (.40, .36, .36), .2)      # the hips, going into the grass
    ell(G, W, (1.62, -.12, o + .05), (.74, .86, .74), .25)                                             # up to its chest
    def skin(x, w):
        """the skin's place at x, w round from straight up to the outside (radians)"""
        u = (math.sin(w), math.cos(w)); r = 2.4
        while r > .2:
            q = (x, -.12 + u[0] * r, max(.1, o + u[1] * r)); i = tuple(int(round((v - e) / b.H)) for v, e in zip(q, (b.X0, b.Y0, b.Z0)))
            if all(0 <= v < n for v, n in zip(i, G.shape)) and G[i] < 0: return np.array(q)
            r -= .01
        return np.array((x, -.12, o))
    cuts = []
    for x in (1.02, 1.32, 1.62, 1.92):                                                                    # its lowest ribs: a furrow under each, bending away from the belly as it goes down
        for s in (-1, 1): P = [skin(x - .06 + .34 * a * a, s * (.42 + .92 * a)) for a in np.linspace(0, 1, 10)]; cuts += [(m, n, .05 - .004 * abs(j - 4)) for j, (m, n) in enumerate(zip(P, P[1:]))]
    for m, n, r in cuts: cap(G, W, m, n, r, r, .10, 'cut')
    k = int(round((LIE - .12 - b.Z0) / b.H)); G[:, :, :k] = G[:, :, k:k + 1] - (np.arange(k, 0, -1) * b.H * .10)[None, None, :].astype(np.float32)      # (straight down from there, a little wider)
    c.keep(np.where((np.abs(c.gy) < .50)[None, :, None], c.gz[None, None, :] - ROAD + .07, -9.))      # (under the road's floor)
b.GIANTS['belly'] = dict(shape=belly, head=b.Head((0, 0, -40), 0, 0, .001, .001), box=(-2.75, 2.6, -1.5, 1.15, -.3, 2.5), at=(0, 0, ROAD), parts={}, tris=1500, fine=.02, skin='belly', bare=(((1.5, .7, LIE + .6), .5), ((-.1, .85, LIE + .55), .42)), bald=(), grass=(2600, -2.5, 2.3, -1.2, 1.0),
    trees=(13, -2.0, 1.1, -1.05, .95), treeless=tuple((x, 0, .60) for x in (-1.3, -.9, -.45, 0, .45, .9, 1.3)))
b.JOBS['belly'] = [('lo.skin', ('hi.giant', 'hi.tufts'), .09, .28)]
b.setup(); b.use('belly'); b.MATS['giant_belly'] = b.mat('giant_belly', (.30, .29, .26), .9, noise=(.17, .17, .155), bump=.9, bscale=7, moss=b.MOSS, mossy=.36, bare=b.NOW['bare'])
b.lids = lambda name, *a: b.obj(name, [(0, 0, -30), (.001, 0, -30), (0, .001, -30)], [(0, 1, 2)], None, 'low' if name[:2] == 'lo' else 'high')      # (it has no eyes, no moss beard and no life of its own)
b.life = lambda: b.obj('glow.life', [(0, 0, 0), (.1, 0, 0), (0, .1, 0)], [(0, 1, 2)], b.glowing(), 'glow'); v_ = b.voxels; b.voxels = lambda F, name, m, where: b.lids(name) if name == 'hi.beard' else v_(F, name, m, where)
def low_():
    """the light belly: thinned while it is still closed below (an open edge would keep most of the triangles), then opened there"""
    import bmesh
    F = b.F_['G'].copy(); F[:, :, :int(round((-.05 - b.Z0) / b.H))] = 1; F[:, :, 0] = 1; o = v_(F, 'lo.giant', None, 'low'); n = 2 * len(o.data.polygons); m = o.modifiers.new('thin', 'DECIMATE'); m.ratio = b.NOW['tris'] / n; m.use_collapse_triangulate = True
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -.8 and f.calc_center_median().z < .1], context='FACES')
    # (cut across the road every 2 cm, where it is near the road: long triangles would stay flat while the road over them bends up)
    for x in [-1.0 + .2 * i for i in range(11)]:
        F_ = [f for f in bm.faces if max(v.co.z for v in f.verts) > 1.3 and abs(f.calc_center_median().y) < .75]; bmesh.ops.bisect_plane(bm, geom=list({v for f in F_ for v in f.verts}) + list({e for f in F_ for e in f.edges}) + F_, dist=.02, plane_co=(x, 0, 0), plane_no=(1, 0, 0))
    bmesh.ops.triangulate(bm, faces=bm.faces[:]); print('BELLY', len(bm.faces)); o.modifiers.clear(); bm.to_mesh(o.data); bm.free(); return n
b.giant_low = low_; b.CLOSE = not quick; print('BUILT', b.build(), flush=True); print('TREES', [[round(v, 4) for v in (x / 10, y / 10, (z - ROAD) / 10, h, t)] for x, y, z, h, t in b.TREES])      # (../belly.js PINES)
low = bpy.data.objects['lo.skin']; print('SIZE', [round(v, 2) for q in low.bound_box for v in q][:3], [max(q[i] for q in low.bound_box) for i in range(3)])
show = lambda *names: [setattr(o, 'hide_render', o.name not in names) for o in bpy.data.objects if o.type == 'MESH']
for n in ('high', 'low', 'glow', 'kit', 'map'): b.col(n).hide_viewport = b.col(n).hide_render = False
if not quick:
    d.bake(); b.finish(); k = b.col('kit').objects; k['giant'].name = 'belly'; print('EXPORT', b.write_glb('belly', ['belly'], ('belly',)))
    b.col('kit').hide_render = b.col('kit').hide_viewport = False; show('belly'); k['belly'].location = (0, 0, ROAD); d.picture('apps/tumblekeep/models/tmp/belly-low.png', (-2.6, 5.2, 4.6), (0, 0, 1.1), 40, (1400, 900), 64, b.scene()); k['belly'].location = (0, 0, 0)
b.col('high').hide_render = b.col('high').hide_viewport = False; show('hi.giant', 'hi.tufts', 'hi.pines'); d.picture('apps/tumblekeep/models/tmp/belly.png', (-2.6, 5.2, 4.6), (0, 0, 1.1), 40, (1400, 900), 64, b.scene())
if not quick: b.slim()
