"""Locomotion helpers: measure a walk cycle's ground speed from foot contacts, drive root motion, report foot slide.

Our rigs face -Y and walk toward -Y. A Roblox walk is in place: the planted foot slides toward +Y at the walk speed.
"""
import math

import bpy
from mathutils import Vector

FEET = {"R15": ("LeftFoot", "RightFoot"), "R6": ("Left Leg", "Right Leg")}


def foot_points(arm, frame):
    bpy.context.scene.frame_set(int(frame), subframe=frame - int(frame))
    out = []
    for b in FEET[arm["itt_rig"]]:
        pb = arm.pose.bones[b]
        m = arm.matrix_world @ pb.matrix
        # sole: the bone head sits at the joint; use the lowest corner of the part box approximated by head - 0.2 z
        out.append((m @ Vector((0, 0, 0))))
    return out


def cycle_speed(arm, act, samples=48):
    """Ground speed (studs/s) that keeps the planted foot still. Uses the lower foot at each sample."""
    f0, f1 = act.frame_range
    fps = bpy.context.scene.render.fps
    loc0 = arm.location.copy()
    vs = []
    prev = None
    for i in range(samples + 1):
        f = f0 + (f1 - f0) * i / samples
        pts = foot_points(arm, f)
        lo = min(range(2), key=lambda k: pts[k].z)
        if prev is not None and prev[0] == lo:
            dt = (f - prev[2]) / fps
            vs.append((pts[lo].y - prev[1].y) / dt)
        prev = (lo, pts[lo], f)
    arm.location = loc0
    vs.sort()
    return vs[len(vs) // 2] if vs else 0.0


def drive_root(arm, start, end, f_start, f_end, ease_frames=0):
    """Key the armature object moving in a straight line (start/end Vectors) between two frames."""
    arm.location = start
    arm.keyframe_insert("location", frame=f_start)
    arm.location = end
    arm.keyframe_insert("location", frame=f_end)
    for fc in arm.animation_data.action.fcurves if hasattr(arm.animation_data.action, "fcurves") else []:
        pass


def foot_slide(arm, f0, f1, step=1.0, contact_eps=0.06):
    """Max horizontal drift (studs) of whichever foot is planted, over [f0, f1]."""
    worst = 0.0
    prev = None
    f = f0
    while f <= f1:
        pts = foot_points(arm, f)
        zmin = min(p.z for p in pts)
        planted = [k for k in range(2) if pts[k].z - zmin < contact_eps]
        lo = min(range(2), key=lambda k: pts[k].z)
        if prev is not None and prev[0] == lo:
            d = (Vector((pts[lo].x, pts[lo].y, 0)) - Vector((prev[1].x, prev[1].y, 0))).length
            worst = max(worst, d / step)
        prev = (lo, pts[lo])
        f += step
    return worst
