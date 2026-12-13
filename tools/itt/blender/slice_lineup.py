"""Vertical-slice lineup: build the slice characters, pose them with Roblox's idle, render previews.

D:/Blender/blender.exe -b --factory-startup --python-exit-code 1 --python tools/itt/blender/slice_lineup.py -- [--out dir] [--only id,id]
"""
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
out = Path(argv[argv.index("--out") + 1]) if "--out" in argv else itt.ASSETS / "previews" / "slice"
only = argv[argv.index("--only") + 1].split(",") if "--only" in argv else None
frame = int(argv[argv.index("--frame") + 1]) if "--frame" in argv else 20
out.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
SPECS = ["main/evan", "main/chloe", "xqc_agents/agent_47", "xqc_agents/xqc", "generic/generic_male_01", "generic/generic_female_01"]
if only:
    SPECS = [s for s in SPECS if s.split("/")[1] in only]
arms = []
idle_json = itt.ASSETS / "animations" / "roblox_source" / "default_r15.json"
for i, s in enumerate(SPECS):
    col, arm = itt.build_character(itt.ASSETS / "characters" / f"{s}.json")
    x = (i - (len(SPECS) - 1) / 2) * 4.6
    arm.location.x = x
    act = itt.roblox_action(arm, idle_json, "idle_breathe", f"{arm.name}_idle")
    arms.append(arm)

look.render_settings(samples=48)
look.daylight_rig()
look.ground()
scene.frame_set(frame)

# 1) landscape lineup
scene.render.resolution_x, scene.render.resolution_y = 1920, 1080
cam = look.camera("CAM_Lineup", (0, -3.9 * len(SPECS) - 6, 3.6), (0, 0, 2.7), lens=35)
scene.camera = cam
scene.render.filepath = str(out / "lineup.png")
bpy.ops.render.render(write_still=True)

# 2) portrait close-ups, vertical
scene.render.resolution_x, scene.render.resolution_y = 1080, 1920
for arm in arms:
    x = arm.location.x
    cam = look.camera(f"CAM_{arm.name}", (x + 0.9, -6.2, 4.6), (x, 0, 3.9), lens=65)
    scene.camera = cam
    scene.render.filepath = str(out / f"portrait_{arm['itt_character']}.png")
    bpy.ops.render.render(write_still=True)

bpy.ops.wm.save_as_mainfile(filepath=str(out / "slice_lineup.blend"))
print("SLICE_DONE")
