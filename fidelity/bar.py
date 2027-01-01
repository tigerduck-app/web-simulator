"""Follows the tab bar and the drop of glass in it through pictures of them. The bar grows and goes with its symbols, most
of which the drop leaves free, and tells by them where it is. The drop's sides are the outermost steps in brightness in what
differs from the rest of the bar. Boxes are left, right, top, bottom, in pixels."""
import numpy as np

from rim import fresh

# A step in brightness is at least so large, and larger at the rim of the bar, for no two pictures of that are quite alike.
LEAST, AT_RIM = 4, 10
# So far in from its ends the bar is straight above and below, and so far from its sides a drop's shadow reaches.
ROUND, SHADOW = 140, 45
# From its upper edge down, at rest: its symbols with their names, and what is free between the two.
SYMBOLS, PLAIN = (30, 152), (112, 123)
# A drop on its way hangs up to so much lower in the bar than one that rests, and never higher.
HANGS = (-2.5, 11)


def outermost(profile, least):
    """The first step in it that is larger than `least`, from its start on: where, to a part of a pixel."""
    step = np.abs(np.diff(profile))
    peak = np.flatnonzero((step[1:-1] > least[1:-1]) & (step[1:-1] >= step[:-2]) & (step[1:-1] > step[2:])) + 1
    if not len(peak):
        return None
    before, there, after = step[peak[0] - 1:peak[0] + 2]
    return peak[0] + 0.5 + 0.5 * (before - after) / (before - 2 * there + after)


def ends(profile, rims, near, least=LEAST):
    places = np.arange(len(profile) - 1) + 0.5
    least = np.where(np.minimum(np.abs(places - rims[0]), np.abs(places - rims[1])) < near, np.maximum(least, AT_RIM), least)
    first = outermost(profile, least)
    return None if first is None else (first, len(profile) - 1 - outermost(profile[::-1], least[::-1]))


def soften(profile, over):
    reach = np.arange(-3 * over, 3 * over + 1)
    weights = np.exp(-(reach / over) ** 2 / 2)
    return np.convolve(np.pad(profile, 3 * over, mode="edge"), weights / weights.sum(), "valid")


def grown(line, still, bar):
    """How much larger than at rest the symbols stand, and how far to the right."""
    columns = np.arange(len(line), dtype=float)
    within = columns[int(bar[0]) + 40:int(bar[1]) - 40] - (bar[0] + bar[1]) / 2
    middle = (bar[0] + bar[1]) / 2
    tries = []
    for more in (1.0, 1.02, 1.04):
        right = 0.0
        for over in (6, 3, 1, 1):
            now, wanted = soften(line, over), np.interp(middle + within, columns, soften(still, over))
            slope = np.gradient(now)
            for _ in range(8):
                places = middle + within * more + right
                there, leans = np.interp(places, columns, now), np.interp(places, columns, slope)
                ask = np.stack([wanted, np.ones_like(wanted), -leans * within, -leans], 1)
                weight = np.ones_like(wanted)
                # What the drop covers agrees with nothing.
                for _ in range(6):
                    found = np.linalg.lstsq(ask * weight[:, None], there * weight, rcond=None)[0]
                    off = np.abs(there - ask @ found)
                    weight = 1 / (1 + (off / max(1.0, 1.5 * np.median(off))) ** 2)
                more, right = more + np.clip(found[2], -0.01, 0.01), right + np.clip(found[3], -3, 3)
        tries.append((np.median(off), more, right))
    return min(tries)[1:]


def dropped(picture, bar, plain):
    """The drop's box, or None where it is not found. `plain`: the first and the last row that is free of symbols and names."""
    left, right = bar[:2]
    columns = np.arange(picture.shape[1])
    straight = (columns > left + ROUND) & (columns < right - ROUND)
    line = picture[int(np.ceil(plain[0])):int(plain[1]) + 1].mean(0)
    white, page = np.median(line[straight]), np.median(picture[:9])
    changed = line - white
    # An end of the bar looks as the other does, where the drop is not: that has more of its own there.
    mirrored = np.interp(left + right - columns, columns, line)
    within, beyond = (columns > left + 12) & (columns < right - 12), (columns < left - 4) | (columns > right + 4)
    own = lambda end: np.abs(line[end & within] - white).sum() + np.abs(line[end & beyond] - page).sum()
    near, far = sorted((columns < left + 60, columns > right - 60), key=own, reverse=True)
    changed[near], changed[far] = (line - mirrored)[near], 0
    # Past the screen's edge there is nothing, so that what hangs over it ends there.
    across = ends(np.pad(changed, 2), (left + 2, right + 2), 6)
    if across is None:
        return None
    across = np.subtract(across, 2)
    at = int(np.clip(sum(across) / 2, left + ROUND + 10, right - ROUND - 10))
    beside = np.flatnonzero(straight & ((columns < across[0] - SHADOW) | (columns > across[1] + SHADOW)))
    if len(beside) < 63:
        return None
    along = np.median(picture[:, beside], 1)
    # What the page shows behind the bar is seen beside the drop too.
    others = picture[:, beside[:len(beside) // 21 * 21].reshape(-1, 21)].mean(2) - along[:, None]
    least = np.maximum(LEAST, 1.5 * np.percentile(np.abs(np.diff(others, axis=0)), 75, axis=1))
    # Half a letter of the page that shows under the bar is not the drop.
    differs = np.median(picture[:, at - 30:at + 31], 1) - along
    down, faint = ends(differs, bar[2:4], 3, least), ends(differs, bar[2:4], 0, least)
    # Its edges pass the bar's own above and below at once, and are too faint there to be told from those.
    if down is not None and faint[0] < down[0] and faint[1] > down[1]:
        return None
    if down is None or not HANGS[0] < (sum(down) - bar[2] - bar[3]) / 2 < HANGS[1]:
        return None
    # Its ends are round, and were read below its middle.
    high, off = (down[1] - down[0]) / 2, sum(plain) / 2 - sum(down) / 2
    less = high - np.sqrt(max(high**2 - off**2, 0))
    return np.array([max(across[0] - less, -0.5), min(across[1] + less, len(line) - 0.5), *down])


def steady(boxes):
    """None instead of a box that lies off the way of those around it: something else was taken for the drop."""
    known = [i for i, box in enumerate(boxes) if box is not None]
    ways, kept = np.array([boxes[i] for i in known]), list(boxes)
    for n, i in enumerate(known):
        near = ways[max(0, n - 2):n + 3]
        if (np.abs(ways[n] - np.median(near, 0)) > 8 + 1.5 * np.median(np.abs(np.diff(near, axis=0)), 0)).any():
            kept[i] = None
    return kept


def follow(pictures, bar, rests):
    """The bar's box and the drop's in each picture. `bar`: where it rests. `rests`: a picture and the box of the drop in it,
    for two places where that rests."""
    (first, gone), (last, _) = rests[0], rests[-1]
    columns = np.arange(first.shape[1])
    symbols, middle = slice(*(int(bar[2]) + side for side in SYMBOLS)), np.array([bar[0] + bar[1], bar[2] + bar[3]]) / 2
    still = np.where((columns < gone[0] - 12) | (columns > gone[1] + 12), first, last)[symbols].mean(0)
    new = fresh(pictures)
    bars, drops = [], []
    for picture in (pictures[i] for i in new):
        more, right = grown(picture[symbols].mean(0), still, bar)
        bars.append(np.concatenate([(bar[:2] - middle[0]) * more + middle[0] + right, (bar[2:4] - middle[1]) * more + middle[1]]))
        drops.append(dropped(picture, bars[-1], (np.array(PLAIN) + int(bar[2]) - middle[1]) * more + middle[1]))
    drops = steady(drops)
    return [(bars[n], drops[n]) for n in np.searchsorted(new, np.arange(len(pictures)), "right") - 1]
