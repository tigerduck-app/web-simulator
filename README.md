# TigerDuck simulator

A phone in a web page that looks and behaves like the TigerDuck app, with a demo account inside. It is
drawn with the browser's own means: no app runs in it, nothing is sent anywhere, and nothing is stored.

| Folder | What |
|---|---|
| `ios/` | The iOS app |
| `android/` | The Android app, not yet drawn |
| `demo/` | The app's demo account and texts, copied from its newest release |
| `embed/` | The element other sites place in their pages |
| `fidelity/` | The tools that hold every screen to the app |

## In a page

```html
<script type="module" src="https://simulator.tigerduck.app/embed.js"></script>
<tigerduck-simulator platform="ios" screen="home" lang="zh" theme="light" loading="visible"></tigerduck-simulator>
```

The element takes its size from its width.

| Attribute | Values |
|---|---|
| `platform` | `ios` |
| `screen` | An id of `fidelity/screens/*.json`, `home` by default. Another one opens behind its picture, or behind the app's empty page where there is none: from the screen that shows, if it lies behind that and nobody has touched the phone (`library`, then `library-menu`), and from a new start of the app if not. Set again to the same one, it takes a visitor who has gone elsewhere in the phone back to it. The phone lives on the demo account's day, from 09:41 on, so every id opens on any date |
| `interval` | Shows the way to `screen` instead of only its end: the milliseconds the phone rests before each tap, drag, scroll and text, as `800`, or as `800,400,1200`, the last of which goes for all that follow. The phone takes no touch until it is there |
| `lang` | `zh` (default) or `en` |
| `theme` | `light` (default) or `dark` |
| `loading` | `visible` runs the phone when it scrolls into view, `tap` shows a picture until it is tapped |
| `label` | The name assistive technology reads |

The phone alone is at `https://simulator.tigerduck.app/ios/?screen=mail-compose&lang=zh&theme=dark`, with `interval` too.

It fires `ready`, `touched`, `escape` and `failed`, and has `start()`, `stop()` and, once it is ready, `version`: the release
of the app that it follows, as `4.2.14`. `https://simulator.tigerduck.app/ios/version.json` says the same without a phone. The phone runs in a page of
its own, so it neither slows the page around it nor is restyled by it; if it cannot start, the picture stays.

The first screen takes some 270 KB. Once it stands, the phone fetches all its other pages in the background and then
their icons, 1.1 MB in all, and the element its pictures of the other screens, 1 MB: no page and no change of `screen` then
waits for the network. A visitor who saves data, and one who never sees the phone, gets none of that.

The pictures are in `public/ios/posters/`. After a shot of it in all four variants,
`uv run --quiet fidelity/posters.py <screen>` makes the one of another screen.

## Working on it

```sh
npm install
npm run dev     # http://localhost:5190/, the board of every screen
npm test        # in Chrome too, on a build of its own: it needs no server
npm run test:android   # the Android phone, in Chrome too; needs npm run dev
npm run build   # dist/
npm run texts   # after a text of the app or its demo account changed
```

`AGENTS.md` says how a screen is built, `fidelity/README.md` how it is compared with the app. On Apple's
devices the text is set in the system's own fonts; elsewhere in Inter, with the device's own Chinese font.
