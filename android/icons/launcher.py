# Makes the pictures of the app's own icons, as large as the page that picks one shows them (drawIcon of AppIconScreen.kt), from its resources:
# uv run --quiet --no-project --with pillow android/icons/launcher.py <the app's checkout>
import sys
from pathlib import Path

from PIL import Image, ImageDraw

RES = Path(sys.argv[1]) / "app/src/main/res/mipmap-xxxhdpi"
OUT = Path(__file__).parent / "launcher"
SIZE = 216
for name in ("tigerduck", "naihu", "tigerduck_christmas"):
    layers = [Image.open(RES / f"ic_launcher_{name}_{layer}.png").convert("RGBA").resize((SIZE * 3 // 2,) * 2, Image.LANCZOS) for layer in ("background", "foreground")]
    whole = Image.alpha_composite(*layers)
    # Of an icon's 108 points only the 72 in the middle show, cut to the phone's own shape.
    edge = SIZE // 4
    icon = whole.crop((edge, edge, edge + SIZE, edge + SIZE))
    mask = Image.new("L", (SIZE * 4,) * 2)
    ImageDraw.Draw(mask).ellipse((0, 0, SIZE * 4 - 1, SIZE * 4 - 1), fill=255)
    icon.putalpha(mask.resize((SIZE,) * 2, Image.LANCZOS))
    icon.save(OUT / f"{name.removeprefix('tigerduck_')}.webp", quality=88, method=6)
