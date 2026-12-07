"""List every character whose sheet is missing an animation it should have. Run after build.py."""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
R = json.loads((ROOT / "assets" / "roster.json").read_text(encoding="utf-8"))
bad = 0
for c in R["characters"]:
    want = ["idle", "walk", "attack"] + [m["key"] for m in c["moves"]] + ["guard", "hurt", "death", "victory"]
    have = c.get("sheet", {}).get("anims", {})
    miss = [a for a in want if a not in have]
    short = [a for a, v in have.items() if v["frames"] < 4]
    if miss or short:
        bad += 1
        print(f"{c['id']:16} missing {miss} short {short}")
print(f"{len(R['characters']) - bad}/{len(R['characters'])} complete")
