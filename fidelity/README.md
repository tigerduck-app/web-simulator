# Fidelity tools

They drive the app on the reference device and the simulator in iOS Safari's engine through the same
steps, and compare what each shows. Everything they write goes to `.cache/`, which git ignores.

| Command | What |
|---|---|
| `fidelity/reference/setup.sh` | Clones the app at its newest release tag, builds it and makes the reference devices |
| `node fidelity/reference/capture.mjs [--variant zh-light,...] [--missing] [--since tag] [screen...]` | Takes reference shots. `--missing` leaves out those there are, `--since` those that a release did not change |
| `node fidelity/reference/record.mjs [--variant en-light] [--take 2] [motion...]` | Records how the app moves |
| `node fidelity/shoot.mjs [--variant ...] [--diff] [--steps] [screen...]` | Shoots the simulator, compares, and prints each screen's result |
| `node fidelity/shoot.mjs --stop` | Shuts down the Xcode simulators that `shoot.mjs` leaves running |
| `node fidelity/compare.mjs [--variant ...] [--diff] [screen...]` | Compares the shots there are |
| `npm run texts` | After a text changed: copies the app's texts, opens every screen in Chrome, asks iOS where it breaks each text and writes `ios/lines.json`, in a minute or two. `node fidelity/texts.mjs [screen...]` asks for some screens only. Needs an Xcode simulator that `shoot.mjs` made |
| `npm run icons` | After a symbol is new, or drawn at a new size: asks iOS for the picture and the frame of every symbol the simulator names, in half a minute. Needs an Xcode simulator that `shoot.mjs` made |
| `node fidelity/changed.mjs [--base main] [--variant ...]` | Tells which screens what was changed since a commit can have altered, in some four minutes and without Xcode, as `shoot.mjs` takes them: `node fidelity/changed.mjs \| xargs node fidelity/shoot.mjs --simulators 4 --diff` |
| `node fidelity/motion.mjs [--again] [--frames] [motion...]` | Compares how the app and the simulator move. `--frames` prints every moment, `--again` measures the movie anew |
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
    "course": { "title": "課程", "from": "class-table", "steps": [{ "tap": { "demo": "courses.1.name", "match": "contains" } }] }
  }
}
```

`from` runs another screen's steps first, and a list of them one after the other. `ignore` lists rectangles in points, `[x, y, width, height]`,
that change by themselves, such as a countdown. `last` is for a screen that signs out of something: the keychain
keeps that until the simulator starts again, so it is shot after all others.

| Step | Does |
|---|---|
| `{ "tab": key }` | Taps a tab of the tab bar |
| `{ "tap": target }` | Taps the middle of an element |
| `{ "hold": target }` | Presses it for one second |
| `{ "press": target, "ms": 400 }` | Presses it for that long. The app opens a menu higher the longer its button is held, up to 4 pt: `20` gives the lowest, unless the computer is busy. Take such a shot again when its menu stands higher |
| `{ "swipe": target, "dir": "left", "by": 80 }` | Drags from its middle by points, slowly, then lets go |
| `{ "at": [x, y], "ms": 700 }` | Touches a point of the screen, to learn which control has it; without `ms` as a tap |
| `{ "drag": [x, y], "to": [x, y] }` | Drags between two points of the screen, slowly, then holds before letting go |
| `{ "scrollTo": target }` | Drags the page until the element is wholly between y 120 and y 760. The simulator puts it where the app's shot has it, to the third of a point at which iOS rests; a browser's own scroll stops at whole points |
| `{ "type": "text", "into": target }` | Taps a field and types |
| `{ "back": true }` | Swipes back from the left edge |
| `{ "waitFor": target }` | Waits for an element |
| `{ "wait": ms }` | Waits; only for what nothing else marks |

A target is a localization key, or
`{ "key", "demo" or "label", "match": "equals" | "prefix" | "contains", "kind": "button" | "text" | "field" | "switch", "index": 0, "args": [] }`.
`demo` is where the text stands in `demo/demo.json`, as in `"courses.1.name"`: use it for every name of the demo account.
`label` is a string or `{ "zh", "en" }`, for what neither has. The default is the first hittable element, of any kind,
whose accessibility label equals it. The simulator is found through its accessible names, so its
controls carry the app's own labels. A control without an `aria-label` is named by the texts in it joined
with ", ", as iOS does.

`fidelity/touches/` is a folder of the same kind: each of its screens touches one point beside a control, so that
its shot tells whether the control still took it. Compare it with
`node fidelity/shoot.mjs --simulators 4 --variant en-light --screens fidelity/touches --diff`.

## Reference shots

The driver goes through the screens in the order of their steps. A screen goes on from the one before it where its steps
begin with that one's. Where only something was opened since a screen further back, the driver closes it, and goes on
if the page then looks as in that screen's shot. Everywhere else it puts the signed-in state back and starts the app.
What a tap changes without a trace on that page stays for the screens after it.

`--since v4.3.0` is for a new release. A picture hangs on the language and on the look, so a change shows in one of two
variants that differ in both: `zh-light` and `en-dark` take one half of the screens, `zh-dark` and `en-light` the
other. Then each takes of the other half what changed there, in a pixel or in an element, and copies the rest from that
tag. A change that only one language has and only in one look is not seen. The files that a release changed do not tell
which screens it changed: v4.2.18 and v4.3.0 both changed some that every screen uses.

## Files

| Path under `.cache/` | What |
|---|---|
| `reference/<version>/<variant>/<screen>.png` | The app's screen, 1206 x 2622 |
| `reference/<version>/<variant>/<screen>.json` | Its accessibility elements: `[{ "kind", "label", "value", "frame": [x, y, w, h], "enabled", "selected" }]`, in points |
| `reference/<version>/motion/<motion>.mov`, `.json` | The app moving, and when each step began and ended |
| `reference/<version>/motion/<motion>.curves.json` | What `motion.mjs` measured in it |
| `shots/<variant>/<screen>.png`, `.json` | The same for the simulator |
| `results/<variant>/<screen>.json` | `{ "whole", "worst": { "share", "x", "y" }, "over", "controls": [...], "error", "at" }`. `over` counts the blocks above 3%, `controls` lists those missing or moved, and `error` is there when a step failed, which fails the screen |
| `drawn/<commit>/<variant>-<tools>/<screen>.png`, `.json` | What `changed.mjs` drew of a commit, 180 MB for each variant. `drawn/now/` holds the files as they are |
| `diff/<variant>/<screen>.png` | The app, the simulator, and what differs in red with the worst block outlined |
| `steps/<variant>/<screen>-<n>.png` | The simulator after `n` steps |
| `reference/version` | The reference version's tag |

## Rule

At most 0.4% of a screen's pixels differ, and at most 3% of any 44 x 44 pt block. A pixel differs when a
channel is more than 20 of 255 from every pixel within one pixel of it in the other shot, both ways.
Every control of the app has one with its label in the simulator, whose frame is within 2 pt on each side.

The blocks lie side by side from the top left corner; the last column and row end at the screen's edges
and overlap the ones before. What `ignore` covers counts as equal, and so do iOS's keyboard and its home
indicator, which some shots show and others do not. A control that floats over iOS's keyboard floats as far
over the end of the page here, where no keyboard is drawn: its label, size and distance are compared, its
pixels are not. Controls are the kinds `button`, `link`, `switch`, `field` and `tab` that have a label, cut
at the screen's edges and at the top of the tab bar before they are compared.

## Motions

What a finger moves is at most 0.8% of its way from where the app has it, at every moment, and comes to
rest within one frame of 60 a second of it. `motion.mjs` lets both start at the same moment, moved by at
most one frame.

A line that passes only by one of these says so:

- `only within the movie's grain`: the movie has 219 steps from black to white, so a slight shade or fade
  has few of its own, and an outline is read to a pixel, a third of a point. A difference of less than one
  step or pixel counts as none, and when it ends is not judged.
- `only within 2 ms`: where the app drew between two frames of 60 a second, a frame's time is known to 2 ms,
  and what moves fast goes further than 0.8% in that.
- `only within the app's own spread of x%`: the app's recordings of the same motion differ by more than 0.8%
  with nothing in the action to explain it. The simulator may then be anywhere between them, at most 0.8%
  outside, and ends with one of them.

A menu that pours out of its button is compared in two parts, the button's swell and the pour, and the wait between them
must not be longer than the app's. It is shorter on purpose: a menu leaves its button 40 ms after the finger lifted, the app's
105 ms or more, which feels stuck under a mouse. The glass is not read while it is smaller than the button, whose picture still
fades over it. The swell is compared with every recording of such a button under a press of the same length. As long as
a press lasts, so large the glass grows and so high its menu stands, up to some 150 ms: the menus are opened by one of
200 ms, which is always the same. When a menu closes, its button grows out of the glass, and the two are measured as one.

`fidelity/reference/motions.json` lists the motions, recorded with
`record.mjs`, without a name all of them. `--take 2` records one once more, and every take is compared. `follow` names what to compare in one:

| Key | What |
|---|---|
| `name` | What the result calls it. The same name in two motions is the same action, and the recordings of both count |
| `step` | The step that moves it, counted from 0 |
| `still` | A step at whose end it rests and shows in `strip` |
| `strip` | `[x, y, width, height]` in points, the part of the movie to look at |
| `way` | `x`, `y`, `size`, `fade` (its opacity) or `shade` (how much black lies over the strip); of an outline `left`, `right`, `top`, `bottom`, `width` or `height`, or a list of them |
| `rim` | Follows the outline of a drop: `{step: [x, y, width, height]}`, where it rests at the end of each step named |
| `in` | The name of the tab bar that this drop of glass is in. What the bar does after it has stood under a finger is a movement of its own, for all of them |
| `pours` | Follows the glass that a button pours out as: the button's box at `still` |
| `lasts` | Seconds of the movement that count |
| `held` | How opaque it is under the finger, known from a lossless picture: the movie's greys are up to 1% off, and its curve is stretched to that |
| `select` | The element in the simulator; the last one that matches |
| `first` | Only its first movement counts |
| `late` | The app never draws its first pictures in time, so it is first seen on its way: both are lined up by where it is then |

The app pours a low menu in one of two ways, by chance: the glass falls far, or hardly. The simulator does what the app
does more often, and `unlike` of a motion lists the takes that show the other way, which are not compared.

## The page on the Mac

`browser.mjs` opens every screen for `texts.mjs`, in Chrome, and for `changed.mjs`, in Playwright's WebKit
(`npx playwright-core install webkit`). It builds the page and serves it itself, so it needs no dev server and sees no edit
made meanwhile. `chrome.mjs` gives the same build to the tests of `embed/` and of the glass. Screens that lie on the way to another are taken in passing. Time goes by with the frames and stands still
while something is fetched, what a step waits for comes as soon as nothing moves, and a countdown stands: two drawings of the
same files are then the same but for WebKit's rounding, by 2 of 255 at most. The caret is not drawn.

`changed.mjs` compares with its own drawing of the base commit, made once and kept under `.cache/drawn/<commit>/`, beside
the last one of the files as they are in `.cache/drawn/now/`. A screen counts as changed when a pixel is further off than that
or an element has another label, value or frame. What only iOS draws differently from WebKit on the Mac, it cannot see.

## The simulator's page

`ios/steps.ts` plays the steps in the page and `install()` puts it at `window.__simulator`. While
`data-instant` is on the root the app skips its animations. A step ends when nothing has moved for two
frames; an app that moves something without CSS or the Web Animations API raises `window.__busy`
meanwhile. `shoot.mjs` has six pages in each Xcode simulator play at the same time, with empty storage and a frozen `Date`.
A page that has shown one screen starts its phone anew for the next, as for a host that asks for another language. What
misses there is shot again at the end, on a page loaded for it with no other beside it, and only that result counts. An edit has every page loaded anew.
`node fidelity/shoot.mjs --page /fidelity/host/test/ --screens fidelity/host/test` tries every step on a
page of its own; the last three fail on purpose.
