"""Stage ITT characters inside a third-party Blender set (metres) and render a wide + a vertical shot.

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/set_test.py -- <set.blend> <outdir> <spec,spec> [dist_m]
Characters are built in studs and scaled by STUD_M (0.28 m per stud, the Town Story Studio convention).
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

STUD_M = 0.28
a = sys.argv[sys.argv.index("--") + 1:]
set_path, outdir, specs = a[0], Path(a[1]).resolve(), a[2].split(",")
dist = float(a[3]) if len(a) > 3 else 12.0
outdir.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=set_path, load_ui=False, use_scripts=False)
scene = bpy.context.scene
cam0 = scene.camera
dg = bpy.context.evaluated_depsgraph_get()
fwd = cam0.matrix_world.to_quaternion() @ Vector((0, 0, -1))
flat = Vector((fwd.x, fwd.y, 0)).normalized()
side = Vector((-flat.y, flat.x, 0))
probe = cam0.location + flat * dist
hit, loc, *_ = scene.ray_cast(dg, Vector((probe.x, probe.y, 20)), Vector((0, 0, -1)))
ground = loc.z if hit else 0.0
arms = []
for i, s in enumerate(specs):
    col, arm = itt.build_character(itt.ASSETS / "characters" / f"{s}.json")
    off = (i - (len(specs) - 1) / 2) * 4.6 * STUD_M
    p = probe + side * off
    hit, l2, *_ = scene.ray_cast(bpy.context.evaluated_depsgraph_get(), Vector((p.x, p.y, 20)), Vector((0, 0, -1)))
    arm.location = (p.x, p.y, l2.z if hit else ground)
    arm.scale = (STUD_M,) * 3
    # face the camera: our characters face -Y
    to_cam = cam0.location - arm.location
    arm.rotation_euler = (0, 0, math.atan2(to_cam.y, to_cam.x) - math.atan2(-1, 0) + (i - (len(specs) - 1) / 2) * -0.35)
    itt.roblox_action(arm, itt.ASSETS / "animations" / "roblox_source" / "default_r15.json", "idle_breathe", f"{arm.name}_idle")
    arms.append(arm)
scene.frame_set(20)
scene.render.engine = "BLENDER_EEVEE"
look.render_settings(scene, samples=48, w=1728, h=900)
scene.camera = cam0
scene.render.filepath = str(outdir / "set_wide.png")
bpy.ops.render.render(write_still=True)
# vertical medium two-shot
mid = sum((a.location for a in arms), Vector()) / len(arms)
cpos = mid + (cam0.location - mid).normalized() * 0 + Vector((flat.x, flat.y, 0)) * -4.2
cpos.z = mid.z + 1.25
cam = look.camera("CAM_vertical", tuple(cpos), (mid.x, mid.y, mid.z + 1.0), lens=32)
scene.camera = cam
look.render_settings(scene, samples=48, w=1080, h=1920)
scene.render.filepath = str(outdir / "set_vertical.png")
bpy.ops.render.render(write_still=True)
print("SET_DONE")
