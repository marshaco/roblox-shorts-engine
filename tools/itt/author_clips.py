"""Hand-authored clips in the same JSON format as the Roblox dumps (tools/itt/luau/dump_anim.luau), so
tools/itt/blender/itt.py:roblox_action() converts them exactly like Roblox's own animations.

Poses are per Roblox part (= the joint that moves it), angles in degrees in Roblox joint space:
  X+ : limbs swing FORWARD (arms raise forward, legs kick forward); torso/head tip BACK (look up)
  Z+ : right arm/leg swings OUT to the character's right; left arm/leg uses Z- to swing out
  Y+ : twist to the character's left (turn head/torso left)
LowerTorso may carry "pos": [x, y, z] studs (y up, z+ = backward).
Run:  python tools/itt/author_clips.py   -> assets/animations/authored/*.json
"""
import json
import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "assets" / "animations" / "authored"


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by,
            aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw,
            aw * bw - ax * bx - ay * by - az * bz)


def angles(rx, ry, rz):
    """Roblox CFrame.Angles(rx, ry, rz) (= Rx * Ry * Rz) as (x, y, z, w)."""
    def axis(i, deg):
        h = math.radians(deg) / 2
        v = [0.0, 0.0, 0.0]
        v[i] = math.sin(h)
        return (*v, math.cos(h))
    return qmul(qmul(axis(0, rx), axis(1, ry)), axis(2, rz))


PARTS = ["LowerTorso", "UpperTorso", "Head", "LeftUpperArm", "LeftLowerArm", "LeftHand", "RightUpperArm",
         "RightLowerArm", "RightHand", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "RightUpperLeg", "RightLowerLeg",
         "RightFoot"]


def clip(name, keys, loop=False, ease=("Cubic", "InOut")):
    """keys: [(t, {part: (rx, ry, rz) | {"rot": (..), "pos": (..)}})]; unspecified parts return to rest."""
    kfs = []
    for t, pose in keys:
        poses = {}
        for p in PARTS:
            v = pose.get(p, (0, 0, 0))
            rot, pos = (v["rot"], v.get("pos", (0, 0, 0))) if isinstance(v, dict) else (v, (0, 0, 0))
            q = angles(*rot)
            poses[p] = [*pos, *q, ease[0], ease[1], 1]
        kfs.append({"t": t, "poses": poses, "name": "Keyframe", "markers": []})
    return {"id": f"itt:{name}", "name": name, "loop": loop, "priority": "Action", "length": keys[-1][0], "keyframes": kfs}


# relaxed stand the reactions start and end from (arms slightly in, matches the Roblox idle silhouette)
STAND = {"LeftUpperArm": (0, 0, 3), "RightUpperArm": (0, 0, -3)}


def merge(*ds):
    out = {}
    for d in ds:
        out.update(d)
    return out


REACTIONS = {
    # startled jump back: anticipation dip -> recoil (hop back, lean back, hands up) -> moving hold -> settle
    "surprised_jump_back": clip("surprised_jump_back", [
        (0.00, STAND),
        (0.12, merge(STAND, {"LowerTorso": {"rot": (-4, 0, 0), "pos": (0, -0.22, 0)}, "UpperTorso": (-8, 0, 0),
                              "Head": (-6, 0, 0), "LeftUpperLeg": (10, 0, 0), "LeftLowerLeg": (-16, 0, 0),
                              "RightUpperLeg": (10, 0, 0), "RightLowerLeg": (-16, 0, 0)})),
        (0.26, {"LowerTorso": {"rot": (6, 0, 0), "pos": (0, 0.30, 0.55)}, "UpperTorso": (16, 0, 0), "Head": (12, 0, 0),
                "RightUpperArm": (78, 0, 32), "RightLowerArm": (62, 0, 0), "RightHand": (10, 0, 0),
                "LeftUpperArm": (78, 0, -32), "LeftLowerArm": (62, 0, 0), "LeftHand": (10, 0, 0),
                "RightUpperLeg": (34, 0, 0), "RightLowerLeg": (-52, 0, 0), "RightFoot": (12, 0, 0),
                "LeftUpperLeg": (-6, 0, 0), "LeftLowerLeg": (-6, 0, 0)}),
        (0.40, {"LowerTorso": {"rot": (3, 0, 0), "pos": (0, -0.05, 0.75)}, "UpperTorso": (14, 0, 0), "Head": (10, 0, 0),
                "RightUpperArm": (72, 0, 30), "RightLowerArm": (58, 0, 0), "LeftUpperArm": (72, 0, -30),
                "LeftLowerArm": (58, 0, 0), "RightUpperLeg": (6, 0, 0), "RightLowerLeg": (-10, 0, 0),
                "LeftUpperLeg": (4, 0, 0), "LeftLowerLeg": (-8, 0, 0)}),
        (0.80, {"LowerTorso": {"rot": (2, 0, 0), "pos": (0, -0.02, 0.75)}, "UpperTorso": (11, 0, 0), "Head": (8, 0, 0),
                "RightUpperArm": (66, 0, 26), "RightLowerArm": (54, 0, 0), "LeftUpperArm": (66, 0, -26),
                "LeftLowerArm": (54, 0, 0)}),
        (1.25, merge(STAND, {"LowerTorso": {"rot": (0, 0, 0), "pos": (0, 0, 0.75)}, "UpperTorso": (3, 0, 0),
                              "RightUpperArm": (14, 0, 6), "RightLowerArm": (16, 0, 0),
                              "LeftUpperArm": (14, 0, -6), "LeftLowerArm": (16, 0, 0)})),
    ]),
}

def arm_pose(ux, uz, ex, side="R", hx=0):
    """Upper arm (X forward, Z out) + elbow bend X, mirrored for the left side."""
    sgn = 1 if side == "R" else -1
    pre = "Right" if side == "R" else "Left"
    return {f"{pre}UpperArm": (ux, 0, sgn * uz), f"{pre}LowerArm": (ex, 0, 0), f"{pre}Hand": (hx, 0, 0)}


GESTURES = {
    # right hand slaps up to the face, head drops into it, slow shake, hand comes away
    "facepalm": clip("facepalm", [
        (0.00, STAND),
        (0.18, merge(STAND, arm_pose(60, 12, 70), {"Head": (4, 0, 0), "UpperTorso": (2, 0, 0)})),
        (0.30, merge(STAND, arm_pose(118, -14, 96), {"Head": (-16, 0, 0), "UpperTorso": (-8, 0, 0)})),
        (0.55, merge(STAND, arm_pose(116, -14, 98), {"Head": (-20, 8, 0), "UpperTorso": (-10, 0, 0)})),
        (0.80, merge(STAND, arm_pose(116, -14, 98), {"Head": (-20, -8, 0), "UpperTorso": (-10, 0, 0)})),
        (1.05, merge(STAND, arm_pose(116, -14, 98), {"Head": (-18, 4, 0), "UpperTorso": (-9, 0, 0)})),
        (1.45, merge(STAND, arm_pose(30, 6, 30), {"Head": (-6, 0, 0), "UpperTorso": (-3, 0, 0)})),
        (1.80, STAND),
    ]),
    # palms up, shoulders up, head tilts
    "shrug": clip("shrug", [
        (0.00, STAND),
        (0.22, merge(arm_pose(8, 22, 78, "R", -20), arm_pose(8, 22, 78, "L", -20),
                     {"UpperTorso": {"rot": (0, 0, 0), "pos": (0, 0.10, 0)}, "Head": (0, 0, 9)})),
        (0.75, merge(arm_pose(10, 24, 80, "R", -22), arm_pose(10, 24, 80, "L", -22),
                     {"UpperTorso": {"rot": (0, 0, 0), "pos": (0, 0.12, 0)}, "Head": (2, 0, 11)})),
        (1.10, STAND),
    ]),
    # glance, look away, SNAP back with a lean
    "double_take": clip("double_take", [
        (0.00, STAND),
        (0.20, merge(STAND, {"Head": (0, 35, 0), "UpperTorso": (0, 8, 0)})),
        (0.45, merge(STAND, {"Head": (0, 32, 0), "UpperTorso": (0, 7, 0)})),
        (0.65, merge(STAND, {"Head": (0, -4, 0), "UpperTorso": (0, -2, 0)})),
        (0.85, merge(STAND, {"Head": (0, -2, 0)})),
        (0.97, merge(STAND, {"Head": (6, 42, 0), "UpperTorso": (6, 14, 0),
                             "LowerTorso": {"rot": (0, 0, 0), "pos": (0, 0.08, 0.15)}}, arm_pose(25, 18, 30), arm_pose(25, 18, 30, "L"))),
        (1.30, merge(STAND, {"Head": (4, 40, 0), "UpperTorso": (4, 12, 0),
                             "LowerTorso": {"rot": (0, 0, 0), "pos": (0, 0.0, 0.18)}}, arm_pose(20, 15, 26), arm_pose(20, 15, 26, "L"))),
        (1.70, merge(STAND, {"Head": (0, 36, 0), "UpperTorso": (0, 10, 0), "LowerTorso": {"rot": (0, 0, 0), "pos": (0, 0, 0.18)}})),
    ]),
    "nod_yes": clip("nod_yes", [(0.0, STAND), (0.15, merge(STAND, {"Head": (-14, 0, 0)})), (0.32, merge(STAND, {"Head": (5, 0, 0)})),
                                 (0.48, merge(STAND, {"Head": (-12, 0, 0)})), (0.66, merge(STAND, {"Head": (2, 0, 0)})), (0.85, STAND)]),
    "shake_no": clip("shake_no", [(0.0, STAND), (0.15, merge(STAND, {"Head": (0, 22, 0)})), (0.35, merge(STAND, {"Head": (0, -22, 0)})),
                                   (0.55, merge(STAND, {"Head": (0, 18, 0)})), (0.75, merge(STAND, {"Head": (0, -12, 0)})), (0.95, STAND)]),
    # arms folded across the chest, slight weight shift (loop)
    "arms_crossed": clip("arms_crossed", [
        (0.0, merge(arm_pose(48, -38, 96, "R"), arm_pose(42, -42, 100, "L"), {"UpperTorso": (2, 0, 0), "Head": (2, 0, 0)})),
        (1.5, merge(arm_pose(48, -38, 96, "R"), arm_pose(42, -42, 100, "L"), {"UpperTorso": (2, 4, 0), "Head": (3, -6, 0)})),
        (3.0, merge(arm_pose(48, -38, 96, "R"), arm_pose(42, -42, 100, "L"), {"UpperTorso": (2, 0, 0), "Head": (2, 0, 0)})),
    ], loop=True),
}

SEATED = {"LeftUpperLeg": (90, 0, -2), "LeftLowerLeg": (-90, 0, 0), "RightUpperLeg": (90, 0, 2), "RightLowerLeg": (-90, 0, 0)}
INTERACTIONS = {
    # seated typing loop: forearms on the desk, hands alternate small taps, head bobs a touch
    "sit_typing": clip("sit_typing", [
        (0.00, merge(SEATED, arm_pose(42, -6, 52, "R", -8), arm_pose(42, -6, 52, "L", -8), {"UpperTorso": (-8, 0, 0), "Head": (-6, 0, 0)})),
        (0.12, merge(SEATED, arm_pose(40, -6, 56, "R", -16), arm_pose(42, -6, 52, "L", -6), {"UpperTorso": (-8, 0, 0), "Head": (-6, 2, 0)})),
        (0.24, merge(SEATED, arm_pose(42, -6, 52, "R", -8), arm_pose(40, -6, 56, "L", -16), {"UpperTorso": (-8, 0, 0), "Head": (-7, 0, 0)})),
        (0.36, merge(SEATED, arm_pose(40, -6, 56, "R", -16), arm_pose(42, -6, 52, "L", -6), {"UpperTorso": (-8, 0, 0), "Head": (-6, -2, 0)})),
        (0.48, merge(SEATED, arm_pose(42, -6, 52, "R", -8), arm_pose(40, -6, 56, "L", -16), {"UpperTorso": (-8, 0, 0), "Head": (-6, 0, 0)})),
        (0.60, merge(SEATED, arm_pose(42, -6, 52, "R", -8), arm_pose(42, -6, 52, "L", -8), {"UpperTorso": (-8, 0, 0), "Head": (-6, 0, 0)})),
    ], loop=True, ease=("Linear", "In")),
    "sit_idle": clip("sit_idle", [
        (0.0, merge(SEATED, arm_pose(30, 4, 34), arm_pose(30, 4, 34, "L"), {"UpperTorso": (-3, 0, 0)})),
        (2.0, merge(SEATED, arm_pose(30, 4, 36), arm_pose(30, 4, 36, "L"), {"UpperTorso": (-2, 0, 0), "Head": (2, 6, 0)})),
        (4.0, merge(SEATED, arm_pose(30, 4, 34), arm_pose(30, 4, 34, "L"), {"UpperTorso": (-3, 0, 0)})),
    ], loop=True),
}

if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for fname, group in (("reactions", REACTIONS), ("gestures", GESTURES), ("interactions", INTERACTIONS)):
        (OUT / f"{fname}.json").write_text(json.dumps(group, indent=0))
        print("wrote", fname, list(group))
