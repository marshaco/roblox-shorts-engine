"""Style comparison: pairs of character specs rendered side by side (full body + face close-up).

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/style_compare.py -- <out.png> <specA> <specB> [<specC> <specD> ...]
Specs are paths relative to assets/characters. Columns follow argument order.
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
out = Path(argv[0]).resolve()
specs = argv[1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
arms = []
for i, s in enumerate(specs):
    col, arm = itt.build_character(itt.ASSETS / "characters" / s)
    arm.location.x = i * 8
    itt.roblox_action(arm, itt.ASSETS / "animations" / "roblox_source" / "default_r15.json", "idle_breathe", f"{arm.name}_idle")
    arms.append(arm)
import os
look.render_settings(samples=32, w=540, h=960, look_name=os.environ.get("ITT_LOOK", "AgX - Medium High Contrast"))
look.daylight_rig()
look.ground(size=200)
scene.frame_set(20)
W, H = 540, 960
tiles = []
for arm in arms:
    x = arm.location.x
    row = []
    for view, loc, tgt, lens in (("full", (x + 1.2, -12.5, 3.4), (x, 0, 2.55), 50),
                                 ("face", (x + 0.5, -4.6, 4.45), (x, 0, 4.25), 60)):
        cam = look.camera(f"C_{arm.name}_{view}", loc, tgt, lens=lens)
        scene.camera = cam
        p = out.parent / f".cmp_{arm.name}_{view}.png"
        scene.render.filepath = str(p)
        bpy.ops.render.render(write_still=True)
        row.append(p)
    tiles.append(row)
buf = np.ones((H * 2, W * len(tiles), 4), dtype=np.float32)
for c, row in enumerate(tiles):
    for r, p in enumerate(row):
        im = bpy.data.images.load(str(p))
        px = np.array(im.pixels[:], dtype=np.float32).reshape(H, W, 4)
        rr = 1 - r
        buf[rr * H:(rr + 1) * H, c * W:(c + 1) * W] = px
        bpy.data.images.remove(im)
        p.unlink()
img = bpy.data.images.new("cmp", W * len(tiles), H * 2)
img.pixels = buf.ravel()
img.filepath_raw = str(out)
img.file_format = "PNG"
img.save()
print("CMP_DONE", out)
