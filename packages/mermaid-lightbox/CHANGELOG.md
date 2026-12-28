# Changelog

## Unreleased

0.11.0 is the last version published on its own. The lightbox is now part of `@merfolk-js/mermaid-kit`, and changes to it are in [mermaid-kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md).

## 0.11.0

- **This is the last version of this package.** The lightbox is now part of [`@merfolk-js/mermaid-kit`](https://github.com/merfolk-js/mermaid-kit), and changes to it are in [mermaid-kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md). This version keeps working, and has the same code as mermaid-kit's copy, plus the zoom and source panel add-ons. Report issues in mermaid-kit's repository.
- **The buttons show their names in the browser's own tooltips, from `title`,** in place of the chips that 0.10.0 added. The `--mermaid-lightbox-tip-*` custom properties no longer do anything.
- **`tooltips: false` now leaves `title` off**, for a page that shows tooltips of its own. Before, it used `title` in place of the chips. The buttons keep their `aria-label`. This goes for `enhanceMermaid()`, `enhanceImages()`, `enhanceLightbox()`, `zoom()` and `sourcePanel()`. A page that set it to get the browser's tooltips can take it out.
- `style.css` is smaller, as it no longer has the chips' styles.
- A diagram source with a very long run of spaces inside it no longer holds up the page while `enhanceMermaid()` reads it. The source shown is the same.
- The package's homepage and issue links go to mermaid-kit's repository.

## 0.10.1

- Two `enhanceMermaid()` calls that find the same diagram no longer both act on it. The first call to give a diagram its button keeps it, as with `enhanceLightbox()`: one click opens one dialog, the second call no longer takes away or replaces the first's source button and panel, and `handle.open(diagram)` still opens the dialog of the call it is asked for. When the first call is destroyed, the other takes the diagram over.
- `destroy()` on an `enhanceMermaid()` handle removes only what that call added. Before, it also removed the buttons of other `enhanceMermaid()` calls, and the wrapper of an image or element that `enhanceImages()` or `enhanceLightbox()` had enhanced, along with the image or element in it.
- With `sourcePanel()`, the close button's name no longer covers the panel's Copy button while the source is open. It shows beside the two buttons, as the source button's name does.

## 0.10.0

- **The enlarged view can show a diagram's Mermaid source**, as an opt-in add-on: import `sourcePanel` from `@merfolk-js/mermaid-lightbox/source`, load `@merfolk-js/mermaid-lightbox/source.css` and pass `sourcePanel: sourcePanel()` to `enhanceMermaid()`. A button beside the close button opens the source beside the diagram, or over it on a narrow screen or where the diagram would be cut off beside it, with a Copy button. It works with and without zoom. A script tag can load `dist/source.iife.js`, which defines `MermaidLightboxSource`. A page that doesn't import it gets none of it.
- `source: false` takes the source buttons off the page and leaves the one in the enlarged view; `data-mermaid-source="off"` hides both.
- New types: `SourcePanelOptions`, `SourcePanelText` and `SourcePanelIcons` from `/source`, and `LightboxPanel`. `LightboxShown` has an optional `source`.
- **The buttons look different on every page.** On the page, the Enlarge and source buttons are now faint icons with no background or border. They get stronger while the pointer is over the diagram, image or element, and on hover, on keyboard focus and while the source shows they are round, in a tint of the page's background colour (14% of the way to its text colour) with the icon in the text colour, and have no shadow. In the enlarged view, the close button always looks like that, as the zoom buttons do. It is 2.5rem, up from 2.25rem, so a diagram that fills the height of the enlarged view opens 0.25rem shorter.
- The new `--mermaid-lightbox-rest-opacity` sets how faint the buttons on the page are at rest: 0.45 by default, and 0.6 on a device that can't hover. With `placement: 'inside'`, and on images and other elements, they have a faint background, so that they show whatever is behind them.
- New custom properties restyle every round button at once, the zoom pill included: `--mermaid-lightbox-control-bg`, `--mermaid-lightbox-control-text` and `--mermaid-lightbox-control-radius`.
- `--mermaid-lightbox-hover` no longer does anything, and `--mermaid-lightbox-border` no longer applies to the buttons, which have no border; it still sets the source block's. `--mermaid-lightbox-bg` must now be an opaque colour: a button's background is mixed from it, so with `transparent` it is see-through and with a gradient there is none. A page that restyles the buttons, such as with `.mermaid-enlarge { background: #fff }`, should set the `--mermaid-lightbox-control-*` properties instead, or its icons may not show either.
- A diagram's Enlarge and source buttons and the dialog's close button show their names in a chip on hover and keyboard focus, in place of the browser's `title` tooltip. `tooltips: false` on `enhanceMermaid()`, `enhanceImages()` or `enhanceLightbox()` keeps `title`. The Enlarge button of an image or another element always keeps `title`.
- A page can replace the buttons' icons. In CSS, `--mermaid-lightbox-icon-enlarge`, `-source`, `-close`, `-zoom-in`, `-zoom-out` and `-fit` each take an image, and `--mermaid-lightbox-icon-size` sets the size of them all. In script, `enhanceMermaid()`, `enhanceImages()`, `enhanceLightbox()` and `zoom()` take an `icons` option with SVG markup, which must be markup you trust. The buttons keep their names, focus and keys.
- New types: `EnhanceIcons` and `LightboxIcons`, and `ZoomIcons` from `/zoom`.
- On a page that reads right to left, the close button is as far from the panel's side as from its top.
- `zoom.css` and `source.css` need the chips' styles in `style.css`, so load them from the same version.
- The size budgets are now 6450 B for the ES module, 5850 B for the script-tag bundle, 4650 B for `style.css` and 2450 B for `zoom.css`, gzipped.
- Zoom in the enlarged view, as an opt-in add-on: import `zoom` from `@merfolk-js/mermaid-lightbox/zoom` and load `@merfolk-js/mermaid-lightbox/zoom.css`. It adds pinch, Ctrl or ⌘ + wheel, drag, double-click, the `+`, `-` and `0` keys and three buttons. A plain wheel still scrolls, and so do the arrow, page, Home and End keys. With zoom on, text in the enlarged view can't be selected. A script tag can load `dist/zoom.iife.js`, which defines `MermaidLightboxZoom`. A page that doesn't import it gets none of it.
- `enhanceMermaid()`, `enhanceImages()` and `enhanceLightbox()` take a `zoom` option.
- The zoom buttons show their names above them on hover and keyboard focus. `zoom({ tooltips: false })` uses the browser's own tooltips.
- New types: `ZoomOptions` and `ZoomText` from `/zoom`, and `LightboxZoom` and `LightboxShown`.
- The zoom and source files have their own size budgets, and the size check fails if a core file contains code from either.
- The demo pages turn on zoom and the source panel.
- The demo pages have a light and dark mode toggle in the header. They follow the system until it is pressed.
- Releases publish from a GitHub environment that only `main` can deploy to, and pnpm waits 3 days before resolving a newly published dependency version.
- The README names the maintainer and how to support the work, and the package lists its author’s GitHub profile and `funding` links to GitHub Sponsors and Ko-fi.
- The demo pages use Mermaid 13 by default and take `?mermaid=12`.
- On the demo page in dark mode, Mermaid 13 drew an error in place of the first diagram. The browser tests now check every demo diagram in light and dark mode.
- On the demo pages, a diagram whose part of Mermaid fails to load now says so and offers a reload, in place of Mermaid's “Syntax error in text” graphic. A browser keeps a failed import until the page reloads.

## 0.9.1

- Mermaid 13 is supported: the `mermaid` peer range is now `^11.0.0 || ^12.0.0 || ^13.0.0`, and every browser test also runs against Mermaid 13.
- With Mermaid 13 and a selector that matches the class `mermaid` alone, such as the default `.mermaid`, clicking a diagram did not open it. Mermaid 13 gives the drawing's own `<svg>` that class, so the click was taken for one on a diagram that had not been drawn. Nothing inside an `<svg>` is treated as a diagram now. The Enlarge button was not affected, nor was a selector such as `pre.mermaid`.
- The demo pages take `?mermaid=13`.
- The demo pages moved to <https://mermaid-lightbox.merfolkjs.com/>. The old address redirects there.
- The demo pages have a share card for link previews, the merfolk-js favicon, clearer titles, and a `robots.txt` and sitemap.

## 0.9.0

- The package is now published as `@merfolk-js/mermaid-lightbox`, and the repository has moved to [merfolk-js/mermaid-lightbox](https://github.com/merfolk-js/mermaid-lightbox). Install the new name and change imports from `mermaid-lightbox` and `mermaid-lightbox/style.css` to `@merfolk-js/mermaid-lightbox` and `@merfolk-js/mermaid-lightbox/style.css`. Nothing else changed: the API, the class names and the `data-mermaid-lightbox` attribute are the same. `mermaid-lightbox` stays on npm at 0.8.0 and is deprecated.

## 0.8.0

- `enhanceLightbox({ selector })` gives any element the Enlarge button and dialog, such as a wide table or code block. The dialog shows a copy at the element's own full size, with its IDs renamed, and scrolls when it is bigger than the screen. Hooks change what is shown: `copy(el)` builds the node, `size(el)` gives its size, and `label(el)` names it. Diagrams are skipped, and the `data-mermaid-lightbox` attribute works as it does for images. The demo page has a wide table.
- `enhanceImages()` is now `enhanceLightbox()` with settings for images; it behaves as before. Each image's wrapper also has the class `mermaid-lightbox-item`, the wrapper class every element gets.
- When two calls select the same element, only the first gives it a button, so one click never opens two dialogs.
- `copyWithUniqueIds(el)` is exported: the deep copy with renamed IDs that `cloneForLightbox()` uses, for any element. It also renames IDs that `for`, `headers` and `list` refer to.
- The size budgets rise to 6000 B for the ES module and 5500 B for the script-tag bundle, gzipped.

## 0.7.1

- The source button's icon is now `</>`, with a slash between the angle brackets, as 0.4.0 described it, so it reads as code rather than as a pair of arrows.

## 0.7.0

- `enhanceImages()` gives images the same Enlarge button and dialog as diagrams. It does nothing unless a page calls it. `selector` chooses the images, and a `data-mermaid-lightbox="off"` or `"on"` attribute on an image or any element around it leaves images out or puts them back. An image is shown no larger than its natural size, from the widest candidate in its `srcset`; images inside links, inside Mermaid diagrams and in either dialog are skipped, so it runs beside `enhanceMermaid()` without enlarging a diagram twice. The demo page has an image.
- The size budgets rise to 5500 B for the ES module, 5000 B for the script-tag bundle and 2750 B for the stylesheet, gzipped.
- The README shows how to set the custom properties, and where `--mermaid-lightbox-source-gap` has to be set to reach the source block.

## 0.6.0

- The source opens 1.5rem below its diagram, up from 0.5rem, so it reads as a block of its own. The new `--mermaid-lightbox-source-gap` custom property sets the space.

## 0.5.0

- Opening a diagram's source now scrolls the page to show it when it would open out of sight, such as below a tall diagram. The page scrolls only as far as it needs to, and not at all when the source is already in view; it scrolls smoothly unless the user prefers reduced motion.
- The demo pages' header drops its Docs link, which went to the same place as the GitHub link.

## 0.4.0

- Each diagram gets a second button, `</>`, beside Enlarge. It shows the diagram's Mermaid source under it and hides it again. The source is the text the element held before Mermaid drew it, so `enhanceMermaid()` has to see the diagram first: call it before `mermaid.run()`, or give the diagram a `data-mermaid-source-text` attribute. A diagram whose source isn't known gets no button.
- The button is on by default. `source: false` turns it off everywhere, and a `data-mermaid-source="off"` or `"on"` attribute on a diagram or any ancestor, such as `<body>`, overrides the option for the diagrams inside. `text.source(label)` translates its accessible name.
- The buttons no longer cover a corner of the diagram. A diagram's figure now has 2.5rem of padding above and below it, and the buttons sit in the space above. This makes each diagram 5rem taller on the page; set `--mermaid-lightbox-gutter: 0` to put the buttons back over the diagram.
- A page can supply the source block itself, to show it with its own highlighting: a `.mermaid-source` element in the diagram's figure, or right after the diagram, is shown and hidden by the button in place of the plain block the library builds.
- The Enlarge, source and close buttons now show their names as tooltips on hover, as well as giving them to assistive technology.
- The size budgets rise from 4000 B to 4500 B for the ES module and from 3500 B to 4000 B for the script-tag bundle, gzipped.

Version 0.3.1 was never published to npm, because its publish step failed. Its changes first shipped in this release:

- Enlarge buttons now appear in a hidden tab, such as one opened in the background. A browser runs no animation frames there, so the scan that waits for one now runs after 100 ms at the latest.
- The demo pages are now hosted at <https://mermaid-lightbox.jasonworden.com/>, published from `main` by the `pages` workflow.
- CI pins its actions to commit SHAs, runs each check as its own step and adds spelling (typos), unused code (knip), workflow (actionlint, zizmor), CodeQL and pull request title checks; Dependabot keeps the actions and dev dependencies current. `pnpm verify` runs the new checks; publishing runs `pnpm verify:node`. The repository now has a Code of Conduct.

## 0.3.0

- A framework that replaces a diagram's `class` attribute, as Vue and React do when a class binding changes, no longer leaves it without the classes that position its Enlarge button. The library now watches `class` changes on diagrams and their figures as well as added and removed elements.
- With `observe: true`, the page is scanned far less often. A scan now runs at most once a frame, and not again for the changes the scan itself made. Changes outside any diagram or its figure no longer cause one. While Mermaid draws 20 diagrams, the scans drop from 501 to 18. An Enlarge button now appears on the frame after its diagram is drawn rather than straight away. `open()` and `refresh()` still act at once.
- A Vue demo page, `demo/vue.html`, and a browser test against it that re-renders diagrams the ways a framework does.

## 0.2.0

- Mermaid 12 is supported alongside Mermaid 11, and the browser tests run against both. `mermaid` is now an optional peer dependency, `^11.0.0 || ^12.0.0`.
- Venn, Ishikawa, Cynefin and Wardley diagrams get their own button labels.

## 0.1.1

- No code changes. First version published from CI, with npm provenance.

## 0.1.0

- First version of the library: an Enlarge button and a modal `<dialog>` for Mermaid diagrams, with unique IDs in the enlarged copy.
