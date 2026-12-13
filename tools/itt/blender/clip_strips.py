"""Filmstrip grid of clips on one character: rows = clips, columns = evenly spaced frames (in place, side or 3/4 view).

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/clip_strips.py -- <out.png> <spec> <view:side|front34> <file:clip> [<file:clip> ...]
file = a json in assets/animations/roblox_source without .json (default_r15, pack_toy, ...)
"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

a = sys.argv[sys.argv.index("--") + 1:]
out, spec, view, clips = Path(a[0]).resolve(), a[1], a[2], a[3:]
COLS, TW, TH = 6, 300, 400
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col, arm = itt.build_character(itt.ASSETS / "characters" / f"{spec}.json")
look.render_settings(samples=16, w=TW, h=TH, exposure=0.3)
look.world_sky(top="#dfe6ee", horizon="#eef1f4", strength=1.2)
look.sun(energy=2.6)
look.ground(size=200, color="#d8dde2")
loc = (10, -2.5, 3.2) if view == "side" else (6.5, -8.5, 3.6)
cam = look.camera("C", loc, (0, 0, 2.5), lens=45)
scene.camera = cam
buf = np.ones((TH * len(clips), TW * COLS, 4), dtype=np.float32)
tmp = out.parent / ".strip_tmp.png"
for r, c in enumerate(clips):
    f, k = c.split(":")
    act = itt.roblox_action(arm, itt.ASSETS / "animations" / "roblox_source" / f"{f}.json", k, f"{f}_{k}")
    f0, f1 = act.frame_range
    for j in range(COLS):
        scene.frame_set(int(round(f0 + (f1 - f0) * j / COLS)))
        scene.render.filepath = str(tmp)
        bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(str(tmp))
        px = np.array(im.pixels[:], dtype=np.float32).reshape(TH, TW, 4)
        rr = len(clips) - 1 - r
        buf[rr * TH:(rr + 1) * TH, j * TW:(j + 1) * TW] = px
        bpy.data.images.remove(im)
img = bpy.data.images.new("strip", TW * COLS, TH * len(clips))
img.pixels = buf.ravel()
img.filepath_raw = str(out)
img.file_format = "PNG"
img.save()
tmp.unlink()
print("STRIPS_DONE", clips)
