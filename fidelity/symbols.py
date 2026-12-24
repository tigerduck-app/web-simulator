# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Finds where the app draws its symbols between the pixels, and writes that to ios/icons/phases.json: symbols.py [name@weight~size...]

It looks at the shots of fidelity/shoot.mjs, which tell where each symbol lies, and at the app's of the same screens. Then `npm run icons`
draws the symbols there. One that stands between the pixels differently from place to place, or that fits nowhere, is only named.
A tab's symbols are left out: UIKit centres them between the pixels, as TabBar.tsx does.
"""
import json
import re
import subprocess
import sys
from collections import defaultdict
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache"
LARGE = CACHE / "symbols"
PHASES = ROOT / "ios/icons/phases.json"
VERSION = (CACHE / "reference/version").read_text().strip()
FINE = 20
ROOM = 3
# How many places of a symbol are tried and looked at, how much of its colour a fit may miss, and how alike the places must be.
TRIES = 24
PLACES = 5
MISSES = 0.03
ALIKE = 0.93


def load(path):
    return np.asarray(Image.open(path).convert("RGB")).astype(np.float32)


def fit(pixels, cover):
    """Of the best ground and colour for `cover`: the mean error, and how far the colour is from the ground."""
    x, y = cover.ravel(), pixels.reshape(-1, 3)
    x = x - x.mean()
    if (x**2).sum() < 1e-6:
        return 99, 0
    y = y - y.mean(0)
    slope = (x[:, None] * y).sum(0) / (x**2).sum()
    return float(np.abs(y - x[:, None] * slope).mean()), float(np.abs(slope).max())


def covered(large, middle, height, width, x, y):
    """The part of each pixel that the symbol covers with its middle at x, y."""
    left, top = round(x * FINE - middle[0]), round(y * FINE - middle[1])
    box = np.zeros((height * FINE, width * FINE), np.float32)
    a, b = max(0, top), min(box.shape[0], top + large.shape[0])
    c, d = max(0, left), min(box.shape[1], left + large.shape[1])
    if a < b and c < d:
        box[a:b, c:d] = large[a - top : b - top, c - left : d - left]
    return box.reshape(height, FINE, width, FINE).mean((1, 3))


def nearest(pixels, large, middle, cx, cy, reach):
    """Where in `pixels` the symbol's middle lies, from cx, cy: how much of its colour is missed there, the colour, and x and y."""
    best = (1e9, 0, 0, 0)
    for step, far in ((0.4, reach), (0.1, 0.3), (0.05, 0.05)):
        _, _, to_x, to_y = best
        for dx in np.arange(to_x - far, to_x + far + 0.01, step):
            for dy in np.arange(to_y - far, to_y + far + 0.01, step):
                error, colour = fit(pixels, covered(large, middle, *pixels.shape[:2], cx + dx, cy + dy))
                best = min(best, (error / max(colour, 1), colour, dx, dy))
    return best


def measure(job):
    name, middle, places, (shift_x, shift_y) = job
    large = np.asarray(Image.open(LARGE / f"{name}.png").convert("LA"))[..., 1].astype(np.float32) / 255
    found = []
    for variant, screen, x, y, w, h in places:
        if len(found) == PLACES:
            break
        left, top, width, height = int(x) - ROOM, int(y) - ROOM, int(np.ceil(w)) + 2 * ROOM + 1, int(np.ceil(h)) + 2 * ROOM + 1
        if left < 0 or top < 0 or left + width > 1206 or top + height > 2622:
            continue
        ours, app = (load(CACHE / kind / variant / f"{screen}.png")[top : top + height, left : left + width] for kind in ("shots", "reference/" + VERSION))
        cx, cy = round(x) + w / 2 - left, round(y) + h / 2 - top
        missed, colour, our_x, our_y = nearest(ours, large, middle, cx + shift_x, cy + shift_y, 1.2)
        # Under something else, or in two colours.
        if colour < 40 or missed > MISSES:
            continue
        missed, _, x, y = nearest(app, large, middle, cx + shift_x, cy + shift_y, 2.4)
        # The layout rounds as well, so that only the way between the two counts.
        found.append((missed, shift_x + x - our_x, shift_y + y - our_y, f"{variant} {screen}"))
    return name, found


def around(values):
    """The mean of places between pixels, where 0.95 and 0.05 are neighbours, with the whole pixels most have, and how alike they are."""
    mean = np.exp(2j * np.pi * np.array(values)).mean()
    part = float(np.angle(mean) / (2 * np.pi))
    return round(part + round(float(np.median(values)) - part), 2), abs(mean)


if __name__ == "__main__":
    phases = json.loads(PHASES.read_text())
    places = defaultdict(list)
    for file in sorted((CACHE / "shots").glob("*/*.json")):
        if not (CACHE / "reference" / VERSION / file.parent.name / f"{file.stem}.png").exists():
            continue
        for element in json.loads(file.read_text()):
            if element["kind"] == "symbol" and element["frame"][2] and not re.search("layers|~menu|medium.large~18", element["label"]):
                places[element["label"]].append((file.parent.name, file.stem, *(value * 3 for value in element["frame"])))
    names = sys.argv[1:] or sorted(places)
    LARGE.mkdir(exist_ok=True)
    subprocess.run(["swift", ROOT / "fidelity/symbols.swift", LARGE, *names], check=True)
    middles = json.loads((LARGE / "middles.json").read_text())
    # From all four variants, and not all from neighbouring screens.
    some = lambda all: [all[i * len(all) // min(len(all), TRIES)] for i in np.random.default_rng(0).permutation(min(len(all), TRIES))]
    jobs = [(name, middles[name], some(places[name]), phases.get(name, (0, 0))) for name in names]
    with Pool(4) as pool:
        for name, found in pool.imap_unordered(measure, jobs):
            good = [one for one in found if one[0] < MISSES]
            if not good:
                print(f"{name}: " + (f"fits nowhere, at best {min(found)[0]:.0%} off in {min(found)[3]}" if found else "never seen by itself"))
                continue
            (x, alike_x), (y, alike_y) = (around([one[axis] for one in good]) for axis in (1, 2))
            if min(alike_x, alike_y) < ALIKE:
                print(f"{name}: differs from place to place, {[(round(float(one[1]), 2), round(float(one[2]), 2), one[3]) for one in good]}")
                continue
            before = phases.get(name, [0, 0])
            if max(abs(x - before[0]), abs(y - before[1])) > 0.05:
                print(f"{name}: {before} -> {[x, y]}, seen {len(good)} times")
                phases[name] = [x, y]
    PHASES.write_text("{\n" + ",\n".join(f"  {json.dumps(name)}: {json.dumps(phases[name])}" for name in sorted(phases)) + "\n}\n")
