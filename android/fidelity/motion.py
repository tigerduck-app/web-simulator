# Follows one thing through a movie of the app. motion.mjs gives it {"movie", "way", "at", "from"} as JSON and gets [[seconds, value], ...]:
#   left   how far from the left, in dp, what is at most as light as `from` begins, on the line `at` dp down
#   top    how far down, in dp, what is at least as light as `from` up from the foot begins, on the line `at` dp from the left
#   shade  how light the point `at` is, from 0 to 255
import json
import subprocess
import sys

import numpy as np

# Two pixels for each dp: the device records no movie of all its pixels.
SCALE = 2
WIDTH, HEIGHT = 412 * SCALE, 915 * SCALE
ask = json.load(sys.stdin)
way, at, movie = ask["way"], ask["at"], ask["movie"]
crop = {
    "left": lambda: (WIDTH, 2, 0, at * SCALE),
    "top": lambda: (2, HEIGHT - HEIGHT % 2, at * SCALE, 0),
    "shade": lambda: (6, 6, at[0] * SCALE, at[1] * SCALE),
}[way]()
width, height = crop[:2]
probe = ["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "frame=pts_time", "-of", "csv=p=0", movie]
times = [float(line.strip(",")) for line in subprocess.run(probe, capture_output=True, text=True, check=True).stdout.split()]
decode = ["ffmpeg", "-v", "fatal", "-i", movie, "-fps_mode", "passthrough", "-vf", "crop=%d:%d:%d:%d" % crop, "-f", "rawvideo", "-pix_fmt", "gray", "-"]
raw = np.frombuffer(subprocess.run(decode, capture_output=True, check=True).stdout, np.uint8)
frames = raw.reshape(-1, height, width).astype(float)


def edge(line, is_it):
    """Where the run of what `is_it` that reaches the line's end begins, between two pixels by how much of the first is it."""
    if not is_it[-4]:
        return float(len(line))
    others = np.nonzero(~is_it[:-4])[0]
    start = others[-1] + 1 if len(others) else 0
    return float(start)


curve = []
for time, frame in zip(times, frames):
    if way == "shade":
        value = frame.mean()
    elif way == "left":
        line = frame.mean(0)
        value = edge(line, line < ask["from"]) / SCALE
    else:
        line = frame.mean(1)
        value = edge(line, line >= ask["from"]) / SCALE
    curve.append([time, value])
print(json.dumps(curve))
