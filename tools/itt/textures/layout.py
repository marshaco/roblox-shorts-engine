"""Shared clothing texture layout (pure Python, imported by both the PIL generator and Blender).

The outfit texture is W x H = 1024 x 2048: the Roblox classic SHIRT template (585x559) scaled by
1024/585 in the top half and the PANTS template in the bottom half (offset y = 1024).
Rects are (x, y, w, h) in image pixels, y down from the top.
Face names are from the character's point of view: front/back/up/down/right/left; for limbs also
outer/inner (outer = away from the body).
"""
W, H = 1024, 2048
S = 1024 / 585.0
PANTS_Y = 1024


def _r(x, y, w, h, oy=0):
    return (round(x * S), round(y * S) + oy, round(w * S), round(h * S))


def template(oy=0):
    return {
        "torso": {"up": _r(231, 8, 128, 64, oy), "down": _r(231, 204, 128, 64, oy), "front": _r(231, 74, 128, 128, oy),
                  "back": _r(427, 74, 128, 128, oy), "right": _r(165, 74, 64, 128, oy), "left": _r(361, 74, 64, 128, oy)},
        # the limb on the character's RIGHT sits on the template's left
        "right": {"front": _r(217, 355, 64, 128, oy), "back": _r(85, 355, 64, 128, oy), "outer": _r(19, 355, 64, 128, oy),
                  "inner": _r(151, 355, 64, 128, oy), "up": _r(217, 289, 64, 64, oy), "down": _r(217, 485, 64, 64, oy)},
        "left": {"front": _r(308, 355, 64, 128, oy), "back": _r(440, 355, 64, 128, oy), "inner": _r(374, 355, 64, 128, oy),
                 "outer": _r(506, 355, 64, 128, oy), "up": _r(308, 289, 64, 64, oy), "down": _r(308, 485, 64, 64, oy)},
    }


SHIRT = template(0)
PANTS = template(PANTS_Y)

# R15 segments as vertical fractions (top, bottom) of their template region (0 = top edge of the rect)
ARM_SPLIT = {"UpperArm": (0.0, 0.463), "LowerArm": (0.463, 0.882), "Hand": (0.882, 1.0)}
LEG_SPLIT = {"UpperLeg": (0.0, 0.458), "LowerLeg": (0.458, 0.895), "Foot": (0.895, 1.0)}
TORSO_SPLIT = {"UpperTorso": (0.0, 1.0), "LowerTorso": (0.80, 1.0)}   # LowerTorso reads the PANTS torso bottom band


def part_regions(part):
    """Return (template_block, (v0, v1)) for an R15/R6 part name."""
    side = "left" if part.startswith("Left") else "right"
    if part in ("UpperTorso", "Torso"):
        return SHIRT["torso"], (0.0, 1.0)
    if part == "LowerTorso":
        return PANTS["torso"], TORSO_SPLIT["LowerTorso"]
    for k, span in ARM_SPLIT.items():
        if part.endswith(k):
            return SHIRT[side], span
    for k, span in LEG_SPLIT.items():
        if part.endswith(k):
            return PANTS[side], span
    if part in ("Left Arm", "Right Arm"):
        return SHIRT[side], (0.0, 1.0)
    if part in ("Left Leg", "Right Leg"):
        return PANTS[side], (0.0, 1.0)
    raise KeyError(part)
