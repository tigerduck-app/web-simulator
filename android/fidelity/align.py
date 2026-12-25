# How far each text of a screen lies from the app's, in pixels of the reference device, a third of a dp:
# uv run --quiet --no-project --with pillow --with numpy android/fidelity/align.py <variant> <screen>
# It moves the simulator's picture under each text of the app's until the two differ the least.
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CACHE = Path(__file__).parents[2] / ".cache/android"
REACH = 9
variant, screen = sys.argv[1:3]
version = (CACHE / "reference/version").read_text().strip()
app, web = (np.asarray(Image.open(CACHE / folder / variant / f"{screen}.png").convert("RGB"), dtype=np.int16) for folder in (f"reference/{version}", "shots"))
seen = set()
for element in json.loads((CACHE / f"reference/{version}" / variant / f"{screen}.json").read_text()):
    x, y, w, h = (round(side * 3) for side in element["frame"])
    if element["kind"] != "text" or (x, y) in seen or w > 1000 or min(x, y) <= REACH or y + h + REACH + 1 > app.shape[0] or x + w + REACH + 1 > app.shape[1]:
        continue
    seen.add((x, y))
    wanted = app[y:y + h, x:x + w]
    if not wanted.std():
        continue
    def off(dx, dy):
        """How much differs once the simulator's text went so far; between two pixels it is a mix of both."""
        (ix, fx), (iy, fy) = divmod(dx, 1), divmod(dy, 1)
        part = web[y - int(iy) - 1:y - int(iy) + h, x - int(ix) - 1:x - int(ix) + w].astype(float)
        part = part[1:] * (1 - fy) + part[:-1] * fy
        return np.abs(wanted - (part[:, 1:] * (1 - fx) + part[:, :-1] * fx)).mean()

    whole = min(((dx, dy) for dy in range(-REACH + 1, REACH) for dx in range(-REACH + 1, REACH)), key=lambda at: off(*at))
    quarters = [step / 4 for step in range(-3, 4)]
    dx, dy = min(((whole[0] + a, whole[1] + b) for a in quarters for b in quarters), key=lambda at: off(*at))
    print(f"{dx:+5.2f} {dy:+5.2f}  {off(0, 0):5.1f} -> {off(dx, dy):4.1f}  {x / 3:7.2f},{y / 3:7.2f}  {element['label'][:40]}")
