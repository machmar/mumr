# The window on the faster computer's own screen (desk.py show): Blender with C:/tumblekeep/show.blend, opened again by itself whenever a newer one is put there. The view stays where it was turned to.
import bpy, os
FILE, SCENE, seen = 'C:/tumblekeep/show.blend', 'Tumblekeep kit', [0]
def shot():
    w = bpy.context.window_manager.windows[0]                                   # (C:/tumblekeep/show.png: what the window shows, to check it from elsewhere)
    with bpy.context.temp_override(window=w, screen=w.screen): bpy.ops.screen.screenshot(filepath='C:/tumblekeep/show.png')
def look():
    try:
        t = os.path.getmtime(FILE)
        if t != seen[0]:
            first = not seen[0]; seen[0] = t; bpy.ops.wm.open_mainfile(filepath=FILE, load_ui=first)
            w = bpy.context.window_manager.windows[0]; w.scene = bpy.data.scenes.get(SCENE) or w.scene; full = bool(len(getattr(bpy.data.collections.get('map'), 'objects', ())))
            for n in ('high', 'low', 'glow', 'kit', 'map'):
                if n in bpy.data.collections: bpy.data.collections[n].hide_viewport = n != ('map' if full else 'low')
            for a in w.screen.areas:
                if a.type == 'VIEW_3D':
                    s = a.spaces[0]; s.shading.type = 'MATERIAL'; s.overlay.show_overlays = False
                    if first: s.region_3d.view_perspective = 'PERSP'; s.region_3d.view_location = (0, 0, .3); s.region_3d.view_distance = 16
                    a.tag_redraw()
            bpy.app.timers.register(shot, first_interval=8, persistent=True)
    except Exception as e: print('desk_show:', e)
    return 3
bpy.app.timers.register(look, first_interval=1, persistent=True)
