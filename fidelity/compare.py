# Compares pairs of screenshots by the rule in README.md. Reads one job per line and answers with one
# line each: {"app", "web": paths, "ignore": [[x, y, w, h]], "diff": path to write, or none}. With "most" the answer is only
# how far the farthest channel of a pixel is off.
import json
import sys

import numpy as np
from PIL import Image, ImageDraw

SCALE = 3
BLOCK = 44 * SCALE
LIMIT = 20
BLOCK_LIMIT = 0.03


def load(path):
    return np.asarray(Image.open(path).convert("RGB"), dtype=np.int16)


def lonely(a, b, ys, xs):
    """Which of a's pixels at ys, xs have no close one within a pixel of them in b."""
    ringed = np.pad(b, ((1, 1), (1, 1), (0, 0)), mode="edge")
    left = np.arange(len(ys))
    for dy, dx in np.ndindex(3, 3):
        y, x = ys[left], xs[left]
        left = left[(np.abs(ringed[y + dy, x + dx] - a[y, x]) > LIMIT).any(1)]
    return left


def without(image, ignore):
    for x, y, w, h in ignore:
        # A negative end of a slice would count from the other side.
        top, bottom, left, right = (max(0, round(at * SCALE)) for at in (y, y + h, x, x + w))
        image[top:bottom, left:right] = 0
    return image


def differing(a, b, ignore):
    ys, xs = np.nonzero((np.abs(a - b) > LIMIT).any(2))
    mask = np.zeros(a.shape[:2], bool)
    for left in (lonely(a, b, ys, xs), lonely(b, a, ys, xs)):
        mask[ys[left], xs[left]] = True
    return without(mask, ignore)


def starts(begin, end):
    """Where the blocks start. The last one ends at the edge and overlaps the one before."""
    return [*range(begin, end - BLOCK, BLOCK), end - BLOCK]


def picture(app, web, mask, worst, path):
    red = np.stack([web.mean(2) * 0.35 + 165] * 3, 2)
    red[mask] = (230, 0, 0)
    sheet = Image.fromarray(np.concatenate([app, web, red], 1).astype(np.uint8))
    if worst["share"]:
        x, y = worst["x"] * SCALE + 2 * app.shape[1], worst["y"] * SCALE
        ImageDraw.Draw(sheet).rectangle((x, y, x + BLOCK, y + BLOCK), outline=(0, 90, 255), width=4)
    sheet.reduce(2).save(path, compress_level=1)


def compare(job):
    app, web = load(job["app"]), load(job["web"])
    if app.shape != web.shape:
        size = "{1} x {0}".format
        return {"error": f"the app's shot is {size(*app.shape)}, the simulator's {size(*web.shape)}"}
    if job.get("most"):
        return {"most": int(np.abs(app - web).max())}
    mask = differing(app, web, job.get("ignore", []))
    height, width = mask.shape
    shares = {(x, y): float(mask[y:y + BLOCK, x:x + BLOCK].mean()) for y in starts(0, height) for x in starts(0, width)}
    (x, y), share = max(shares.items(), key=lambda block: block[1])
    result = {
        "whole": float(mask.mean()),
        "worst": {"share": share, "x": x // SCALE, "y": y // SCALE},
        "over": sum(share > BLOCK_LIMIT for share in shares.values()),
        "most": int(without(np.abs(app - web), job.get("ignore", [])).max()),
    }
    if job.get("diff"):
        picture(app, web, mask, result["worst"], job["diff"])
    return result


for line in sys.stdin:
    try:
        answer = compare(json.loads(line))
    except Exception as error:
        answer = {"error": f"{type(error).__name__}: {error}"}
    print(json.dumps(answer), flush=True)
