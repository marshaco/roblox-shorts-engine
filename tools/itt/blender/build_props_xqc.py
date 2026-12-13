"""xQc episode props + sets (episodes/007-work-for-xqc/storyboard.md), as Blender assets.

blender -b --factory-startup --python tools/itt/blender/build_props_xqc.py -- [props|sets|all]
  props -> assets/props/xqc/xqc_props.blend
  sets  -> assets/environments/xqc/xqc_sets.blend
Every asset is a Collection at the origin (base on Z=0, front facing -Y) with a root empty of the same name.
Moving parts hang from pivot empties; screens/signs use image materials whose picture can be swapped
(see tools/itt/textures/screens.py to regenerate a texture with different words or numbers).
"""
import json
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).parent))
import itt  # noqa: E402
import props_kit as K  # noqa: E402
from build_library import mark, register_catalogs  # noqa: E402

R = math.radians
OUT_PROPS = itt.ASSETS / "props" / "xqc" / "xqc_props.blend"
OUT_SETS = itt.ASSETS / "environments" / "xqc" / "xqc_sets.blend"

# palette (episode 007 + toy style)
DOOR_ORANGE = "#b8662e"
DOOR_PANEL = "#a65a28"
CREAM = "#f3e6c4"
BRASS = "#d7a93a"
KEYHOLE = "#2a2420"
SERVICE_BLUE = "#8197aa"
SERVICE_DARK = "#5f7286"
PLANTER = "#4f9a58"
LEAF = "#62b85e"
INK = "#20232e"
STEEL = "#9aa3ad"
WOOD = "#c89b5e"
YELLOW = "#f2b51c"
RED = "#e2414f"
WHITE = "#f4f4f0"
ORANGE = "#f1843a"

REG = {}   # id -> metadata


def asset(pid, catalog, desc, tags, **meta):
    def deco(fn):
        REG[pid] = dict(builder=fn, catalog=catalog, description=desc, tags=tags, **meta)
        return fn
    return deco


# =============================================================== doors
def door_unit(root, W=4.0, H=7.2, hinge_name="Door.Hinge", frame=True):
    """Cream frame + orange-brown four-panel leaf on a hinge (rotate hinge Z +90 deg to open inward)."""
    statics = []
    if frame:
        t, dpt = 0.38, 0.7
        statics += [K.box("jamb_L", (t, dpt, H + t), (-W / 2 - t / 2, 0, 0), CREAM, base=True, parent=root),
                    K.box("jamb_R", (t, dpt, H + t), (W / 2 + t / 2, 0, 0), CREAM, base=True, parent=root),
                    K.box("head", (W + 2 * t, dpt, t), (0, 0, H), CREAM, base=True, parent=root),
                    K.box("sill", (W + 2 * t, dpt + 0.1, 0.08), (0, 0, 0), "#d9cba6", base=True, parent=root)]
    hinge = K.pivot(hinge_name, (-W / 2, 0, 0.04), root)
    lw, lh, ld = W - 0.06, H - 0.1, 0.26
    leaf = [K.box("leaf", (lw, ld, lh), (lw / 2 + 0.03, 0, 0), DOOR_ORANGE, base=True, parent=hinge, bevel=0.05)]
    for side in (-1, 1):
        y = side * (ld / 2 + 0.02)
        for (px, pz, ph) in ((0.27, 0.62, 2.4), (0.73, 0.62, 2.4), (0.27, 0.15, 2.3), (0.73, 0.15, 2.3)):
            leaf.append(K.box("panel", (lw * 0.36, 0.06, ph), (lw * px + 0.03, y, lh * pz), DOOR_PANEL, base=True,
                              parent=hinge, bevel=0.04))
        kx, kz = lw - 0.42, 3.35
        leaf.append(K.box("plate", (0.3, 0.05, 0.9), (kx, y, kz - 0.55), BRASS, base=True, parent=hinge, m=K.mat(BRASS, 0.3, 0.8)))
        leaf.append(K.ball("knob", 0.19, (kx, side * (ld / 2 + 0.26), kz), parent=hinge, m=K.mat(BRASS, 0.25, 0.85)))
        leaf.append(K.cyl("stem", 0.07, 0.2, (kx, side * (ld / 2 + 0.1), kz), rot=(R(90), 0, 0), parent=hinge,
                          m=K.mat(BRASS, 0.3, 0.8), base=False))
        leaf.append(K.box("keyhole", (0.07, 0.06, 0.18), (kx, y + side * 0.02, kz - 0.38), KEYHOLE, base=True, parent=hinge, bevel=0.01))
        leaf.append(K.cyl("keyhole_top", 0.06, 0.06, (kx, y + side * 0.02, kz - 0.18), rot=(R(90), 0, 0), parent=hinge,
                          color=KEYHOLE, base=False))
    K.join("Door_leaf", leaf)
    K.socket("Socket.Knob_front", (W / 2 - 0.45, -0.9, 3.35), parent=root)
    K.socket("Socket.Keyhole_front", (W / 2 - 0.45, -0.2, 2.97), parent=root)
    return statics, hinge


@asset("door_episode", "Props/xQc/Door", "The recurring episode door: orange-brown four-panel leaf, cream frame, brass knob, dark keyhole. "
       "Rotate 'Door.Hinge' Z by +90 deg to open inward.", ["door", "hinge", "xqc", "hero-prop"], pivots=["Door.Hinge"])
def door_episode(root):
    statics, _ = door_unit(root)
    K.join("door_episode_frame", statics)


@asset("door_leaf_loose", "Props/xQc/Door", "The door leaf on its own (carried off its hinges, installed as a second door, stacked in grids).",
       ["door", "xqc"], sockets=["Grip.L", "Grip.R"])
def door_leaf_loose(root):
    door_unit(root, frame=False, hinge_name="Leaf")
    K.socket("Grip.L", (-0.1, 0, 3.6), parent=root)
    K.socket("Grip.R", (3.9, 0, 3.6), parent=root)


@asset("door_miniature", "Props/xQc/Door", "Tabletop miniature of the episode door on a small base (meeting scene).", ["door", "miniature", "xqc"])
def door_miniature(root):
    sub = K.pivot("Mini", (0, 0, 0.08), root)
    sub.scale = (0.14, 0.14, 0.14)
    statics, _ = door_unit(sub, hinge_name="Mini.Hinge")
    K.join("mini_frame", statics)
    K.box("mini_base", (0.9, 0.35, 0.08), (0, 0, 0), "#e9e2d0", base=True)


# =============================================================== small props
@asset("planter_green", "Props/xQc/Street", "Green planter box with shrubs (landmark beside the episode door).", ["planter", "street", "xqc"])
def planter_green(root):
    s = [K.box("box", (5.0, 1.6, 1.5), (0, 0, 0), PLANTER, base=True),
         K.box("rim", (5.2, 1.8, 0.2), (0, 0, 1.4), "#3f824a", base=True),
         K.box("soil", (4.7, 1.3, 0.1), (0, 0, 1.45), "#5a4030", base=True, bevel=0)]
    for i, (x, r) in enumerate(((-1.6, 0.85), (-0.3, 1.0), (1.2, 0.9), (2.0, 0.6))):
        s.append(K.ball(f"shrub{i}", r, (x, 0, 1.55 + r * 0.6), LEAF, scale=(1, 0.8, 0.85)))
    K.join("planter_green_mesh", s)


@asset("terminal_station", "Props/xQc/Screens", "Standing agent terminal: orders, parallel job cards, token counter. Screen image = material "
       "'SCREEN_terminal' (swap: screen_terminal_spawn3000 / _investigate, or regenerate with screens.terminal()).",
       ["terminal", "screen", "xqc"], screens=["SCREEN_terminal"])
def terminal_station(root):
    s = [K.box("foot", (2.2, 1.6, 0.25), (0, 0, 0), INK, base=True),
         K.box("post", (0.7, 0.6, 3.4), (0, 0.1, 0.2), "#2e3343", base=True)]
    head = K.pivot("Head.Tilt", (0, 0, 3.6), root, rot=(R(-12), 0, 0))
    s2 = [K.box("housing", (4.8, 0.45, 3.1), (0, 0.1, 0), "#2e3343", parent=head, base=False)]
    K.panel("Screen", 4.4, 2.75, (0, -0.14, 0), K.image_mat("SCREEN_terminal", "screen_terminal_orders", emit=1.2), parent=head)
    K.join("terminal_body", s)
    K.join("terminal_housing", s2)


@asset("tablet", "Props/xQc/Screens", "Hand tablet. Screen 'SCREEN_tablet' (screen_submit_fix; swap to screen_redesign).", ["tablet", "screen", "handheld"],
       sockets=["Grip"], screens=["SCREEN_tablet"])
def tablet(root):
    K.box("tablet_body", (1.7, 0.1, 1.15), (0, 0, 0), "#22252f", base=True, bevel=0.04)
    K.panel("Screen", 1.55, 1.0, (0, -0.056, 0.575), K.image_mat("SCREEN_tablet", "screen_submit_fix", emit=1.0), parent=root)
    K.socket("Grip", (-0.85, 0, 0.5), parent=root)


@asset("receipt_printer", "Props/xQc/Screens", "Receipt printer with the $840 receipt. Scale 'Receipt.Feed' Y from 0 to 1 to unroll the paper "
       "toward -Y (flat); bend it over a table edge with a Simple Deform if needed.", ["receipt", "meeting", "xqc"], pivots=["Receipt.Feed"])
def receipt_printer(root):
    K.join("printer_body", [K.box("body", (1.4, 1.2, 0.7), (0, 0, 0), "#e8e8e4", base=True),
                            K.box("slot", (1.0, 0.1, 0.08), (0, -0.6, 0.55), INK, base=True, bevel=0)])
    feed = K.pivot("Receipt.Feed", (0, -0.62, 0.58), root)
    K.panel("Receipt_paper", 0.9, 5.4, (0, -2.7, 0), K.image_mat("PAPER_receipt", "receipt_840"), rot=(0, 0, R(180)), parent=feed, segs=24)


@asset("badge_senior_agent", "Props/xQc/Office", "Oversized SENIOR AGENT badge (slides across a desk).", ["badge", "office", "xqc"], sockets=["Grip"])
def badge_senior_agent(root):
    K.join("badge_card", [K.box("card", (2.4, 0.12, 1.55), (0, 0, 0), "#f4f4ee", base=True, bevel=0.04),
                          K.box("clip", (0.5, 0.18, 0.25), (0, 0, 1.5), STEEL, base=True)])
    K.panel("Badge_face", 2.3, 1.47, (0, -0.064, 0.775), K.image_mat("BADGE_face", "sign_senior_badge"))
    K.socket("Grip", (1.1, 0, 0.7), parent=root)


@asset("key_brass", "Props/xQc/Door", "Tiny brass key (fits the episode door keyhole). Origin at the bow; tip points +X.", ["key", "door", "handheld"],
       sockets=["Grip"])
def key_brass(root):
    m = K.mat(BRASS, 0.25, 0.9)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.13, minor_radius=0.04, location=(0, 0, 0), rotation=(R(90), 0, 0))
    bow = bpy.context.active_object
    for c in bow.users_collection:
        c.objects.unlink(bow)
    bow.data.materials.append(m)
    K.CUR["col"].objects.link(bow)
    bow.parent = root
    s = [bow, K.cyl("shaft", 0.035, 0.55, (0.13, 0, 0), rot=(0, R(90), 0), m=m, base=True),
         K.box("tooth1", (0.06, 0.03, 0.12), (0.55, 0, -0.07), m=m), K.box("tooth2", (0.05, 0.03, 0.08), (0.45, 0, -0.05), m=m)]
    K.join("key_brass_mesh", s)
    K.socket("Grip", (0, 0, 0), parent=root)


@asset("envelope", "Props/xQc/Office", "Cream envelope (resignation).", ["envelope", "paper", "handheld"], sockets=["Grip"])
def envelope(root):
    K.box("envelope_body", (1.5, 0.04, 1.0), (0, 0, 0), "#f3e9d2", base=True, bevel=0.01)
    bm = bmesh.new()
    a, b, c = bm.verts.new((-0.74, -0.025, 1.0)), bm.verts.new((0.74, -0.025, 1.0)), bm.verts.new((0, -0.025, 0.45))
    bm.faces.new((a, c, b))
    K._finish("flap", bm, K.mat("#e6d9bb"), (0, 0, 0), (0, 0, 0), root, 0, False)
    K.socket("Grip", (0.7, 0, 0.5), parent=root)


@asset("letter_resignation", "Props/xQc/Office", "Resignation letter sheet.", ["paper", "letter", "handheld"], sockets=["Grip"])
def letter_resignation(root):
    K.panel("Letter", 0.85, 1.1, (0, 0, 0.55), K.image_mat("PAPER_resignation", "paper_resignation"))
    K.socket("Grip", (0.4, 0, 0.5), parent=root)


@asset("clipboard", "Props/xQc/Office", "Clipboard with an investigation sheet (sheet material 'PAPER_clipboard': swap to paper_agenda).",
       ["clipboard", "paper", "handheld"], sockets=["Grip"])
def clipboard(root):
    K.join("clipboard_board", [K.box("board", (1.1, 0.06, 1.5), (0, 0, 0), "#b07a45", base=True, bevel=0.03),
                               K.box("clip", (0.5, 0.12, 0.18), (0, -0.03, 1.38), STEEL, base=True, m=K.mat(STEEL, 0.3, 0.8))])
    K.panel("Sheet", 0.95, 1.2, (0, -0.035, 0.68), K.image_mat("PAPER_clipboard", "paper_clipboard"))
    K.socket("Grip", (-0.5, 0, 0.75), parent=root)


@asset("calendar_wall", "Props/xQc/Office", "Wall calendar with 12 month pages. Each page hangs from 'Page.MM' at the top edge: rotate X by "
       "-200 deg to flip it up and over. Page 01 (January) is in front.", ["calendar", "wall", "xqc"], pivots=[f"Page.{i:02d}" for i in range(1, 13)])
def calendar_wall(root):
    K.box("backing", (2.3, 0.08, 3.0), (0, 0.06, 0), "#7a1d26", base=True, bevel=0.02)
    months = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"]
    for i, m in enumerate(months):
        pv = K.pivot(f"Page.{i + 1:02d}", (0, -0.01 - (11 - i) * 0.004, 2.85), root)
        K.panel(f"Page_{i + 1:02d}", 2.1, 2.62, (0, 0, -1.31), K.image_mat(f"CAL_{m}", f"calendar_{i + 1:02d}_{m}"), parent=pv)
    K.join("binding", [K.cyl(f"ring{i}", 0.06, 0.2, (x, -0.06, 2.88), rot=(R(90), 0, 0), color=STEEL, base=False) for i, x in enumerate((-0.6, 0.6))])


@asset("popcorn_bucket", "Props/xQc/Stream", "Striped popcorn bucket.", ["food", "stream", "handheld"], sockets=["Grip"])
def popcorn_bucket(root):
    bm = bmesh.new()
    seg = 16
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=seg, radius1=0.42, radius2=0.58, depth=1.1)
    for v in bm.verts:
        v.co.z += 0.55
    for f in bm.faces:
        if abs(f.normal.z) < 0.5:
            ang = math.atan2(f.calc_center_median().y, f.calc_center_median().x)
            f.material_index = int(((ang + math.pi) / (2 * math.pi)) * seg) % 2
        else:
            f.material_index = 0
    ob = K._finish("bucket", bm, K.mat(RED), (0, 0, 0), (0, 0, 0), root, 0.02, False)
    ob.data.materials.append(K.mat(WHITE))
    s = [ob]
    import random
    rnd = random.Random(4)
    for i in range(26):
        a, r = rnd.uniform(0, 6.28), rnd.uniform(0, 0.45)
        s.append(K.ball(f"pop{i}", rnd.uniform(0.11, 0.16), (math.cos(a) * r, math.sin(a) * r, 1.12 + rnd.uniform(0, 0.25) * (1 - r)),
                        "#fff3c8" if i % 3 else "#f3d27a", seg=8))
    K.join("popcorn_bucket_mesh", s)
    K.socket("Grip", (0.5, 0, 0.6), parent=root)


@asset("game_controller", "Props/xQc/Stream", "Game controller (xQc's, untouched in shot 26).", ["controller", "stream", "handheld"], sockets=["Grip"])
def game_controller(root):
    body = "#2b2d36"
    s = [K.box("core", (1.1, 0.55, 0.25), (0, 0, 0), body, base=True, bevel=0.1),
         K.ball("gripL", 0.32, (-0.5, 0.12, 0.12), body, scale=(1, 1.3, 0.6)),
         K.ball("gripR", 0.32, (0.5, 0.12, 0.12), body, scale=(1, 1.3, 0.6)),
         K.cyl("stickL", 0.09, 0.12, (-0.25, 0.05, 0.25), color="#444444"), K.cyl("stickR", 0.09, 0.12, (0.25, 0.12, 0.25), color="#444444")]
    for i, (x, y, c) in enumerate(((0.45, -0.05, "#3ccf6e"), (0.55, 0.05, "#ff4f5e"), (0.35, 0.05, "#3a8dff"), (0.45, 0.15, "#ffcc37"))):
        s.append(K.cyl(f"btn{i}", 0.05, 0.06, (x, y - 0.1, 0.25), color=c))
    K.join("game_controller_mesh", s)
    K.socket("Grip", (0, 0.2, 0.1), parent=root)


@asset("swarm_button", "Props/xQc/Stream", "Big red SPAWN AGENTS button console. Move 'Button.Press' Z down 0.12 to press.",
       ["button", "stream", "xqc", "hero-prop"], pivots=["Button.Press"])
def swarm_button(root):
    K.join("console", [K.box("base", (2.4, 1.6, 0.6), (0, 0, 0), INK, base=True),
                       K.cyl("ring", 0.72, 0.16, (0, 0.05, 0.6), color="#3a3f52")])
    K.panel("Label", 2.0, 0.5, (0, -0.81, 0.3), K.image_mat("LABEL_spawn", "label_spawn_agents", emit=0.4))
    press = K.pivot("Button.Press", (0, 0.05, 0.76), root)
    K.ball("Button_dome", 0.6, (0, 0, 0), parent=press, scale=(1, 1, 0.45), m=K.mat(RED, 0.3, 0.0, 0.25))


# =============================================================== street / chaos
@asset("traffic_cone", "Props/xQc/Street", "Traffic cone.", ["cone", "street", "construction"])
def traffic_cone(root):
    s = [K.box("base", (1.1, 1.1, 0.12), (0, 0, 0), "#e06a20", base=True), K.cyl("cone", 0.45, 1.8, (0, 0, 0.1), ORANGE, r2=0.08)]
    for z, r0 in ((0.7, 0.33), (1.15, 0.22)):
        s.append(K.cyl("band", r0 + 0.012, 0.22, (0, 0, z), WHITE, r2=r0 - 0.04))
    K.join("traffic_cone_mesh", s)


@asset("police_barrier", "Props/xQc/Street", "Police sawhorse barrier with blue and white stripes.", ["barrier", "police", "street"])
def police_barrier(root):
    s = []
    for x in (-2.6, 2.6):
        s.append(K.beam("legF", (x, -0.6, 0), (x, 0, 3.0), 0.18, WHITE, round_=False))
        s.append(K.beam("legB", (x, 0.6, 0), (x, 0, 3.0), 0.18, WHITE, round_=False))
    for i in range(8):
        s.append(K.box("stripe", (0.75, 0.12, 0.55), (-2.625 + i * 0.75, -0.06, 2.4), "#2c5bd6" if i % 2 else WHITE, base=True, bevel=0.02))
    s.append(K.box("rail", (6.0, 0.12, 0.25), (0, -0.06, 1.3), WHITE, base=True))
    K.join("police_barrier_mesh", s)
    K.panel("Tape_sign", 3.0, 0.38, (0, -0.15, 1.42), K.image_mat("SIGN_police_line", "sign_police_line"))


@asset("potted_plant", "Props/xQc/Street", "Potted plant (carried off by a burglar).", ["plant", "handheld", "street"], sockets=["Grip"])
def potted_plant(root):
    s = [K.cyl("pot", 0.55, 1.0, (0, 0, 0), "#c8673f", r2=0.7), K.cyl("rim", 0.74, 0.18, (0, 0, 0.95), "#b55a36")]
    for i, (x, y, z, r) in enumerate(((0, 0, 1.7, 0.6), (-0.35, 0.1, 1.45, 0.45), (0.35, -0.1, 1.5, 0.45), (0.1, 0.2, 2.15, 0.4))):
        s.append(K.ball(f"leaf{i}", r, (x, y, z), LEAF))
    K.join("potted_plant_mesh", s)
    K.socket("Grip", (0, -0.7, 0.6), parent=root)


@asset("safe", "Props/xQc/Street", "Heavy safe (pair with hand_trolley).", ["safe", "crime", "street"])
def safe(root):
    K.join("safe_mesh", [K.box("body", (2.2, 2.0, 2.4), (0, 0, 0), "#4a5060", base=True),
                         K.box("door", (1.8, 0.08, 2.0), (0, -1.02, 0.2), "#596073", base=True),
                         K.cyl("dial", 0.3, 0.12, (0.35, -1.08, 1.45), rot=(R(90), 0, 0), color="#c9ccd2", base=False),
                         K.box("handle", (0.12, 0.18, 0.6), (-0.4, -1.12, 1.0), "#c9ccd2", base=True)])


@asset("hand_trolley", "Props/xQc/Street", "Two-wheel hand trolley; the load sits on 'Socket.Load'. Tilt 'Trolley.Tilt' X to lean it back.",
       ["trolley", "street"], pivots=["Trolley.Tilt"], sockets=["Socket.Load", "Grip"])
def hand_trolley(root):
    tilt = K.pivot("Trolley.Tilt", (0, 0.4, 0.45), root)
    s = [K.box("toe", (2.4, 0.9, 0.1), (0, -0.4, -0.45), "#3a3f4c", parent=tilt, base=True)]
    for x in (-1.1, 1.1):
        s.append(K.beam("rail", (x, 0, -0.4), (x, 0.2, 4.4), 0.14, RED))
        s[-1].parent = tilt
    s.append(K.beam("handle", (-1.1, 0.2, 4.4), (1.1, 0.2, 4.4), 0.14, "#222222"))
    s[-1].parent = tilt
    for x in (-1.3, 1.3):
        s.append(K.cyl("wheel", 0.45, 0.3, (x, 0, 0), rot=(0, R(90), 0), color="#222222", parent=tilt, base=False))
    K.join("hand_trolley_mesh", s)
    K.socket("Socket.Load", (0, -0.4, -0.35), parent=tilt)
    K.socket("Grip", (0, 0.3, 4.4), parent=tilt)


@asset("incident_board", "Props/xQc/Street", "Civic incident board on posts. Screen 'SCREEN_incident' (sign_crime_board).",
       ["board", "screen", "crime", "xqc"], screens=["SCREEN_incident"])
def incident_board(root):
    K.join("board_frame", [K.box("postL", (0.35, 0.35, 5.0), (-2.6, 0.2, 0), "#3a3f52", base=True),
                           K.box("postR", (0.35, 0.35, 5.0), (2.6, 0.2, 0), "#3a3f52", base=True),
                           K.box("frame", (5.8, 0.5, 4.2), (0, 0.2, 4.2), "#2a2f40", base=True)])
    K.panel("Screen", 5.4, 3.85, (0, -0.06, 6.3), K.image_mat("SCREEN_incident", "sign_crime_board", emit=1.0))


@asset("spawn_tile", "Props/xQc/Street", "White glowing spawn tile agents drop onto.", ["spawn", "xqc"])
def spawn_tile(root):
    K.box("tile", (5.0, 5.0, 0.3), (0, 0, 0), "#f7f8fb", base=True)
    rim = K.mat("#8fe7ff", 0.4, 0, 3.0)
    K.join("glow_rim", [K.box("r1", (5.1, 0.12, 0.08), (0, -2.5, 0.28), m=rim, base=True, bevel=0),
                        K.box("r2", (5.1, 0.12, 0.08), (0, 2.5, 0.28), m=rim, base=True, bevel=0),
                        K.box("r3", (0.12, 5.1, 0.08), (-2.5, 0, 0.28), m=rim, base=True, bevel=0),
                        K.box("r4", (0.12, 5.1, 0.08), (2.5, 0, 0.28), m=rim, base=True, bevel=0)])


@asset("sign_entrance_arrow", "Props/xQc/Street", "Huge ENTRANCE arrow sign (points at a solid wall). Mirror X to flip direction.",
       ["sign", "xqc"], screens=["SIGN_entrance"])
def sign_entrance_arrow(root):
    K.join("sign_posts", [K.box("p1", (0.4, 0.4, 7.0), (-4.5, 0.25, 0), STEEL, base=True), K.box("p2", (0.4, 0.4, 7.0), (4.5, 0.25, 0), STEEL, base=True),
                          K.box("back", (10.4, 0.2, 3.3), (0, 0.1, 4.2), INK, base=True)])
    K.panel("Sign", 10.2, 3.15, (0, -0.02, 5.85), K.image_mat("SIGN_entrance", "sign_entrance_arrow"))


@asset("sign_parody", "Props/xQc/Street", "Small A-frame FICTIONAL PARODY sign for the opening shot.", ["sign", "disclaimer"])
def sign_parody(root):
    m = K.image_mat("SIGN_parody", "sign_parody")
    for side, ang in ((-1, -14), (1, 14)):
        pv = K.pivot("Leg", (0, 0, 2.0), root, rot=(R(ang), 0, R(0 if side < 0 else 180)))
        K.box("board", (3.0, 0.08, 2.1), (0, 0, -2.05), "#f6efdc", parent=pv, base=True)
        K.panel("Face", 2.9, 0.65, (0, -0.05, -0.75), m, parent=pv)


# =============================================================== construction
@asset("scaffold_bay", "Props/xQc/Construction", "One scaffold bay 8 x 4 x 6.5 studs with a plank deck on top. Tile along X by 8 and stack "
       "along Z by 6.5 (origin at the bottom centre).", ["scaffold", "construction", "modular"], grid=[8, 4, 6.5])
def scaffold_bay(root):
    s, W, D, H = [], 8.0, 4.0, 6.5
    m = K.mat(STEEL, 0.35, 0.7)
    for x in (-W / 2, W / 2):
        for y in (-D / 2, D / 2):
            s.append(K.cyl("post", 0.12, H, (x, y, 0), m=m, seg=10, bevel=0))
    for z in (H / 2, H - 0.1):
        for y in (-D / 2, D / 2):
            s.append(K.beam("ledger", (-W / 2, y, z), (W / 2, y, z), 0.2, STEEL))
        for x in (-W / 2, W / 2):
            s.append(K.beam("transom", (x, -D / 2, z), (x, D / 2, z), 0.2, STEEL))
    s.append(K.beam("brace", (-W / 2, D / 2, 0.2), (W / 2, D / 2, H - 0.2), 0.16, STEEL))
    for i in range(5):
        s.append(K.box("plank", (W - 0.1, 0.74, 0.14), (0, -D / 2 + 0.42 + i * 0.79, H), WOOD, base=True, bevel=0.03))
    s.append(K.box("toe", (W, 0.08, 0.5), (0, -D / 2, H), "#e0b04a", base=True, bevel=0.02))
    K.join("scaffold_bay_mesh", s)


@asset("ladder", "Props/xQc/Construction", "Aluminium ladder, 10 studs (leans back about 15 deg by default; rotate X to adjust).", ["ladder", "construction"])
def ladder(root):
    tilt = K.pivot("Ladder.Tilt", (0, 0, 0), root, rot=(R(15), 0, 0))
    s = [K.box("railL", (0.15, 0.2, 10), (-0.7, 0, 0), STEEL, parent=tilt, base=True),
         K.box("railR", (0.15, 0.2, 10), (0.7, 0, 0), STEEL, parent=tilt, base=True)]
    for i in range(1, 10):
        s.append(K.cyl("rung", 0.06, 1.4, (0, 0, i * 1.0), rot=(0, R(90), 0), color=STEEL, parent=tilt, base=False))
    K.join("ladder_mesh", s)


@asset("tower_crane", "Props/xQc/Construction", "Tower crane, 40 studs. 'Crane.Slew' turns the jib (Z), 'Crane.Trolley' slides along the jib (X 6..26), "
       "'Crane.Hook' drops (Z, negative); scale 'Cable' Z to match the drop (it hangs from the trolley). Hang a door from 'Socket.Hook'.",
       ["crane", "construction", "xqc"], pivots=["Crane.Slew", "Crane.Trolley", "Crane.Hook"], sockets=["Socket.Hook"])
def tower_crane(root):
    H, w = 40.0, 2.0
    s = [K.box("base", (6, 6, 1.2), (0, 0, 0), "#9b9b96", base=True)]
    for x in (-w / 2, w / 2):
        for y in (-w / 2, w / 2):
            s.append(K.box("col", (0.22, 0.22, H), (x, y, 1.2), YELLOW, base=True, bevel=0.02))
    z = 1.2
    k = 0
    while z < H:
        for (a, b) in (((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))):
            p0 = Vector((a[0] * w / 2, a[1] * w / 2, z))
            p1 = Vector((b[0] * w / 2, b[1] * w / 2, z + 2.0))
            s.append(K.beam("lat", p0, p1 if k % 2 == 0 else Vector((p1.x, p1.y, z)) + Vector((0, 0, 2.0)), 0.12, YELLOW, round_=False))
        z += 2.0
        k += 1
    K.join("crane_mast", s)
    slew = K.pivot("Crane.Slew", (0, 0, H + 1.2), root)
    j = [K.box("turntable", (3, 3, 0.8), (0, 0, 0), "#d99a12", parent=slew, base=True),
         K.box("cab", (2.2, 2.4, 2.0), (1.6, -2.2, -1.0), "#f4f4ee", parent=slew, base=True),
         K.box("cab_glass", (2.0, 0.1, 1.2), (1.6, -3.42, -0.4), "#8fc9ec", parent=slew, base=True)]
    for y in (-0.7, 0.7):
        j.append(K.box("jib_chord", (30, 0.2, 0.2), (14, y, 0.9), YELLOW, parent=slew, base=True, bevel=0.02))
        j.append(K.box("cjib_chord", (11, 0.2, 0.2), (-5.5, y, 0.9), YELLOW, parent=slew, base=True, bevel=0.02))
    j.append(K.box("jib_top", (30, 0.2, 0.2), (14, 0, 2.4), YELLOW, parent=slew, base=True, bevel=0.02))
    for i in range(15):
        x0 = i * 2.0
        for y in (-0.7, 0.7):
            b = K.beam("jib_lat", (x0, y, 1.0), (x0 + 1.0, 0, 2.5), 0.1, YELLOW, round_=False)
            b.parent = slew
            j.append(b)
    j.append(K.box("apex", (0.6, 0.6, 6), (0, 0, 0.8), YELLOW, parent=slew, base=True))
    for end in ((28, 0, 2.5), (-10, 0, 1.0)):
        b = K.beam("tie", (0, 0, 6.7), end, 0.08, "#555555", round_=True)
        b.parent = slew
        j.append(b)
    j.append(K.box("counterweight", (3, 2.2, 2.4), (-9.5, 0, -1.4), "#a9a9a2", parent=slew, base=True))
    K.join("crane_jib", j)
    trolley = K.pivot("Crane.Trolley", (18, 0, 0.8), slew)
    K.box("trolley_body", (1.2, 1.8, 0.4), (0, 0, -0.4), "#444444", parent=trolley, base=True)
    cable = K.cyl("Cable", 0.05, 1.0, (0, 0, -0.4), color="#333333", rot=(R(180), 0, 0), parent=trolley, base=True, bevel=0)
    cable.scale.z = 12
    hook = K.pivot("Crane.Hook", (0, 0, -12.4), trolley)
    K.join("hook_block", [K.box("block", (0.9, 0.6, 1.0), (0, 0, -1.0), YELLOW, parent=hook, base=True),
                          K.cyl("hook", 0.18, 0.7, (0, 0, -1.7), color="#333333", parent=hook)])
    K.socket("Socket.Hook", (0, 0, -1.9), parent=hook)


# =============================================================== stream + office furniture
def chair_base(root, seat_z, col_base="#2a2a30"):
    s = [K.cyl("gas", 0.12, seat_z - 0.6, (0, 0, 0.35), color="#888888")]
    for i in range(5):
        a = i * 2 * math.pi / 5
        s.append(K.beam("leg", (0, 0, 0.35), (math.cos(a) * 1.1, math.sin(a) * 1.1, 0.3), 0.2, col_base, round_=False))
        s.append(K.ball("wheel", 0.16, (math.cos(a) * 1.15, math.sin(a) * 1.15, 0.16), "#222222", seg=10))
    return s


@asset("chair_gaming", "Props/xQc/Stream", "Red and black gaming chair. 'Seat.Swivel' turns the seat (Z); sit a character at 'Socket.Sit'.",
       ["chair", "stream", "seat"], pivots=["Seat.Swivel"], sockets=["Socket.Sit"])
def chair_gaming(root):
    statics = chair_base(root, 2.2)
    K.join("chair_base", statics)
    sw = K.pivot("Seat.Swivel", (0, 0, 2.2), root)
    s = [K.box("seat", (2.3, 2.2, 0.45), (0, 0, 0), INK, parent=sw, base=True, bevel=0.12),
         K.box("seat_red", (1.0, 2.1, 0.05), (0, 0, 0.45), RED, parent=sw, base=True, bevel=0.02),
         K.box("back", (2.2, 0.5, 3.4), (0, 1.05, 0.3), INK, parent=sw, base=True, bevel=0.15),
         K.box("back_red", (0.9, 0.06, 3.0), (0, 0.78, 0.5), RED, parent=sw, base=True, bevel=0.02),
         K.box("pillow", (1.2, 0.3, 0.5), (0, 0.7, 3.0), RED, parent=sw, base=True, bevel=0.12)]
    for x in (-1.25, 1.25):
        s.append(K.box("arm", (0.25, 1.4, 0.18), (x, 0.1, 1.0), "#333333", parent=sw, base=True))
        s.append(K.box("armpost", (0.15, 0.15, 1.0), (x, 0.3, 0.0), "#333333", parent=sw, base=True))
    K.join("chair_gaming_seat", s)
    K.socket("Socket.Sit", (0, -0.1, 0.45), parent=sw)


@asset("chair_office", "Props/xQc/Office", "Rolling office/desk chair (conference rows, the chair coasting through the civil war). Sit at 'Socket.Sit'.",
       ["chair", "office", "seat"], pivots=["Seat.Swivel"], sockets=["Socket.Sit"])
def chair_office(root):
    K.join("chair_base", chair_base(root, 2.0))
    sw = K.pivot("Seat.Swivel", (0, 0, 2.0), root)
    K.join("chair_office_seat", [K.box("seat", (2.0, 2.0, 0.4), (0, 0, 0), "#3b4150", parent=sw, base=True, bevel=0.12),
                                 K.box("back", (1.9, 0.3, 2.2), (0, 0.95, 0.5), "#3b4150", parent=sw, base=True, bevel=0.12),
                                 K.box("spine", (0.3, 0.2, 0.8), (0, 0.95, 0.1), "#222222", parent=sw, base=True)])
    K.socket("Socket.Sit", (0, -0.1, 0.4), parent=sw)


@asset("paper_cup", "Props/xQc/Office", "Paper coffee cup with lid.", ["cup", "office", "handheld"], sockets=["Grip"])
def paper_cup(root):
    K.join("paper_cup_mesh", [K.cyl("cup", 0.22, 0.6, (0, 0, 0), WHITE, r2=0.3), K.cyl("sleeve", 0.28, 0.22, (0, 0, 0.2), "#b9874f", r2=0.3),
                              K.cyl("lid", 0.32, 0.08, (0, 0, 0.6), "#dddddd")])
    K.socket("Grip", (0.3, 0, 0.3), parent=root)


@asset("paper_stack", "Props/xQc/Office", "Squared stack of papers (meeting table).", ["paper", "office"])
def paper_stack(root):
    K.box("paper_stack_mesh", (1.0, 1.3, 0.12), (0, 0, 0), "#fbfbf6", base=True, bevel=0.01)
    K.panel("Top_sheet", 0.95, 1.25, (0, 0, 0.125), K.image_mat("PAPER_agenda", "paper_agenda"), rot=(0, 0, 0))


@asset("conference_table_segment", "Props/xQc/Office", "Conference table segment 8 (Y) x 5 (X) studs with 4 chair places (sockets "
       "Seat.L1/L2/R1/R2). Array along Y by 8 for any length.", ["table", "office", "modular"], grid=[5, 8, 2.6],
       sockets=["Seat.L1", "Seat.L2", "Seat.R1", "Seat.R2"])
def conference_table_segment(root):
    s = [K.box("top", (5.0, 8.0, 0.25), (0, 0, 2.35), "#7a5537", base=True, bevel=0.06),
         K.box("apron", (4.4, 7.8, 0.35), (0, 0, 2.0), "#5e4029", base=True, bevel=0.03),
         K.box("plinth", (1.4, 6.5, 2.0), (0, 0, 0), "#3b2a1c", base=True)]
    K.join("conference_table_segment_mesh", s)
    for i, y in enumerate((-2.0, 2.0)):
        K.socket(f"Seat.L{i + 1}", (-3.6, y, 0), rot=(0, 0, R(-90)), parent=root)
        K.socket(f"Seat.R{i + 1}", (3.6, y, 0), rot=(0, 0, R(90)), parent=root)


# =============================================================== stream desk
@asset("stream_desk", "Props/xQc/Stream", "xQc's streaming desk: 3 monitors (SCREEN_main game view, SCREEN_left terminal, SCREEN_right apply-to-all), "
       "keyboard, mouse, mic arm, RGB edge light. The streamer sits at 'Socket.Chair' facing -Y toward the monitors.",
       ["desk", "stream", "xqc", "screen"], screens=["SCREEN_main", "SCREEN_left", "SCREEN_right"],
       sockets=["Socket.Chair", "Socket.Button", "Socket.Controller", "Socket.Popcorn"])
def stream_desk(root):
    top_z = 2.6
    s = [K.box("top", (10, 3.8, 0.22), (0, 0, top_z - 0.22), "#1f2230", base=True, bevel=0.05)]
    for x in (-4.6, 4.6):
        s.append(K.box("leg", (0.5, 3.2, top_z - 0.22), (x, 0, 0), "#15171f", base=True))
    s.append(K.box("rgb", (9.6, 0.06, 0.08), (0, 1.92, top_z - 0.18), m=K.mat("#b45cff", 0.4, 0, 6.0), base=True, bevel=0))
    s.append(K.box("deskmat", (6.5, 2.2, 0.03), (0, 0.6, top_z), "#2c2f3d", base=True, bevel=0))
    s.append(K.box("keyboard", (2.6, 0.9, 0.14), (-0.3, 0.8, top_z + 0.03), "#2a2d38", base=True, bevel=0.03))
    s.append(K.box("keys_glow", (2.4, 0.7, 0.03), (-0.3, 0.8, top_z + 0.17), m=K.mat("#4fd2ff", 0.4, 0, 1.5), base=True, bevel=0))
    s.append(K.ball("mouse", 0.22, (1.7, 0.9, top_z + 0.08), "#2a2d38", scale=(0.8, 1.2, 0.5)))
    # monitors face +Y (toward the streamer)
    mons = [("main", 0.0, -0.9, 4.6, 2.7, 0, "screen_game_town"), ("left", -4.0, -0.5, 3.2, 1.9, 25, "screen_terminal_orders"),
            ("right", 4.0, -0.5, 3.2, 1.9, -25, "screen_apply_all")]
    for nm, x, y, w, h, yaw, img in mons:
        pv = K.pivot(f"Monitor.{nm}", (x, y, top_z), root, rot=(0, 0, R(yaw)))
        s.append(K.box("stand", (0.25, 0.25, 1.0), (0, 0.2, 0), "#222222", parent=pv, base=True))
        s.append(K.box("foot", (1.2, 0.9, 0.08), (0, 0.2, 0), "#222222", parent=pv, base=True))
        s.append(K.box("bezel", (w + 0.2, 0.18, h + 0.2), (0, 0, 0.9), "#16181f", parent=pv, base=True, bevel=0.04))
        K.panel(f"Screen_{nm}", w, h, (0, 0.1, 0.9 + 0.1 + h / 2), K.image_mat(f"SCREEN_{nm}", img, emit=1.4), rot=(R(90), 0, R(180)), parent=pv)
    # mic arm
    s.append(K.cyl("clamp", 0.15, 0.4, (-4.2, 1.3, top_z), color="#222222"))
    s.append(K.beam("arm1", (-4.2, 1.3, top_z + 0.4), (-3.2, 1.0, top_z + 2.6), 0.12, "#222222"))
    s.append(K.beam("arm2", (-3.2, 1.0, top_z + 2.6), (-1.7, 1.6, top_z + 2.2), 0.12, "#222222"))
    s.append(K.cyl("mic", 0.22, 0.8, (-1.7, 1.6, top_z + 1.7), color="#2b2b2b"))
    s.append(K.ball("mic_head", 0.25, (-1.7, 1.6, top_z + 2.5), "#555555"))
    for x in (-2.8, 2.8):
        s.append(K.box("speaker", (0.7, 0.7, 1.1), (x, -0.9, top_z), "#1c1c22", base=True))
        s.append(K.cyl("cone", 0.24, 0.05, (x, -0.54, top_z + 0.55), rot=(R(-90), 0, 0), color="#444444", base=False))
    K.join("stream_desk_mesh", s)
    K.socket("Socket.Chair", (0, 3.4, 0), rot=(0, 0, 0), parent=root)
    K.socket("Socket.Button", (3.2, 1.1, top_z), parent=root)
    K.socket("Socket.Controller", (-2.4, 1.2, top_z), parent=root)
    K.socket("Socket.Popcorn", (4.3, 1.2, top_z), parent=root)


# =============================================================== sets
def room_shell(W, D, H, wall, floor, ceiling="#eceae4", window_side=None, window_color="#bfe3ff", window_emit=1.5, prefix="Room"):
    """Floor, 4 walls (front wall at -Y and ceiling are separate objects so a camera can look in), skirting."""
    t = 0.6
    K.box(f"{prefix}_Floor", (W, D, 0.3), (0, 0, -0.3), floor, base=True, bevel=0.02)
    back = [K.box("wall_back", (W, t, H), (0, D / 2 + t / 2, 0), wall, base=True, bevel=0.02),
            K.box("skirt_b", (W, 0.12, 0.45), (0, D / 2 - 0.06, 0), "#f2f0ea", base=True, bevel=0.02)]
    for side in (-1, 1):
        if window_side == side:
            # wall with a band of windows
            back.append(K.box("wall_side_low", (t, D, 3.0), (side * (W / 2 + t / 2), 0, 0), wall, base=True, bevel=0.02))
            back.append(K.box("wall_side_high", (t, D, H - 8.0), (side * (W / 2 + t / 2), 0, 8.0), wall, base=True, bevel=0.02))
            n = max(2, int(D // 7))
            for i in range(n + 1):
                y = -D / 2 + i * D / n
                back.append(K.box("mullion", (t + 0.1, 0.5, 5.0), (side * (W / 2 + t / 2), y, 3.0), "#f2f0ea", base=True, bevel=0.03))
            K.box(f"{prefix}_Windows", (0.1, D, 5.0), (side * (W / 2 + t), 0, 3.0), m=K.mat(window_color, 0.2, 0, window_emit), base=True, bevel=0)
        else:
            back.append(K.box("wall_side", (t, D, H), (side * (W / 2 + t / 2), 0, 0), wall, base=True, bevel=0.02))
        back.append(K.box("skirt_s", (0.12, D, 0.45), (side * (W / 2 - 0.06), 0, 0), "#f2f0ea", base=True, bevel=0.02))
    K.join(f"{prefix}_Walls", back)
    K.box(f"{prefix}_Wall_front", (W, t, H), (0, -D / 2 - t / 2, 0), wall, base=True, bevel=0.02)
    K.box(f"{prefix}_Ceiling", (W + 1.2, D + 1.2, 0.3), (0, 0, H), ceiling, base=True, bevel=0)


def place(asset_builder_id, loc, rot_z=0.0, name=None, parent=None):
    """Build another asset's parts inside the current set (a real copy, so the set stays self-contained)."""
    col, root = K.CUR["col"], K.CUR["root"]
    sub = K.pivot(name or asset_builder_id, loc, parent or root, rot=(0, 0, R(rot_z)))
    K.CUR["root"] = sub
    REG[asset_builder_id]["builder"](sub)
    K.CUR["root"] = root
    return sub


@asset("set_stream_room", "Sets/xQc", "xQc's streaming room. Desk at the -Y side, streamer at 'Socket.Streamer' facing -Y toward the monitors; "
       "camera usually sits beyond the desk looking +Y at the streamer and the acoustic-foam back wall. Hide 'Stream_Wall_front' / "
       "'Stream_Ceiling' to shoot from outside. Practical lights included (RGB strips, desk lamp, monitor glow).",
       ["set", "interior", "stream", "xqc"], kind="set", sockets=["Socket.Streamer"])
def set_stream_room(root):
    W, D, H = 24.0, 20.0, 11.0
    room_shell(W, D, H, "#2d2f4a", "#3a3240", ceiling="#25263a", window_side=-1, window_color="#1d3a6b", window_emit=0.8, prefix="Stream")
    deco = []
    # acoustic foam grid on the back wall
    for i in range(6):
        for j in range(3):
            c = "#3d2d5c" if (i + j) % 2 else "#2a2244"
            deco.append(K.box("foam", (1.6, 0.25, 1.6), (-5 + i * 2.0, D / 2 - 0.14, 3.4 + j * 2.0), c, base=True, bevel=0.15))
    # LED strips (purple + cyan) along back wall top and floor
    deco.append(K.box("led_top", (W - 1, 0.1, 0.12), (0, D / 2 - 0.1, H - 0.7), m=K.mat("#b45cff", 0.4, 0, 8.0), base=True, bevel=0))
    deco.append(K.box("led_low", (W - 1, 0.1, 0.12), (0, D / 2 - 0.1, 0.6), m=K.mat("#3fd9ff", 0.4, 0, 6.0), base=True, bevel=0))
    # shelves with figures
    for k, x in enumerate((-9.0, 8.0)):
        deco.append(K.box("shelf", (3.6, 1.0, 0.15), (x, D / 2 - 0.55, 5.0), "#1b1c28", base=True))
        deco.append(K.box("shelf2", (3.6, 1.0, 0.15), (x, D / 2 - 0.55, 7.0), "#1b1c28", base=True))
        for f in range(3):
            deco.append(K.box("figure", (0.4, 0.4, 0.8), (x - 1.1 + f * 1.1, D / 2 - 0.6, 5.15), ["#ff4f5e", "#ffcc37", "#3a8dff"][(f + k) % 3], base=True))
            deco.append(K.ball("figure_head", 0.25, (x - 1.1 + f * 1.1, D / 2 - 0.6, 6.15), "#f7c442"))
    # rug
    deco.append(K.cyl("rug", 5.0, 0.04, (0, 1.5, 0), "#4a2f6b", seg=32, bevel=0))
    # neon sign blank
    deco.append(K.box("neon", (4.0, 0.12, 0.25), (0, D / 2 - 0.15, 8.7), m=K.mat("#ff5fd2", 0.4, 0, 8.0), base=True, bevel=0))
    deco.append(K.box("neon2", (2.6, 0.12, 0.25), (0, D / 2 - 0.15, 9.2), m=K.mat("#5fffe1", 0.4, 0, 8.0), base=True, bevel=0))
    K.join("Stream_Decor", deco)
    place("stream_desk", (0, -3.0, 0), 0, "Desk")
    place("chair_gaming", (0, 0.4, 0), 0, "Chair")
    place("swarm_button", (3.2, -1.9, 2.6), 0, "SwarmButton")
    place("game_controller", (-2.4, -1.8, 2.6), 15, "Controller")
    K.socket("Socket.Streamer", (0, 0.3, 2.65), parent=root)
    # practical lights
    for nm, loc, col, en in (("Light_RGB_back", (0, D / 2 - 1.5, 9.5), (0.72, 0.45, 1.0), 900),
                             ("Light_monitor_glow", (0, -1.3, 4.5), (0.65, 0.8, 1.0), 450),
                             ("Light_room_fill", (0, 0, H - 0.5), (1.0, 0.92, 0.85), 600)):
        ld = bpy.data.lights.new(nm, "AREA")
        ld.energy, ld.color, ld.size = en, col, 4.0
        lo = bpy.data.objects.new(nm, ld)
        lo.location = loc
        if "glow" in nm:
            lo.rotation_euler = (R(-70), 0, 0)
        elif "back" in nm:
            lo.rotation_euler = (R(60), 0, 0)
        K._link(lo)


@asset("set_conference_room", "Sets/xQc", "Senior-agent conference room: long table (6 segments, 48 studs, 24 chairs + head chair at -Y), paper cups "
       "('Conf_Cups') and agendas ('Conf_Papers') at every place, wall screen 'SCREEN_meeting' at the +Y end, window wall on +X. "
       "Head of table = 'Socket.Head'. Hide 'Conf_Wall_front'/'Conf_Ceiling' to shoot from outside.",
       ["set", "interior", "office", "meeting", "xqc"], kind="set", sockets=["Socket.Head"])
def set_conference_room(root):
    W, D, H = 26.0, 66.0, 12.0
    room_shell(W, D, H, "#e7e3da", "#5b6a80", ceiling="#f4f3ef", window_side=1, window_color="#d7eeff", window_emit=2.0, prefix="Conf")
    n, seg = 6, 8.0
    y0 = -seg * n / 2 + seg / 2
    cups, papers = [], []
    for i in range(n):
        y = y0 + i * seg
        place("conference_table_segment", (0, y, 0), 0, f"Table.{i + 1:02d}")
        for side in (-1, 1):
            for dy in (-2.0, 2.0):
                place("chair_office", (side * 3.6, y + dy, 0), 90 if side < 0 else -90, f"Chair.{'L' if side < 0 else 'R'}{i * 2 + (1 if dy < 0 else 2):02d}")
                cups.append(K.cyl("cup", 0.22, 0.6, (side * 1.6, y + dy + 0.7, 2.6), WHITE, r2=0.3))
                cups.append(K.cyl("lid", 0.32, 0.08, (side * 1.6, y + dy + 0.7, 3.2), "#dddddd"))
                papers.append(K.box("paper", (1.0, 1.3, 0.06), (side * 1.4, y + dy - 0.4, 2.6), "#fbfbf6", base=True, bevel=0.01))
    head_y = y0 - seg / 2 - 2.4
    place("chair_office", (0, head_y, 0), 0, "Chair.Head")
    K.join("Conf_Cups", cups)
    K.join("Conf_Papers", papers)
    K.socket("Socket.Head", (0, head_y, 0), parent=root)
    # wall screen + whiteboard at +Y end
    K.box("screen_frame", (12.4, 0.3, 7.0), (0, D / 2 - 0.2, 3.2), "#1d2030", base=True)
    K.panel("Screen_meeting", 12.0, 6.6, (0, D / 2 - 0.37, 6.7), K.image_mat("SCREEN_meeting", "screen_meeting_agenda", emit=1.0))
    K.box("whiteboard", (8, 0.2, 4.5), (-W / 2 + 0.2, 10, 3.5), "#fafafa", rot=(0, 0, R(90)), base=True)
    lights = []
    for i in range(7):
        lights.append(K.box("panel_light", (3.0, 6.0, 0.1), (0, -27 + i * 9, H - 0.1), m=K.mat("#ffffff", 0.4, 0, 4.0), base=True, bevel=0))
    K.join("Conf_Ceiling_lights", lights)
    for x in (-W / 2 + 1.2, W / 2 - 1.2):
        for y in (-D / 2 + 2, D / 2 - 2):
            place("potted_plant", (x, y, 0), 0, "Plant")


@asset("set_service_building", "Sets/xQc", "The low blue-grey service building with the episode door (front, centre; 'Door.Hinge'), cream trim, "
       "four windows and the green planter. 24 x 14 x 10 studs, origin at the front centre at street level; the door is at y=0. "
       "Hollow inside with a floor so the open doorway shows an interior.",
       ["set", "exterior", "building", "door", "xqc", "hero-prop"], kind="set", pivots=["Door.Hinge"], sockets=["Socket.Door_front"])
def set_service_building(root):
    W, D, H, t = 24.0, 14.0, 10.0, 0.8
    dw, dh = 4.0 + 2 * 0.38, 7.2 + 0.38
    s = []
    # front wall in pieces around the door + windows
    side_w = (W - dw) / 2
    for sx in (-1, 1):
        cx = sx * (dw / 2 + side_w / 2)
        s.append(K.box("front_low", (side_w, t, 2.6), (cx, t / 2, 0), SERVICE_BLUE, base=True, bevel=0.03))
        s.append(K.box("front_high", (side_w, t, H - 6.6), (cx, t / 2, 6.6), SERVICE_BLUE, base=True, bevel=0.03))
        for wx in (-1, 1):
            px = cx + wx * side_w / 4
            pier_w = side_w / 2 - 3.2
            s.append(K.box("pier", (max(pier_w, 0.3), t, 4.0), (px + wx * (1.6 + max(pier_w, 0.3) / 2), t / 2, 2.6), SERVICE_BLUE, base=True, bevel=0.03))
            s.append(K.box("win_frame", (3.4, t + 0.2, 4.2), (px, t / 2, 2.5), CREAM, base=True, bevel=0.06))
            s.append(K.box("win_glass", (3.0, t + 0.24, 3.8), (px, t / 2, 2.7), m=K.mat("#9ccbe8", 0.15, 0, 0.3), base=True, bevel=0))
            s.append(K.box("win_bar", (0.15, t + 0.28, 3.8), (px, t / 2, 2.7), CREAM, base=True, bevel=0.02))
            s.append(K.box("sill", (3.8, 0.5, 0.2), (px, -0.15, 2.4), CREAM, base=True, bevel=0.04))
    # fill gaps between pier and window/door edges
    s.append(K.box("lintel", (dw, t, H - dh), (0, t / 2, dh), SERVICE_BLUE, base=True, bevel=0.03))
    s.append(K.box("back", (W, t, H), (0, D - t / 2, 0), SERVICE_BLUE, base=True, bevel=0.03))
    for sx in (-1, 1):
        s.append(K.box("side", (t, D, H), (sx * (W / 2 - t / 2), D / 2, 0), SERVICE_BLUE, base=True, bevel=0.03))
    s.append(K.box("plinth", (W + 0.3, D + 0.3, 0.6), (0, D / 2, 0), SERVICE_DARK, base=True, bevel=0.05))
    s.append(K.box("roof", (W + 0.8, D + 0.8, 0.5), (0, D / 2, H), "#6b7d8e", base=True, bevel=0.05))
    s.append(K.box("cornice", (W + 1.2, 0.6, 0.6), (0, -0.2, H - 0.2), CREAM, base=True, bevel=0.06))
    s.append(K.box("sign_band", (8.0, 0.3, 1.4), (0, -0.1, dh + 0.5), CREAM, base=True, bevel=0.05))
    s.append(K.box("step", (dw + 1.2, 1.6, 0.25), (0, -0.8, 0), "#c9c6bd", base=True, bevel=0.04))
    s.append(K.box("interior_floor", (W - 2 * t, D - 2 * t, 0.62), (0, D / 2, 0), "#b9a888", base=True, bevel=0))
    s.append(K.box("interior_wall", (W - 2 * t, 0.2, H), (0, D - t - 0.1, 0), "#e6dccb", base=True, bevel=0))
    s.append(K.box("lamp", (0.5, 0.5, 0.8), (dw / 2 + 0.9, -0.3, 7.6), "#333333", base=True))
    s.append(K.ball("lamp_glow", 0.28, (dw / 2 + 0.9, -0.45, 7.9), m=K.mat("#ffe2a0", 0.3, 0, 3.0)))
    K.join("Service_building", s)
    frame_root = K.pivot("DoorUnit", (0, t / 2, 0.25), root)
    statics, _ = door_unit(frame_root)
    K.join("Door_frame", statics)
    place("planter_green", (dw / 2 + 4.6, -1.6, 0), 0, "Planter")
    K.socket("Socket.Door_front", (0.9, -2.2, 0.25), parent=root)


# =============================================================== build
PROP_IDS = [k for k in REG if not k.startswith("set_")]
SET_IDS = [k for k in REG if k.startswith("set_")]


def clean():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def build(ids, out):
    clean()
    rows = []
    cats = register_catalogs(sorted({REG[i]["catalog"] for i in ids}))
    for pid in ids:
        meta = REG[pid]
        col, root = K.begin(pid)
        meta["builder"](root)
        bpy.context.view_layer.update()
        # sanity: dimensions from evaluated bounds
        lo, hi = Vector((1e9,) * 3), Vector((-1e9,) * 3)
        dg = bpy.context.evaluated_depsgraph_get()
        for ob in col.all_objects:
            if ob.type == "MESH":
                for c in ob.bound_box:
                    w = ob.matrix_world @ Vector(c)
                    lo = Vector(map(min, lo, w))
                    hi = Vector(map(max, hi, w))
        size = [round(v, 2) for v in (hi - lo)]
        col["itt_id"] = pid
        col["itt_size_studs"] = size
        tags = list(meta["tags"]) + ["xqc-episode", "owned-procedural"]
        mark(col, cats[meta["catalog"]], meta["description"], tags)
        col.asset_data.license = "owned (procedural, tools/itt/blender/build_props_xqc.py)"
        rows.append({"id": pid, "collection": col.name, "catalog": meta["catalog"], "description": meta["description"],
                     "size_studs": size, "pivots": meta.get("pivots", []), "sockets": meta.get("sockets", []),
                     "screens": meta.get("screens", []), "grid": meta.get("grid"), "kind": meta.get("kind", "prop"),
                     "licence": "owned-procedural", "status": "draft"})
        print("built", pid, size)
    bpy.ops.file.pack_all()
    out.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out), compress=True)
    idx = out.with_suffix(".index.json")
    idx.write_text(json.dumps({"blend": str(out.relative_to(itt.ASSETS)).replace("\\", "/"), "assets": rows}, indent=1))
    print("PROPS_DONE", out, len(rows))


if __name__ == "__main__":
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["all"]
    what = argv[0] if argv else "all"
    only = argv[1].split(",") if len(argv) > 1 else None
    if what in ("props", "all"):
        build(only or PROP_IDS, OUT_PROPS)
    if what in ("sets", "all"):
        build(only or SET_IDS, OUT_SETS)
