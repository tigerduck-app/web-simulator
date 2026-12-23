# /// script
# dependencies = ["pillow", "numpy"]
# ///
"""How far a part of a screen lies from the app's, to a thirtieth of a point, and how much larger it is drawn.

uv run --quiet fidelity/shift.py <variant> <screen> x,y,w,h [x,y,w,h ...]   rectangles in points
Prints how far the simulator's drawing must move to lie on the app's, the growth it needs, and the
share of the rectangle that differs before and after. Keep a rectangle around one text or symbol.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

CACHE = Path(__file__).parent.parent / ".cache"
SCALE = 3


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), dtype=float)


def moved(image, dx, dy, growth, box):
    """`box` of the image after it is grown around the box's middle and moved, in pixels."""
    x, y, w, h = box
    ys, xs = np.mgrid[y:y + h, x:x + w].astype(float)
    cx, cy = x + (w - 1) / 2, y + (h - 1) / 2
    xs, ys = (xs - cx) / growth + cx - dx, (ys - cy) / growth + cy - dy
    x0, y0 = np.floor(xs).astype(int), np.floor(ys).astype(int)
    fx, fy = (xs - x0)[..., None], (ys - y0)[..., None]
    x0, y0 = x0.clip(0, image.shape[1] - 2), y0.clip(0, image.shape[0] - 2)
    return (image[y0, x0] * (1 - fx) + image[y0, x0 + 1] * fx) * (1 - fy) + (image[y0 + 1, x0] * (1 - fx) + image[y0 + 1, x0 + 1] * fx) * fy


def fit(app, web, box):
    x, y, w, h = box
    target = app[y:y + h, x:x + w]
    off = lambda q: float(((moved(web, *q, box) - target) ** 2).mean())
    best = min(((off((dx, dy, 1)), (dx, dy, 1)) for dx in range(-9, 10) for dy in range(-9, 10)), key=lambda t: t[0])
    step = np.array([0.5, 0.5, 0.01])
    while step[0] > 0.05:
        tries = [best[1]] + [tuple(np.array(best[1]) + sign * step * axis) for axis in np.eye(3) for sign in (1, -1)]
        found = min(((off(q), q) for q in tries), key=lambda t: t[0])
        if found[0] >= best[0]:
            step = step / 2
        best = min(best, found, key=lambda t: t[0])
    return best[1]


def main():
    variant, screen, *boxes = sys.argv[1:]
    version = (CACHE / "reference/version").read_text().strip()
    app, web = load(CACHE / f"reference/{version}/{variant}/{screen}.png"), load(CACHE / f"shots/{variant}/{screen}.png")
    for text in boxes:
        box = [round(float(n) * SCALE) for n in text.split(",")]
        x, y, w, h = box
        dx, dy, growth = fit(app, web, box)
        share = lambda image: (np.abs(image - app[y:y + h, x:x + w]).max(2) > 20).mean() * 100
        print(f"{text:24} right {dx / SCALE:+.2f}  down {dy / SCALE:+.2f}  size x{growth:.4f}   differs {share(web[y:y + h, x:x + w]):4.1f}% -> {share(moved(web, dx, dy, growth, box)):4.1f}%")


main()
