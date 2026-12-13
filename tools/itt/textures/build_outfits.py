"""Render every character spec's outfit texture: assets/characters/**/<id>.json -> clothing/<id>_outfit.png"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import clothing
root = Path(__file__).resolve().parents[3] / "assets" / "characters"
only = set(sys.argv[1:])
for spec in sorted(root.glob("*/*.json")):
    if spec.parent.name in ("rigs", "faces", "clothing", "hair"):
        continue
    s = json.loads(spec.read_text())
    if "outfit" not in s or (only and s["id"] not in only):
        continue
    out = root / "clothing" / f"{s['id']}_outfit.png"
    clothing.build(s["outfit"], out)
    print("outfit", s["id"])
