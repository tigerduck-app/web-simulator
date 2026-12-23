# /// script
# dependencies = ["pillow", "numpy"]
# ///
"""Says how far each text, icon and control of the app's shot lies from its place in the simulator's.

    uv run --quiet fidelity/align.py zh-light home [--all]

Prints label, dx and dy in points (positive: the simulator draws it too far right or down) and what
still differs at that offset. Without --all, only what is off or differs.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CACHE = Path(__file__).resolve().parents[1] / ".cache"
variant, screen = sys.argv[1:3]
version = (CACHE / "reference/version").read_text().strip()
base = CACHE / "reference" / version / variant / screen


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.int16)


app, web = load(f"{base}.png"), load(CACHE / f"shots/{variant}/{screen}.png")
REACH = 30  # 10 pt
seen = set()
for element in json.loads(Path(f"{base}.json").read_text()):
    if element["kind"] not in ("text", "image", "header", "button", "field"):
        continue
    x, y, w, h = element["frame"]
    label = element["label"].replace("\n", " ")[:34]
    if (key := (label, round(x), round(y))) in seen or not 4 < h < 70 or not 4 < w < 380 or y < 62:
        continue
    seen.add(key)
    left, top = max(REACH, round(x * 3) - 2), max(REACH, round(y * 3) - 2)
    right, bottom = min(1206 - REACH, round((x + w) * 3) + 2), min(2622 - REACH, round((y + h) * 3) + 2)
    if right - left < 8 or bottom - top < 8:
        continue
    piece = app[top:bottom:2, left:right:2].astype(np.int32)
    if piece.std() < 3:
        continue
    best = None
    for dy in range(-REACH, REACH + 1):
        for dx in range(-REACH, REACH + 1):
            if best is not None and abs(dx) + abs(dy) > 36:
                continue
            other = web[top + dy : bottom + dy : 2, left + dx : right + dx : 2]
            score = np.abs(piece - other).mean() + 0.01 * (abs(dx) + abs(dy))
            if best is None or score < best[0]:
                best = (score, dx, dy)
    score, dx, dy = best
    if "--all" in sys.argv or abs(dx) > 1 or abs(dy) > 1 or score > 6:
        print(f"{element['kind']:7}{label:36} at {x:6.1f},{y:6.1f} {w:6.1f}x{h:<6.1f} dx {dx / 3:+5.2f} dy {dy / 3:+5.2f}  left {score:5.1f}")
