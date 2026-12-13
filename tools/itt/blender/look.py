"""House look: render settings, world, lights and cameras for In This Town (Blender 5.x, EEVEE)."""
import math

import bpy
from mathutils import Vector

from itt import hexcol


def render_settings(scene=None, w=1080, h=1920, samples=32, fps=30, look_name="AgX - Medium High Contrast", exposure=0.0):
    s = scene or bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.fps = fps
    s.render.film_transparent = False
    e = s.eevee
    e.taa_render_samples = samples
    for attr, val in (("use_raytracing", True), ("use_shadows", True), ("shadow_ray_count", 2),
                      ("shadow_step_count", 8), ("use_fast_gi", True), ("fast_gi_distance", 6.0),
                      ("ray_tracing_method", "SCREEN"), ("horizon_quality", 0.75)):
        if hasattr(e, attr):
            try:
                setattr(e, attr, val)
            except Exception:
                pass
    if hasattr(e, "ray_tracing_options"):
        e.ray_tracing_options.resolution_scale = "2"
    vs = s.view_settings
    vs.view_transform = "AgX"
    try:
        vs.look = look_name
    except TypeError:
        pass
    vs.exposure = exposure
    s.render.image_settings.file_format = "PNG"
    return s


def world_sky(top="#7fb2e8", horizon="#dbe9f5", strength=1.0, name="ITT_Sky"):
    w = bpy.data.worlds.get(name) or bpy.data.worlds.new(name)
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    bg = nt.nodes.new("ShaderNodeBackground")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hexcol(horizon)
    ramp.color_ramp.elements[1].position = 0.55
    ramp.color_ramp.elements[1].color = hexcol(top)
    nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Z"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bg.inputs["Color"])
    bg.inputs["Strength"].default_value = strength
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    bpy.context.scene.world = w
    return w


def sun(name="ITT_Sun", energy=3.6, color="#fff1dc", elev=48, azim=-35, angle=4.0):
    d = bpy.data.lights.new(name, "SUN")
    d.energy = energy
    d.color = hexcol(color)[:3]
    d.angle = math.radians(angle)
    ob = bpy.data.objects.new(name, d)
    ob.rotation_euler = (math.radians(90 - elev), 0, math.radians(azim))
    bpy.context.scene.collection.objects.link(ob)
    return ob


def area(name, loc, target, energy=300, size=6, color="#ffffff"):
    d = bpy.data.lights.new(name, "AREA")
    d.energy, d.size = energy, size
    d.color = hexcol(color)[:3]
    ob = bpy.data.objects.new(name, d)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    look_at(ob, target)
    return ob


def look_at(ob, target):
    d = Vector(target) - ob.location
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()


def camera(name, loc, target, lens=50, ortho=None):
    c = bpy.data.cameras.new(name)
    c.lens = lens
    c.clip_start, c.clip_end = 0.1, 2000
    if ortho:
        c.type, c.ortho_scale = "ORTHO", ortho
    ob = bpy.data.objects.new(name, c)
    ob.location = loc
    bpy.context.scene.collection.objects.link(ob)
    look_at(ob, target)
    return ob


def daylight_rig():
    world_sky()
    sun()
    area("ITT_Fill", (6, -10, 7), (0, 0, 2.5), energy=900, size=10, color="#dfe9ff")
    area("ITT_Rim", (-4, 9, 8), (0, 0, 3), energy=700, size=6, color="#fff4e6")


def ground(size=80, color="#cfd6cf", name="ITT_Ground"):
    bpy.ops.mesh.primitive_plane_add(size=size)
    g = bpy.context.active_object
    g.name = name
    m = bpy.data.materials.new(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcol(color)
    b.inputs["Roughness"].default_value = 0.8
    g.data.materials.append(m)
    return g
