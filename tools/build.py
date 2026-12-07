"""Pack the PixelLab exports into the sheets the viewer and games load.

Input (made by tools/fetch.py):
  raw/<id>/<state>/animations/<anim>/west/frame_000.png

For every character in roster.json that has frames, writes:
  assets/chars/<id>.png      sprite sheet, one row per animation, facing WEST (left)
  assets/chars/<id>_n.png    normal map for Phaser Light2D (opengl: green up)
  assets/chars/<id>_e.png    the same sheet facing EAST (mirrored)
  assets/chars/<id>_e_n.png  its normal map (red channel flipped)
  assets/roster.json         everything the viewer needs: names, factions, rows, frame counts, move names

Normal maps are computed here from each frame: a dome from the silhouette (distance to the edge) plus the
art's own light and dark as small bumps, so the low sun and qi flashes shade the figure.

Run from the repo root: python tools/build.py
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"
OUT = ROOT / "assets"
CHARS = OUT / "chars"
CELL = 80          # every frame is centred in a CELL x CELL cell; v3 animations of a 48px figure come back ~64-84px
BASE_ANIMS = ["idle", "walk", "attack"]
TAIL_ANIMS = ["guard", "hurt", "death", "victory"]


def frames_for(cid, anim):
    hits = sorted((RAW / cid).glob(f"*/animations/{anim}/west/frame_*.png"))
    return [Image.open(p).convert("RGBA") for p in hits]


def normal_map(img):
    a = np.asarray(img, dtype=np.float32) / 255.0
    alpha = a[..., 3] > 0.05
    if not alpha.any():
        return Image.new("RGBA", img.size, (128, 128, 255, 0))
    dist = ndimage.distance_transform_edt(alpha)
    dome = np.sqrt(np.clip(dist, 0, 7) / 7.0)                 # round body, flat-ish inside
    lum = (0.3 * a[..., 0] + 0.59 * a[..., 1] + 0.11 * a[..., 2])
    detail = ndimage.gaussian_filter(lum, 0.7) * alpha
    h = ndimage.gaussian_filter(dome, 1.0) * 2.2 + detail * 1.4
    gy, gx = np.gradient(h)
    nx, ny, nz = -gx, gy, np.ones_like(h)                       # opengl: +y up (image rows go down)
    n = np.sqrt(nx * nx + ny * ny + nz * nz)
    rgb = np.stack([nx / n, ny / n, nz / n], -1) * 0.5 + 0.5
    out = np.zeros(a.shape, dtype=np.uint8)
    out[..., :3] = (rgb * 255).astype(np.uint8)
    out[..., 3] = (alpha * 255).astype(np.uint8)
    out[~alpha, :3] = (128, 128, 255)
    return Image.fromarray(out, "RGBA")


def fit(img):
    """Centre a frame in a CELL cell, keeping the feet line: frames share the canvas, so centre by canvas."""
    if img.width > CELL or img.height > CELL:
        box = img.getbbox() or (0, 0, img.width, img.height)
        cx = (box[0] + box[2]) // 2
        cy = (box[1] + box[3]) // 2
        left = max(0, min(img.width - CELL, cx - CELL // 2))
        top = max(0, min(img.height - CELL, cy - CELL // 2))
        img = img.crop((left, top, left + min(CELL, img.width), top + min(CELL, img.height)))
    cell = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    cell.paste(img, ((CELL - img.width) // 2, (CELL - img.height) // 2))
    return cell


def build(ch):
    cid = ch["id"]
    order = BASE_ANIMS + [m["key"] for m in ch["moves"]] + TAIL_ANIMS
    rows = []
    amap = ch.get("animmap", {})
    for anim in order:
        fr = frames_for(cid, amap.get(anim, anim))
        if fr:
            rows.append((anim, fr))
    if not rows:
        return None
    cols = max(len(f) for _, f in rows)
    sheet = Image.new("RGBA", (cols * CELL, len(rows) * CELL), (0, 0, 0, 0))
    nsheet = Image.new("RGBA", sheet.size, (128, 128, 255, 0))
    anims = {}
    for r, (anim, fr) in enumerate(rows):
        for c, f in enumerate(fr):
            cell = fit(f)
            sheet.paste(cell, (c * CELL, r * CELL))
            nsheet.paste(normal_map(cell), (c * CELL, r * CELL))
        anims[anim] = {"row": r, "frames": len(fr)}
    sheet.save(CHARS / f"{cid}.png", optimize=True)
    nsheet.save(CHARS / f"{cid}_n.png", optimize=True)
    # east-facing copy: flip each cell in place, and the normal's x with it
    east = Image.new("RGBA", sheet.size, (0, 0, 0, 0))
    neast = Image.new("RGBA", sheet.size, (128, 128, 255, 0))
    for r in range(len(rows)):
        for c in range(cols):
            box = (c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL)
            east.paste(sheet.crop(box).transpose(Image.FLIP_LEFT_RIGHT), box[:2])
            n = np.asarray(nsheet.crop(box).transpose(Image.FLIP_LEFT_RIGHT)).copy()
            n[..., 0] = 255 - n[..., 0]
            neast.paste(Image.fromarray(n, "RGBA"), box[:2])
    east.save(CHARS / f"{cid}_e.png", optimize=True)
    neast.save(CHARS / f"{cid}_e_n.png", optimize=True)
    return {"columns": cols, "anims": anims}


def main():
    CHARS.mkdir(parents=True, exist_ok=True)
    roster = json.loads((ROOT / "roster.json").read_text(encoding="utf-8"))
    out = {"cell": CELL, "factions": roster["factions"], "characters": []}
    only = set(sys.argv[1:])
    prev = {}
    pj = OUT / "roster.json"
    if pj.exists():
        prev = {c["id"]: c for c in json.loads(pj.read_text(encoding="utf-8"))["characters"]}
    for ch in roster["characters"]:
        sheet = build(ch) if (not only or ch["id"] in only) else (prev.get(ch["id"], {}).get("sheet"))
        entry = {k: ch[k] for k in ("id", "name", "title", "faction", "tier", "look", "about") if k in ch}
        entry["moves"] = [{"key": m["key"], "name": m["name"], "fx": m.get("fx", "qi"), "color": m.get("color", "#ffd080"), **({"src": m["src"]} if m.get("src") else {})}
                          for m in ch["moves"]]
        entry["attack"] = ch.get("attack", "攻擊")
        if sheet:
            entry["sheet"] = sheet
            print(f"{ch['id']}: {len(sheet['anims'])} animations")
        out["characters"].append(entry)
    # one idle frame of everyone, for the list
    have = [c for c in out["characters"] if c.get("sheet")]
    tcols = 10
    thumbs = Image.new("RGBA", (tcols * CELL, max(1, (len(have) + tcols - 1) // tcols) * CELL), (0, 0, 0, 0))
    for i, c in enumerate(have):
        row = c["sheet"]["anims"].get("idle", {"row": 0})["row"]
        src = Image.open(CHARS / f"{c['id']}.png").crop((0, row * CELL, CELL, (row + 1) * CELL))
        thumbs.paste(src, ((i % tcols) * CELL, (i // tcols) * CELL))
        c["thumb"] = i
    thumbs.save(OUT / "thumbs.png", optimize=True)
    pj.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    done = sum(1 for c in out["characters"] if c.get("sheet"))
    print(f"wrote assets/roster.json: {done}/{len(out['characters'])} characters with sprites")


if __name__ == "__main__":
    main()
