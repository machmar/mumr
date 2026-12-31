# Builds the ramp (../STYLE.md; ../art/ramp-1.jpg; how it moves: ../ramp.js RAMP; drawn by ../blocks-draw.js): ramp.glb: 'slab': the slab of the road, lying flat, about its hinge; 'slab_1' to 'slab_4': the same after so many thrown blocks; 'fist': the knuckles under its edge, in the ramp's own frame.
# Shaped in detail as fields on a grid, thinned, and the detail baked into one picture, with the shapes and the baking of extras.py.
#   py -3 desk.py --name ramp blender ramp.py --get ramp.glb ramp.blend tmp/ramp-a.png tmp/ramp-b.png -- apps/tumblekeep/models apps/tumblekeep/models/tmp      (on the faster computer; then: desk.py --name ramp show ramp.blend)
# 1 unit is 1 cm, in the road's own frame: x along it, y across it, z up from its floor. In ramp.glb: metres.
import sys, os; HERE = os.path.dirname(os.path.abspath(__file__)); src = open(os.path.join(HERE, 'extras.py'), encoding='utf8').read()
exec(src.split('\nTOP, ROPE, HIGH')[0]); SIZE = 1024
reset(); link = bpy.context.scene.collection.objects.link; TRIS = dict(slab=190, slab_1=230, slab_2=290, slab_3=350, slab_4=400, fist=440); FOOT, LEN, WIDE, THICK, REST = -5.0, 6.4, 3.8, .5, .335                          # (../ramp.js, cm)
slab = mat('slab', (.47, .45, .405), .9, noise=(.36, .345, .31), bump=.5, bscale=5); giant = mat('giant', (.33, .322, .295), .9, noise=(.21, .205, .185), bump=.55, bscale=5, moss=(.05, .12, .02), mossy=-.10); LIT = mat('lit', (.02, .02, .02), 1, emit=(1, 1, 1), es=1)
def save(): bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'ramp.blend'), compress=True)

# ---- the slab: chipped at its free edge, two arrows of light cut into it. x from its hinge, its top at 0
# after each thrown block: cracks [(line, half width)], and pieces out of it [(x, y, r)], on top of the ones before
WORN = [([([(2.5, 1.0), (1.6, 2.2), (1.9, 3.9)], .11), ([(2.5, 1.0), (3.6, 2.0), (4.6, 3.9)], .10), ([(2.5, 1.0), (2.8, -.4), (2.2, -1.6), (2.7, -2.5)], .11), ([(2.5, 1.0), (1.2, .5), (0, .9)], .09), ([(2.5, 1.0), (4.0, .5), (5.2, -.3)], .08)], [(2.5, 1.0, .55), (.1, 3.8, .7)]),
    ([([(2.2, -1.6), (1.0, -2.2), (0, -1.9)], .11), ([(2.7, -2.5), (3.4, -3.0), (3.4, -3.9)], .11), ([(1.2, .5), (.9, -.7), (1.0, -2.2)], .09), ([(3.6, 2.0), (4.8, 1.7), (6.5, 2.4)], .10)], [(1.3, -3.9, 1.0), (2.8, -.5, .40)]),
    ([([(1.6, 2.2), (.7, 2.0), (0, 2.6)], .12), ([(2.8, -.4), (4.2, -1.5), (6.5, -1.4)], .13), ([(3.6, 2.0), (3.1, 3.0), (1.9, 3.9)], .11)], [(2.6, 1.2, 1.0), (2.2, 4.0, 1.05), (6.6, 3.4, 1.2)]),
    ([([(2.5, 1.0), (2.8, -.4), (2.2, -1.6), (2.7, -2.5), (3.4, -3.9)], .24), ([(2.5, 1.0), (1.2, .5), (0, .9)], .20), ([(3.6, 2.0), (4.6, 3.9)], .2)], [(2.5, -1.9, 1.05), (4.8, -3.9, 1.3), (.1, .8, .8), (4.3, .4, .8), (6.6, -.6, 1.1)])]
g = Grid(6.9, 4.3, .9); g.Z -= .6; g.P = (g.X, g.Y, g.Z); at = (0, 0, 0); g.lo[2] -= .6; S = box(g, (LEN / 2, 0, -THICK / 2), (LEN / 2, WIDE, THICK / 2), .08) + g.noise(.8, 3) * .045 + g.noise(.3, 4) * .02
for x, y, w in ((LEN + .1, -3.9, .60), (LEN + .22, 2.9, .42), (LEN + .12, -.9, .24), (2.3, 4.0, .34), (.6, -4.0, .26)): S = np.maximum(S, -(np.hypot(g.X - x, g.Y - y) - w - g.noise(.4, 8) * .14))
c = strokes(g.X, g.Y, [[(1.3, -1.7), (2.8, 0), (1.3, 1.7)], [(3.3, -2.1), (5.1, 0), (3.3, 2.1)]], .115); c = np.where(g.Z > -THICK / 2, c, 9); L = np.maximum(np.maximum(c - .02, S + .055), -(S + .13)); S = np.maximum(S, -np.maximum(c, -(S + .12)))      # (on its top only)
hi, lit = mesh(g, S, slab, at, 'slab_'), mesh(g, L, LIT, at, 'lit_'); thin('slab', [hi], TRIS['slab'], [hi, lit], at, (0, 0, 0)); save()
for n, (lines, holes) in enumerate(WORN, 1):
    x, y = g.X + g.noise(.5, 20) * .07, g.Y + g.noise(.5, 21) * .07; cut = np.minimum.reduce([strokes(x, y, [l], w) for l, w in lines] + [np.hypot(x - a, y - b) - r - g.noise(.45, 22 + n) * .20 for a, b, r in holes])
    S = np.maximum(S, -cut); L = np.maximum(L, -(cut - .05)); at = (0, 12 * n, 0); hi, lit = mesh(g, S, slab, at, f'worn{n}_'), mesh(g, L, LIT, at, f'worn{n}_lit_'); thin(f'slab_{n}', [hi], TRIS[f'slab_{n}'], [hi, lit], at, (0, 0, 0)); save()
# ---- the fist: four fingers that come out of the road, bent over their knuckles under the slab's edge; when it shoves they are drawn out of the road with the slab (blocks-draw.js). What is under the slab where it lies is cut away
g = Grid(5.4, 4.2, 3.0); at = (16, 0, 0); g.F = g.P; F = np.full(g.X.shape, 9, np.float32); lip = FOOT + LEN * math.cos(REST)
for i, y in enumerate((-2.80, -.97, .87, 2.70)):
    k = .12 * (i in (1, 2)); f = smin(cap(g, (4.45 + k, y, -.5), (3.55 + k, y, .72 + k), .60, .66), cap(g, (3.55 + k, y, .72 + k), (.6, y * .98, .74), .66, .60), .10); f = smin(f, ell(g, (3.62 + k, y, .86 + k), (.70, .80, .62)), .10)
    for c in (2.30, 2.52): f = np.maximum(f, -np.maximum(np.abs(g.X - c - .05 * np.sin(g.Y * 3)) - .04, -(f + .09)))                                               # (creases)
    F = np.minimum(F, f)
F = F + g.noise(.6, 11) * .055 + g.noise(.22, 12) * .02; under = (g.X - FOOT) * math.tan(REST) - THICK / math.cos(REST) - .02; F = np.maximum(F, np.where(g.X < lip + .15, g.Z - under, -9)); F = np.maximum(F, .75 - g.X); F = np.maximum(F, np.abs(g.Y) - 3.72); F = np.maximum(F, -g.Z - .08)
hi = mesh(g, F, giant, at, 'fist_'); thin('fist', [hi], TRIS['fist'], [hi], at, (0, 0, 0)); save()
# ---- one picture for both, and the export: as in extras.py
end = src.split('# ---- one picture for all')[1].split('\n', 1)[1].split("for i, n in enumerate(('moss'")[0].replace("'extras.glb'", "'ramp.glb'").replace("new('extras')", "new('ramp')").replace('samples = 24', 'samples = 64'); exec(end)
PARTS['slab'][0].location = (FOOT / 100, 0, 0); PARTS['slab'][0].rotation_euler = (0, -REST, 0)                                                        # (in the .blend as it lies on the road)
for n in range(1, 5): PARTS[f'slab_{n}'][0].location = (FOOT / 100, .1 * n, 0); PARTS[f'slab_{n}'][0].rotation_euler = (0, -REST, 0)
for im in list(bpy.data.images):
    if not im.users: bpy.data.images.remove(im)
save(); print('PARTS', {o.name: len(o.data.polygons) for o in low}, os.path.getsize(os.path.join(OUT, 'ramp.glb')))
if len(ARGS) > 1:                                                                                       # a look at it, at rest and shoved up
    os.makedirs(ARGS[1], exist_ok=True); road = mat('road', (.45, .43, .39), .9)
    for y, z, s in ((0, -.005, (.4, .08, .01)), (.045, .0075, (.4, .01, .035)), (-.045, .0075, (.4, .01, .035))): bpy.ops.mesh.primitive_cube_add(size=1, location=(0, y, z)); o = bpy.context.object; o.scale = s; o.data.materials.append(road)
    nt.links.remove(B.inputs['Emission Color'].links[0]); t = next(x for x in nt.nodes if x.type == 'TEX_IMAGE' and x.image == lit); mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1; mx.inputs[7].default_value = (.1, .35, 1, 1); nt.links.new(t.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], B.inputs['Emission Color'])
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3; sun.rotation_euler = (.6, .5, .4); link(sun); world.use_nodes = True; world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .7, 1); world.node_tree.nodes['Background'].inputs[1].default_value = .6
    for o in bpy.data.objects: o.hide_render = False
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); link(cam); sc.camera = cam; sc.cycles.samples = 48; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1100, 750; cam.data.lens = 45; cam.data.clip_start = .01
    for name, a in (('a', REST), ('b', .68)):
        PARTS['slab'][0].rotation_euler = (0, -a, 0); hinge = Vector((FOOT / 100, 0, 0)); turn = Matrix.Rotation(-(a - REST), 3, 'Y')
        for v in PARTS['fist'][0].data.vertices: w = float(step(0, .009, v.co.z)); v.co = v.co.lerp(hinge + turn @ (v.co - hinge), w)
        eye = (.17, -.17, .17); cam.location = eye; cam.rotation_euler = (Vector((.005, 0, .008)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.filepath = os.path.join(ARGS[1], f'ramp-{name}.png'); bpy.ops.render.render(write_still=True)
    for n in range(5):                                                                                  # and the five steps of its wear
        for m in range(5): PARTS['slab' if not m else f'slab_{m}'][0].hide_render = m != n; PARTS['slab' if not m else f'slab_{m}'][0].location = (FOOT / 100, 0, 0)
        PARTS['slab' if not n else f'slab_{n}'][0].rotation_euler = (0, -REST, 0); eye = (-.15, -.06, .15); cam.location = eye; cam.rotation_euler = (Vector((-.014, 0, .006)) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x = sc.render.resolution_y = 520; sc.render.filepath = os.path.join(ARGS[1], f'ramp-worn-{n}.png'); bpy.ops.render.render(write_still=True)
