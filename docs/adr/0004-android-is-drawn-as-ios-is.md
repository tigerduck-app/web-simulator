# Android is drawn with the same small runtime as iOS

The Android simulator is React, TypeScript and CSS built by Vite, as the iOS one is, with components of its own under `android/`. ADR 0001 left open whether the app's own Compose code could run in the browser instead. It could not at a fair price:

- **Size:** Compose for the web draws every pixel itself with Skia, whose WebAssembly alone is some megabytes compressed (about 3 as far as we know; we have not built one here to weigh it) before any code of the app or a Chinese font, which it also needs, for it cannot use the visitor's. The whole first load of the iOS simulator is 270 KB, and Android's is 106 KB. Even at a third of that the runtime alone would weigh several times what the page does now.
- **Reach:** the app is an Android app, not a multiplatform one. Hilt, Navigation, WebView, DataStore, Glance and its services have no browser edition, so its screens would have to be cut out and wired anew, which is the work we wanted to save.
- **Access:** a canvas has no elements. The steps that open a screen, the comparison of controls, a screen reader and the page's own zoom all need them.

## Consequences

- A feature is drawn by hand from the app's Kotlin source and held to its shots, as on iOS.
- Android puts every letter of an app on whole pixels and gives a line with Chinese in it the height of its Chinese font. Browsers do neither, so `android/ui/Text` places letters by a table made from Roboto (`android/fidelity/fonts.py`), and `theme.css` says how each text style differs with Chinese in it.
- Shots are taken in the Chrome of the Mac, with the fonts of the emulator's own `/system/fonts`, which stay in `.cache/`. The letters Android fits to its pixels still differ a little from Chrome's. That is the largest part of what is left between the two.
- The Android page is a build of its own (`android/vite.config.ts`). The iOS build keeps all its styles in one file that every page loads, and the two platforms' styles must not meet.

## Considered options

- **Compose for the web:** above.
- **The app in an emulator that streams pictures:** exact, but every visitor would need a server of ours, and what they do would leave the page.
- **Android's part of the iOS code:** ADR 0001.
