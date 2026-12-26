# Fidelity tools for Android

They do for the Android app what `fidelity/` does for the iOS one, with the same steps, files and rule: `fidelity/README.md`
explains those. The pixels and the controls are compared by its code. Everything they write goes to `.cache/android/`.

| Command | What |
|---|---|
| `node android/fidelity/setup.mjs <checkout>` | Makes the reference device from the system image that the SDK here has, installs the app that `./gradlew :app:assemblePlayDebug` built in that checkout, signs it in to the demo account, once in each language, turns on the app's own developer switch that lets the library's pass be pictured, and keeps both states |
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

## Motions

`motions.json` lists them: `from`, a screen; `step`, what moves it; `follow`, what `motion.py` reads in the movie; `select`, the element that
is the same in the simulator. The emulator is often late with the first frames of a motion; those are left out and counted. A menu's
shade has only some 30 steps in all, so it cannot be read finer than to 1 to 2%.

## What does nothing

A tap on these is taken, and what they stand for is not there:

| Where | What | Why |
|---|---|---|
| Any link of a bulletin, a mail, a course or the settings, while "Open links in" is the phone's own browser, as it is from the start; "Open in browser" of the app's own | Another app opens | No link leaves the page |
| Attachments, files of a course, the class table's picture, the browser's address | Opening, saving and sharing them | The system's own sheets and viewers, and there are no files behind the names |
| A mail being written | Adding a photo or a file | The system's pickers |
| Scanning a class table | The camera, a photo to read, "Go to settings". The camera is refused, as on the reference device; a link can be typed | The same |
| Adding a course | Its filters, for no search ever finds a course: the list is the school's | Nothing is asked of a server |
| Settings: permissions | The system's own settings | Not the app's |
| Settings: any language but Chinese and English | The app in it | The simulator has the texts of two |
| Settings: What's new | The tour of each release, whose pages are demonstrations of their own | It is as large as the rest of the app |
| Settings: mail notifications | The clock for the quiet hours, a rule of one's own | The system's clock; no mail ever comes to try a rule on |

These settings are kept and shown on their pages, and change nothing else:

- Display and text size, the size of the names in the class table, and the look of the class table: only the samples on their pages follow.
- Class table: today's courses pinned on top, withdrawn courses, required courses with an outline (the demo account has none of either), the
  short names and rooms, and how rooms are written in English.
- What is told of when: notifications, reminders, live updates, sounds, quiet hours. The simulator shows no notifications.
- Vibration, the app's icon but in the code of the class table, screen rotation, analytics, TigerSync's switches, the mail's name for its sender.
- A gradient for an accent: the app has its first color, but for the swatches.
- The browser's zoom, desktop sites and appearance: no page ever loads.
