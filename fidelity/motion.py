"""Follows a part of the screen through a movie of the app. motion.mjs calls it with {"movie", "ask": [...]}
as JSON and gets {name: {"grain", "curve": [[seconds, value], ...]}} back.

An ask is {"name", "strip": [x, y, w, h] in points, "way", "still", "from", "until"}, all times in the movie's
seconds. The strip is cut out of the frame at `still` and looked for in every other one:
  x, y   how many points it has moved along that line
  size   how large it is drawn, where 1 is the still's
  fade   how much of it is left over what is behind it
  shade  how much darker it is
With "rests", times and the box in points where an outline stands then, `still` first, the strip is where to look for it:
  left, right, top, bottom, width, height   how many points that has moved or grown (rim.py)
With "in", the name of another such ask, it is the drop of glass in the tab bar, which is that one (bar.py).
With "pours", the box in points of a button that stands at `still`, those ways are of the glass it pours out as.
`grain` is the smallest step that the movie can show. The value is null where the strip or outline is not found.
"""
import json
import subprocess
import sys

import numpy as np
from scipy.ndimage import find_objects, gaussian_filter, label, map_coordinates, maximum_filter

from bar import follow as drops
from rim import ROUND, rims

SCALE = 3
WIDTH, HEIGHT = 402 * SCALE, 874 * SCALE
LEVELS = 219
ALIKE = 0.93


def times(movie):
    ask = ["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "frame=pts_time", "-of", "csv=p=0", movie]
    return [float(line.strip(",")) for line in subprocess.run(ask, capture_output=True, text=True, check=True).stdout.split()]


def frames(movie):
    ask = ["ffmpeg", "-v", "fatal", "-i", movie, "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "gray", "-"]
    with subprocess.Popen(ask, stdout=subprocess.PIPE) as run:
        while len(raw := run.stdout.read(WIDTH * HEIGHT)) == WIDTH * HEIGHT:
            yield np.frombuffer(raw, np.uint8).reshape(HEIGHT, WIDTH)


def solve(columns, wanted):
    columns = np.stack([column.ravel() for column in columns], 1)
    return np.linalg.lstsq(columns, wanted.ravel(), rcond=None)[0]


def alike(a, b):
    a, b = a - a.mean(), b - b.mean()
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-6))


def at(image, columns):
    """The image between its columns."""
    left = np.clip(np.floor(columns).astype(int), 0, image.shape[1] - 2)
    part = (columns - left).astype(np.float32)
    return image[:, left] * (1 - part) + image[:, left + 1] * part


def slide(line, strip, start):
    """How many pixels the strip, which stood at `start`, has moved along the line."""
    width, length = strip.shape[1], line.shape[1]
    best = (0, None)
    for place in range(-width + 24, length - 24, 2):
        a, b = max(0, place), min(length, place + width)
        found = alike(line[::9, a:b:2], strip[::9, a - place:b - place:2])
        # A narrow piece is easily taken for another.
        best = max(best, (found - 8 / (b - a), place), key=lambda one: one[0])
    if best[1] is None:
        return None
    place, slope = float(best[1]), np.gradient(line, axis=1)
    for _ in range(12):
        columns = np.arange(max(0, int(np.ceil(-place))), min(width, int(length - 1 - place)))
        there, wanted = at(line, columns + place), strip[:, columns]
        gain, _, step = solve([wanted, np.ones_like(wanted), -at(slope, columns + place)], there)
        place += np.clip(step, -2, 2)
        if abs(step) < 0.003:
            break
    return (place - start) / SCALE if alike(there, wanted) > ALIKE else None


def fade(line, strip, start):
    piece = line[:, start:start + strip.shape[1]]
    return float(solve([strip, np.ones_like(strip)], piece)[0]) if alike(piece, strip) > ALIKE else None


def shade(line, strip, start):
    return float(1 - line[:, start:start + strip.shape[1]].mean() / strip.mean())


def drawn(image):
    """What is drawn in it, without what shines through from behind."""
    return gaussian_filter(image, 1) - gaussian_filter(image, 6)


def size(image, strip, x, y, near):
    """How large the strip is drawn, wherever it went. `near`: that and its way, in pixels, a frame before."""
    by, right, down = near
    rows, columns = np.arange(0, strip.shape[0], 2, np.float32), np.arange(0, strip.shape[1], 2, np.float32)
    wanted = strip[::2, ::2]
    # From the strip's middle, where the pixel that is drawn at each place comes from.
    high, wide = np.meshgrid(rows - strip.shape[0] / 2, columns - strip.shape[1] / 2, indexing="ij")
    slopes = np.gradient(image)
    for _ in range(25):
        places = [y + strip.shape[0] / 2 + down + high * by, x + strip.shape[1] / 2 + right + wide * by]
        there, falls, leans = [map_coordinates(one, places, order=1, mode="nearest") for one in (image, *slopes)]
        _, _, more, across, along = solve([wanted, np.ones_like(wanted), falls * high + leans * wide, leans, falls], there)
        by, right, down = by - np.clip(more, -0.03, 0.03), right - np.clip(across, -4, 4), down - np.clip(along, -4, 4)
        if abs(more) < 1e-5 and abs(across) + abs(along) < 0.005:
            break
    return (by, right, down) if alike(there, wanted) > ALIKE else None


def pixels(box, x, y):
    """A resting box, with its corners' size where it has one, in the strip's pixels, each counted from its middle."""
    left, top, wide, high, *corner = [side * SCALE for side in box]
    corners = corner * 2 or [high / 2, ROUND]
    return np.array([left - x - 0.5, left + wide - x - 0.5, top - y - 0.5, top + high - y - 0.5, *corners])


def sharp(image):
    """What a rim changes and a shadow does not."""
    return gaussian_filter(image, 0.5) - gaussian_filter(image, 1.2)


def bare(picture, box):
    """The page without the button that stands in the box."""
    left, right, top, bottom = np.round(box[:4] + [-3, 3, -3, 3]).astype(int)
    page = picture.copy()
    around = page[top:bottom, left:right]
    around[:] = np.median(np.concatenate([around[0], around[-1], around[:, 0], around[:, -1]]))
    return page


def poured(picture, page):
    """The box of the glass that lies on the page, of whatever shape: of the largest sharp change, what lies in it, and
    the arc above it where a text cuts the rim. None while the glass is too pale or small to have one."""
    before = sharp(page)
    # The page's own edges change too, in the glass's shadow and with every new picture.
    changed = np.abs(sharp(picture) - before) > 3 + maximum_filter(np.abs(before), 5) / 3
    found = [[across.start, across.stop, down.start, down.stop] for down, across in find_objects(label(changed, np.ones((3, 3)))[0])]
    found = np.array([box for box in found if max(box[1] - box[0], box[3] - box[2]) > 5])
    if not len(found):
        return None
    left, right, top, bottom = found.T
    box = found[((right - left) * (bottom - top)).argmax()]
    for _ in range(3):
        arc = (bottom > box[2] - 13 * SCALE) & (right - left > 10 * SCALE)
        own = found[(left < box[1]) & (right > box[0]) & (top < box[3]) & ((bottom > box[2]) | arc)]
        box = np.array([own[:, 0].min(), own[:, 1].max(), own[:, 2].min(), own[:, 3].max()], float)
    return box if min(box[1] - box[0], box[3] - box[2]) > 24 * SCALE else None


def evenly(box, button):
    """A button that only swells grows alike on all sides: together they tell more of it than the whole pixels of one.
    Glass that has just left the button, and is smaller, is half hidden by what fades of that."""
    if box is None:
        return None
    ways = np.array([-1, 1, -1, 1])
    grown = (box - button) * ways
    if np.ptp(grown) <= 2:
        return button + grown.mean() * ways
    return box if min(box[1] - box[0], box[3] - box[2]) > 0.9 * (button[1] - button[0]) else None


# How many pixels outside of a piece of glass its outline is read, on each side.
HALO = np.array([-3.5, 4.5, -2.5, 3.5])

SIDES = {
    "left": lambda box: box[0], "right": lambda box: box[1], "top": lambda box: box[2], "bottom": lambda box: box[3],
    "width": lambda box: box[1] - box[0], "height": lambda box: box[3] - box[2],
}


def main():
    job = json.loads(sys.stdin.read())
    seen = times(job["movie"])
    # A movie has a new frame only when something changes, and each stands until the next.
    after = seen[1:] + [np.inf]
    wanted = lambda ask, index: ask["from"] < after[index] and seen[index] <= ask["until"]
    asks = job["ask"]
    lines = {ask["name"]: {} for ask in asks}
    for index, frame in enumerate(frames(job["movie"])):
        for ask in asks:
            still = seen[index] <= ask["still"] < after[index]
            if not (still or wanted(ask, index) or any(seen[index] <= time < after[index] for time, _ in ask.get("rests", []))):
                continue
            x, y, w, h = [round(side * SCALE) for side in ask["strip"]]
            line = (frame if ask["way"] == "size" else frame[y:y + h, x:x + w] if ask["way"] in SIDES
                    else frame[:, x:x + w:3].T if ask["way"] == "y" else frame[y:y + h:3])
            lines[ask["name"]][index] = (line.copy(), still)
    answers, boxes = {}, {}

    def order(ask):
        """From the still on, as what moves is found only near to where it is looked for."""
        own = lines[ask["name"]]
        return sorted((index for index in own if own[index][1] or wanted(ask, index)), key=lambda index: 0 if own[index][1] else abs(seen[index] - ask["still"]))

    def tabs(bar, drop):
        """The tab bar's box in each picture, and that of the drop in it."""
        if bar["name"] not in boxes:
            x, y = [round(side * SCALE) for side in bar["strip"][:2]]
            pictures = {index: line.astype(np.float32) for index, (line, _) in lines[drop["name"]].items()}
            rests = [(next(pictures[index] for index in pictures if seen[index] <= time < after[index]), pixels(box, x, y)) for time, box in drop["rests"]]
            found = drops([pictures[index] for index in sorted(pictures)], pixels(bar["rests"][0][1], x, y), rests)
            boxes[bar["name"]] = [dict(zip(sorted(pictures), one)) for one in zip(*found)]
        return boxes[bar["name"]]

    def follow(ask):
        """The outline's box in each picture. Several ways follow the same one, which takes long to find."""
        inner = next((one for one in asks if ask["name"] in (one["name"], one.get("in")) and "in" in one), None)
        if inner:
            bar = next(one for one in asks if one["name"] == inner["in"])
            return tabs(bar, inner)[ask is not bar]
        same = json.dumps([ask.get(key) for key in ("rests", "strip", "from", "until", "pours")])
        if same not in boxes:
            x, y = [round(side * SCALE) for side in ask["strip"][:2]]
            pictures = {index: line.astype(np.float32) for index, (line, _) in lines[ask["name"]].items()}
            if "pours" in ask:
                still, button = order(ask)[0], pixels(ask["pours"], x, y)
                page = bare(pictures[still], button)
                found = {index: poured(pictures[index], page) for index in order(ask)}
                if found[still] is not None:
                    boxes[same] = {index: evenly(box, found[still]) for index, box in found.items()}
                    return boxes[same]
                # One without glass is no outline: it stands in its box until the glass is there.
                glass = min(index for index, box in found.items() if box is not None)
                boxes[same] = {index: button[:4] if index < glass else box if box is None else box - HALO for index, box in found.items()}
                return boxes[same]
            rests = [(next(index for index in pictures if seen[index] <= time < after[index]), pixels(box, x, y)) for time, box in ask["rests"]]
            found = rims([pictures[index] for index in order(ask)], [seen[index] for index in order(ask)], [(pictures[index], box) for index, box in rests])
            boxes[same] = dict(zip(order(ask), found))
        return boxes[same]

    for ask in asks:
        x, y, w, h = [round(side * SCALE) for side in ask["strip"]]
        start, width = (y, h) if ask["way"] == "y" else (x, w)
        own = lines[ask["name"]]
        if ask["way"] in SIDES:
            side, found = SIDES[ask["way"]], follow(ask)
            still = side(found[order(ask)[0]])
            curve = [[max(seen[index], ask["from"]), None if box is None else round((side(box) - still) / SCALE, 3)]
                     for index, box in found.items() if wanted(ask, index)]
            answers[ask["name"]] = {"grain": 1 / SCALE, "curve": sorted(curve)}
            continue
        whole = next(line for line, still in own.values() if still).astype(np.float32)
        strip = drawn(whole)[y:y + h, x:x + w] if ask["way"] == "size" else whole[:, start:start + width]
        curve, went = [], [np.array([1.0, 0.0, 0.0])] * 3
        for index in order(ask):
            line = own[index][0].astype(np.float32)
            if ask["way"] == "size":
                last, before, first = went
                clear = drawn(line)
                # It goes on as it went, or stands.
                found = size(clear, strip, x, y, 3 * last - 3 * before + first) or size(clear, strip, x, y, last)
                if found and abs(found[0] - last[0]) > 1e-4:
                    went = [np.array(found), last, before]
                value = found and found[0]
            else:
                value = {"x": slide, "y": slide, "fade": fade, "shade": shade}[ask["way"]](line, strip, start)
            if wanted(ask, index):
                curve.append([max(seen[index], ask["from"]), None if value is None else round(float(value), 5)])
        grain = float(255 / LEVELS / {"shade": strip.mean(), "fade": np.ptp(strip)}.get(ask["way"], np.inf))
        answers[ask["name"]] = {"grain": grain, "curve": sorted(curve)}
    json.dump(answers, sys.stdout)


main()
