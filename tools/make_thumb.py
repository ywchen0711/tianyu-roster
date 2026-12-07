"""Draw thumb.jpg (960x540) for the Pixel Playground lobby: the dusk backdrop, a row of characters, the title.

Run after build.py: python tools/make_thumb.py [id ...]   (the ids to line up, left to right)
"""
import json
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
R = json.loads((ROOT / "assets" / "roster.json").read_text(encoding="utf-8"))
CELL = R["cell"]
FONT = "C:/Windows/Fonts/msjhbd.ttc"


def idle(cid, east=False):
    c = next(c for c in R["characters"] if c["id"] == cid)
    row = c["sheet"]["anims"]["idle"]["row"]
    sheet = Image.open(ROOT / "assets" / "chars" / f"{cid}{'_e' if east else ''}.png")
    return sheet.crop((0, row * CELL, CELL, (row + 1) * CELL))


def main():
    ids = sys.argv[1:] or ["sancaigong", "mokong", "liangjuanshu", "shanchuanzhifu", "zhenfo"]
    bg = Image.open(ROOT / "assets" / "bg.png").convert("RGB")
    W, H = 960, 540
    scale = max(W / bg.width, H / bg.height)
    bg = bg.resize((round(bg.width * scale), round(bg.height * scale)), Image.NEAREST)
    bg = bg.crop(((bg.width - W) // 2, bg.height - H, (bg.width - W) // 2 + W, bg.height))
    img = bg.convert("RGBA")
    shade = Image.new("RGBA", (W, H), (10, 5, 12, 70))
    img.alpha_composite(shade)
    n = len(ids)
    s = 3 if n > 5 else 4
    step = W // (n + 1)
    for i, cid in enumerate(ids):
        fig = idle(cid, east=i < n // 2).resize((CELL * s, CELL * s), Image.NEAREST)
        x = step * (i + 1) - fig.width // 2
        y = H - 40 - fig.height
        sh = Image.new("RGBA", fig.size, (0, 0, 0, 0))
        ImageDraw.Draw(sh).ellipse((fig.width * 0.3, fig.height - 30 - 4 * s, fig.width * 0.7, fig.height - 30 + 4 * s), fill=(0, 0, 0, 110))
        img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(4)), (x, y))
        img.alpha_composite(fig, (x, y))
    d = ImageDraw.Draw(img)
    band = Image.new("RGBA", (W, 120), (12, 6, 8, 170))
    img.alpha_composite(band, (0, 28))
    d = ImageDraw.Draw(img)
    f1 = ImageFont.truetype(FONT, 72)
    f2 = ImageFont.truetype(FONT, 28)
    t = "天宇點將錄"
    tw = d.textlength(t, font=f1)
    d.text(((W - tw) / 2 - 60, 46), t, font=f1, fill=(248, 222, 170), stroke_width=4, stroke_fill=(60, 14, 18))
    d.text(((W + tw) / 2 - 40, 82), "像素譜", font=f2, fill=(220, 170, 90))
    img.convert("RGB").save(ROOT / "thumb.jpg", quality=88)
    print("wrote thumb.jpg")


if __name__ == "__main__":
    main()
