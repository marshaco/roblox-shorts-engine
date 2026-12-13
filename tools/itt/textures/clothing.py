"""Outfit texture generator (Roblox classic shirt + pants layout, see layout.py).

    python tools/itt/textures/clothing.py <outfit.json> <out.png>

Outfit JSON:
{
  "top":    {"kind": "tee|hoodie|zip_hoodie|parka|shirt|shirt_tie|suit|vest|work_shirt|uniform|tank|stripes",
             "color": "#hex", "color2": "#hex" (secondary: tie, vest lining, stripes), "sleeves": "short|long|none",
             "logo": {"text": "47", "color": "#hex", "bg": "#hex"} | {"shape": "bar", "color": "#hex"}},
  "bottom": {"kind": "jeans|trousers|shorts|skirt|cargo", "color": "#hex"},
  "shoes":  {"color": "#hex", "sole": "#hex"},
  "extras": ["belt", "lanyard", "badge", "hivis", "apron", "pocket_pen", "name_tag", "strap"],
  "flat": true                         (toy style: no noise/stitching, one-colour shoes, belt only if listed)
}
top extras (2026-12-13, after the style reference):
  "pattern": {"kind": "stripes|breton|knit|plaid|dots|floral", "color": "#hex", "color2": "#hex", "scale": 1.0}
  "rib": "#hex"      ribbed hem + cuffs in a contrast colour
  "trim": "#hex"     contrast band on the sleeve ends (jackets, uniforms)
Transparent pixels show the character's skin colour.
"""
import json
import math
import random
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, str(Path(__file__).parent))
import layout as L  # noqa: E402

FONT = "C:/Windows/Fonts/arialbd.ttf"


def hexrgb(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def shade(c, f):
    return tuple(max(0, min(255, int(v * f))) for v in c[:3]) + (c[3] if len(c) > 3 else 255,)


class Canvas:
    def __init__(self, seed=1):
        self.img = Image.new("RGBA", (L.W, L.H), (0, 0, 0, 0))
        self.d = ImageDraw.Draw(self.img)
        self.rng = random.Random(seed)
        self.flat = False   # toy style: no gradient, no stitching, single-colour shoes, no noise

    def fill(self, rect, col, v0=0.0, v1=1.0, grad=0.10):
        """Fill the vertical span [v0, v1] of rect with col + a soft top-light gradient."""
        if self.flat:
            grad = min(grad, 0.03)
        x, y, w, h = rect
        ya, yb = y + int(h * v0), y + int(math.ceil(h * v1))
        for yy in range(ya, yb):
            t = (yy - y) / max(1, h)
            self.d.line([(x, yy), (x + w - 1, yy)], fill=shade(col, 1.04 - grad * t))

    def rect(self, rect, fx0, fy0, fx1, fy1, col):
        x, y, w, h = rect
        self.d.rectangle((x + w * fx0, y + h * fy0, x + w * fx1, y + h * fy1), fill=col)

    def line(self, rect, pts, col, width):
        x, y, w, h = rect
        self.d.line([(x + w * a, y + h * b) for a, b in pts], fill=col, width=width, joint="curve")

    def poly(self, rect, pts, col):
        x, y, w, h = rect
        self.d.polygon([(x + w * a, y + h * b) for a, b in pts], fill=col)

    def ellipse(self, rect, cx, cy, rx, ry, col):
        x, y, w, h = rect
        self.d.ellipse((x + w * (cx - rx), y + h * (cy - ry), x + w * (cx + rx), y + h * (cy + ry)), fill=col)

    def text(self, rect, cx, cy, s, col, size):
        x, y, w, h = rect
        f = ImageFont.truetype(FONT, int(size))
        bb = self.d.textbbox((0, 0), s, font=f)
        self.d.text((x + w * cx - (bb[2] - bb[0]) / 2 - bb[0], y + h * cy - (bb[3] - bb[1]) / 2 - bb[1]), s, font=f, fill=col)

    def pattern(self, rect, kind, col, col2=None, v0=0.0, v1=1.0, scale=1.0, seed=0):
        """Graphic, flat repeat patterns (no photo texture), clipped to the vertical span [v0, v1] of rect."""
        x, y, w, h = rect
        if w <= 0 or h <= 0:
            return
        ya, yb = y + int(h * v0), y + int(math.ceil(h * v1))
        layer = Image.new("RGBA", (w, yb - ya), (0, 0, 0, 0))
        d = ImageDraw.Draw(layer)
        u = max(6, int(34 * scale))            # pattern unit in texture px (~0.2 stud)
        rng = random.Random(seed + x * 7 + y)
        if kind in ("stripes", "breton"):
            band = max(3, u // (3 if kind == "breton" else 2))
            for yy in range(-(ya - y) % (2 * band), yb - ya, 2 * band):
                d.rectangle((0, yy, w, yy + band - 1), fill=col)
        elif kind == "plaid":
            for xx in range(-(x % (2 * u)), w, 2 * u):
                d.rectangle((xx, 0, xx + u // 2, yb - ya), fill=col[:3] + (110,))
            for yy in range(-((ya - y) % (2 * u)), yb - ya, 2 * u):
                d.rectangle((0, yy, w, yy + u // 2), fill=col[:3] + (110,))
            if col2:
                for xx in range(-(x % (2 * u)) + u, w, 2 * u):
                    d.line((xx, 0, xx, yb - ya), fill=col2, width=2)
                for yy in range(-((ya - y) % (2 * u)) + u, yb - ya, 2 * u):
                    d.line((0, yy, w, yy), fill=col2, width=2)
        elif kind == "knit":
            # cable columns: chevrons stacked, plus purl lines between columns
            cw = max(8, int(u * 1.1))
            for xx in range(-(x % cw), w, cw):
                d.line((xx, 0, xx, yb - ya), fill=col, width=2)
                for yy in range(0, yb - ya + u, max(4, u // 2)):
                    d.line((xx + 3, yy, xx + cw // 2, yy + u // 3, xx + cw - 3, yy), fill=col, width=2)
        elif kind == "dots":
            r = max(2, u // 6)
            for j, yy in enumerate(range(0, yb - ya, u)):
                for xx in range((u // 2) * (j % 2), w, u):
                    d.ellipse((xx - r, yy - r, xx + r, yy + r), fill=col)
        elif kind == "floral":
            r = max(3, u // 4)
            for j, yy in enumerate(range(u // 2, yb - ya, int(u * 1.3))):
                for xx in range(int(u * 0.6) * (j % 2), w, int(u * 1.2)):
                    cx, cy = xx + rng.randint(-3, 3), yy + rng.randint(-3, 3)
                    for k in range(5):
                        a = k * 2 * math.pi / 5
                        d.ellipse((cx + math.cos(a) * r - r * 0.7, cy + math.sin(a) * r - r * 0.7, cx + math.cos(a) * r + r * 0.7, cy + math.sin(a) * r + r * 0.7), fill=col)
                    d.ellipse((cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45), fill=col2 or (250, 220, 120, 255))
        self.img.alpha_composite(layer, (x, ya))

    def rib(self, rect, v0, v1, col):
        """Ribbed band: base colour with fine vertical ribs."""
        x, y, w, h = rect
        self.rect(rect, 0, v0, 1, v1, col)
        for xx in range(x + 3, x + w, 6):
            self.d.line((xx, y + h * v0, xx, y + h * v1), fill=shade(col, 0.88), width=2)

    def seam(self, rect, pts, col, detail=False):
        """detail=True marks realism-only lines (stitching, folds): skipped in flat style."""
        if self.flat and detail:
            return
        self.line(rect, pts, shade(col, 0.86 if self.flat else 0.78), 3 if self.flat else 2)


def all_faces(block):
    return list(block.values())


def draw_top(c, top):
    kind = top.get("kind", "tee")
    col = hexrgb(top.get("color", "#d0d0d0"))
    col2 = hexrgb(top.get("color2", "#ffffff"))
    sleeves = top.get("sleeves", "short" if kind in ("tee", "tank", "stripes") else "long")
    T = L.SHIRT["torso"]
    for face in T.values():
        c.fill(face, col)
    # sleeves: arm column spans UpperArm (0-.463) LowerArm (.463-.882) Hand (.882-1)
    span = {"none": 0.0, "short": 0.30, "long": 0.88}[sleeves if kind != "tank" else "none"]
    for side in ("left", "right"):
        A = L.SHIRT[side]
        if span > 0:
            for k in ("front", "back", "inner", "outer"):
                c.fill(A[k], col, 0.0, span)
                # cuff
                c.rect(A[k], 0, span - 0.03, 1, span, shade(col, 0.82))
            c.fill(A["up"], col)
    pat = top.get("pattern")
    if pat:
        pc, pc2 = hexrgb(pat.get("color", "#ffffff")), (hexrgb(pat["color2"]) if pat.get("color2") else None)
        for face in T.values():
            c.pattern(face, pat["kind"], pc, pc2, scale=pat.get("scale", 1.0))
        if span > 0:
            for side in ("left", "right"):
                for k in ("front", "back", "inner", "outer", "up"):
                    c.pattern(L.SHIRT[side][k], pat["kind"], pc, pc2, 0.0, 1.0 if k == "up" else span, scale=pat.get("scale", 1.0))
    F, B = T["front"], T["back"]
    # common: collar shadow + hem
    for face in (T["front"], T["back"], T["left"], T["right"]):
        if top.get("rib"):
            c.rib(face, 0.90, 1.0, hexrgb(top["rib"]))
        else:
            c.rect(face, 0, 0.955, 1, 1, shade(col, 0.80))
    if (top.get("rib") or top.get("trim")) and span > 0:
        band = hexrgb(top.get("rib") or top.get("trim"))
        for side in ("left", "right"):
            for k in ("front", "back", "inner", "outer"):
                if top.get("rib"):
                    c.rib(L.SHIRT[side][k], span - 0.07, span, band)
                else:
                    c.rect(L.SHIRT[side][k], 0, span - 0.06, 1, span, band)
    if kind in ("tee", "stripes", "tank"):
        if kind == "stripes":
            for face in list(T.values()) + [L.SHIRT[s][k] for s in ("left", "right") for k in ("front", "back", "inner", "outer")]:
                for i in range(9):
                    c.rect(face, 0, i / 9 + 0.03, 1, i / 9 + 0.075, col2) if face[3] > 0 else None
        if kind == "tank":
            c.poly(F, [(0.0, 0.0), (0.28, 0.0), (0.22, 0.18), (0.0, 0.22)], (0, 0, 0, 0))
            c.poly(F, [(1.0, 0.0), (0.72, 0.0), (0.78, 0.18), (1.0, 0.22)], (0, 0, 0, 0))
        c.ellipse(F, 0.5, -0.02, 0.17, 0.08, shade(col, 0.72))
        c.ellipse(F, 0.5, -0.04, 0.15, 0.07, (0, 0, 0, 0))
    if kind in ("hoodie", "zip_hoodie", "parka"):
        dark = shade(col, 0.80)
        c.poly(F, [(0.22, 0.0), (0.5, 0.20), (0.78, 0.0)], dark)          # hood opening
        c.poly(F, [(0.27, 0.0), (0.5, 0.15), (0.73, 0.0)], shade(col, 0.62))
        c.poly(B, [(0.18, 0.0), (0.82, 0.0), (0.74, 0.34), (0.5, 0.40), (0.26, 0.34)], shade(col, 0.90))  # hood on the back
        c.seam(B, [(0.26, 0.34), (0.5, 0.40), (0.74, 0.34)], col)
        if kind == "hoodie":
            c.poly(F, [(0.26, 0.62), (0.74, 0.62), (0.82, 0.92), (0.18, 0.92)], shade(col, 0.93))  # kangaroo pocket
            c.seam(F, [(0.26, 0.62), (0.74, 0.62)], col)
            c.line(F, [(0.42, 0.14), (0.41, 0.40)], (245, 245, 245, 255), 5)                      # drawstrings
            c.line(F, [(0.58, 0.14), (0.59, 0.40)], (245, 245, 245, 255), 5)
        else:
            c.rect(F, 0.493, 0.12, 0.507, 0.96, shade(col, 0.55))                                 # zipper
            c.rect(F, 0.48, 0.12, 0.52, 0.17, (200, 200, 205, 255))
            c.poly(F, [(0.12, 0.60), (0.36, 0.60), (0.36, 0.66), (0.12, 0.66)], shade(col, 0.82))  # pocket flaps
            c.poly(F, [(0.64, 0.60), (0.88, 0.60), (0.88, 0.66), (0.64, 0.66)], shade(col, 0.82))
        if kind == "parka":
            for face in (F, B, T["left"], T["right"]):
                c.rect(face, 0, 0.42, 1, 0.435, shade(col, 0.86))                                 # quilting line
    if kind in ("shirt", "shirt_tie", "work_shirt", "uniform", "suit", "vest"):
        shirt_col = col if kind not in ("suit", "vest") else col2
        if kind in ("suit", "vest"):
            c.poly(F, [(0.30, 0.0), (0.70, 0.0), (0.58, 0.60), (0.42, 0.60)], shirt_col)          # shirt in the V
        c.poly(F, [(0.30, 0.0), (0.5, 0.13), (0.42, 0.20)], shade(shirt_col, 0.93))                  # collar
        c.poly(F, [(0.70, 0.0), (0.5, 0.13), (0.58, 0.20)], shade(shirt_col, 0.93))
        c.seam(F, [(0.30, 0.0), (0.42, 0.20), (0.5, 0.13), (0.58, 0.20), (0.70, 0.0)], shirt_col)
        if kind in ("shirt", "work_shirt", "uniform"):
            c.line(F, [(0.5, 0.13), (0.5, 0.97)], shade(col, 0.85), 3)
            for i in range(5):
                c.ellipse(F, 0.5, 0.22 + i * 0.16, 0.018, 0.015, shade(col, 0.70))
            c.rect(F, 0.16, 0.30, 0.36, 0.40, shade(col, 0.90))                                    # chest pocket
            c.seam(F, [(0.16, 0.30), (0.36, 0.30)], col)
        if kind in ("shirt_tie", "suit", "vest", "uniform") and "color2" in top or kind == "shirt_tie":
            tie = hexrgb(top.get("tie", top.get("color2", "#a82a2a"))) if kind != "uniform" else shade(col, 0.6)
            if kind != "uniform":
                c.poly(F, [(0.46, 0.14), (0.54, 0.14), (0.52, 0.20), (0.48, 0.20)], tie)
                c.poly(F, [(0.48, 0.20), (0.52, 0.20), (0.57, 0.62), (0.5, 0.70), (0.43, 0.62)], tie)
        if kind == "suit":
            c.seam(F, [(0.42, 0.60), (0.5, 0.97)], col)
            for i in range(2):
                c.ellipse(F, 0.56, 0.68 + i * 0.12, 0.018, 0.015, shade(col, 0.6))
            c.rect(F, 0.70, 0.66, 0.90, 0.70, shade(col, 0.8))
        if kind == "vest":
            # sleeves are the shirt colour, the torso sides/back are the vest
            for side in ("left", "right"):
                for k in ("front", "back", "inner", "outer"):
                    c.fill(L.SHIRT[side][k], col2, 0.0, span)
                c.fill(L.SHIRT[side]["up"], col2)
            for i in range(3):
                c.ellipse(F, 0.56, 0.66 + i * 0.1, 0.016, 0.014, shade(col, 0.6))


def draw_bottom(c, bottom, shoes, extras):
    kind = bottom.get("kind", "jeans")
    col = hexrgb(bottom.get("color", "#3b4a6b" if kind == "jeans" else "#3a3f4a"))
    T = L.PANTS["torso"]
    # waistband area of the pants torso (LowerTorso reads its bottom 20 %)
    for face in T.values():
        c.fill(face, col, 0.0, 1.0)
    shoe = hexrgb(shoes.get("color", "#2b2b2e"))
    sole = hexrgb(shoes.get("sole", "#f0f0f0"))
    leg_end = {"shorts": 0.40, "skirt": 0.34}.get(kind, 0.895)
    for side in ("left", "right"):
        Lg = L.PANTS[side]
        for k in ("front", "back", "inner", "outer"):
            c.fill(Lg[k], col, 0.0, leg_end)
            if kind == "jeans":
                c.seam(Lg[k], [(0.5 if k in ("inner", "outer") else 0.08, 0.02), (0.5 if k in ("inner", "outer") else 0.08, leg_end)], col, detail=True)
            if not c.flat:
                c.rect(Lg[k], 0, leg_end - 0.025, 1, leg_end, shade(col, 0.85))
            c.fill(Lg[k], shoe, 0.895, 1.0, grad=0.0)
            if not c.flat:
                c.rect(Lg[k], 0, 0.975, 1, 1.0, sole)
            if kind == "cargo" and k == "outer":
                c.rect(Lg[k], 0.15, 0.36, 0.85, 0.52, shade(col, 0.9))
        c.fill(Lg["up"], col)
        c.fill(Lg["down"], shoe if c.flat else sole, grad=0.0)
    F = T["front"]
    # belt band on the LowerTorso strip
    if "belt" in extras or (not c.flat and kind in ("jeans", "trousers", "cargo")):
        for face in (T["front"], T["back"], T["left"], T["right"]):
            c.rect(face, 0, 0.80, 1, 0.86, (38, 32, 30, 255))
        c.rect(F, 0.44, 0.795, 0.56, 0.865, (196, 170, 90, 255))
    if kind == "jeans":
        c.seam(F, [(0.5, 0.86), (0.5, 1.0)], col, detail=True)
        c.seam(F, [(0.10, 0.87), (0.28, 0.99)], col, detail=True)
        c.seam(F, [(0.90, 0.87), (0.72, 0.99)], col, detail=True)


def draw_logo(c, top):
    F = L.SHIRT["torso"]["front"]
    logo = top.get("logo")
    if logo:
        if "text" in logo:
            if logo.get("bg"):
                c.rect(F, 0.60, 0.24, 0.86, 0.38, hexrgb(logo["bg"]))
                c.text(F, 0.73, 0.31, logo["text"], hexrgb(logo.get("color", "#222222")), F[3] * 0.11)
            else:
                c.text(F, 0.5, 0.42, logo["text"], hexrgb(logo.get("color", "#ffffff")), F[3] * 0.24)
        elif logo.get("shape") == "bar":
            lc = hexrgb(logo.get("color", "#c8352e"))
            c.rect(F, 0.30, 0.36, 0.70, 0.43, lc)
            c.rect(F, 0.38, 0.47, 0.62, 0.52, lc)


def draw_extras(c, extras, top):
    F = L.SHIRT["torso"]["front"]
    B = L.SHIRT["torso"]["back"]
    if "hivis" in extras:
        hv = (250, 120, 30, 255)
        for face in (F, B, L.SHIRT["torso"]["left"], L.SHIRT["torso"]["right"]):
            c.rect(face, 0, 0.0, 1, 0.96, hv) if face is not F else None
        c.poly(F, [(0.0, 0.0), (0.36, 0.0), (0.36, 0.96), (0.0, 0.96)], hv)
        c.poly(F, [(0.64, 0.0), (1.0, 0.0), (1.0, 0.96), (0.64, 0.96)], hv)
        for face in (F, B):
            c.rect(face, 0, 0.62, 1, 0.68, (225, 230, 225, 255))
            c.rect(face, 0, 0.74, 1, 0.80, (225, 230, 225, 255))
    if "lanyard" in extras:
        c.line(F, [(0.30, 0.0), (0.46, 0.42)], (40, 70, 160, 255), 5)
        c.line(F, [(0.70, 0.0), (0.54, 0.42)], (40, 70, 160, 255), 5)
        c.rect(F, 0.42, 0.42, 0.58, 0.58, (245, 245, 245, 255))
        c.rect(F, 0.445, 0.45, 0.555, 0.49, (60, 120, 200, 255))
    if "strap" in extras:
        # cross-body bag / backpack strap: left shoulder to right hip on the front, mirrored on the back
        sc = (60, 52, 48, 255)
        c.line(F, [(0.20, 0.0), (0.86, 0.95)], sc, 16)
        c.line(B, [(0.80, 0.0), (0.14, 0.95)], sc, 16)
    if "badge" in extras:
        c.poly(F, [(0.24, 0.26), (0.34, 0.26), (0.36, 0.33), (0.29, 0.40), (0.22, 0.33)], (230, 190, 70, 255))
    if "apron" in extras:
        ap = hexrgb(top.get("apron", "#2f6b46"))
        c.poly(F, [(0.18, 0.18), (0.82, 0.18), (0.86, 1.0), (0.14, 1.0)], ap)
    if "name_tag" in extras:
        c.rect(F, 0.60, 0.26, 0.84, 0.34, (245, 245, 240, 255))


def fabric_noise(img, amount=7, seed=3):
    rng = random.Random(seed)
    noise = Image.effect_noise((L.W, L.H), 40).convert("L").filter(ImageFilter.GaussianBlur(0.6))
    r, g, b, a = img.split()
    from PIL import ImageChops
    n = noise.point(lambda v: int((v - 128) * amount / 64 + 128))
    def add(ch):
        return ImageChops.add(ch, n, 1.0, -128)
    return Image.merge("RGBA", (add(r), add(g), add(b), a))


def pad_edges(img, px=6):
    """Bleed opaque colours a few pixels into transparent neighbours so bevelled edges never sample skin.
    Only grows into pixels that touch the template border region (alpha 0); interior skin areas shrink by px."""
    import numpy as np
    a = np.array(img).astype(np.int32)
    for _ in range(px):
        alpha = a[..., 3] > 0
        grow = np.zeros_like(a)
        cnt = np.zeros(alpha.shape, np.int32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(np.roll(a, dy, 0), dx, 1)
            sa = np.roll(np.roll(alpha, dy, 0), dx, 1)
            m = (~alpha) & sa
            grow[m] += sh[m]
            cnt[m] += 1
        m = cnt > 0
        a[m] = grow[m] // cnt[m][:, None]
        a[m, 3] = 255
    return Image.fromarray(a.astype(np.uint8), "RGBA")


def build(outfit, out):
    c = Canvas(outfit.get("seed", 1))
    c.flat = outfit.get("flat", False)
    extras = outfit.get("extras", [])
    draw_bottom(c, outfit.get("bottom", {}), outfit.get("shoes", {}), extras)
    draw_top(c, outfit.get("top", {}))
    draw_extras(c, extras, outfit.get("top", {}))
    draw_logo(c, outfit.get("top", {}))
    img = c.img if c.flat else fabric_noise(c.img)
    img = pad_edges(img, 6)
    Path(out).parent.mkdir(parents=True, exist_ok=True)
    img.save(out)


if __name__ == "__main__":
    build(json.loads(Path(sys.argv[1]).read_text()), sys.argv[2])
