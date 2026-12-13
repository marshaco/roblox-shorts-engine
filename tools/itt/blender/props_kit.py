"""Primitive kit for toy-style props: bevelled blocks, rounded cylinders, image panels, pivots.

Units: 1 BU = 1 stud (an R6 agent is ~5 studs tall, a Roblox door ~4 x 7). +Z up, props face -Y (toward camera).
Every prop is built at the world origin with its base on Z=0, inside its own collection, parented to a root
empty named after the prop. Moving parts hang from pivot empties (Door.Hinge, Button.Press, ...).
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402

TEX = itt.ASSETS / "props" / "textures"
_MATS = {}
CUR = {"col": None, "root": None}


# ------------------------------------------------------------------ materials
def mat(color, rough=0.55, metal=0.0, emit=0.0, name=None):
    key = (color, rough, metal, emit)
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new(name or f"toy_{color.strip('#')}{'_m' if metal else ''}{'_e' if emit else ''}")
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = itt.hexcol(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Specular IOR Level"].default_value = 0.35
    if emit:
        b.inputs["Emission Color"].default_value = itt.hexcol(color)
        b.inputs["Emission Strength"].default_value = emit
    _MATS[key] = m
    return m


def image_mat(name, png, emit=0.0, alpha=False):
    """Image material. Swap the picture with mat.node_tree.nodes['Image'].image = bpy.data.images.load(...)."""
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.name = tex.label = "Image"
    tex.image = bpy.data.images.load(str(TEX / f"{png}.png"), check_existing=True)
    tex.interpolation = "Linear"
    nt.links.new(tex.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.45
    if emit:
        nt.links.new(tex.outputs["Color"], b.inputs["Emission Color"])
        b.inputs["Emission Strength"].default_value = emit
    if alpha:
        nt.links.new(tex.outputs["Alpha"], b.inputs["Alpha"])
        m.surface_render_method = "BLENDED" if hasattr(m, "surface_render_method") else m.blend_method
    m["itt_swappable_image"] = png
    return m


# ------------------------------------------------------------------ objects
def begin(pid):
    col = bpy.data.collections.new(pid)
    bpy.context.scene.collection.children.link(col)
    root = bpy.data.objects.new(pid, None)
    root.empty_display_type = "PLAIN_AXES"
    root.empty_display_size = 1.0
    col.objects.link(root)
    CUR["col"], CUR["root"] = col, root
    return col, root


def _link(ob, parent=None):
    CUR["col"].objects.link(ob)
    ob.parent = parent or CUR["root"]
    return ob


def pivot(name, loc, parent=None, rot=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "ARROWS"
    e.empty_display_size = 0.6
    e.location = loc
    e.rotation_euler = rot
    return _link(e, parent)


def _finish(name, bm, m, loc, rot, parent, bevel, smooth):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(m)
    ob.location = loc
    ob.rotation_euler = rot
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    if bevel:
        bv = ob.modifiers.new("Bevel", "BEVEL")
        bv.width, bv.segments, bv.limit_method, bv.angle_limit = bevel, 2, "ANGLE", math.radians(40)
        bv.harden_normals = True
        bv.use_clamp_overlap = True
        for p in me.polygons:
            p.use_smooth = True
    return _link(ob, parent)


def box(name, size, loc=(0, 0, 0), color="#cccccc", rot=(0, 0, 0), parent=None, bevel=None, m=None, base=False):
    """size (x,y,z); base=True puts loc at the bottom centre."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if base:
        for v in bm.verts:
            v.co.z += size[2] / 2
    bev = min(size) * 0.12 if bevel is None else bevel
    bev = min(bev, 0.08)
    return _finish(name, bm, m or mat(color), loc, rot, parent, bev, False)


def cyl(name, r, h, loc=(0, 0, 0), color="#cccccc", rot=(0, 0, 0), parent=None, r2=None, seg=24, bevel=None, m=None, base=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    if base:
        for v in bm.verts:
            v.co.z += h / 2
    bev = min(r, h) * 0.15 if bevel is None else bevel
    return _finish(name, bm, m or mat(color), loc, rot, parent, min(bev, 0.06), True)


def ball(name, r, loc=(0, 0, 0), color="#cccccc", scale=(1, 1, 1), parent=None, seg=20, m=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2 + 2, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2]))
    return _finish(name, bm, m or mat(color), loc, (0, 0, 0), parent, 0, True)


def panel(name, w, h, loc, m, rot=(math.radians(90), 0, 0), parent=None, segs=1):
    """Flat image panel, w x h, UV 0..1. Default rot stands it upright facing -Y."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid = []
    for j in range(segs + 1):
        row = []
        for i in range(2):
            row.append(bm.verts.new(((i - 0.5) * w, (j / segs - 0.5) * h, 0)))
        grid.append(row)
    for j in range(segs):
        f = bm.faces.new((grid[j][0], grid[j][1], grid[j + 1][1], grid[j + 1][0]))
        for loop in f.loops:
            co = loop.vert.co
            loop[uv].uv = (co.x / w + 0.5, co.y / h + 0.5)
    return _finish(name, bm, m, loc, rot, parent, 0, False)


def beam(name, a, b, thick, color, parent=None, round_=True):
    """Pipe/strut from point a to b."""
    a, b = Vector(a), Vector(b)
    d = b - a
    if round_:
        ob = cyl(name, thick / 2, d.length, color=color, parent=parent, seg=12, base=False, bevel=0)
    else:
        ob = box(name, (thick, thick, d.length), color=color, parent=parent, bevel=0.02)
    ob.location = (a + b) / 2
    ob.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    return ob


def join(name, obs):
    """Merge static parts into one mesh (keeps their materials; bevel modifiers are applied first)."""
    obs = [o for o in obs if o and o.type == "MESH"]
    bpy.context.view_layer.update()
    if len(obs) < 2:
        if obs:
            obs[0].name = name
        return obs[0] if obs else None
    dg = bpy.context.evaluated_depsgraph_get()
    bm = bmesh.new()
    mats = []
    parent = obs[0].parent
    pinv = parent.matrix_world.inverted() if parent else Matrix.Identity(4)
    for o in obs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        base = len(mats)
        for m in o.data.materials:
            mats.append(m)
        me.transform(pinv @ o.matrix_world)
        tmp = bmesh.new()
        tmp.from_mesh(me)
        for f in tmp.faces:
            f.material_index += base
        tmp.to_mesh(me)
        tmp.free()
        bm.from_mesh(me)
        ev.to_mesh_clear()
    # dedupe materials
    uniq = []
    remap = []
    for m in mats:
        if m not in uniq:
            uniq.append(m)
        remap.append(uniq.index(m))
    for f in bm.faces:
        f.material_index = remap[f.material_index]
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in uniq:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    CUR["col"].objects.link(ob)
    ob.parent = parent
    for o in obs:
        bpy.data.objects.remove(o)
    return ob


def socket(name, loc, rot=(0, 0, 0), parent=None):
    """Named empty for placing characters/props (e.g. Stand.Front, Seat.01, Grip)."""
    e = pivot(name, loc, parent, rot)
    e.empty_display_type = "SINGLE_ARROW"
    e.empty_display_size = 0.8
    return e
