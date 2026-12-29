"""Preview renders of desk.blend (nothing is saved back to it).

  blender -b blender/desk.blend -P blender/render.py -- OUT_DIR [WIDTH] [SAMPLES] [VIEW ...]

Views: start, monitor, close, front. Runs on the CPU.
"""
import bpy, os, sys
from mathutils import Vector

a = sys.argv[sys.argv.index("--") + 1:]
out, width, samples = a[0], int((a[1:2] or [900])[0]), int((a[2:3] or [32])[0])
views = a[3:] or ["start", "monitor", "close", "front"]
s = bpy.context.scene
s.render.engine = "CYCLES"; s.cycles.device = "CPU"
s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 5
s.render.resolution_x, s.render.resolution_y = width, width * 2 // 3

def cam(name, pos, target, lens):
    c = bpy.data.cameras.new(name); c.lens = lens
    o = bpy.data.objects.new(name, c); o.location = pos
    o.rotation_euler = (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    s.collection.objects.link(o); return o

cams = {"start": bpy.data.objects["Cam_Start"], "monitor": bpy.data.objects["Cam_Monitor"],
        "close": cam("c", (1.25, -1.25, 1.55), (.18, -.05, .92), 50),
        "left": cam("l", (.35, -.95, 1.5), (-.6, .05, .85), 45), "smiski": cam("s", (1.5, -1.2, 1.7), (.55, .25, 1.0), 55),
        "front": cam("f", (.5, -3.9, 1.3), (0, 0, .62), 50)}
for v in views:
    s.camera = cams[v]; s.render.filepath = os.path.abspath(os.path.join(out, v + ".png"))
    bpy.ops.render.render(write_still=True)
