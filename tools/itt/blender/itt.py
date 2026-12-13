"""In This Town character + animation toolkit for Blender 5.x (headless-friendly).

Units: 1 Blender unit = 1 Roblox stud. Characters stand on z = 0 and face -Y.
Roblox -> Blender axis map M: (x, y, z)_roblox -> (-x, z, y)_blender (a proper rotation).

Main entry points
    build_character(spec_path)              -> (collection, armature)
    roblox_action(arm, clips_json, key, rig, name, smooth=False) -> bpy.types.Action
    import_roblox_obj(path, name)           -> object (OBJ exported by tools/itt/export_meshpart.mjs)
"""
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

KIT = Path(__file__).resolve().parents[3]
ASSETS = KIT / "assets"
sys.path.insert(0, str(KIT / "tools" / "itt" / "textures"))
import layout as LAYOUT  # noqa: E402

M3 = Matrix(((-1, 0, 0), (0, 0, 1), (0, 1, 0)))
M4 = M3.to_4x4()
RIG = json.loads((ASSETS / "characters" / "rigs" / "roblox_rig_layout.json").read_text())
GROUND = {"R15": 3.006, "R6": 3.0}          # HumanoidRootPart centre height above the floor
FACE_CELLS = 4


def rb(v):
    """Roblox vector -> Blender vector."""
    return M3 @ Vector(v)


def cf_rot(c):
    return Matrix(((c[3], c[4], c[5]), (c[6], c[7], c[8]), (c[9], c[10], c[11])))


def hexcol(h, a=1.0):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, a)


# --------------------------------------------------------------------------- rig
def joint_table(rig):
    """{part1: dict(parent=part0, pivot=Vector(blender world), A=Matrix3 roblox->armature for Transform)}"""
    R = RIG[rig]
    g = GROUND[rig]
    out = {}
    for j in R["joints"]:
        p0 = Vector(R["parts"][j["part0"]]["pos"])
        pivot_r = p0 + Vector(j["C0"][:3])          # part rest rotations are identity
        out[j["part1"]] = {
            "parent": j["part0"], "joint": j["name"],
            "pivot": rb(pivot_r) + Vector((0, 0, g)),
            "A": M3 @ cf_rot(j["C0"]),
        }
    return out


def build_armature(rig, name):
    R = RIG[rig]
    g = GROUND[rig]
    jt = joint_table(rig)
    arm_data = bpy.data.armatures.new(name)
    arm = bpy.data.objects.new(name, arm_data)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm_data.edit_bones
    root = eb.new("Root")
    root.head, root.tail = (0, 0, 0), (0, 0.9, 0)
    hrp = eb.new("HumanoidRootPart")
    hrp.head, hrp.tail = (0, 0, g), (0, 0, g + 0.5)
    hrp.parent = root

    def part_pos(p):
        return rb(R["parts"][p]["pos"]) + Vector((0, 0, g))

    children = {}
    for p1, j in jt.items():
        children.setdefault(j["parent"], []).append(p1)
    order = ["HumanoidRootPart"]
    i = 0
    while i < len(order):
        order += children.get(order[i], [])
        i += 1
    for p1 in order[1:]:
        j = jt[p1]
        b = eb.new(p1)
        b.head = j["pivot"]
        kids = children.get(p1, [])
        if p1 in ("Head",):
            b.tail = b.head + Vector((0, 0, 1.0))
        elif p1 in ("LeftFoot", "RightFoot"):
            b.tail = b.head + Vector((0, -0.55, -0.12))
        elif p1 in ("LeftHand", "RightHand"):
            b.tail = b.head + Vector((0, 0, -0.32))
        elif len(kids) == 1 and p1 not in ("Torso",):
            b.tail = jt[kids[0]]["pivot"]
        elif p1 == "UpperTorso":
            b.tail = jt["Head"]["pivot"]
        elif p1 == "Torso":                       # R6
            b.tail = jt["Head"]["pivot"]
        elif p1 in ("Left Arm", "Right Arm", "Left Leg", "Right Leg"):
            c = part_pos(p1)
            b.tail = Vector((c.x, c.y, c.z - 1.0))
        else:
            b.tail = b.head + Vector((0, 0, 0.4))
        if (b.tail - b.head).length < 1e-3:
            b.tail = b.head + Vector((0, 0, 0.3))
        b.roll = 0.0
        b.parent = eb[j["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    arm["itt_rig"] = rig
    arm.show_in_front = False
    arm_data.display_type = "STICK"
    return arm


# --------------------------------------------------------------------------- body
FACE_DIRS = {  # name -> (normal, image-right axis, image-up axis) in Blender space (character faces -Y)
    "front": (Vector((0, -1, 0)), Vector((1, 0, 0)), Vector((0, 0, 1))),
    "back": (Vector((0, 1, 0)), Vector((-1, 0, 0)), Vector((0, 0, 1))),
    "right": (Vector((-1, 0, 0)), Vector((0, -1, 0)), Vector((0, 0, 1))),    # character's right side
    "left": (Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((0, 0, 1))),
    "up": (Vector((0, 0, 1)), Vector((1, 0, 0)), Vector((0, 1, 0))),
    "down": (Vector((0, 0, -1)), Vector((-1, 0, 0)), Vector((0, 1, 0))),
}


def _region_uv(rect, v0, v1, fu, fv):
    """rect pixel (x,y,w,h, y down) + vertical span + face-local (fu,fv) in 0..1 (fv up) -> UV."""
    x, y, w, h = rect
    px = x + w * fu
    py = y + h * (v0 + (v1 - v0) * (1 - fv))
    return (px / LAYOUT.W, 1 - py / LAYOUT.H)


def _face_rect(block, part, face_name):
    """Map a box face to a template rect name (limbs have inner/outer instead of left/right)."""
    if "torso" in block.get("_kind", "") or face_name in ("front", "back", "up", "down"):
        return block[face_name]
    is_left = part.startswith("Left")
    if face_name == "left":
        return block["outer" if is_left else "inner"]
    return block["inner" if is_left else "outer"]


STYLES = {
    # 'toy' is the house standard (Colin 2026-12-13): crisp blocks, matte plastic, matte chunky hair
    "toy":     {"bevel": 0.022, "bevel_segments": 2, "skin_rough": 0.62, "skin_spec": 0.25, "hair_rough": 0.58, "hair_spec": 0.22, "hair_coat": 0.0, "hair_detail": (0.82, 1.06)},
    "classic": {"bevel": 0.055, "bevel_segments": 3, "skin_rough": 0.55, "skin_spec": 0.35, "hair_rough": 0.42, "hair_spec": 0.35, "hair_coat": 0.12, "hair_detail": (0.55, 1.15)},
}
STYLE = dict(STYLES["toy"])


def build_body(rig, name, bevel=None):
    bevel = STYLE["bevel"] if bevel is None else bevel
    """One mesh, one vertex group per part (weight 1 = rigid Roblox segments), template UVs."""
    R = RIG[rig]
    g = GROUND[rig]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    deform = bm.verts.layers.deform.verify()
    groups = []
    for part, info in R["parts"].items():
        if part in ("HumanoidRootPart", "Head"):
            continue
        size = rb(info["size"])
        size = Vector((abs(size.x), abs(size.y), abs(size.z)))
        c = rb(info["pos"]) + Vector((0, 0, g))
        block, (v0, v1) = LAYOUT.part_regions(part)
        block = dict(block)
        if part in ("UpperTorso", "LowerTorso", "Torso"):
            block["_kind"] = "torso"
        gi = len(groups)
        groups.append(part)
        part_verts = []
        hx, hy, hz = size.x / 2, size.y / 2, size.z / 2
        for fname, (n, ax_r, ax_u) in FACE_DIRS.items():
            # internal R15 joint caps get the closest edge row of the side texture
            span = (v0, v1)
            rect_name = fname
            if fname in ("up", "down") and part not in ("UpperTorso", "Torso", "LeftUpperArm", "RightUpperArm",
                                                        "Left Arm", "Right Arm", "LeftHand", "RightHand", "LeftFoot",
                                                        "RightFoot", "Left Leg", "Right Leg", "LowerTorso"):
                rect_name = "front"
                span = (v0, v0 + 0.01) if fname == "up" else (v1 - 0.01, v1)
            if part in ("LeftUpperLeg", "RightUpperLeg") and fname == "up":
                rect_name, span = "front", (v0, v0 + 0.01)
            if part == "LowerTorso" and fname == "up":
                rect_name, span = "front", (v0, v0 + 0.01)
            rect = _face_rect(block, part, rect_name) if rect_name in block or rect_name in ("left", "right") else block["front"]
            if fname in ("up", "down"):
                span_use = (0.0, 1.0) if rect_name in ("up", "down") else span
            else:
                span_use = span
            half = Vector((hx, hy, hz))
            ext_r = abs(ax_r.dot(half))
            ext_u = abs(ax_u.dot(half))
            ctr = c + n * abs(n.dot(half))
            corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            verts = []
            for a, b in corners:
                v = bm.verts.new(ctr + ax_r * a * ext_r + ax_u * b * ext_u)
                v[deform][gi] = 1.0
                verts.append(v)
            part_verts += verts
            f = bm.faces.new(verts)
            for loop, (a, b) in zip(f.loops, corners):
                loop[uv].uv = _region_uv(rect, span_use[0], span_use[1], (a + 1) / 2, (b + 1) / 2)
        # weld each part's own box only: welding across parts glues touching limbs to the torso (shear when posed)
        bmesh.ops.remove_doubles(bm, verts=part_verts, dist=1e-4)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    for gname in groups:
        ob.vertex_groups.new(name=gname)
    bpy.context.scene.collection.objects.link(ob)
    for p in me.polygons:
        p.use_smooth = True
    mod = ob.modifiers.new("Bevel", "BEVEL")
    mod.width, mod.segments, mod.limit_method = bevel, STYLE["bevel_segments"], "ANGLE"
    mod.harden_normals = True
    ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL").keep_sharp = True
    return ob


def build_head(rig, name, radius=0.60, height=1.20, n=4.2, seg=48, rings=28):
    """Classic Roblox head: superellipse-profile lathe. UVMap = planar front projection (face decal)."""
    g = GROUND[rig]
    hp = RIG[rig]["parts"]["Head"]["pos"]
    centre = rb(hp) + Vector((0, 0, g))
    bm = bmesh.new()
    prof = []
    for i in range(rings + 1):
        t = -1 + 2 * i / rings
        z = math.copysign(abs(t) ** 1.0, t) * height / 2
        r = radius * max(0.0, 1 - abs(t) ** n) ** (1 / n)
        prof.append((r, z))
    grid = []
    for (r, z) in prof:
        row = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            row.append(bm.verts.new(centre + Vector((r * math.sin(a), -r * math.cos(a), z))))
        grid.append(row)
    for i in range(rings):
        for s in range(seg):
            bm.faces.new((grid[i][s], grid[i][(s + 1) % seg], grid[i + 1][(s + 1) % seg], grid[i + 1][s]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    uv = bm.loops.layers.uv.new("UVMap")
    for f in bm.faces:
        for loop in f.loops:
            p = loop.vert.co - centre
            loop[uv].uv = (0.5 + p.x / (2 * radius * 0.98), 0.5 + (p.z + 0.02) / (height * 0.98))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.vertex_groups.new(name="Head")
    ob.vertex_groups["Head"].add(range(len(me.vertices)), 1.0, "REPLACE")
    ob["itt_head_centre"] = list(centre)
    return ob


# --------------------------------------------------------------------------- materials
def _img(path):
    path = str(path)
    for im in bpy.data.images:
        if im.filepath and os.path.normcase(bpy.path.abspath(im.filepath)) == os.path.normcase(path):
            return im
    return bpy.data.images.load(path)


def body_material(name, skin, outfit_png):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = STYLE["skin_rough"]
    bsdf.inputs["Specular IOR Level"].default_value = STYLE["skin_spec"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = _img(outfit_png)
    tex.interpolation = "Cubic"
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hexcol(skin)
    nt.links.new(tex.outputs["Alpha"], mix.inputs["Factor"])
    nt.links.new(tex.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def head_material(name, skin, face_png, arm):
    """Skin + face atlas cell chosen by the armature's int property 'face' (0..15)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = STYLE["skin_rough"]
    bsdf.inputs["Specular IOR Level"].default_value = STYLE["skin_spec"]
    uvn = nt.nodes.new("ShaderNodeUVMap")
    uvn.uv_map = "UVMap"
    mapping = nt.nodes.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / FACE_CELLS, 1 / FACE_CELLS, 1)
    nt.links.new(uvn.outputs["UV"], mapping.inputs["Vector"])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = _img(face_png)
    tex.extension = "CLIP"
    tex.interpolation = "Cubic"
    nt.links.new(mapping.outputs["Vector"], tex.inputs["Vector"])
    # mask: only the front half of the head shows the decal, and only inside the cell
    geo = nt.nodes.new("ShaderNodeNewGeometry")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Normal"], sep.inputs["Vector"])
    front = nt.nodes.new("ShaderNodeMath")
    front.operation = "LESS_THAN"
    front.inputs[1].default_value = -0.15
    nt.links.new(sep.outputs["Y"], front.inputs[0])
    uvsep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(uvn.outputs["UV"], uvsep.inputs["Vector"])
    inside = []
    for comp in ("X", "Y"):
        lo = nt.nodes.new("ShaderNodeMath"); lo.operation = "GREATER_THAN"; lo.inputs[1].default_value = 0.0
        hi = nt.nodes.new("ShaderNodeMath"); hi.operation = "LESS_THAN"; hi.inputs[1].default_value = 1.0
        nt.links.new(uvsep.outputs[comp], lo.inputs[0]); nt.links.new(uvsep.outputs[comp], hi.inputs[0])
        mul = nt.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
        nt.links.new(lo.outputs[0], mul.inputs[0]); nt.links.new(hi.outputs[0], mul.inputs[1])
        inside.append(mul)
    mask = nt.nodes.new("ShaderNodeMath"); mask.operation = "MULTIPLY"
    nt.links.new(inside[0].outputs[0], mask.inputs[0]); nt.links.new(inside[1].outputs[0], mask.inputs[1])
    mask2 = nt.nodes.new("ShaderNodeMath"); mask2.operation = "MULTIPLY"
    nt.links.new(mask.outputs[0], mask2.inputs[0]); nt.links.new(front.outputs[0], mask2.inputs[1])
    alpha = nt.nodes.new("ShaderNodeMath"); alpha.operation = "MULTIPLY"
    nt.links.new(tex.outputs["Alpha"], alpha.inputs[0]); nt.links.new(mask2.outputs[0], alpha.inputs[1])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hexcol(skin)
    nt.links.new(alpha.outputs[0], mix.inputs["Factor"])
    nt.links.new(tex.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    # drivers: cell offset from arm["face"]
    for idx, expr in ((0, "(f - floor(f / 4) * 4) * 0.25"), (1, "(3 - floor(f / 4)) * 0.25")):
        fc = mapping.inputs["Location"].driver_add("default_value", idx)
        drv = fc.driver
        drv.type = "SCRIPTED"
        v = drv.variables.new()
        v.name = "f"
        v.targets[0].id_type = "OBJECT"
        v.targets[0].id = arm
        v.targets[0].data_path = '["face"]'
        drv.expression = expr
    return m


def hair_material(name, color, tex_png=None, gloss=None):
    gloss = STYLE["hair_spec"] if gloss is None else gloss
    """Stylised UGC hair: tint x normalised luminance of the generated texture, soft sheen."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = STYLE["hair_rough"]
    bsdf.inputs["Specular IOR Level"].default_value = gloss
    bsdf.inputs["Coat Weight"].default_value = STYLE["hair_coat"]
    bsdf.inputs["Coat Roughness"].default_value = 0.3
    base = hexcol(color)
    if tex_png:
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = _img(tex_png)
        bw = nt.nodes.new("ShaderNodeRGBToBW")
        nt.links.new(tex.outputs["Color"], bw.inputs["Color"])
        # luminance ~0.25..0.75 -> 0.55..1.15 detail multiplier
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.15
        mr.inputs["From Max"].default_value = 0.85
        mr.inputs["To Min"].default_value, mr.inputs["To Max"].default_value = STYLE["hair_detail"]
        nt.links.new(bw.outputs["Val"], mr.inputs["Value"])
        mul = nt.nodes.new("ShaderNodeMix"); mul.data_type = "RGBA"; mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1.0
        mul.inputs["A"].default_value = base
        nt.links.new(mr.outputs["Result"], mul.inputs["B"])
        nt.links.new(mul.outputs["Result"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = base
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return m


def solid_material(name, color, rough=0.45, metal=0.0, emit=None):
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit:
        b.inputs["Emission Color"].default_value = hexcol(emit)
        b.inputs["Emission Strength"].default_value = 4.0
    return m


# --------------------------------------------------------------------------- accessories
def import_roblox_obj(path, name):
    """Import an OBJ written by export_meshpart.mjs (Roblox Y-up mesh space) into Blender axes."""
    before = set(bpy.data.objects)
    bpy.ops.wm.obj_import(filepath=str(path), forward_axis="Y", up_axis="Z")
    new = [o for o in bpy.data.objects if o not in before]
    ob = new[0]
    ob.name = name
    ob.data.transform(M4)
    ob.data.update()
    return ob


def bounds(ob):
    vs = [v.co for v in ob.data.vertices]
    lo = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    hi = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return lo, hi


def fit_to_head(ob, head, fit):
    """Place an accessory relative to the head centre. fit = {scale, offset:[x,y,z] (studs, Blender axes),
    rot_z (deg)}; default scale makes the accessory ~6 % wider than the head."""
    lo, hi = bounds(ob)
    size = hi - lo
    ctr = (lo + hi) / 2
    ob.data.transform(Matrix.Translation(-ctr))
    hc = Vector(head["itt_head_centre"])
    head_w = 1.2
    k = fit.get("scale") or max(1.0, head_w * 1.06 / max(size.x, size.y * 0.95))
    rot = Matrix.Rotation(math.radians(fit.get("rot_z", 0)), 4, "Z")
    ob.data.transform(rot @ Matrix.Scale(k, 4))
    lo2, hi2 = bounds(ob)
    sz = hi2 - lo2
    default = Vector((0, 0.02, 1.2 * 0.18 + (sz.z - 1.4) * 0.25))
    off = Vector(fit["offset"]) if "offset" in fit else default
    ob.location = hc + off
    return ob


def _skin_flags(ob, tex_path):
    """Per-vertex True where the generated texture is skin-coloured (interior head remnants)."""
    import numpy as np
    flags = [False] * len(ob.data.vertices)
    if not tex_path or not Path(tex_path).exists():
        return flags
    img = _img(tex_path)
    w, h = img.size
    px = np.array(img.pixels[:]).reshape(h, w, 4)
    uvl = ob.data.uv_layers.active
    if not uvl:
        return flags
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            u, v = uvl.data[li].uv
            r, g, b, _ = px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w)))]
            if r > g * 1.12 and b > g * 0.62 and r > 0.35:
                flags[ob.data.loops[li].vertex_index] = True
    return flags


def _head_inside(p, margin=0.0):
    t = min(1.0, abs(p.z) / 0.60)
    r = 0.60 * max(0.0, 1 - t ** 4.2) ** (1 / 4.2)
    return p.x * p.x + p.y * p.y < (r - margin) ** 2 and abs(p.z) < 0.60 - margin


def auto_fit(ob, head, fit, kind="hair", tex_path=None):
    """Seat a Studio-generated accessory on the classic head.

    Placement is the rule verified on real R15 rigs in Studio (tools/itt/luau/hair_lab.luau), scaled for
    our 1.2-stud head:  k = 1.035 * max(1, 1.23 / max(width, depth*0.95)) * scale_mul
                        centre z = head centre + 1.035 * (0.2128 + (h/1.035 - 1.4) * 0.25)
    Clean-up (hair, unless keep_inside): generated hair embeds a head-shaped interior. Faces fully inside
    our head are deleted; faces in a thin shell just outside it are deleted only if their texture colour
    is skin-like AND far from the hair's own dominant colour.
    fit keys: rot_z (deg), scale_mul, scale (absolute), offset [x,y,z] (studs), keep_inside, shell (studs).
    """
    lo, hi = bounds(ob)
    ob.data.transform(Matrix.Translation(-(lo + hi) / 2))
    if fit.get("rot_z"):
        ob.data.transform(Matrix.Rotation(math.radians(fit["rot_z"]), 4, "Z"))
    lo, hi = bounds(ob)
    size = hi - lo
    k = fit.get("scale") or 1.035 * max(1.0, 1.23 / max(size.x, size.y * 0.95)) * fit.get("scale_mul", 1.0)
    ob.data.transform(Matrix.Scale(k, 4))
    hk = size.z * k
    hc = Vector(head["itt_head_centre"])
    rel = Vector((0, 0.02, 1.035 * (0.2128 + (hk / 1.035 - 1.4) * 0.25))) + Vector(fit.get("offset", (0, 0, 0)))
    ob.location = hc + rel
    if kind == "hair" and not fit.get("keep_inside"):
        ob["itt_cleaned"] = clean_interior(ob, rel, tex_path, fit.get("shell", 0.09))
    if fit.get("cull"):
        # boxes [x0,x1,y0,y1,z0,z1] relative to the head centre (studs): delete faces whose centre is inside
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        kill = []
        for f in bm.faces:
            c = f.calc_center_median() + rel
            if any(b[0] <= c.x <= b[1] and b[2] <= c.y <= b[3] and b[4] <= c.z <= b[5] for b in fit["cull"]):
                kill.append(f)
        bmesh.ops.delete(bm, geom=kill, context="FACES")
        bm.to_mesh(ob.data)
        bm.free()
    ob["itt_fit"] = {"scale": k}
    return ob


def _head_inside(p, grow=0.0):
    """p relative to head centre; classic head = superellipse lathe r 0.6, half-height 0.6."""
    hz = 0.60 + grow
    if abs(p.z) >= hz:
        return False
    t = abs(p.z) / hz
    r = (0.60 + grow) * max(0.0, 1 - t ** 4.2) ** (1 / 4.2)
    return p.x * p.x + p.y * p.y < r * r


def clean_interior(ob, rel, tex_path, shell):
    import numpy as np
    px = None
    if tex_path and Path(tex_path).exists():
        img = _img(tex_path)
        w, h = img.size
        px = np.array(img.pixels[:]).reshape(h, w, 4)
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    uvl = bm.loops.layers.uv.active

    def colour(f):
        if px is None or uvl is None:
            return None
        u = sum(l[uvl].uv.x for l in f.loops) / len(f.loops)
        v = sum(l[uvl].uv.y for l in f.loops) / len(f.loops)
        return px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w))), :3]

    cols = {f.index: colour(f) for f in bm.faces} if px is not None else {}
    dom = None
    if cols:
        outer = [c for f in bm.faces if not _head_inside(f.calc_center_median() + rel, shell) and (c := cols[f.index]) is not None]
        if outer:
            dom = np.median(np.array(outer), axis=0)
    kill = []
    for f in bm.faces:
        c = f.calc_center_median() + rel
        if all(_head_inside(v.co + rel, -0.015) for v in f.verts):
            kill.append(f)
        elif _head_inside(c, shell) and dom is not None:
            col = cols[f.index]
            r, g, b = col
            skinlike = r > g > b and r - b > 0.12 and r > 0.45
            if skinlike and np.linalg.norm(col - dom) > 0.16:
                kill.append(f)
    if kill:
        bmesh.ops.delete(bm, geom=kill, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()
    return len(kill)


def remove_skin_islands(ob, tex_path, max_sat=None):
    """Delete mesh islands whose texture is mostly skin-like (generated hair sometimes includes cheeks)."""
    import numpy as np
    img = _img(tex_path)
    w, h = img.size
    px = np.array(img.pixels[:]).reshape(h, w, 4)
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uvl = bm.loops.layers.uv.active
    bm.faces.ensure_lookup_table()
    seen, kill = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        island, stack = [], [f]
        seen.add(f.index)
        while stack:
            x = stack.pop()
            island.append(x)
            for e in x.edges:
                for nf in e.link_faces:
                    if nf.index not in seen:
                        seen.add(nf.index)
                        stack.append(nf)
        skin = 0
        for x in island:
            u, v = x.loops[0][uvl].uv
            r, g, b, _ = px[min(h - 1, max(0, int(v * h))), min(w - 1, max(0, int(u * w)))]
            # skin: red-dominant, pinkish (blue noticeably above green*0.75)
            if r > g * 1.12 and b > g * 0.62 and r > 0.35:
                skin += 1
        if len(island) < 4000 and skin / len(island) > 0.6:
            kill += island
    if kill:
        bmesh.ops.delete(bm, geom=list(set(kill)), context="FACES")
    bm.to_mesh(me)
    bm.free()
    return len(kill)


# --------------------------------------------------------------------------- character
REGISTRY_PATH = ASSETS / "characters" / "accessories" / "registry.json"


def registry():
    return json.loads(REGISTRY_PATH.read_text())


def add_accessory(name, head, acc, reg=None):
    """acc = {"slot", "id", optional "color", "fit" (merged over the registry fit)}"""
    reg = reg or registry()
    entry = dict(reg[acc["id"]])
    fit = dict(entry.get("fit", {}))
    fit.update(acc.get("fit", {}))
    src = ASSETS / entry["file"]
    ob = import_roblox_obj(src, f"{name}_{acc['slot']}")
    if entry.get("remove_skin"):
        remove_skin_islands(ob, src.with_suffix(".png"))
    auto_fit(ob, head, fit, entry["kind"], src.with_suffix(".png"))
    if entry["kind"] == "hair":
        mat = hair_material(f"{name}_{acc['slot']}", acc.get("color", entry.get("default_color", "#3a2a20")), src.with_suffix(".png"))
    elif entry.get("material") == "tint":
        mat = hair_material(f"{name}_{acc['slot']}", acc.get("color", entry.get("default_color", "#e8b923")), src.with_suffix(".png"), gloss=0.6)
    elif entry.get("material") == "texture":
        mat = bpy.data.materials.new(f"{name}_{acc['slot']}")
        nt = mat.node_tree
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = _img(src.with_suffix(".png"))
        nt.links.new(t.outputs["Color"], nt.nodes["Principled BSDF"].inputs["Base Color"])
        nt.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.38
    else:
        mat = solid_material(f"{name}_{acc['slot']}", acc.get("color", entry.get("default_color", "#808080")))
    ob.data.materials.clear()
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    ob.vertex_groups.new(name="Head").add(range(len(ob.data.vertices)), 1.0, "REPLACE")
    ob.data.transform(Matrix.Translation(ob.location))
    ob.location = (0, 0, 0)
    ob["itt_accessory"] = acc["id"]
    return ob


def build_character(spec_path):
    spec = json.loads(Path(spec_path).read_text())
    STYLE.clear()
    STYLE.update(STYLES[spec.get("style", "toy")])
    name = spec["name"]
    rig = spec.get("rig", "R15")
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    arm = build_armature(rig, f"{name}_rig")
    arm["face"] = 1
    arm.id_properties_ui("face").update(min=0, max=15, description="Face atlas cell (see faces/EXPRESSIONS.json)")
    skin = spec.get("skin", "#eac3a0")
    tex_dir = ASSETS / "characters" / "clothing"
    outfit_png = tex_dir / f"{spec['id']}_outfit.png"
    face_png = ASSETS / "characters" / "faces" / f"face_{spec.get('face', 'classic_m')}.png"
    if "face_style" in spec:
        face_png = ASSETS / "characters" / "faces" / f"face_{spec['id']}.png"
    if rig == "R15":
        body = build_body(rig, f"{name}_body")
    else:
        body = build_body(rig, f"{name}_body")
    body.data.materials.append(body_material(f"{name}_body", skin, outfit_png))
    head = build_head(rig, f"{name}_head")
    head.data.materials.append(head_material(f"{name}_head", skin, face_png, arm))
    parts = [body, head]
    for acc in spec.get("accessories", []):
        parts.append(add_accessory(name, head, acc))
    for ob in parts:
        for c in ob.users_collection:
            c.objects.unlink(ob)
        col.objects.link(ob)
        ob.parent = arm
        mod = ob.modifiers.new("Armature", "ARMATURE")
        mod.object = arm
        # keep the armature first so bevel happens after deformation? no: bevel before is cheaper and identical for rigid parts
        ob["itt_part_of"] = name
    for c in arm.users_collection:
        c.objects.unlink(arm)
    col.objects.link(arm)
    arm["itt_character"] = spec["id"]
    arm["itt_spec"] = json.dumps(spec)
    return col, arm


# --------------------------------------------------------------------------- animation
EASE = {"Linear": ("LINEAR", "AUTO"), "Constant": ("CONSTANT", "AUTO"), "Elastic": ("ELASTIC", None),
        "Bounce": ("BOUNCE", None), "Cubic": ("CUBIC", None), "CubicV2": ("CUBIC", None)}
LEGACY_DIR = {"In": "EASE_OUT", "Out": "EASE_IN", "InOut": "EASE_IN_OUT"}   # Roblox legacy styles are reversed
V2_DIR = {"In": "EASE_IN", "Out": "EASE_OUT", "InOut": "EASE_IN_OUT"}


def roblox_action(arm, clips_json, key, name, fps=30, smooth=False, loop=None):
    """Convert one dumped Roblox KeyframeSequence (see tools/itt/luau/dump_anim.luau) to an Action."""
    data = json.loads(Path(clips_json).read_text())
    clip = data[key]
    rig = arm["itt_rig"]
    jt = joint_table(rig)
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    rest = {b.name: b.matrix_local.to_3x3() for b in arm.data.bones}
    last_q = {}
    curves = {}

    def fc(bone, prop, idx):
        k = (bone, prop, idx)
        if k not in curves:
            path = f'pose.bones["{bone}"].{prop}'
            curves[k] = act.fcurve_ensure_for_datablock(arm, path, index=idx, group_name=bone)
        return curves[k]

    for kf in clip["keyframes"]:
        frame = 1 + kf["t"] * fps
        for part, p in (kf["poses"] or {}).items():
            if part not in jt or p[9] == 0:
                continue
            A = jt[part]["A"]
            q = Quaternion((p[6], p[3], p[4], p[5]))
            T = q.to_matrix()
            Rr = rest[part]
            D = A @ T @ A.inverted()
            basis_rot = (Rr.inverted() @ D @ Rr).to_quaternion()
            loc = Rr.inverted() @ (A @ Vector(p[:3]))
            if part in last_q and last_q[part].dot(basis_rot) < 0:
                basis_rot.negate()
            last_q[part] = basis_rot
            style, direction = p[7], p[8]
            interp, ease = EASE.get(style, ("LINEAR", "AUTO"))
            if ease is None:
                ease = (V2_DIR if style == "CubicV2" else LEGACY_DIR).get(direction, "AUTO")
            if smooth and interp == "LINEAR":
                interp, ease = "BEZIER", "AUTO"
            for i, v in enumerate(basis_rot):
                kp = fc(part, "rotation_quaternion", i).keyframe_points.insert(frame, v, options={"FAST"})
                kp.interpolation, kp.easing = interp, ease
            if loc.length > 1e-5 or (part, "loc") in last_q:
                last_q[(part, "loc")] = True
                for i, v in enumerate(loc):
                    kp = fc(part, "location", i).keyframe_points.insert(frame, v, options={"FAST"})
                    kp.interpolation, kp.easing = interp, ease
    is_loop = clip.get("loop") if loop is None else loop
    for c in curves.values():
        c.update()
        for kp in c.keyframe_points:
            kp.handle_left_type = kp.handle_right_type = "AUTO_CLAMPED"
        if is_loop:
            c.modifiers.new("CYCLES")
    act["itt_source"] = f"roblox:{clip.get('id', key)}"
    act["itt_rig"] = rig
    act["itt_loop"] = bool(is_loop)
    act["itt_length_s"] = clip["length"]
    act.frame_range = (1, 1 + clip["length"] * fps)
    act.use_frame_range = True
    act.use_cyclic = bool(is_loop)
    return act


# --------------------------------------------------------------------------- R15 -> R6 retarget
R6_MAP = {  # R6 bone: (R15 bone giving the twist, R15 start bone, R15 end bone) ; end None = copy rotation only
    "Torso": ("UpperTorso", None, None),
    "Head": ("Head", None, None),
    "Right Arm": ("RightUpperArm", "RightUpperArm", "RightHand"),
    "Left Arm": ("LeftUpperArm", "LeftUpperArm", "LeftHand"),
    "Right Leg": ("RightUpperLeg", "RightUpperLeg", "RightFoot"),
    "Left Leg": ("LeftUpperLeg", "LeftUpperLeg", "LeftFoot"),
}


def retarget_r15_to_r6(src, act, dst, name):
    """Bake an R15 Action onto an R6 armature. Each R6 limb takes the upper limb's twist, then swings so it points
    from shoulder/hip to where the R15 hand/foot is (so a bent R15 arm becomes a straight R6 arm aimed at the same
    spot, e.g. a facepalm still reaches the face). Torso follows UpperTorso; LowerTorso offset moves the Torso."""
    scene = bpy.context.scene
    src.animation_data_create()
    src.animation_data.action = act
    if act.slots:
        src.animation_data.action_slot = act.slots[0]
    srest = {b.name: b.matrix_local.copy() for b in src.data.bones}
    drest = {b.name: b.matrix_local.copy() for b in dst.data.bones}
    out = bpy.data.actions.new(name)
    out.use_fake_user = True
    dst.animation_data_create()
    dst.animation_data.action = out
    f0, f1 = int(act.frame_range[0]), int(round(act.frame_range[1]))
    order = ["Torso", "Head", "Right Arm", "Left Arm", "Right Leg", "Left Leg"]
    for pb in dst.pose.bones:
        pb.rotation_mode = "QUATERNION"
    for f in range(f0, f1 + 1):
        scene.frame_set(f)
        sp = {pb.name: pb.matrix.copy() for pb in src.pose.bones}
        for bname in order:
            twist, a, b = R6_MAP[bname]
            D = (sp[twist].to_quaternion() @ srest[twist].to_quaternion().inverted())
            if a:
                v_rest = srest[b].translation - srest[a].translation
                v_now = sp[b].translation - sp[a].translation
                swing = (D @ v_rest).rotation_difference(v_now)
                D = swing @ D
            pb = dst.pose.bones[bname]
            parent_world = pb.parent.matrix if pb.parent else Matrix.Identity(4)
            rest_world = (parent_world @ pb.parent.bone.matrix_local.inverted() @ drest[bname]) if pb.parent else drest[bname]
            target = (D.to_matrix() @ drest[bname].to_3x3()).to_4x4()   # world delta applied to the bone's rest orientation
            target.translation = rest_world.translation
            if bname == "Torso":
                target.translation += sp["LowerTorso"].translation - srest["LowerTorso"].translation
            pb.matrix = target
            bpy.context.view_layer.update()
            pb.keyframe_insert("rotation_quaternion", frame=f, group=bname)
            if bname == "Torso":
                pb.keyframe_insert("location", frame=f, group=bname)
    for k in ("itt_source", "itt_loop", "itt_length_s", "itt_category", "itt_clip"):
        if k in act.keys():
            out[k] = act[k]
    out["itt_rig"] = "R6"
    out["itt_retarget"] = f"R15->R6 from {act.name}"
    out.frame_range = act.frame_range
    out.use_frame_range = True
    out.use_cyclic = act.use_cyclic
    if act.use_cyclic:
        for layer in out.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for c in bag.fcurves:
                        c.modifiers.new("CYCLES")
    dst.animation_data.action = None
    src.animation_data.action = None
    return out
