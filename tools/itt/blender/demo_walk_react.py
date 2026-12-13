"""QA demo 1: a character walks along the High Street, eases to a stop, pauses, then does a startled jump-back.

D:/Blender/blender.exe -b --factory-startup --python tools/itt/blender/demo_walk_react.py -- <outdir> [--stills f,f,f] [--spec main/evan]
Built the way an episode shot should be: NLA tracks (walk -> idle -> reaction) + a face track, root travel on a parent
"Mover" empty, everything in the set's metres via STUD_M.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import locomotion as loco  # noqa: E402
import look  # noqa: E402

STUD_M = 0.28
FPS = 30
argv = sys.argv[sys.argv.index("--") + 1:]
outdir = Path(argv[0]).resolve(); outdir.mkdir(parents=True, exist_ok=True)
stills = [int(x) for x in argv[argv.index("--stills") + 1].split(",")] if "--stills" in argv else None
spec = argv[argv.index("--spec") + 1] if "--spec" in argv else "main/evan"
SET = itt.ASSETS / "environments" / "tss" / "Town Library" / "High Street.blend"
SRC = itt.ASSETS / "animations" / "roblox_source"

bpy.ops.wm.open_mainfile(filepath=str(SET), load_ui=False, use_scripts=False)
scene = bpy.context.scene
scene.render.fps = FPS
cam0 = scene.camera
dg = bpy.context.evaluated_depsgraph_get()
fwd = cam0.matrix_world.to_quaternion() @ Vector((0, 0, -1))
flat = Vector((fwd.x, fwd.y, 0)).normalized()
along = Vector((-flat.y, flat.x, 0))           # along the street
stop = cam0.location + flat * float(argv[argv.index("--dist") + 1] if "--dist" in argv else 15.5)
hit, loc, *_ = scene.ray_cast(dg, Vector((stop.x, stop.y, 20)), Vector((0, 0, -1)))
stop.z = loc.z if hit else 0.0

# ---- character + clips (built at the origin, unparented, so the cycle speed is measured in studs)
col, arm = itt.build_character(itt.ASSETS / "characters" / f"{spec}.json")
walk = itt.roblox_action(arm, SRC / "pack_rthro.json", "walk", "walk")
v_studs = loco.cycle_speed(arm, walk)
idle = itt.roblox_action(arm, SRC / "pack_rthro.json", "idle", "idle")
react = itt.roblox_action(arm, itt.ASSETS / "animations" / "authored" / "reactions.json", "surprised_jump_back", "surprised", loop=False)
arm.animation_data.action = None
print("WALK speed studs/s", round(v_studs, 3))

# ---- timeline (frames)
F_WALK_END, BLEND, F_REACT, F_END = 66, 12, 100, 165
v = v_studs * STUD_M                            # m/s
d = along if "--reverse" in argv else -along     # walking direction
heading = math.atan2(d.y, d.x) - math.atan2(-1, 0)
decel = v * (BLEND / FPS) / 2                   # distance covered while easing to a stop
walk_dist = v * (F_WALK_END - BLEND - 1) / FPS
start = stop - d * (walk_dist + decel)

mover = bpy.data.objects.new("Mover", None)
col.objects.link(mover)
mover.scale = (STUD_M,) * 3
mover.rotation_euler = (0, 0, heading)
arm.parent = mover
arm.location = (0, 0, 0)
mover.animation_data_create()
mover.location = start
mover.keyframe_insert("location", frame=1)
mover.location = stop - d * decel
mover.keyframe_insert("location", frame=F_WALK_END - BLEND)
mover.location = stop
mover.keyframe_insert("location", frame=F_WALK_END)


def channel_fcurves(idb):
    act = idb.animation_data.action
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                yield from cb.fcurves


for fc in channel_fcurves(mover):
    kps = fc.keyframe_points
    kps[0].interpolation = "LINEAR"            # constant walking speed
    kps[1].interpolation = "BEZIER"            # ease out into the stop
    kps[1].handle_left_type = kps[1].handle_right_type = "VECTOR"
    kps[1].easing = "EASE_OUT"

# ---- NLA: walk (loops) -> idle (blends in while the mover eases out) -> reaction
ad = arm.animation_data


def add_strip(name, act, start, blend_in=0, repeat_to=None, hold=True):
    tr = ad.nla_tracks.new()
    tr.name = name
    st = tr.strips.new(name, int(start), act)
    if repeat_to:
        L = act.frame_range[1] - act.frame_range[0]
        st.repeat = max(1.0, (repeat_to - start) / L)
    st.blend_in = blend_in
    st.extrapolation = "HOLD_FORWARD" if hold else "NOTHING"
    return st


add_strip("walk", walk, 1, repeat_to=F_WALK_END)
add_strip("idle", idle, F_WALK_END - BLEND, blend_in=BLEND, repeat_to=F_END + 10)
add_strip("react", react, F_REACT, blend_in=3)

# ---- face track: smile while walking, blink, neutral at the stop, shocked on the recoil, scared after
face = bpy.data.actions.new("face")
ad.action = face
for f, cell in [(1, 1), (40, 14), (43, 1), (F_WALK_END + 6, 0), (88, 14), (91, 0), (F_REACT + 4, 4), (F_REACT + 40, 9),
                (F_REACT + 52, 14), (F_REACT + 55, 9)]:
    arm["face"] = cell
    arm.keyframe_insert('["face"]', frame=f)
for fc in channel_fcurves(arm):
    for kp in fc.keyframe_points:
        kp.interpolation = "CONSTANT"
ad.action = None
tr = ad.nla_tracks.new(); tr.name = "face"
st = tr.strips.new("face", 1, face); st.extrapolation = "HOLD_FORWARD"

# ---- camera: vertical, in front of the stop point, Evan walks toward it; slow push-in
scene.render.engine = "BLENDER_EEVEE"
look.render_settings(scene, samples=32, w=1080, h=1920, exposure=float(argv[argv.index("--exposure") + 1]) if "--exposure" in argv else -1.0)
side = flat                                      # toward the buildings across the street
cpos = stop + d * 5.4 - side * 1.8               # ahead on his path, near-side: he walks toward camera
cpos.z = stop.z + 1.05
target = stop - d * 1.5 + side * 0.9 + Vector((0, 0, 1.0))   # look back past him toward the shopfronts
cam = look.camera("CAM_demo", tuple(cpos), tuple(target), lens=38)
cam.animation_data_create()
cam.keyframe_insert("location", frame=1)
cam.location = cpos + (target - cpos).normalized() * 0.45
cam.keyframe_insert("location", frame=F_END)
scene.camera = cam
scene.frame_start, scene.frame_end = 1, F_END

if stills:
    for f in stills:
        scene.frame_set(f)
        scene.render.filepath = str(outdir / f"still_{f:03d}.png")
        bpy.ops.render.render(write_still=True)
else:
    scene.render.filepath = str(outdir / "frames" / "f_")
    bpy.ops.render.render(animation=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(outdir / "demo_walk_react.blend"))
print("DEMO_DONE")
