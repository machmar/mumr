# Helpers for giants.py: the S map's paths, procedural materials, mesh and render helpers.
import bpy, bmesh, json, math, random, sys, os
import numpy as np
from mathutils import Vector, Matrix, Quaternion
S = 10.0                                  # 1 unit = 10 cm of the real table
D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../models/courses.json')))['maps']['s']
PATHS = [np.array(l['paths'][0]['pts']) * S for l in D['lanes']]
ORANGE, BLUE = (1.0, 0.13, 0.0), (0.0, 0.16, 1.0)
SIDE = [ORANGE, BLUE]
rnd = random.Random(7)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, col, rough=0.8, metal=0.0, emit=None, es=0.0, noise=None, bump=0.0, bscale=8.0, moss=None, mossy=0.0, bare=None):
    """noise: a second colour mixed in; moss: a colour put on faces that look up"""
    m = bpy.data.materials.new(name); m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Base Color'].default_value = (*col, 1)
    if emit: b.inputs['Emission Color'].default_value = (*emit, 1); b.inputs['Emission Strength'].default_value = es
    geo = n.new('ShaderNodeNewGeometry'); out = None
    def mix(fac, a, c):
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'
        l.new(fac, x.inputs[0])
        if isinstance(a, tuple): x.inputs[6].default_value = (*a, 1)
        else: l.new(a, x.inputs[6])
        x.inputs[7].default_value = (*c, 1)
        return x.outputs[2]
    def ntex(scale, detail=6):
        t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail
        l.new(geo.outputs['Position'], t.inputs['Vector']); return t.outputs[0]
    def ramp(src, a, c):
        r = n.new('ShaderNodeMapRange'); l.new(src, r.inputs[0]); r.inputs[1].default_value = a; r.inputs[2].default_value = c; return r.outputs[0]
    cur = col
    if noise: cur = mix(ramp(ntex(bscale * 0.35), 0.38, 0.62), cur, noise)
    if moss:
        sep = n.new('ShaderNodeSeparateXYZ'); l.new(geo.outputs['Normal'], sep.inputs[0])
        add = n.new('ShaderNodeMath'); add.operation = 'ADD'; l.new(sep.outputs[2], add.inputs[0])
        mu = n.new('ShaderNodeMath'); mu.operation = 'MULTIPLY_ADD'; l.new(ntex(2.2), mu.inputs[0]); mu.inputs[1].default_value = 2.4; mu.inputs[2].default_value = -1.2
        l.new(mu.outputs[0], add.inputs[1])
        src = add.outputs[0]
        for at_, rad in bare or ():               # no moss round these points (the face, the hands)
            tc = n.new('ShaderNodeTexCoord'); ds = n.new('ShaderNodeVectorMath'); ds.operation = 'DISTANCE'; l.new(tc.outputs['Object'], ds.inputs[0]); ds.inputs[1].default_value = at_
            sb = n.new('ShaderNodeMath'); sb.operation = 'ADD'; l.new(src, sb.inputs[0]); k = n.new('ShaderNodeMapRange'); l.new(ds.outputs['Value'], k.inputs[0]); k.inputs[1].default_value = rad; k.inputs[2].default_value = rad * 1.35; k.inputs[3].default_value = -1.5; k.inputs[4].default_value = 0; l.new(k.outputs[0], sb.inputs[1]); src = sb.outputs[0]
        f = ramp(src, 1.0 - mossy, 1.18 - mossy)
        mc = mix(ramp(ntex(5), 0.35, 0.65), moss, tuple(min(1, c * 1.9) for c in moss))
        x = n.new('ShaderNodeMix'); x.data_type = 'RGBA'; l.new(f, x.inputs[0])
        if isinstance(cur, tuple): x.inputs[6].default_value = (*cur, 1)
        else: l.new(cur, x.inputs[6])
        l.new(mc, x.inputs[7]); cur = x.outputs[2]
    if not isinstance(cur, tuple): l.new(cur, b.inputs['Base Color'])
    if bump:
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.04
        l.new(ntex(bscale, 9), bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
    return m

class Soup:
    """boxes, cylinders and prisms gathered into one mesh, a material a part"""
    def __init__(s, name): s.name, s.v, s.f, s.mi, s.mats, s.sm = name, [], [], [], [], []
    def add(s, V, F, m, smooth=False):
        if m not in s.mats: s.mats.append(m)
        o = len(s.v); s.v += [tuple(p) for p in V]; s.f += [tuple(i + o for i in f) for f in F]; s.mi += [s.mats.index(m)] * len(F); s.sm += [smooth] * len(F)
    def box(s, c, size, R=None, m=None, jit=0.0, taper=1.0):
        R = R or Matrix.Identity(3); V = []
        for z in (-.5, .5):
            for x, y in ((-.5, -.5), (.5, -.5), (.5, .5), (-.5, .5)):
                k = taper if z > 0 else 1
                V.append(Vector(c) + R @ Vector((x * size[0] * k + rnd.uniform(-jit, jit), y * size[1] * k + rnd.uniform(-jit, jit), z * size[2] + rnd.uniform(-jit, jit))))
        s.add(V, [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], m)
    def cyl(s, a, b, r, m, n=16, r2=None, smooth=True, caps=True):
        a, b = Vector(a), Vector(b); r2 = r if r2 is None else r2
        q = (b - a).to_track_quat('Z', 'Y'); V = []
        for p, rr in ((a, r), (b, r2)):
            for i in range(n): V.append(p + q @ Vector((rr * math.cos(2 * math.pi * i / n), rr * math.sin(2 * math.pi * i / n), 0)))
        s.add(V, [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], m, smooth)
        if caps: s.add(V, [tuple(range(n))[::-1], tuple(range(n, 2 * n))], m)
    def ball(s, c, r, m, seg=20, rings=12, squash=(1, 1, 1)):
        V = [(c[0] + r * squash[0] * math.sin(math.pi * j / rings) * math.cos(2 * math.pi * i / seg), c[1] + r * squash[1] * math.sin(math.pi * j / rings) * math.sin(2 * math.pi * i / seg), c[2] + r * squash[2] * math.cos(math.pi * j / rings)) for j in range(rings + 1) for i in range(seg)]
        s.add(V, [(j * seg + i, (j + 1) * seg + i, (j + 1) * seg + (i + 1) % seg, j * seg + (i + 1) % seg) for j in range(rings) for i in range(seg)], m, True)
    def done(s, bevel=0.0, seg=2, angle=40):
        me = bpy.data.meshes.new(s.name); me.from_pydata(s.v, [], s.f); [me.materials.append(m) for m in s.mats]
        me.polygons.foreach_set('material_index', s.mi); me.polygons.foreach_set('use_smooth', s.sm); me.update()
        o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o)
        if bevel:
            b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(angle); b.use_clamp_overlap = True
        return o

def resample(P, step):
    cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); n = max(2, int(round(cum[-1] / step)) + 1)
    t = np.linspace(0, cum[-1], n); return np.stack([np.interp(t, cum, P[:, i]) for i in range(3)], 1)
def frame(a, b):
    """x along the way, y to the left, z up off the lane"""
    x = (Vector(b) - Vector(a)).normalized(); y = Vector((0, 0, 1)).cross(x).normalized(); z = x.cross(y)
    return Matrix((x, y, z)).transposed()
def offset(P, d):
    T = np.gradient(P[:, :2], axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); Q = P.copy(); Q[:, 0] -= T[:, 1] * d; Q[:, 1] += T[:, 0] * d; return Q
def nearest(P, X, Y):
    """distance on the level to a path and the path's height there, for arrays of points"""
    R = resample(P, 0.06); d = np.full(X.shape, 1e9); z = np.zeros(X.shape)
    for r in R:
        e = np.hypot(X - r[0], Y - r[1]); k = e < d; d[k] = e[k]; z[k] = r[2]
    return d, z

def aim(o, at): o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (Vector(at) - o.location).to_track_quat('-Z', 'Y')
def light(kind, loc, at, energy, col=(1, 1, 1), size=3):
    L = bpy.data.lights.new('l', kind); L.energy = energy; L.color = col
    if kind == 'AREA': L.size = size
    elif kind == 'SUN': L.angle = 0.05
    else: L.shadow_soft_size = size
    o = bpy.data.objects.new('l', L); o.location = loc; bpy.context.scene.collection.objects.link(o); aim(o, at); return o
def world(col, s):
    w = bpy.data.worlds.new('w'); w.use_nodes = True; bpy.context.scene.world = w
    b = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); b.inputs[0].default_value = (*col, 1); b.inputs[1].default_value = s
def render(path, loc, at, lens=45, size=(1600, 1000), samples=64, dof=None):
    sc = bpy.context.scene; c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); o.location = loc; aim(o, at); sc.camera = o
    if dof: c.dof.use_dof = True; c.dof.focus_distance = (Vector(at) - Vector(loc)).length; c.dof.aperture_fstop = dof
    sc.render.resolution_x, sc.render.resolution_y = size; sc.render.resolution_percentage = int(os.environ.get('PCT', '100'))
    if os.environ.get('CYCLES'):
        import addon_utils; addon_utils.enable('cycles'); sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.max_bounces = 5
    else:
        sc.render.engine = 'BLENDER_EEVEE'; sc.eevee.taa_render_samples = samples
        for k, v in dict(use_raytracing=True, use_shadows=True).items():
            if hasattr(sc.eevee, k): setattr(sc.eevee, k, v)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    sc.render.filepath = path; sc.render.image_settings.file_format = 'PNG'; bpy.ops.render.render(write_still=True); print('RENDERED', path)
def tabletop(m, z=-0.25):
    s = Soup('table')
    for i in range(-9, 10): s.box((0, i * 1.3, z - .2), (40, 1.28, .4), None, m)
    return s.done(0.02)
