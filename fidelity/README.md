# Fidelity tools

They drive the app on the reference device and the simulator in iOS Safari's engine through the same
steps, and compare what each shows. Everything they write goes to `.cache/`, which git ignores.

| Command | What |
|---|---|
| `fidelity/reference/setup.sh` | Clones the app at its newest release tag, builds it and makes the reference devices |
| `node fidelity/reference/capture.mjs [--variant zh-light,...] [screen...]` | Takes reference shots |
| `node fidelity/shoot.mjs [--variant ...] [--diff] [--steps] [screen...]` | Shoots the simulator, compares, and prints each screen's result |
| `node fidelity/shoot.mjs --stop` | Shuts down the Xcode simulators that `shoot.mjs` leaves running |
| `node fidelity/compare.mjs [--variant ...] [--diff] [screen...]` | Compares the shots there are |
| `uv run --quiet fidelity/align.py <variant> <screen>` | How many points each text and icon is off |
| `uv run --quiet fidelity/shift.py <variant> <screen> x,y,w,h ...` | How far, to hundredths of a point, and how much larger what a rectangle holds is drawn |

A name that ends in `*` stands for every screen that starts with it. `shoot.mjs` and `compare.mjs`
take `zh-light` when no variant is named. `--diff` writes the app, the simulator and what differs side
by side, and `--steps` a picture after each step. The board at the dev server's
root shows every screen's state.

## Variants

`zh-light`, `zh-dark`, `en-light`, `en-dark`. The clock stands at 2026-12-15 09:41 in Taipei, frozen.

## Screens

`fidelity/screens/<feature>.json` lists a feature's screens. Hosts open the simulator on them by the
same ids, so an id is not renamed once a host uses it.

```json
{
  "title": "課表",
  "screens": {
    "class-table": { "title": "課表", "steps": [{ "tab": "feature_class_table_short" }] },
    "course": { "title": "課程", "from": "class-table", "steps": [{ "tap": { "label": { "zh": "資料結構", "en": "Data Structures" }, "match": "contains" } }] }
  }
}
```

`from` runs another screen's steps first. `ignore` lists rectangles in points, `[x, y, width, height]`,
that change by themselves, such as a countdown. `last` is for a screen that signs out of something: the keychain
keeps that until the simulator starts again, so it is shot after all others.

| Step | Does |
|---|---|
| `{ "tab": key }` | Taps a tab of the tab bar |
| `{ "tap": target }` | Taps the middle of an element |
| `{ "hold": target }` | Presses it for one second |
| `{ "swipe": target, "dir": "left", "by": 80 }` | Drags from its middle by points, slowly, then lets go |
| `{ "drag": [x, y], "to": [x, y] }` | Drags between two points of the screen, slowly, then holds before letting go |
| `{ "scrollTo": target }` | Drags the page until the element is wholly between y 120 and y 760. The simulator puts it where the app's shot has it |
| `{ "type": "text", "into": target }` | Taps a field and types |
| `{ "back": true }` | Swipes back from the left edge |
| `{ "waitFor": target }` | Waits for an element |
| `{ "wait": ms }` | Waits; only for what nothing else marks |

A target is a localization key, or
`{ "key" or "label", "match": "equals" | "prefix" | "contains", "kind": "button" | "text" | "field" | "switch", "index": 0, "args": [] }`.
`label` is a string or `{ "zh", "en" }`. The default is the first hittable element, of any kind,
whose accessibility label equals it. The simulator is found through its accessible names, so its
controls carry the app's own labels. A control without an `aria-label` is named by the texts in it joined
with ", ", as iOS does.

## Files

| Path under `.cache/` | What |
|---|---|
| `reference/<version>/<variant>/<screen>.png` | The app's screen, 1206 x 2622 |
| `reference/<version>/<variant>/<screen>.json` | Its accessibility elements: `[{ "kind", "label", "value", "frame": [x, y, w, h], "enabled", "selected" }]`, in points |
| `shots/<variant>/<screen>.png`, `.json` | The same for the simulator |
| `results/<variant>/<screen>.json` | `{ "whole", "worst": { "share", "x", "y" }, "over", "controls": [...], "error", "at" }`. `over` counts the blocks above 10%, `controls` lists those missing or moved, and `error` is there when a step failed, which fails the screen |
| `diff/<variant>/<screen>.png` | The app, the simulator, and what differs in red with the worst block outlined |
| `steps/<variant>/<screen>-<n>.png` | The simulator after `n` steps |
| `reference/version` | The reference version's tag |

## Rule

At most 0.4% of a screen's pixels differ, and at most 10% of any 44 x 44 pt block. A pixel differs when a
channel is more than 20 of 255 from every pixel within one pixel of it in the other shot, both ways.
Every control of the app has one with its label in the simulator, whose frame is within 2 pt on each side.

The blocks lie side by side from the top left corner; the last column and row end at the screen's edges
and overlap the ones before. What `ignore` covers counts as equal, and so do iOS's keyboard and its home
indicator, which some shots show and others do not. Controls are the
kinds `button`, `link`, `switch`, `field` and `tab` that have a label, cut at the screen's edges and at
the top of the tab bar before they are compared.

## The simulator's page

`ios/steps.ts` plays the steps in the page and `install()` puts it at `window.__simulator`. While
`data-instant` is on the root the app skips its animations. A step ends when nothing has moved for two
frames; an app that moves something without CSS or the Web Animations API raises `window.__busy`
meanwhile. `shoot.mjs` loads the page anew for each screen, with empty storage and a frozen `Date`.
`node fidelity/shoot.mjs --page /fidelity/host/test/ --screens fidelity/host/test` tries every step on a
page of its own; the last three fail on purpose.
