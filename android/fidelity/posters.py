# Makes the pictures the embed element shows before the simulator runs, from the last shots of shoot.mjs, two pixels a dp:
# uv run --no-project --with pillow android/fidelity/posters.py <screen ...>
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).parents[2]
for variant in ("zh-light", "zh-dark", "en-light", "en-dark"):
    folder = ROOT / "public/android/posters" / variant
    folder.mkdir(parents=True, exist_ok=True)
    for screen in sys.argv[1:]:
        with Image.open(ROOT / ".cache/android/shots" / variant / f"{screen}.png") as shot:
            shot.convert("RGB").resize((824, 1830), Image.LANCZOS).save(folder / f"{screen}.webp", quality=80, method=6)
