# Fidelity tools for Android

They do for the Android app what `fidelity/` does for the iOS one, with the same steps, files and rule: `fidelity/README.md`
explains those. The pixels and the controls are compared by its code. Everything they write goes to `.cache/android/`.

| Command | What |
|---|---|
| `node android/fidelity/setup.mjs <checkout>` | Makes the reference device from the system image that the SDK here has, installs the app that `./gradlew :app:assemblePlayDebug` built in that checkout, signs it in to the demo account and keeps that state |
| `node android/fidelity/capture.mjs [--variant zh-light,...] [screen...]` | Takes reference shots, each from the state kept |
| `node android/fidelity/shoot.mjs [--variant ...] [--diff] [screen...]` | Shoots the simulator in this Mac's Chrome, headless, and compares |
| `node android/fidelity/compare.mjs [--variant ...] [--diff] [screen...]` | Compares the shots there are |
| `node android/fidelity/record.mjs [motion...]` | Records how the app moves, with the animations on |
| `node android/fidelity/motion.mjs [--curve] [motion...]` | Compares how the app and the simulator move, by the same rule of 0.8% of the way. `--curve` prints every moment |
| `uv run --no-project --with pillow --with numpy android/fidelity/align.py <variant> <screen>` | How many pixels each text is off |
| `node android/demo/sync.mjs <checkout>` | Copies the demo account and the texts the code and the steps name |
| `node android/icons/extract.mjs` | Fetches the Material icons the code names |
| `uv run --no-project --with pillow android/fidelity/posters.py <screen...>` | Makes the pictures a host shows first, from the last shots |
| `uv run --no-project --with fonttools android/fidelity/fonts.py` | After a change of a text style's size, weight or `--apart` in `theme.css`, or of the texts |

Setup, capture and recording start the device themselves and hold one lock, for all checkouts: a second one waits. `shoot.mjs` and
`motion.mjs` start a dev server of their own on a free port, and leave the one on 5190 alone.

## Reference device

The emulator `web-simulator-android` on port 5584: 412 x 915 dp at 480 dpi, so three pixels a dp and pictures of 1236 x 2745, Android 17,
gesture navigation, no cutout. It has no network. The app is the debug build of the Play edition, for only that one's clock can be set: it
stands at 2026-12-15 09:41 in Taipei. Android's demo mode sets the status bar. Shut it down with `adb -s emulator-5584 emu kill`.

## Screens

`screens/` lists them, with the steps of `fidelity/README.md`. `type` takes Latin letters alone. `drag` must not start within 30 dp of
the left or right edge: there Android takes it for its gesture to go back.

The app takes up to 8 dp of a drag's start for none, more or less each time. So a `waitFor` after a drag of the time machine says when it
must stand, and `"nudge": [x, y]` beside it has the driver of the app set it right from there. The simulator always takes the same.

The demo account's classmate and pen pal carry the names of the language it was signed in with, English here, also where the app is then set
to Chinese. The Chinese shots that show those names cannot match, and those of their class tables are not taken.

## Motions

`motions.json` lists them: `from`, a screen; `step`, what moves it; `follow`, what `motion.py` reads in the movie; `select`, the element that
is the same in the simulator. The emulator is often late with the first frames of a motion; those are left out and counted. A menu's
shade has only some 30 steps in all, so it cannot be read finer than to 1 to 2%.
