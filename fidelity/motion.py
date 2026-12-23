"""Follows a part of the screen through a movie of the app. motion.mjs calls it with {"movie", "ask": [...]}
as JSON and gets {name: {"grain", "curve": [[seconds, value], ...]}} back.

An ask is {"name", "strip": [x, y, w, h] in points, "way", "still", "from", "until"}, all times in the movie's
seconds. The strip is cut out of the frame at `still` and looked for in every other one:
  x, y   how many points it has moved along that line
  size   how large it is drawn, where 1 is the still's
  fade   how much of it is left over what is behind it
  shade  how much darker it is
`grain` is the smallest step that the movie can show. The value is null where the strip is not found.
"""
import json
import subprocess
import sys

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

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
            if not (still or wanted(ask, index)):
                continue
            x, y, w, h = [round(side * SCALE) for side in ask["strip"]]
            line = frame if ask["way"] == "size" else frame[:, x:x + w:3].T if ask["way"] == "y" else frame[y:y + h:3]
            lines[ask["name"]][index] = (line.copy(), still)
    answers = {}
    for ask in asks:
        x, y, w, h = [round(side * SCALE) for side in ask["strip"]]
        start, width = (y, h) if ask["way"] == "y" else (x, w)
        own = lines[ask["name"]]
        whole = next(line for line, still in own.values() if still).astype(np.float32)
        strip = drawn(whole)[y:y + h, x:x + w] if ask["way"] == "size" else whole[:, start:start + width]
        curve, went = [], [np.array([1.0, 0.0, 0.0])] * 3
        # From the still on, as what grows is found only near to where it is looked for.
        for index, (line, _) in sorted(own.items(), key=lambda one: abs(seen[one[0]] - ask["still"])):
            line = line.astype(np.float32)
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
