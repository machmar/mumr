# For scripts that desk.py runs in a Blender without a window: the graphics card, build.py's bakes one after another, and pictures.
#   import sys, os; sys.path.insert(0, 'apps/tumblekeep/models'); import desk_blender as d, build as b
#   b.build(); d.bake(); b.finish(); b.export()                    -> kit.glb, kit.js
#   d.picture('apps/tumblekeep/models/tmp/top.png', at=(0, -13, 9), to=(0, 0, .5))
import bpy, time
from mathutils import Vector
def gpu(scene=None):
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); cards = [d for d in p.devices if d.type == 'OPTIX']
    best = [d for d in cards if 'RTX' in d.name] or cards                                                # (older cards beside it only slow it down: measured 2026-12-22)
    for d in p.devices: d.use = d in best
    for s in [scene] if scene else bpy.data.scenes: s.render.engine = 'CYCLES'; s.cycles.device = 'GPU' if best else 'CPU'
    return [d.name for d in best]
def bake(*what, only=None):
    """build.bake(), but it waits: with nothing named, everything finish() needs for the map in use"""
    import build as b
    gpu(b.scene()); kit = ['stone'] if b.MAP == 's' else []; what = what or (*[(s, k) for k in ('COLOR', 'NORMAL', 'AO') for s in kit + [b.SKIN]], *[(s, 'CREASE') for s in kit]); t = time.time(); b.WAIT = True
    try:
        b.bake(*what, only=only)
        while b.QUEUE: u = time.time(); b.step(); print(f'  {b.LOG[-1]} {time.time() - u:.1f} s', flush=True)
    finally:
        b.WAIT = False
        for o in bpy.data.objects:
            if o.name.startswith('hi.'): o.hide_render = False
    b.save(); print(f'baked {len(what)} pictures in {time.time() - t:.0f} s', flush=True)
def picture(path, at, to=(0, 0, 0), lens=40, size=(1600, 1000), samples=64, scene=None):
    """a picture of the scene as it is shown; its own sun and sky, taken away again after it"""
    import os
    s = scene or bpy.context.window.scene; gpu(s); col = s.collection; made = []
    def add(name, data): o = bpy.data.objects.new(name, data); col.objects.link(o); made.append(o); return o
    cam = add('desk.cam', bpy.data.cameras.new('desk.cam')); cam.data.lens = lens; cam.location = at; cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    sun = add('desk.sun', bpy.data.lights.new('desk.sun', 'SUN')); sun.data.energy = 3; sun.data.angle = .1; sun.rotation_euler = (.7, .3, .5); old = s.world, s.camera
    s.world = bpy.data.worlds.new('desk.sky'); s.world.use_nodes = True; s.world.node_tree.nodes['Background'].inputs[0].default_value = (.5, .6, .8, 1); s.camera = cam
    s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.denoiser = 'OPTIX' if s.cycles.device == 'GPU' else 'OPENIMAGEDENOISE'
    s.render.resolution_x, s.render.resolution_y = size; s.render.resolution_percentage = 100; s.render.image_settings.file_format = 'PNG'; s.render.filepath = os.path.abspath(path); t = time.time()
    bpy.ops.render.render(write_still=True, scene=s.name); w = s.world; s.world, s.camera = old; bpy.data.worlds.remove(w)
    for o in made: bpy.data.objects.remove(o)
    print(f'picture {path} in {time.time() - t:.1f} s', flush=True)
