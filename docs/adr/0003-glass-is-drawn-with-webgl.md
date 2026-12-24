# Glass is drawn with WebGL

Liquid Glass bends the page behind it. CSS can blur and tint that page but not bend it, except with an SVG filter in `backdrop-filter`, which Safari does not draw. So `ios/glass/` paints the page behind each `.glass` element again on canvases and draws the glass from that with iOS's own formula, in one shader for every browser. With the glass of CSS, 57 of 1371 shots were outside the rule, almost all because of the bent rim.

A page cannot read its own pixels, so the engine walks the elements behind the glass and paints them itself: boxes, borders, shadows, gradients, pictures and text. It looks at the page again only when something under the glass changes, follows what only moves, and does nothing at rest.

## Considered options

- **CSS only:** no code to keep, and still what a browser without WebGL2 or a lost graphics context falls back to. The rim stays wrong.
- **Glass-HQ/liquid-glass as a package:** the same optics (MIT), but it draws anew far more often than a phone's page needs. We took its optics and its walk over the page, with its licence in `ios/glass/LICENSE`.
- **Pictures of the glass from the app:** exact at rest, but the page under it scrolls.

## Consequences

What a screen uses of CSS must be known to `ios/glass/walk.ts`, or it is missing under the glass. A new kind of paint, such as a `clip-path` other than `inset()`, needs to be added there.
