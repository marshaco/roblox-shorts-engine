"""Walk test: Evan walks with measured root motion; side-view filmstrip + slide report."""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import locomotion as loco  # noqa: E402
import look  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
out = Path(argv[0]).resolve(); out.mkdir(parents=True, exist_ok=True)
clip = argv[1] if len(argv) > 1 else "walk"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
col, arm = itt.build_character(itt.ASSETS / "characters" / "main" / "evan.json")
src = itt.ASSETS / "animations" / "roblox_source" / "default_r15.json"
act = itt.roblox_action(arm, src, clip, f"Evan_{clip}")
v = loco.cycle_speed(arm, act)
print("CYCLE", clip, "len_s", act["itt_length_s"], "speed studs/s", round(v, 3))
N = 60
arm.location = (0, 0, 0)
loco.drive_root(arm, Vector((0, 0, 0)), Vector((0, -v * (N - 1) / 30, 0)), 1, N)
for fc in arm.animation_data.action.fcurves if False else []:
    pass
# linear root motion
ad = arm.animation_data
# the object keys live in the same action as the bones (one action per object in 5.x layered actions)
try:
    for layer in ad.action.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                for fc in cb.fcurves:
                    if fc.data_path == "location":
                        for kp in fc.keyframe_points:
                            kp.interpolation = "LINEAR"
except Exception as e:
    print("interp warn", e)
slide = loco.foot_slide(arm, 10, N)
print("SLIDE max studs/frame", round(slide, 4))
look.render_settings(samples=24, w=480, h=640, look_name="AgX - Medium High Contrast", exposure=0.3)
look.world_sky(top="#dfe6ee", horizon="#eef1f4", strength=1.2)
look.sun(energy=2.6)
g = look.ground(size=200, color="#d8dde2")
# stripe markers every 2 studs to judge sliding
for i in range(-2, 16):
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0.0, -i * 2.0, 0.005))
    m = bpy.context.active_object; m.scale = (6, 0.08, 1)
    mat = bpy.data.materials.new("mk"); mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.25, 0.27, 0.3, 1); m.data.materials.append(mat)
frames = [12 + i * 3 for i in range(8)]
for f in frames:
    scene.frame_set(f)
    y = arm.location.y
    cam = look.camera(f"C{f}", (11, y, 3.0), (0, y, 2.6), lens=50)
    scene.camera = cam
    scene.render.filepath = str(out / f"{clip}_{f:03d}.png")
    bpy.ops.render.render(write_still=True)
print("WALK_DONE")
