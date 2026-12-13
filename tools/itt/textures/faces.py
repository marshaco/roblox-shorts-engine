"""Roblox-style face decal atlases (classic painted faces, polished).

Each atlas is 2048x2048 = 4x4 cells of 512 px, transparent background, one expression per cell.
Cell index i -> column i % 4, row i // 4 (row 0 at the TOP of the image).

    python tools/itt/textures/faces.py <style.json|preset> <out.png>
    python tools/itt/textures/faces.py --all assets/characters/faces

Expression order (keep in sync with assets/characters/faces/EXPRESSIONS.json):
"""
import json
import math
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

EXPRESSIONS = [
    "neutral", "smile", "grin", "surprised",
    "shocked", "angry", "sad", "disappointed",
    "embarrassed", "scared", "tired", "smug",
    "laugh", "talk", "blink", "confused",
]

SS = 4            # supersampling factor
CELL = 512
C = CELL * SS     # drawing size per cell

PRESETS = {
    # the default polished classic face: black oval eyes with a highlight, thin brows
    "classic_m": {"eye": "#1b1b1f", "brow": "#2a211c", "brow_w": 0.030, "lashes": False, "blush": 0.0, "highlight": True},
    "classic_f": {"eye": "#1b1b1f", "brow": "#3a2a22", "brow_w": 0.024, "lashes": True, "blush": 0.35, "highlight": True},
    # toy (house default from 2026-12-13): flat decal, solid eyes, thin short brows, no shine
    "toy_m": {"eye": "#151517", "brow": "#1d1a18", "brow_w": 0.020, "lashes": False, "blush": 0.0, "highlight": False},
    "toy_f": {"eye": "#151517", "brow": "#2a211c", "brow_w": 0.018, "lashes": False, "blush": 0.16, "highlight": False},
    # smile (house default, 2026-12-13, after the Town Story Engine style reference): the classic Roblox smile decal,
    # small close-set eyes and a small mouth (features scaled toward the face centre), brows only on emotive cells
    "smile_m": {"eye": "#151517", "brow": "#1d1a18", "brow_w": 0.024, "lashes": False, "blush": 0.0, "highlight": False,
                "brow_mode": "emotive", "feature_scale": 0.74, "pivot": [0.5, 0.50]},
    "smile_f": {"eye": "#151517", "brow": "#2a211c", "brow_w": 0.022, "lashes": True, "blush": 0.14, "highlight": False,
                "brow_mode": "emotive", "feature_scale": 0.74, "pivot": [0.5, 0.50]},
    # burglar: the classic smile under a painted black eye mask (white eyes), as in episode 007
    "smile_mask": {"eye": "#fffafa", "mouth": "#151517", "brow": "#151517", "brow_w": 0.024, "lashes": False, "blush": 0.0,
                   "highlight": False, "brow_mode": "emotive", "feature_scale": 0.74, "pivot": [0.5, 0.50],
                   "mask": "#212637"},
    # pure 2006 classic: no brows, no highlights
    "retro": {"eye": "#111111", "brow": None, "brow_w": 0.0, "lashes": False, "blush": 0.0, "highlight": False},
}


def P(x, y):
    """Cell-relative coordinates (0..1) -> pixels."""
    return (x * C, y * C)


class Painter:
    def __init__(self, st):
        self.st = st
        self.img = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)

    # --- primitives ------------------------------------------------------
    def stroke(self, pts, w, col):
        """Round-capped thick polyline through cell-relative points."""
        r = w * C / 2
        px = [P(*p) for p in pts]
        step = max(1.0, r / 4)
        for (x0, y0), (x1, y1) in zip(px, px[1:] or px):
            n = max(1, int(math.hypot(x1 - x0, y1 - y0) / step))
            for i in range(n + 1):
                x, y = x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n
                self.d.ellipse((x - r, y - r, x + r, y + r), fill=col)

    def curve(self, p0, p1, p2, w, col, n=40):
        pts = []
        for i in range(n + 1):
            t = i / n
            x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0]
            y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1]
            pts.append((x, y))
        self.stroke(pts, w, col)

    def ellipse(self, cx, cy, rx, ry, col):
        self.d.ellipse((*P(cx - rx, cy - ry), *P(cx + rx, cy + ry)), fill=col)

    def poly(self, pts, col):
        self.d.polygon([P(*p) for p in pts], fill=col)

    # --- features --------------------------------------------------------
    def eyes(self, kind="oval", look=(0, 0), squash=1.0):
        st = self.st
        col = st["eye"]
        for side in (-1, 1):
            cx, cy = 0.5 + side * 0.135 + look[0], 0.42 + look[1]
            if kind == "oval":
                self.ellipse(cx, cy, 0.040, 0.072 * squash, col)
                if st["highlight"]:
                    self.ellipse(cx - 0.012, cy - 0.030 * squash, 0.013, 0.017, "#ffffff")
            elif kind == "wide":  # surprised: bigger, rounder
                self.ellipse(cx, cy - 0.01, 0.052, 0.080, col)
                if st["highlight"]:
                    self.ellipse(cx - 0.016, cy - 0.04, 0.016, 0.020, "#ffffff")
            elif kind == "pin":  # shocked: white eyes with tiny pupils
                self.ellipse(cx, cy - 0.01, 0.068, 0.085, col)
                self.ellipse(cx, cy - 0.01, 0.056, 0.073, "#ffffff")
                self.ellipse(cx, cy - 0.005, 0.016, 0.020, col)
            elif kind == "half":  # tired / disappointed: lids down
                self.ellipse(cx, cy + 0.02, 0.040, 0.046, col)
                self.poly([(cx - 0.06, cy - 0.06), (cx + 0.06, cy - 0.06), (cx + 0.06, cy + 0.012), (cx - 0.06, cy + 0.012)], (0, 0, 0, 0))
                self.d.rectangle((*P(cx - 0.06, cy - 0.07), *P(cx + 0.06, cy + 0.008)), fill=(0, 0, 0, 0))
                self.stroke([(cx - 0.048, cy + 0.010), (cx + 0.048, cy + 0.010)], 0.016, col)
            elif kind == "happy":  # closed ^ ^
                self.curve((cx - 0.05, cy + 0.02), (cx, cy - 0.06), (cx + 0.05, cy + 0.02), 0.024, col)
            elif kind == "closed":  # blink
                self.curve((cx - 0.05, cy + 0.005), (cx, cy + 0.03), (cx + 0.05, cy + 0.005), 0.020, col)
            elif kind == "squint":  # angry/smug narrowed
                self.ellipse(cx, cy + 0.01, 0.040, 0.050, col)
                if st["highlight"]:
                    self.ellipse(cx - 0.012, cy - 0.01, 0.011, 0.013, "#ffffff")
            if st["lashes"] and kind in ("oval", "wide", "squint", "half"):
                ox = cx + side * 0.036
                self.curve((ox, cy - 0.045), (ox + side * 0.02, cy - 0.06), (ox + side * 0.034, cy - 0.055), 0.012, col)

    def brows(self, angle=0.0, lift=0.0, asym=0.0, frown=False):
        st = self.st
        if not st.get("brow"):
            return
        for side in (-1, 1):
            cx, cy = 0.5 + side * 0.135, 0.315 - lift - (asym if side > 0 else 0)
            a = math.radians(angle) * side      # positive angle = inner ends DOWN (angry)
            dx, dy = 0.055 * math.cos(a), 0.055 * math.sin(a)
            inner = (cx - side * dx, cy + dy)
            outer = (cx + side * dx, cy - dy)
            mid = ((inner[0] + outer[0]) / 2, (inner[1] + outer[1]) / 2 - (0.0 if frown else 0.012))
            self.curve(inner, mid, outer, st["brow_w"], st["brow"])

    def mouth(self, kind):
        col = self.st.get("mouth", self.st["eye"])
        y = 0.64
        if kind == "smile":
            self.curve((0.40, y - 0.02), (0.50, y + 0.06), (0.60, y - 0.02), 0.022, col)
        elif kind == "flat":
            self.curve((0.43, y + 0.01), (0.50, y + 0.016), (0.57, y + 0.01), 0.020, col)
        elif kind == "grin":
            ts = [i / 30 for i in range(31)]
            self.poly([(0.385 + 0.23 * t, y - 0.03 + 0.12 * math.sin(math.pi * t)) for t in ts], col)
            teeth = [(0.40 + 0.20 * t, y - 0.022 + 0.035 * math.sin(math.pi * t)) for t in ts]
            self.poly([(0.40, y - 0.022)] + teeth + [(0.60, y - 0.022)], "#ffffff")
            self.ellipse(0.5, y + 0.055, 0.04, 0.022, "#c4505c")
        elif kind == "o":
            self.ellipse(0.5, y + 0.02, 0.032, 0.042, col)
            self.ellipse(0.5, y + 0.03, 0.018, 0.022, "#7a2630")
        elif kind == "big_o":
            self.ellipse(0.5, y + 0.035, 0.060, 0.085, col)
            self.ellipse(0.5, y + 0.065, 0.038, 0.040, "#9c3340")
        elif kind == "frown":
            self.curve((0.42, y + 0.04), (0.50, y - 0.025), (0.58, y + 0.04), 0.022, col)
        elif kind == "wavy":
            self.stroke([(0.40 + 0.2 * t / 16, y + 0.012 * math.sin(t * math.pi / 2)) for t in range(17)], 0.016, col)
        elif kind == "smirk":
            self.curve((0.44, y + 0.012), (0.53, y + 0.025), (0.60, y - 0.025), 0.020, col)
        elif kind == "laugh":
            pts = [(0.38 + 0.24 * t, y - 0.03 + 0.15 * math.sin(math.pi * t)) for t in [i / 24 for i in range(25)]]
            self.poly(pts, col)
            self.ellipse(0.5, y + 0.075, 0.045, 0.03, "#c4505c")
        elif kind == "talk":
            self.ellipse(0.5, y + 0.02, 0.05, 0.04, col)
            self.ellipse(0.5, y + 0.04, 0.03, 0.015, "#a63a46")
        elif kind == "squiggle":
            self.stroke([(0.43 + 0.14 * t / 12, y + 0.01 + 0.014 * math.sin(t * 1.3) + 0.004 * t) for t in range(13)], 0.016, col)
        elif kind == "teeth":
            self.poly([(0.40, y - 0.02), (0.60, y - 0.02), (0.60, y + 0.04), (0.40, y + 0.04)], col)
            self.poly([(0.41, y - 0.01), (0.59, y - 0.01), (0.59, y + 0.03), (0.41, y + 0.03)], "#ffffff")
            self.stroke([(0.41, y + 0.01), (0.59, y + 0.01)], 0.006, col)

    def blush(self, amount):
        if amount <= 0:
            return
        layer = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        for side in (-1, 1):
            cx, cy = 0.5 + side * 0.20, 0.55
            d.ellipse((*P(cx - 0.06, cy - 0.03), *P(cx + 0.06, cy + 0.03)), fill=(235, 110, 120, int(255 * amount)))
        layer = layer.filter(ImageFilter.GaussianBlur(C * 0.012))
        self.img.alpha_composite(layer)

    def sweat(self):
        self.poly([(0.74, 0.28), (0.715, 0.345), (0.765, 0.345)], "#8fd0ff")
        self.ellipse(0.74, 0.35, 0.026, 0.028, "#8fd0ff")
        self.ellipse(0.733, 0.343, 0.008, 0.009, "#ffffff")

    def stubble(self, col):
        layer = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        d.ellipse((*P(0.30, 0.56), *P(0.70, 0.86)), fill=col)
        d.ellipse((*P(0.40, 0.60), *P(0.60, 0.70)), fill=(0, 0, 0, 0))
        layer = layer.filter(ImageFilter.GaussianBlur(C * 0.02))
        self.img.alpha_composite(layer)


CALM = {"neutral", "smile", "grin", "talk", "blink", "laugh"}


def draw_expression(st, name):
    if st.get("brow_mode") == "emotive" and name in CALM:
        st = dict(st, brow=None)
    p = Painter(st)
    b = st.get("blush", 0.0)
    if st.get("mask"):
        # eye mask band behind the eyes, with small ties at the sides
        p.d.rounded_rectangle((*P(0.22, 0.33), *P(0.78, 0.51)), radius=int(0.07 * C), fill=st["mask"])
        p.poly([(0.22, 0.40), (0.15, 0.36), (0.16, 0.45)], st["mask"])
        p.poly([(0.78, 0.40), (0.85, 0.36), (0.84, 0.45)], st["mask"])
    if st.get("stubble"):
        r, g, bb = Image.new("RGB", (1, 1), st["stubble"]).getpixel((0, 0))
        p.stubble((r, g, bb, 70))
    if name == "neutral":
        p.blush(b * 0.6); p.brows(); p.eyes("oval"); p.mouth("flat")
    elif name == "smile":
        p.blush(b); p.brows(lift=0.008); p.eyes("oval"); p.mouth("smile")
    elif name == "grin":
        p.blush(b); p.brows(lift=0.012); p.eyes("oval"); p.mouth("grin")
    elif name == "surprised":
        p.blush(b * 0.5); p.brows(lift=0.045, angle=-8); p.eyes("wide"); p.mouth("o")
    elif name == "shocked":
        p.brows(lift=0.06, angle=-12); p.eyes("pin"); p.mouth("big_o")
    elif name == "angry":
        p.brows(angle=22, lift=-0.01, frown=True); p.eyes("squint"); p.mouth("teeth")
    elif name == "sad":
        p.brows(angle=-20, lift=0.01, frown=True); p.eyes("oval", look=(0, 0.01), squash=0.9); p.mouth("frown")
    elif name == "disappointed":
        p.brows(angle=-8); p.eyes("half"); p.mouth("flat")
    elif name == "embarrassed":
        p.blush(max(0.6, b + 0.4)); p.brows(angle=-14, lift=0.02); p.eyes("oval", look=(0.02, 0.01)); p.mouth("wavy"); p.sweat()
    elif name == "scared":
        p.brows(angle=-22, lift=0.04, frown=True); p.eyes("wide"); p.mouth("wavy"); p.sweat()
    elif name == "tired":
        p.brows(angle=-6, lift=-0.005); p.eyes("half"); p.mouth("frown")
    elif name == "smug":
        p.blush(b * 0.5); p.brows(angle=10, asym=0.03); p.eyes("squint"); p.mouth("smirk")
    elif name == "laugh":
        p.blush(b + 0.2); p.brows(lift=0.02); p.eyes("happy"); p.mouth("laugh")
    elif name == "talk":
        p.blush(b * 0.6); p.brows(lift=0.006); p.eyes("oval"); p.mouth("talk")
    elif name == "blink":
        p.blush(b * 0.6); p.brows(); p.eyes("closed"); p.mouth("flat")
    elif name == "confused":
        p.brows(asym=0.045, angle=6); p.eyes("oval", look=(-0.01, 0)); p.mouth("squiggle")
    img = p.img
    k = st.get("feature_scale", 1.0)
    if k != 1.0:
        # scale every feature toward the pivot (keeps blush/sweat placement proportional)
        px, py = st.get("pivot", [0.5, 0.5])
        small = img.resize((int(C * k), int(C * k)), Image.LANCZOS)
        img = Image.new("RGBA", (C, C), (0, 0, 0, 0))
        img.alpha_composite(small, (int(px * C * (1 - k)), int(py * C * (1 - k))))
    return img.resize((CELL, CELL), Image.LANCZOS)


def atlas(style, out):
    st = dict(PRESETS["classic_m"])
    st.update(style)
    img = Image.new("RGBA", (CELL * 4, CELL * 4), (0, 0, 0, 0))
    for i, name in enumerate(EXPRESSIONS):
        img.paste(draw_expression(st, name), ((i % 4) * CELL, (i // 4) * CELL))
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    return out


if __name__ == "__main__":
    if sys.argv[1] == "--all":
        d = Path(sys.argv[2])
        d.mkdir(parents=True, exist_ok=True)
        for k, v in PRESETS.items():
            atlas(v, d / f"face_{k}.png")
        (d / "EXPRESSIONS.json").write_text(json.dumps({"cells": "4x4, row 0 = top", "order": EXPRESSIONS}, indent=1))
    else:
        s = sys.argv[1]
        st = PRESETS[s] if s in PRESETS else json.loads(Path(s).read_text())
        atlas(st, sys.argv[2])
