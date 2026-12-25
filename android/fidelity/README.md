# Fidelity tools for Android

They do for the Android app what `fidelity/` does for the iOS one, with the same steps, files and rule: `fidelity/README.md`
explains those. The pixels and the controls are compared by its code. Everything they write goes to `.cache/android/`.

| Command | What |
|---|---|
| `node android/fidelity/setup.mjs <checkout>` | Makes the reference device from the system image that the SDK here has, installs the app that `./gradlew :app:assemblePlayDebug` built in that checkout, signs it in to the demo account and keeps that state |
| `node android/fidelity/capture.mjs [--variant zh-light,...] [screen...]` | Takes reference shots, each from the state kept |
| `node android/fidelity/shoot.mjs [--variant ...] [--diff] [screen...]` | Shoots the simulator in this Mac's Chrome, headless, and compares |
| `node android/fidelity/compare.mjs [--variant ...] [--diff] [screen...]` | Compares the shots there are |
| `uv run --no-project --with pillow --with numpy android/fidelity/align.py <variant> <screen>` | How many pixels each text is off |
| `node android/demo/sync.mjs <checkout>` | Copies the demo account and the texts the code and the steps name |
| `node android/icons/extract.mjs` | Fetches the Material icons the code names |
| `uv run --no-project --with pillow android/fidelity/posters.py <screen...>` | Makes the pictures a host shows first, from the last shots |
| `uv run --no-project --with fonttools android/fidelity/fonts.py` | After a change of a text style's size, weight or `--apart` in `theme.css`, or of the texts |

`shoot.mjs` starts a dev server of its own on a free port, and leaves the one on 5190 alone.

## Reference device

The emulator `web-simulator-android` on port 5584: 412 x 915 dp at 480 dpi, so three pixels a dp and pictures of 1236 x 2745, Android 17,
gesture navigation, no cutout. It has no network. The app is the debug build of the Play edition, for only that one's clock can be set: it
stands at 2026-12-15 09:41 in Taipei. Android's demo mode sets the status bar. Shut it down with `adb -s emulator-5584 emu kill`.

## Screens

`screens/` lists them. The steps `type` and `scrollTo` do not exist here yet. `drag` must not start within 30 dp of the left or right edge:
there Android takes it for its gesture to go back.
