"""Follows the outline of a drop, a button or a menu through pictures of it: a box with elliptical corners, given as
left, right, top, bottom and the corners' width and height, in pixels, where ROUND is as round as they can be
at any size. Many short lines across the outline each find
its edge, and the box that most of them agree on is it, so that a text which crosses it does no harm."""
import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

# How far from where it is expected an edge is looked for, along and down, in one round after another. What only
# goes sideways is not looked for above and below, where other edges are near.
WIDE = ((24, 6), (12, 6), (6, 5), (4, 4), (4, 4))
CLOSE = ((9, 6), (6, 5), (4, 4), (4, 4))
ANYWHERE = ((24, 24), (12, 12), (6, 6), (4, 4), (4, 4))
# What the next step may be beside the last.
FASTER = (0.5, 1, 1.5, 2)
# How much higher a drop may have become, to each side. It is round at the ends then. In a shell it is almost as high as
# that, and would find the shell's edges, so there it is tried only when nothing else is seen well.
HIGHER = (-6, 6, 12)
# How far each side is looked for when it was not seen well.
SEARCH = range(-105, 106, 30)
AGREES = 0.45
SURE = 0.75
ROUND = 1e4
REPEATS = 20


def drawn(box):
    left, right, top, bottom, wide, high = box
    return left, right, top, bottom, np.clip(wide, 4, (right - left) / 2), np.clip(high, 4, (bottom - top) / 2)


def outline(box, each=24):
    """Points on it, and the way out at each."""
    left, right, top, bottom, wide, high = drawn(box)
    share, still = (np.arange(each) + 0.5) / each, np.ones(each)
    across, down = np.cos(share * np.pi / 2), np.sin(share * np.pi / 2)
    points, out = [], []
    for x, y in ((1, -1), (1, 1), (-1, 1), (-1, -1)):
        middle = (right - wide if x > 0 else left + wide, bottom - high if y > 0 else top + high)
        points.append(np.stack([middle[0] + x * wide * across, middle[1] + y * high * down]))
        way = np.stack([x * across * high, y * down * wide])
        out.append(way / np.linalg.norm(way, axis=0))
    along, fall = left + wide + share * (right - left - 2 * wide), top + high + share * (bottom - top - 2 * high)
    for place, way in (((along, still * top), (0, -1)), ((along, still * bottom), (0, 1)), ((still * left, fall), (-1, 0)), ((still * right, fall), (1, 0))):
        points.append(np.stack(place))
        out.append(np.outer(way, still))
    return np.concatenate(points, 1), np.concatenate(out, 1)


def outside(size, box, margin):
    rows, columns = np.mgrid[:size[0], :size[1]]
    left, right, top, bottom, wide, high = drawn(box)
    across = np.maximum(np.maximum(left + wide - columns, columns - right + wide), 0) / (wide + margin)
    down = np.maximum(np.maximum(top + high - rows, rows - bottom + high), 0) / (high + margin)
    return across**2 + down**2 > 1


def read(picture, places):
    return map_coordinates(picture, places, order=1, mode="nearest")


def edges(picture, box, reach):
    steps, outer = picture
    points, out = outline(box)
    wide = (reach[0] * np.abs(out[0]) + reach[1] * np.abs(out[1]))[:, None]
    share = np.linspace(-1, 1, 121)
    x, y = (points[i][:, None] + out[i][:, None] * wide * share for i in (0, 1))
    found = np.abs(steps((y, x), out)) / (wide / 60) * np.exp(-(share**2))
    strong = np.nan_to_num(found).max(1, keepdims=True)
    # The outermost of the strong ones: a rim is a line, and has an edge on each side, and what it covers shows an edge
    # inside. An icon beside it is stronger still.
    strong = np.minimum(strong, 1.5 * np.median(strong))
    peak = np.zeros(found.shape, bool)
    peak[:, 1:-1] = (found[:, 1:-1] >= found[:, :-2]) & (found[:, 1:-1] > found[:, 2:]) & (found[:, 1:-1] > strong / outer)
    seen = peak.any(1) & (strong[:, 0] > 1)
    at = np.clip(peak.shape[1] - 1 - peak[:, ::-1].argmax(1), 1, len(share) - 2)
    before, there, after = (found[np.arange(len(at)), at + i] for i in (-1, 0, 1))
    part = np.nan_to_num(np.clip((before - after) / (2 * (before - 2 * there + after) - 1e-9), -0.5, 0.5))
    return wide[:, 0] * (share[at] + part / 60), seen, points, out


# What may change in a box: each of its six numbers.
FREE = np.eye(6)


def whole(box):
    """What may change in one that only grows as a whole."""
    middle = [(box[0] + box[1]) / 2] * 2 + [(box[2] + box[3]) / 2] * 2
    return np.array([[*(box[:4] - middle), box[4], 0]]).T / (box[1] - box[0]) * 2


def pull(steps, box, rounds, ways=FREE):
    """The box drawn to the edges near it, and the share of the lines that agree with it."""
    light = np.diag([1e-3] * 4 + [0.3, 0.3])
    for reach in rounds:
        off, seen, points, out = edges(steps, box, reach)
        moves = np.stack([((outline(box + side)[0] - points) * out).sum(0) for side in np.eye(6) / 2], 1) * 2 @ ways
        change = np.zeros(ways.shape[1])
        for _ in range(12):
            left = off - moves @ change
            loose = max(0.4, 1.5 * np.median(np.abs(left[seen]))) if seen.any() else 1
            weight = (seen / (1 + (left / loose) ** 2) ** 2)[:, None]
            change = np.linalg.solve(moves.T @ (moves * weight) + ways.T @ light @ ways, (moves * weight).T @ off)
        box = box + ways @ change
        box[1], box[3] = max(box[1], box[0] + 12), max(box[3], box[2] + 12)
        # A corner's size beyond what is drawn would not come back from there.
        box[4:] = np.where(box[4:] < ROUND / 2, drawn(box)[4:], box[4:])
    off, seen, _, _ = edges(steps, box, (4, 4))
    return box, (seen & (np.abs(off) < 1)).mean()


def best(steps, guesses, reaches, ways=FREE):
    return max((pull(steps, guess, rounds, ways) for guess in guesses for rounds in reaches), key=lambda one: one[1])


def steps(picture, behind, known, hidden):
    """What tells an edge in it, and how many times fainter than the strongest one may be. Where it is known what lay there
    before, only what the shape changes counts. What is hidden is not a number, and so is no edge, nor is what lies next
    to it."""
    soft, own = gaussian_filter(picture, 0.8), gaussian_filter(np.where(known, picture - behind, 0), 0.8)
    sure = known.astype(np.float32)
    tell = lambda places, _: np.where(read(hidden, places) > 0, np.nan, np.gradient(np.where((read(sure, places) > 0.99).all(1)[:, None], read(own, places), read(soft, places)), axis=1))
    # The light of a shell's rim reaches further in than what is hidden, and is fainter than the drop's.
    return tell, 1.5 if hidden.any() else 2.5


def roughly(pictures, times, rests, hidden, ways=FREE):
    """From the first picture on. What lies behind comes from the pictures in which it rests, here or there, each place
    from the one in which it rests farthest away: glass has a shadow."""
    behind, far = np.full(pictures[0].shape, np.nan, np.float32), np.full(pictures[0].shape, -np.inf)
    rows, columns = np.mgrid[:behind.shape[0], :behind.shape[1]]
    for picture, box in rests:
        away = np.maximum(np.maximum(box[0] - columns, columns - box[1]), np.maximum(box[2] - rows, rows - box[3]))
        clear = outside(behind.shape, box, 1) & (away > far)
        behind[clear], far[clear] = picture[clear], away[clear]
    known = np.isfinite(behind)
    falls = max(box[2] for _, box in rests) - min(box[2] for _, box in rests) + max(box[3] for _, box in rests) - min(box[3] for _, box in rests) > 12
    reaches = (ANYWHERE, CLOSE) if falls else (WIDE, CLOSE)
    # A picture that stood for long tells no speed: it moved only at the end of that.
    times = np.cumsum([0, *np.minimum(np.abs(np.diff(times)), 1 / 60)])
    found = []
    for i, picture in enumerate(pictures):
        # From where it was last seen well, at its speed over a frame at least: a movie shows half of a step at times.
        sure = [j for j, (_, agree) in enumerate(found) if agree > SURE] or [0] * bool(found)
        last = found[sure[-1]][0] if sure else rests[0][1]
        guesses = [last, *(box for _, box in rests)]
        if len(sure) > 1:
            since = next((j for j in sure[::-1] if times[sure[-1]] - times[j] > 0.9 / 60 and np.abs(found[j][0] - last).max() > 1), sure[0])
            for j, faster in ((since, FASTER), (sure[-2], (1,))):
                goes = (last - found[j][0]) * (times[i] - times[sure[-1]]) / (times[sure[-1]] - times[j])
                guesses += [last + goes * more for more in faster]
        line = steps(picture, np.nan_to_num(behind), known, hidden)
        higher = [np.array([*box[:2], box[2] - more, box[3] + more, (box[3] - box[2]) / 2 + more, ROUND]) for box in [last, *guesses[1 + len(rests):3 + len(rests)]] for more in HIGHER if not falls and ways is FREE]
        seen = best(line, guesses + higher * (not hidden.any()), reaches, ways)
        if higher and seen[1] < SURE:
            seen = max(seen, best(line, higher, reaches), key=lambda one: one[1])
        for sides in ((0, 1), (2, 3))[:1 + falls] if ways is FREE else ():
            if seen[1] < SURE:
                moves = [last + (np.arange(6) == sides[0]) * one + (np.arange(6) == sides[1]) * other for one in SEARCH for other in SEARCH]
                seen = max(seen, best(line, moves, reaches[:1]), key=lambda one: one[1])
        found.append(seen)
    return found


def closely(pictures, found, hidden, ways=FREE):
    """Once more, each place's background now taken from the nearest picture that shows it: it may have moved too."""
    count, order = len(pictures), np.arange(len(pictures))[:, None, None]
    free = np.stack([outside(pictures[0].shape, box, 9) for box, _ in found])
    before = np.maximum.accumulate(np.where(free, order, -count * 9), 0)
    after = np.minimum.accumulate(np.where(free, order, count * 9)[::-1], 0)[::-1]
    nearest = np.where(order - before <= after - order, before, after)
    known = (nearest >= 0) & (nearest < count)
    stack, again = np.stack(pictures), []
    for i, picture in enumerate(pictures):
        behind = np.take_along_axis(stack, np.clip(nearest[i], 0, count - 1)[None], 0)[0]
        near = [found[j][0] for j in (i - 1, i, i + 1) if 0 <= j < count]
        # An icon on each side can hold both; the middle between its neighbours is past them.
        guesses = near + [(near[0] + near[-1]) / 2] + [box for box, _ in again[-1:]]
        again.append(best(steps(picture, behind, known[i], hidden), guesses, (CLOSE,), ways))
    return again


def rims(pictures, times, rests, swells=False, shell=None):
    """The box in each picture, or None where it is not found. `rests`: a picture and the box in it, for each place
    where it rests, the first of which is before the first picture. What `swells` only grows as a whole. The rim of the
    `shell` that it lies in is no edge of it: its light changes too."""
    ways = whole(rests[0][1]) if swells else FREE
    size = pictures[0].shape
    hidden = np.zeros(size) if shell is None else np.float32(outside(size, shell, -3) & ~outside(size, shell, 3))
    # A movie repeats a picture at times, with a few pixels that differ. What moves has not stopped for that.
    new = [0]
    for i, picture in enumerate(pictures):
        if (np.abs(picture - pictures[new[-1]]) > 12).sum() > REPEATS:
            new.append(i)
    own = [pictures[i] for i in new]
    found = roughly(own, [times[i] for i in new], rests, hidden, ways)
    for _ in range(2):
        found = closely(own, found, hidden, ways)
    found = [found[np.searchsorted(new, i, "right") - 1] for i in range(len(pictures))]
    return [box if agree > AGREES else None for box, agree in found]
