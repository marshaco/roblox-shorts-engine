"""Add name labels under a cast sheet rendered by tools/itt/blender/cast_sheet.py (reads <sheet>.names.json)."""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

src = Path(sys.argv[1])
names = json.loads(src.with_suffix(".names.json").read_text())
im = Image.open(src).convert("RGB")
W, H = im.size
band = 70
out = Image.new("RGB", (W, H + band), im.getpixel((5, H - 5)))
out.paste(im, (0, 0))
d = ImageDraw.Draw(out)
f = ImageFont.truetype("C:/Windows/Fonts/arialbd.ttf", 30)
for i, n in enumerate(names):
    d.text(((i + 0.5) * W / len(names), H + band / 2 - 8), n, font=f, fill=(70, 74, 82), anchor="mm")
out.save(src.with_name(src.stem + "_labeled.png"))
print("labeled", src.with_name(src.stem + "_labeled.png"))
