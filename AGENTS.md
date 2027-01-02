# Agent notes

A phone in a web page that looks and behaves like the TigerDuck app. `GLOSSARY.md` has the words,
`docs/adr/` the decisions, `fidelity/README.md` the tools and the rule a screen must pass.

- `ios/` draws the iOS app; `android/` will draw the Android app on its own. They share `demo/`, `embed/`
  and `fidelity/`, never UI.
- `docs/app-inconsistencies.md` lists where the app treats one thing in two ways. Add what you find while you draw a screen.
- `demo/` holds the app's demo account and texts, copied by `npm run sync-demo` from `.cache/app`, the app
  at its newest release tag. Never edit `demo.json` or `strings.json` by hand.
- `npm run dev` opens the board at http://localhost:5190/. One server serves everyone: do not start another.

## Building a screen

The app's Swift source and its reference shots decide everything; what iOS usually looks like does not.

1. Read the screen's Swift under `.cache/app/swift/TigerDuck/Features/`, and what it uses in `UI/`.
2. List the screen and each state a finger can reach (menus, sheets, alerts, swipe actions, filled
   fields, the end of a long page) in `fidelity/screens/<feature>.json`.
3. Take the reference shots, read them and their `.json`, which gives each element's frame.
4. Build it in `ios/screens/<feature>/`. Reuse `ios/ui/` and `ios/lib/` before writing anything. A
   control several features need goes to `ios/ui/`.
5. `node fidelity/shoot.mjs --simulators 1 --variant zh-light,zh-dark,en-light,en-dark --diff <screens>`,
   read the pictures in `.cache/diff/`, correct, repeat.
   `uv run --quiet fidelity/align.py zh-light <screen>` says how many points each text and icon is off.
6. Work each control by hand in the page: the press, the area that takes a touch, what it opens, the way
   back, a scroll that starts on it, a second tap, both languages and themes.
7. Record what is new in how it moves and compare it: `fidelity/README.md`, `motions.json`.

A screen is done when it passes in all four variants. Never widen a tolerance or add an `ignore` to pass:
`ignore` is for what changes by itself.

## Shared parts

What iOS draws is built once. A screen takes these and styles only its own content; what one lacks is added to it, not
patched over it from a screen's style.

| SwiftUI / UIKit | Here |
|---|---|
| `NavigationStack`, back button and swipe | `ui/NavStack`, `useNav()` |
| `onAppear`, `onDisappear`; the dot of a load | `useShows()` of `ui/NavStack`; `load` of `ui/Page` |
| A page with its toolbar, a large title, pull to refresh, a sheet's search field, the app's `SearchReveal` | `ui/Page` (`leading`, `trailing`, `heading`, `onRefresh`, `search`, `hiddenSearch`), `ui/bar` |
| `.sheet`, `.alert`, `.confirmationDialog`, `Menu`, the app's toast | `useOverlays()` of `ui/overlays` (`toast(message, 'top')` under a page's header) |
| `.popover` that stays one on a phone | `usePopover()` of `ui/Popover` |
| The app's `Pager` | `ui/Pager` |
| `.contextMenu`, the app's `appContextMenu` | `ui/ContextMenu`: `peek` is the page over the menu, `icons` of a section its row of symbols, `part` what of the child lifts; the held element sets `--lift-corner`, `--lift-blur`, `--lift-shade`, `--lift-layer`, `--lift-card`, `--menu-tint` |
| `Button` with its press, a glass button | `ui/Pressable` (`press`), `GlassCircle` |
| `List`, `Section`, `Toggle`, `Picker` | `ui/list` |
| Segmented control, the app's `ZoomButtons` | `Segmented` of `ui/controls`, `ui/ZoomButtons` |
| The app's `EditorCancelButton` with `blocksSwipeBack` | `EditorCancel` of `ui/bar` |
| The app's `ButtonDisclosureIndicator`, `PrimaryButton`, `FloatingButton`, `WarningBanner`, `RemoveBadge`, tinted badge, a sheet's close button | `Disclosure`, `PrimaryButton`, `FloatingCircle` and `FloatingCapsule`, `WarningBanner`, `RemoveBadge`, `TintBadge`, `SheetClose` of `ui/controls` |
| The app's `HeaderIconButton`, a menu in the header, the unread filter | `HeaderIcon` (`dot`), `HeaderMenu` of `ui/controls`, `ui/UnreadFilter` |
| A person's picture, the app's QR code, a course's cards and facts, its name with an exam | `ui/Avatar`, `ui/RoundedQr`, `ui/detail`, `screens/course/CourseName` |
| The app's `AssignmentRibbon`, `GradeScaleButton` | `ui/Ribbon`, `GradeScaleButton` and `useGradeScaleItem` of `screens/scores/GradeScale` |
| `.minimumScaleFactor`; `.lineLimit` that cuts between letters | `ui/Shrunk` (`plain` for a font of `.system(size:)`, whose large brackets stand further apart than a title's); `Clamped` of `screens/course/parts` |
| `ProgressView` | `ui/Spinner` |
| `Divider` | the class `hairline` |
| The question before a sign-out | `useSignOut()` of `lib/signOut` |
| `.swipeActions`, `.onMove` | `ui/SwipeRow` (`inList` in a `List`, `tall` for its rows of two lines, `hard` for the app's `isHardToUndo`), `lib/reorder` |
| The app's `reorderItem`, `reorderHandle`, `reorderArea` | `useArrange` of `lib/arrange` (`beyond` for what can leave for another list) |
| `TextField`, one with `axis: .vertical`, `.searchable`, the app's search field | `ui/fields` (`TextBox` for several lines) |
| `ContentUnavailableView.search`, the app's `EmptyStateView` | `ui/NothingFound`, `ui/EmptyState` |
| Glass | the class `glass`: `glass/` draws it from what the page shows behind (ADR 0003), `theme.css` where WebGL2 is missing; `data-glass-pill` marks the choice in it; on a sheet of its own ground, `--bar-lights` for the bar's symbols ; `glass-tinted` for `.glassProminent` and `.tint`, filled with `--fill` |
| `.spring`, `.smooth`, `.snappy` | `animateTo(value, to, spring('name'))` of `lib/springs`, drawn by `ui/Motion` |
| A drag, a long press, any other press that follows its finger | `usePan`, `useHold`, `useTakePointers`, `useTrack` of `lib/gesture` |
| Rows that come, go and close up | `lib/listMotion`, `lib/fold` |
| `.contentTransition(.numericText())` | `useNumericText` of `lib/numericText`, each figure marked `data-numeric` |

## Rules of the iOS code

- One point is one CSS pixel on a 402 x 874 page. Take sizes from the reference frames, spacing and
  colours from the Swift, and write them as they are (`20.33px` lines are iOS's).
- Text uses the classes of `ios/theme.css` (`.headline`, `.caption` ...). SwiftUI's `.bold()` on `.caption`,
  `.subheadline`, `.footnote` and `.body` is `font-weight: var(--semibold)`. Write no 600 or 500: SF's stand at 590 and 510.
  They also put a text on the pixel that iOS draws it on (`--sink`): never move a text by a fraction of a point.
  `setText` makes it as wide as whole pixels too, so a gap beside it is the app's own. A row or button of one line takes its padding, not its height.
- Colours are the variables of `theme.css`, never a value for one theme only.
- Icons are `sf('name', 'weight')`, or `sf('name', 'weight', 'large')` in menus and toolbars, at the
  font's point size; `.imageScale(.small)` is `'small'` at the size of the text. Then `npm run icons`, which asks iOS for the picture and
  the frame of each: an `Icon` is as large as the `Image`, so give it the app's own spacing. `inBar` is for what UIKit lays out. SwiftUI
  centres a symbol that is wider than its frame: use `place-content: center`, not `place-items`.
- Every text is a key of the app: `t('key')`, or `k('key')` where a key is only named; then
  `npm run sync-demo`. Never write a text of your own.
- A text of several lines goes into `Lines`, one of a single line that may hold Chinese marks through `setLine`: names and titles must be
  replaceable. After texts change, `npm run texts` asks iOS where each breaks; one it was not asked about breaks by `lib/lineBreaks`.
- How close marks stand is `lib/marks`, measured in iOS for every kind of neighbour. Never fit a margin, a spacing or a width to
  one text: a rule that is not right for a text the app does not have is none.
- Every control is a `Pressable` or a real `button`, `input` or `a` with the app's accessibility label.
- Motion uses `lib/springs.ts` with the app's own durations and only `transform` and `opacity`. It answers a
  finger that takes hold halfway, and does nothing under `data-instant` or reduced motion.
- A page or sheet that loads on its own is `later(() => import(...))` of `lib/later`, its pictures `picturesLater(urls)` of `lib/background`: the
  background fetches them once the first screen stands, and they then draw at once. Never React's `lazy`.
- State that outlives a page is a `phoneState` store with its provider in `App.tsx`. Nothing is written to
  storage, nothing is sent anywhere, and no link leaves the page: what the app would send stops here.
- The page rests when nobody touches it: no running animation, timer or observer that draws while still,
  apart from what the app itself shows moving.
- SF Pro and PingFang are the system's; no font file goes into the repo.
- No emoji, no commented-out code; a comment gives a reason the code cannot show.

## Isolation

Other people and sessions use this computer. Never touch `../TigerDuck`, its worktrees, `../wiki` or
`../tigerduck-web`. Boot, change or delete only Xcode simulators whose name starts with "web-simulator", at
most four at a time for each tool, one for each variant. Never stop another session's processes or take its build lock.

## Checks

`npm run typecheck`, `npm test`, `npm run build`, and the board. `npm test` tries fingers, keys and hosts in Chrome too, on a build of the tree it
lies in, so it needs no server and works in any worktree; `node --test --test-name-pattern 'part of a name' embed/phone.test.mjs` runs one check.
A new one takes `fidelity/chrome.mjs`. The Android phone's, `npm run test:android`, try what `npm run dev` serves. `node fidelity/changed.mjs` names the screens a change can have
altered, to be shot again. Commits are signed (`git commit -S`), in English, `feat(Scope): short description` with bullets, and `git add` names each path.
