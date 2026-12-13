"""Cast sheet in the house presentation: straight front view, soft bright light, pale grey background, names below.

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/cast_sheet.py -- <out.png> <spec> [<spec> ...]
Specs are paths relative to assets/characters, without .json. One row; ~6 per sheet reads best.
"""
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
out = Path(a[0]).resolve()
specs = a[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
GAP = 4.4
names = []
for i, s in enumerate(specs):
    col, arm = itt.build_character(itt.ASSETS / "characters" / f"{s}.json")
    arm.location.x = (i - (len(specs) - 1) / 2) * GAP
    r6 = arm["itt_rig"] == "R6"
    itt.roblox_action(arm, itt.ASSETS / "animations" / "roblox_source" / ("default_r6.json" if r6 else "default_r15.json"),
                      "idle" if r6 else "idle_breathe", f"{arm.name}_idle")
    names.append(json.loads((itt.ASSETS / "characters" / f"{s}.json").read_text())["name"])
scene.frame_set(1)
W = int(300 * len(specs))
look.render_settings(samples=64, w=W, h=560, look_name="AgX - Medium High Contrast", exposure=float(__import__("os").environ.get("ITT_EXPOSURE", "0.3")))
look.world_sky(top="#eceef1", horizon="#eceef1", strength=1.25)
look.sun(energy=2.2, elev=55, azim=-25, angle=12)
look.area("Key", (3, -12, 9), (0, 0, 3), energy=1600, size=14, color="#fffaf2")
look.ground(size=400, color="#eceef1")
span = GAP * len(specs)
cam = look.camera("CAM_Sheet", (0, -60, 3.2), (0, 0, 2.9), lens=50, ortho=span * 1.02)
scene.camera = cam
scene.render.filepath = str(out)
bpy.ops.render.render(write_still=True)
(out.with_suffix(".names.json")).write_text(json.dumps(names))
print("SHEET_DONE", out)
