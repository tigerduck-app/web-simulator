# Fidelity tools

They drive the app on the reference device and the simulator in iOS Safari's engine through the same
steps, and compare what each shows. Everything they write goes to `.cache/`, which git ignores.

| Command | What |
|---|---|
| `fidelity/reference/setup.sh` | Clones the app at its newest release tag, builds it and makes the reference devices |
| `node fidelity/reference/capture.mjs [--variant zh-light,...] [screen...]` | Takes reference shots |
| `node fidelity/shoot.mjs [--variant ...] [screen...]` | Shoots the simulator, compares, and prints each screen's result |
| `node fidelity/compare.mjs [--variant ...] [screen...]` | Compares the shots there are |

A name that ends in `*` stands for every screen that starts with it. The board at the dev server's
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
that change by themselves, such as a countdown. `scroll` lists nothing: use a step.

| Step | Does |
|---|---|
| `{ "tab": key }` | Taps a tab of the tab bar |
| `{ "tap": target }` | Taps the middle of an element |
| `{ "hold": target }` | Presses it for one second |
| `{ "swipe": target, "dir": "left", "by": 80 }` | Drags from its middle by points, slowly, then lets go |
| `{ "drag": [x, y], "to": [x, y] }` | Drags between two points of the screen, slowly, then holds before letting go |
| `{ "scrollTo": target }` | Drags the page up until the element is wholly between y 120 and y 760 |
| `{ "type": "text", "into": target }` | Taps a field and types |
| `{ "back": true }` | Swipes back from the left edge |
| `{ "waitFor": target }` | Waits for an element |
| `{ "wait": ms }` | Waits; only for what nothing else marks |

A target is a localization key, or
`{ "key" or "label", "match": "equals" | "prefix" | "contains", "kind": "button" | "text" | "field" | "switch", "index": 0, "args": [] }`.
`label` is a string or `{ "zh", "en" }`. The default is the first hittable element, of any kind,
whose accessibility label equals it. The simulator is found through its accessible names, so its
controls carry the app's own labels.

## Files

| Path under `.cache/` | What |
|---|---|
| `reference/<version>/<variant>/<screen>.png` | The app's screen, 1206 x 2622 |
| `reference/<version>/<variant>/<screen>.json` | Its accessibility elements: `[{ "kind", "label", "value", "frame": [x, y, w, h], "enabled", "selected" }]`, in points |
| `shots/<variant>/<screen>.png`, `.json` | The same for the simulator |
| `results/<variant>/<screen>.json` | `{ "whole", "worst": { "share", "x", "y" }, "over", "controls": [...], "at" }` |
| `reference/version` | The reference version's tag |

## Rule

At most 3% of a screen's pixels differ, and at most 10% of any 44 x 44 pt block. A pixel differs when a
channel is more than 20 of 255 from every pixel within one pixel of it in the other shot, both ways.
The status bar (the top 62 pt) is left out. Every control of the app has one with its label in the
simulator, whose frame is within 2 pt on each side.
