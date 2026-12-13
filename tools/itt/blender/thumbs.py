"""Asset thumbnails: render every asset Collection in a library .blend on its own, save PNGs to
assets/previews/<kind>/<id>.png, set them as the Asset Browser previews, and re-save the .blend.

blender -b --factory-startup <library.blend> --python tools/itt/blender/thumbs.py -- <previews_subdir> [size] [only,ids]
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import look  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:]
sub = argv[0]
size = int(argv[1]) if len(argv) > 1 else 384
only = set(argv[2].split(",")) if len(argv) > 2 else None
out_dir = itt.ASSETS / "previews" / sub
out_dir.mkdir(parents=True, exist_ok=True)

scene = bpy.context.scene
look.render_settings(scene, size, size, 16, 30, exposure=-0.4)
scene.render.film_transparent = True
look.world_sky("#c9d6ea", "#eeeeea", 1.0)
look.sun()
cam = look.camera("ThumbCam", (0, -10, 5), (0, 0, 1), 50)
scene.camera = cam

assets = [c for c in bpy.data.collections if c.asset_data and (not only or c.name in only)]
helper = {"ThumbCam"} | {o.name for o in scene.objects if o.type == "LIGHT" and o.name.startswith("ITT_")}


def bounds(col):
    lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
    for ob in col.all_objects:
        if ob and ob.type == "MESH" and ob.visible_get():
            for c in ob.bound_box:
                w = ob.matrix_world @ Vector(c)
                lo = Vector(map(min, lo, w))
                hi = Vector(map(max, hi, w))
    return lo, hi


lc = {c.name: c for c in bpy.context.view_layer.layer_collection.children}
for col in assets:
    for name, layer in lc.items():
        layer.exclude = name != col.name
    bpy.context.view_layer.update()
    lo, hi = bounds(col)
    if lo.x > hi.x:
        continue
    ctr = (lo + hi) / 2
    rad = max((hi - lo).length / 2, 0.3)
    is_set = col.name.startswith("set_")
    if is_set:
        # look into the room from above the front wall, over the camera-side edge
        for ob in col.all_objects:
            if ob and ob.name.endswith(("_Wall_front", "_Ceiling")):
                ob.hide_render = True
        d = Vector((0.35, -1.0, 0.75)).normalized()
    else:
        d = Vector((0.55, -1.0, 0.45)).normalized()
    dist = rad / math.tan(math.radians(17)) * (0.95 if is_set else 1.05)
    cam.location = ctr + d * dist
    look.look_at(cam, ctr)
    cam.data.clip_end = dist * 4
    p = out_dir / f"{col.name}.png"
    scene.render.filepath = str(p)
    bpy.ops.render.render(write_still=True)
    try:
        with bpy.context.temp_override(id=col):
            bpy.ops.ed.lib_id_load_custom_preview(filepath=str(p))
    except Exception as e:  # preview is nice-to-have; the PNG is what matters
        print("preview not set for", col.name, e)
    print("thumb", col.name)
for layer in lc.values():
    layer.exclude = False
for ob in list(bpy.data.objects):
    if ob.name in helper or ob.name.startswith(("ITT_", "ThumbCam")):
        bpy.data.objects.remove(ob)
bpy.ops.wm.save_mainfile(compress=True)
print("THUMBS_DONE", len(assets), out_dir)
