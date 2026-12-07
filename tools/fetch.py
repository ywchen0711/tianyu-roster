"""Download each character's PixelLab ZIP into raw/<id>/ (raw/ is not committed).

roster.json holds every character's PixelLab id as "pixellab". Run: python tools/fetch.py [id ...]
"""
import io
import json
import shutil
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "raw"


def fetch(cid, pid):
    url = f"https://api.pixellab.ai/mcp/characters/{pid}/download"
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=120) as r:
                data = r.read()
            break
        except Exception as e:  # 423 while generating, 503 when storage is busy
            print(f"  {cid}: {e}, retrying")
            time.sleep(15)
    else:
        print(f"  {cid}: gave up")
        return
    dest = RAW / cid
    if dest.exists():
        shutil.rmtree(dest)
    zipfile.ZipFile(io.BytesIO(data)).extractall(dest)
    print(f"{cid}: {len(data) // 1024} KB")


def main():
    roster = json.loads((ROOT / "roster.json").read_text(encoding="utf-8"))
    only = set(sys.argv[1:])
    for ch in roster["characters"]:
        if ch.get("pixellab") and (not only or ch["id"] in only):
            fetch(ch["id"], ch["pixellab"])


if __name__ == "__main__":
    main()
