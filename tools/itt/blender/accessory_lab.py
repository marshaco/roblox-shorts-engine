"""Accessory fitting lab: every registry accessory on a plain R15 head, front + side close-ups in one sheet.

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/accessory_lab.py -- [--only id,id] [--out file.png]
"""
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
only = argv[argv.index("--only") + 1].split(",") if "--only" in argv else None
out = Path(argv[argv.index("--out") + 1]).resolve() if "--out" in argv else itt.ASSETS / "previews" / "accessories" / "lab.png"
out.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
reg = itt.registry()
ids = [k for k in reg if not k.startswith("_") and (not only or k in only)]
spec_path = itt.ASSETS / "characters" / "generic" / "generic_male_01.json"
spec = json.loads(spec_path.read_text())
tiles = []
for i, aid in enumerate(ids):
    s = dict(spec)
    s["name"] = f"Lab{i}"
    s["accessories"] = [{"slot": reg[aid]["kind"], "id": aid}]
    tmp = out.parent / f".lab_{i}.json"
    tmp.write_text(json.dumps(s))
    col, arm = itt.build_character(tmp)
    tmp.unlink()
    arm.location.x = i * 6
    tiles.append((aid, arm))
look.render_settings(samples=24, w=600, h=600)
look.daylight_rig()
look.ground()
scene.frame_set(1)
paths = []
for aid, arm in tiles:
    x = arm.location.x
    head_z = 4.4
    for view, loc in (("front", (x + 0.0, -4.2, head_z + 0.3)), ("side", (x - 4.2, -0.6, head_z + 0.3)), ("back34", (x + 2.6, 3.4, head_z + 0.8))):
        cam = look.camera(f"C_{aid}_{view}", loc, (x, 0, head_z), lens=50)
        scene.camera = cam
        p = out.parent / f".tile_{aid}_{view}.png"
        scene.render.filepath = str(p)
        bpy.ops.render.render(write_still=True)
        paths.append((aid, view, p))
# contact sheet with Blender's image API: rows = accessories, cols = views
W = 600
sheet = bpy.data.images.new("sheet", W * 3, W * len(tiles))
import numpy as np
buf = np.ones((W * len(tiles), W * 3, 4), dtype=np.float32)
for r, (aid, _) in enumerate(tiles):
    for c, view in enumerate(("front", "side", "back34")):
        p = [q for a, v, q in paths if a == aid and v == view][0]
        im = bpy.data.images.load(str(p))
        px = np.array(im.pixels[:], dtype=np.float32).reshape(W, W, 4)
        rr = len(tiles) - 1 - r
        buf[rr * W:(rr + 1) * W, c * W:(c + 1) * W] = px
        bpy.data.images.remove(im)
        p.unlink()
sheet.pixels = buf.ravel()
sheet.filepath_raw = str(out)
sheet.file_format = "PNG"
sheet.save()
print("LAB_DONE", ids)
