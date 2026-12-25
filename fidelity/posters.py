# /// script
# dependencies = ["pillow"]
# ///
"""Makes the pictures the embed element shows before the simulator runs, from the last shots of shoot.mjs.

uv run --quiet fidelity/posters.py [screen ...]   without names, those there are
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parent.parent
SHOTS = ROOT / ".cache/shots"
POSTERS = ROOT / "public/ios/posters"
SIZE = (804, 1748)  # two pixels a point

screens = sys.argv[1:] or sorted({path.stem for path in POSTERS.glob("*/*.webp")})
for variant in ("zh-light", "zh-dark", "en-light", "en-dark"):
    (POSTERS / variant).mkdir(parents=True, exist_ok=True)
    for screen in screens:
        with Image.open(SHOTS / variant / f"{screen}.png") as shot:
            shot.convert("RGB").resize(SIZE, Image.LANCZOS).save(POSTERS / variant / f"{screen}.webp", quality=80, method=6)
total = sum(path.stat().st_size for path in POSTERS.glob("*/*.webp"))
print(f"{len(screens)} screens in 4 variants, {total / 1024:.0f} KB")
