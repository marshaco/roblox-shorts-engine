"""QA strip for library Actions: append a character + Actions from the library files, render N frames each.
blender -b --python qa_action_lib.py -- <out.png> <char.blend> <CollectionName> <actions.blend> action,action,..."""
import sys
from pathlib import Path
import bpy
sys.path.insert(0, str(Path(__file__).parent))
import look  # noqa: E402

out, cblend, cname, ablend, names = sys.argv[sys.argv.index("--") + 1:][:5]
names = names.split(",")
for ob in list(bpy.data.objects):
    bpy.data.objects.remove(ob)
with bpy.data.libraries.load(cblend) as (s, d):
    d.collections = [cname]
with bpy.data.libraries.load(ablend) as (s, d):
    d.actions = list(names)
col = bpy.data.collections[cname]
bpy.context.scene.collection.children.link(col)
arm = [o for o in col.all_objects if o.type == "ARMATURE"][0]
arm.location = (0, 0, 0)
scene = bpy.context.scene
look.render_settings(scene, 360, 480, 16, 30, exposure=-0.6)
look.world_sky("#c0d0ea", "#ececea", 1.0)
look.sun()
look.ground(60, "#d8d8d4")
cam = look.camera("Cam", (-7.5, -9.0, 4.2), (0, 0, 2.6), 50)
scene.camera = cam
tmp = Path(out).with_suffix("")
tmp.mkdir(parents=True, exist_ok=True)
N = 6
tiles = []
for n in names:
    act = bpy.data.actions[n]
    arm.animation_data_create()
    arm.animation_data.action = act
    arm.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    for i in range(N):
        f = int(round(f0 + (f1 - f0) * i / (N - 1)))
        scene.frame_set(f)
        p = tmp / f"{n}_{i}.png"
        scene.render.filepath = str(p)
        bpy.ops.render.render(write_still=True)
        tiles.append(str(p))
Path(out).with_suffix(".tiles.txt").write_text("\n".join(tiles))
print("QA_DONE", len(tiles))
