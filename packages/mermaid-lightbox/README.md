# mermaid-lightbox

An Enlarge button and a modal dialog for [Mermaid](https://mermaid.js.org/) diagrams. It works on any page that Mermaid draws SVGs into, whatever built the page.

- **No duplicate IDs.** Mermaid scopes each diagram's CSS and arrowheads to IDs, so a plain copy of the SVG breaks the page's ID uniqueness. The enlarged copy gets its own IDs, and every reference to them is rewritten.
- **A real dialog.** A native `<dialog>` opened with `showModal()`: focus stays inside, the page behind is inert, Escape closes it and focus returns to the button.
- **Readable sizes.** The copy opens at up to 1.25× its natural size, which makes Mermaid's 16px labels 20px, or smaller if that is what fits. A diagram that would need to be under 0.75× scrolls instead, and on phones the dialog is full-screen.
- **The source, one click away.** A second button shows the Mermaid source under the diagram, for pages that teach as well as show.
- **Images and anything else, if you want them.** `enhanceImages()` gives photos and screenshots the same button and dialog, and `enhanceLightbox()` does it for any element you select, such as wide tables. Both are off unless you call them.
- **Zoom, if you want it.** `zoom()` adds pinch, drag, double-click and three buttons to the enlarged view. A page that doesn't import it downloads none of it. See [Zoom](#zoom).
- **The source in the enlarged view, if you want it.** `sourcePanel()` shows it beside the diagram, highlighted if the page has it highlighted. It is an add-on like zoom. See [Source in the enlarged view](#source-in-the-enlarged-view).
- **Small.** About 6.4 KB of JavaScript and 4.4 KB of CSS, gzipped, with everything but the two add-ons; a bundler drops `enhanceImages()` and `enhanceLightbox()` if you don’t import them. Zoom adds about 4 KB of JavaScript and 3 KB of CSS, and the source panel 1.4 KB and 2.6 KB. No dependencies.

**[Try the demo](https://merfolk-mermaid-lightbox.jasonworden.com/)** or read [the post that introduces it](https://jasonworden.com/blog/introducing-mermaid-lightbox/).

> **Status:** part of [mermaid-kit](https://github.com/merfolk-js/mermaid-kit), and no longer published on its own. [`@merfolk-js/mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/mermaid-kit) ships a copy of it and exports `enhanceMermaid()`, `enhanceImages()` and `enhanceLightbox()` from `/lightbox`. The kit has both add-ons too, as its `zoom` and `sourcePanel` options and from `/lightbox/zoom` and `/lightbox/source`.

## Install

A site that uses one of the kits already has it: see [Enlarge images too](https://merfolk-astro.jasonworden.com/options/#enlarge-images-too).

The last version published on its own is `@merfolk-js/mermaid-lightbox` 0.11.0. It stays on npm and keeps working, with both add-ons, but gets no more releases. The imports below are the ones of that package.

## Use

With a bundler:

```js
import mermaid from "mermaid";
import { enhanceMermaid } from "@merfolk-js/mermaid-lightbox";
import "@merfolk-js/mermaid-lightbox/style.css";

enhanceMermaid({ selector: "pre.mermaid" });
await mermaid.run({ querySelector: "pre.mermaid" });
```

Without one, load the built files:

```html
<link rel="stylesheet" href="mermaid-lightbox/dist/style.css" />
<script src="mermaid/dist/mermaid.min.js"></script>
<script src="mermaid-lightbox/dist/mermaid-lightbox.iife.js"></script>
<script>
  MermaidLightbox.enhanceMermaid();
</script>
```

Call `enhanceMermaid()` once, before or after Mermaid runs. It watches the page, so diagrams that are drawn, redrawn or added later get a button too.

## Options

| Option               | Default      | What it does                                                                                                                                                                                                                                                                            |
| -------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selector`           | `'.mermaid'` | Selects the elements Mermaid draws diagrams into.                                                                                                                                                                                                                                       |
| `root`               | `document`   | Where to look for diagrams.                                                                                                                                                                                                                                                             |
| `placement`          | `'wrap'`     | `'wrap'` puts the diagram and its button in a new `.mermaid-figure`. `'inside'` adds the button to the diagram's own element.                                                                                                                                                           |
| `closeOn`            | `[]`         | Names of events on `document` that close the dialog, such as your theme toggle's event.                                                                                                                                                                                                 |
| `openOnDiagramClick` | `true`       | Clicking the diagram, or the space above and below it, opens the dialog too, except on a link.                                                                                                                                                                                          |
| `observe`            | `true`       | Watch the page with a `MutationObserver`. With `false`, call `refresh()` yourself.                                                                                                                                                                                                      |
| `minScale`           | `0.75`       | Smallest scale a diagram is shown at. Below it the diagram scrolls.                                                                                                                                                                                                                     |
| `openScale`          | `1.25`       | Largest scale a diagram opens at, however much space there is. Mermaid draws labels at 16px, so the default opens them at up to 20px. Give it `maxScale`'s value to fill the space.                                                                                                     |
| `maxScale`           | `2`          | Largest scale a diagram is fitted to the space at: when it opens, up to `openScale`, and with zoom's Fit button.                                                                                                                                                                        |
| `source`             | `true`       | Give each diagram a button that shows its Mermaid source. See [Source](#source).                                                                                                                                                                                                        |
| `labels`             | `{}`         | Extra diagram names, keyed by the SVG's `aria-roledescription`.                                                                                                                                                                                                                         |
| `text`               | English      | `enlarge(label)`, `enlarged(label)`, `close` and `source(label)`: the accessible names, for translation.                                                                                                                                                                                |
| `tooltips`           | `true`       | Show the names of the Enlarge, source and close buttons in the browser's own tooltips, from `title`. Set `false` if the page shows tooltips of its own: the buttons then have no `title`, and keep their `aria-label`. The add-ons have their own option, such as `zoom({ tooltips })`. |
| `icons`              | none         | SVG markup for the `enlarge`, `source` and `close` icons, in place of the library's. See [Your own icons](#your-own-icons).                                                                                                                                                             |
| `zoom`               | off          | `zoom()` from the `/zoom` entry, to zoom in the dialog. See [Zoom](#zoom).                                                                                                                                                                                                              |
| `sourcePanel`        | off          | `sourcePanel()` from the `/source` entry, to show the source in the dialog. See [Source in the enlarged view](#source-in-the-enlarged-view).                                                                                                                                            |

`enhanceMermaid()` returns `{ dialog, refresh(), open(diagram), close(), destroy() }`. `destroy()` removes everything the call added. When two calls find the same diagram, the first to give it a button keeps it, until that call is destroyed.

The helpers are exported too: `cloneForLightbox(svg)`, `copyWithUniqueIds(el)`, `lightboxScale(natural, available, limits?)`, `naturalSize(svg)` and `diagramLabel(svg, custom?)`.

## Zoom

The enlarged view can zoom in and out and move around, for a diagram that is still too small to read there. It is a separate entry point, and it is off unless you import it and pass it in:

```js
import { enhanceMermaid } from "@merfolk-js/mermaid-lightbox";
import { zoom } from "@merfolk-js/mermaid-lightbox/zoom";
import "@merfolk-js/mermaid-lightbox/style.css";
import "@merfolk-js/mermaid-lightbox/zoom.css";

enhanceMermaid({ zoom: zoom() });
```

Without a bundler:

```html
<link rel="stylesheet" href="mermaid-lightbox/dist/style.css" />
<link rel="stylesheet" href="mermaid-lightbox/dist/zoom.css" />
<script src="mermaid/dist/mermaid.min.js"></script>
<script src="mermaid-lightbox/dist/mermaid-lightbox.iife.js"></script>
<script src="mermaid-lightbox/dist/zoom.iife.js"></script>
<script>
  MermaidLightbox.enhanceMermaid({ zoom: MermaidLightboxZoom.zoom() });
</script>
```

`enhanceImages()` and `enhanceLightbox()` take the same `zoom` option. A page that doesn't import `zoom()` gets none of it: no code, styles, buttons or listeners.

| Input                                     | What it does                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Pinch on a trackpad, or Ctrl or ⌘ + wheel | Zooms at the pointer, anywhere on the dialog.                                                        |
| Pinch with two fingers on the content     | Zooms, keeping the point between the fingers in place.                                               |
| Double-click or double-tap                | Goes back to the size it opened at, or to fit if that is smaller. From there, zooms in on that spot. |
| Zoom in and zoom out buttons              | One step of ×1.25.                                                                                   |
| Fit button                                | Brings all of the content into view, above the buttons.                                              |
| `+` or `=`, `-`, `0`                      | Zoom in, zoom out, fit.                                                                              |
| Arrows, Page Up, Page Down, Home, End     | Scroll the content, when there is more of it than fits.                                              |
| Plain wheel, two-finger swipe             | Scrolls, as without zoom. It never zooms.                                                            |
| Drag with the mouse, one finger on touch  | Moves the content. A drag doesn't follow a link or close the dialog.                                 |
| Scrollbars                                | Scroll, as without zoom.                                                                             |

These keys do nothing while Ctrl, ⌘ or Alt is held, so the browser's own shortcuts still work, or while you type in an `input`, `textarea`, `select` or editable element inside the enlarged content.

**With zoom on, dragging moves the content, so text in the enlarged view can't be selected.** A click that doesn't drag still follows a link.

The diagram opens at the same size as without zoom, or smaller if it takes that to clear the buttons; `minScale`, `openScale` and `maxScale` still limit it. Fit is the size at which all of it is in view above the buttons, no larger than `maxScale` or `max`. On a large screen that is often larger than the size it opens at. You can zoom out as far as fit, or as far as `minScale` if that is smaller and above 0, and in as far as `max`. Zoom never takes an `<img>` past its natural size, or past the size it opened at if that is larger, as it would blur.

Images found with `enhanceLightbox({ selector: "img" })` open at the size they have on the page and stop there, so use [`enhanceImages()`](#images) for images that should zoom.

The buttons sit in a pill at the bottom of the panel, which fills the dialog. Each shows its name above it on hover and keyboard focus. A button with nothing left to do is dimmed. When there is nothing to zoom, as with a small image, there are no buttons. HTML content (anything that isn't an `<svg>`, `<img>`, `<canvas>` or `<video>`) zooms in Chrome 128+, Firefox 126+ and Safari 26.4+; in older browsers it opens as it does without zoom.

There are no instructions on screen. A diagram larger than the view runs under the buttons to the dialog's edges, and fades over the last `1rem` where there is more of it, except where scrollbars take up space and show that already. A diagram that opens larger than the view slides a little and back, once. A plain wheel over content with nothing to scroll that way makes the buttons pulse. With reduced motion nothing slides or glides, and the pulse is a ring that fades.

`zoom()` takes four options:

| Option     | Default | What it does                                                                                                                                                                     |
| ---------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `max`      | `4`     | The largest scale you can zoom to, as a multiple of the natural size. Never less than the opening scale. The default for an image is `1`, as it blurs past its own size.         |
| `tooltips` | `true`  | Show each button's name in the browser's own tooltip, from `title`. `false` leaves `title` off. The other buttons follow the `tooltips` option of the call you pass `zoom()` to. |
| `icons`    | none    | SVG markup for the `zoomIn`, `zoomOut` and `fit` icons, in place of the library's. See [Your own icons](#your-own-icons).                                                        |
| `text`     | English | The names, for translation, below.                                                                                                                                               |

| `text` key | Default                         | Names                                                                               |
| ---------- | ------------------------------- | ----------------------------------------------------------------------------------- |
| `group`    | `'Zoom'`                        | The group of buttons.                                                               |
| `zoomIn`   | `'Zoom in'`                     | The zoom in button.                                                                 |
| `zoomOut`  | `'Zoom out'`                    | The zoom out button.                                                                |
| `fit`      | `'Fit to view'`                 | The fit button.                                                                     |
| `level`    | ``(percent) => `${percent}%` `` | What a screen reader hears after a zoom: the scale as a percentage of natural size. |

## Source in the enlarged view

The enlarged view can show the diagram's Mermaid source next to it. Like zoom, this is a separate entry point, and it is off unless you import it and pass it in:

```js
import { enhanceMermaid } from "@merfolk-js/mermaid-lightbox";
import { sourcePanel } from "@merfolk-js/mermaid-lightbox/source";
import "@merfolk-js/mermaid-lightbox/style.css";
import "@merfolk-js/mermaid-lightbox/source.css";

enhanceMermaid({ sourcePanel: sourcePanel() });
```

Without a bundler:

```html
<link rel="stylesheet" href="mermaid-lightbox/dist/style.css" />
<link rel="stylesheet" href="mermaid-lightbox/dist/source.css" />
<script src="mermaid/dist/mermaid.min.js"></script>
<script src="mermaid-lightbox/dist/mermaid-lightbox.iife.js"></script>
<script src="mermaid-lightbox/dist/source.iife.js"></script>
<script>
  MermaidLightbox.enhanceMermaid({ sourcePanel: MermaidLightboxSource.sourcePanel() });
</script>
```

It works with or without `zoom`; to have both, pass both. Only `enhanceMermaid()` takes it, as an image or a table has no Mermaid source. It adds about 1.4 KB of JavaScript and 2.6 KB of CSS, gzipped.

A `</>` button beside the close button shows and hides the source. Where the dialog's panel is at least 56rem wide, the source opens on the left of the diagram, which shrinks to fit the space that is left. A wide diagram can go below `minScale` for that, to half of it, and scrolls if it is wider still. On a narrower panel, such as on a phone, the source covers the diagram until you hide it. Every opening starts with the source hidden.

The source is the same text as the [source button](#source) on the page shows, found in the same way, and a diagram whose source isn't known gets no button here either. If the page has [its own source block](#your-own-source-block), this panel shows a copy of the first `<pre>` in it, with its highlighting. The copy keeps the elements around that `<pre>`, as a highlighter's styles can depend on them, and leaves out the rest of the block, such as a copy button. Styles that depend on an element outside the block don't reach it. Without such a block, or without a `<pre>` in it, the panel shows plain text. The two buttons turn off separately:

| Setting                                                         | On the page | In the enlarged view |
| --------------------------------------------------------------- | ----------- | -------------------- |
| `enhanceMermaid({ source: false, sourcePanel: sourcePanel() })` | Off         | On                   |
| `data-mermaid-source="off"` on a diagram or anything around it  | Off         | Off                  |

`sourcePanel()` takes three options:

| Option     | Default | What it does                                                                                        |
| ---------- | ------- | --------------------------------------------------------------------------------------------------- |
| `tooltips` | `true`  | Show the button's name in the browser's own tooltip, from `title`. `false` leaves `title` off.      |
| `icons`    | none    | SVG markup for the `source` icon, in place of the library's. See [Your own icons](#your-own-icons). |
| `text`     | English | The names and messages, for translation, below.                                                     |

| `text` key | Default            | What it is                                    |
| ---------- | ------------------ | --------------------------------------------- |
| `show`     | `'Show source'`    | The button's name while the source is hidden. |
| `hide`     | `'Hide source'`    | The button's name while the source shows.     |
| `label`    | `'Mermaid source'` | The panel's accessible name.                  |

## How it works

```mermaid
flowchart TD
  start["enhanceMermaid()"] --> scan["Scan: give each drawn diagram an Enlarge button"]
  start --> observer["MutationObserver watches the page"]
  observer -->|"a diagram is drawn, added or re-rendered"| frame["Scan again on the next frame, or after 100 ms in a hidden tab"]
  frame --> scan
  scan --> trigger["Click Enlarge, or the diagram itself"]
  trigger --> clone["cloneForLightbox(svg): copy the SVG and rename every ID and reference to it"]
  clone --> modal["showModal(): the copy is fitted between minScale and openScale"]
  modal -->|"Escape, Close or a closeOn event"| closed["Dialog closes and focus returns to the button"]
```

## Labels

The button is named after the diagram: "Enlarge flowchart", "Enlarge sequence diagram". The name comes from the `aria-roledescription` Mermaid sets on the SVG, with "diagram" as the fallback for a type the library doesn't know. Add or change names with `labels`.

## Source

Beside Enlarge, each diagram has a `</>` button that shows its Mermaid source under it, and hides it again. Turn it off at whichever level suits:

| Where       | How                                                                      |
| ----------- | ------------------------------------------------------------------------ |
| Everywhere  | `enhanceMermaid({ source: false })`                                      |
| One page    | `<body data-mermaid-source="off">`, or the same on any element around it |
| One diagram | `<pre class="mermaid" data-mermaid-source="off">`                        |

The attribute also hides the source in the [enlarged view](#source-in-the-enlarged-view), if you turned that on; `source: false` doesn't.

The nearest attribute wins, and `data-mermaid-source="on"` turns the button back on inside something that turned it off, or under `source: false`. The attribute is read when a diagram is drawn; after changing it later, call `refresh()`.

Mermaid replaces a diagram's source with the drawing and keeps no copy, so the library reads the text before Mermaid draws. That works when `enhanceMermaid()` runs before `mermaid.run()`, and for diagrams added later. Where it can't, because Mermaid ran first or the page draws with `mermaid.render()`, name the source yourself:

```html
<pre class="mermaid" data-mermaid-source-text="flowchart LR&#10;  A --> B">…</pre>
```

A diagram whose source isn't known gets no button.

### Your own source block

The block the library builds is plain text. To show the source with your site's highlighting, put a `.mermaid-source` element in the diagram's figure, or right after the diagram, and the button shows and hides that instead:

```html
<div class="mermaid-figure">
  <pre class="mermaid">flowchart LR …</pre>
  <div class="mermaid-source" hidden>
    <!-- the code block your site generator renders for the same source -->
  </div>
</div>
```

The library leaves the block's contents and styling alone, and `destroy()` leaves it on the page. Give it `hidden` so it starts closed. In a Markdown pipeline, the plugin that turns a `mermaid` fence into a diagram can emit the fence a second time inside this wrapper, for the highlighter to render like any other code block.

## Images

The same dialog works for images, but only on a page that asks for it:

```js
import { enhanceImages } from "@merfolk-js/mermaid-lightbox";

enhanceImages({ selector: "article img" });
```

Each image gets an Enlarge button over its top-right corner, named from its `alt` text ("Enlarge image: A cat"), and clicking the image opens it too. The dialog shows the image no larger than its natural size, shrunk to fit the screen. For a responsive image, it asks for the widest candidate in the `srcset`. An image inside a link is left alone, since clicking it already goes somewhere, and so is any image inside a Mermaid diagram or either dialog: `enhanceImages()` and `enhanceMermaid()` can run on the same page with a broad selector, and each control opens only its own dialog.

The enlarged image has no panel around it: there is the image, its caption and a close button in the corner of the screen, on the page's background color. It grows out of its place on the page and goes back there when it closes, unless the reader prefers reduced motion. A click anywhere but on the caption closes it. With [zoom](#zoom), the buttons are beside the close button, a click on the image leaves it open, and the caption hides while the image is larger than the screen. For the panel that diagrams have, pass `frame: true`.

The caption is the `<figcaption>` of the `<figure>` the image is in. If your captions are something else, say where they are:

```js
enhanceImages({ caption: (img) => img.closest(".photo")?.querySelector(".credit") });
```

Choose images at whichever level suits:

| Where                | How                                                                                    |
| -------------------- | -------------------------------------------------------------------------------------- |
| A part of every page | `enhanceImages({ selector: "article img" })`                                           |
| Leave one page out   | `<body data-mermaid-lightbox="off">`, or the same on any element around the images     |
| Leave one image out  | `<img data-mermaid-lightbox="off" …>`                                                  |
| Only images you mark | `enhanceImages({ selector: "img[data-mermaid-lightbox='on']" })`, then mark each image |

The nearest attribute wins, so `data-mermaid-lightbox="on"` turns an image back on inside something that turned it off. After changing the attribute, call `refresh()`.

Each image, or the `<picture>` around it, goes in a new `<span class="mermaid-lightbox-image">`. The wrapper is a block as wide as the image; style it to centre an image or add space around it.

| Option             | Default        | What it does                                                                                                                                                                           |
| ------------------ | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `selector`         | `'img'`        | Selects the images to enlarge.                                                                                                                                                         |
| `root`             | `document`     | Where to look for images.                                                                                                                                                              |
| `closeOn`          | `[]`           | Names of events on `document` that close the dialog.                                                                                                                                   |
| `openOnImageClick` | `true`         | Clicking the image opens the dialog too.                                                                                                                                               |
| `observe`          | `true`         | Watch for images added later. With `false`, call `refresh()` yourself.                                                                                                                 |
| `minScale`         | `0`            | Smallest scale an image is shown at. Below it the image scrolls; `0` always fits it.                                                                                                   |
| `maxScale`         | `1`            | Largest scale an image is shown at. Above 1 it would blur.                                                                                                                             |
| `frame`            | `false`        | Put the enlarged image in a panel, as a diagram is.                                                                                                                                    |
| `caption`          | `<figcaption>` | `caption(img)`: what to say under the enlarged image, as text or as an element whose content is copied. Nothing, or an empty string, shows none.                                       |
| `text`             | English        | `enlarge(alt)`, `enlarged(alt)` and `close`: the accessible names, for translation.                                                                                                    |
| `tooltips`         | `true`         | Show the names of the Enlarge and close buttons in the browser's own tooltips, from `title`. `false` leaves `title` off. The zoom buttons have their own option, `zoom({ tooltips })`. |
| `icons`            | none           | SVG markup for the `enlarge` and `close` icons, in place of the library's. See [Your own icons](#your-own-icons).                                                                      |
| `zoom`             | off            | `zoom()` from the `/zoom` entry, to zoom in the dialog. See [Zoom](#zoom).                                                                                                             |

`enhanceImages()` returns `{ dialog, refresh(), open(img), close(), destroy() }`, like `enhanceMermaid()`.

## Anything else

`enhanceLightbox()` gives any element you select the same button and dialog, such as a table or code block too wide for the page:

```js
import { enhanceLightbox } from "@merfolk-js/mermaid-lightbox";

enhanceLightbox({ selector: "article table" });
```

The dialog shows a copy of the element at its own full size, including any part that scrolled on the page, and scrolls if that is bigger than the screen. The copy's IDs get a `-lightbox` suffix, and the references to them (`for`, `headers`, `aria-labelledby`, `url(#…)`, `href="#…"`) follow, so nothing on the page is duplicated. The copy lives in the dialog at the end of `<body>`, so style it through its own classes, or through `.mermaid-lightbox-inner`, rather than through a parent such as `article table`.

Each element goes in a new `<span class="mermaid-lightbox-item">` with its button, and the button is named from the element's `aria-label` or `title` ("Enlarge: Prices"). Clicking the element opens it too, except on a link or a form control inside it. Diagrams, and anything in either dialog, are skipped, and `data-mermaid-lightbox="off"` and `"on"` work as they do for [images](#images).

Hooks change what the dialog shows:

| Option        | Default                    | What it does                                                                                          |
| ------------- | -------------------------- | ----------------------------------------------------------------------------------------------------- |
| `selector`    | required                   | Selects the elements to enlarge.                                                                      |
| `copy(el)`    | a copy with renamed IDs    | Returns the new node the dialog shows, such as an `<img>` of a `<canvas>`. Never return `el`.         |
| `size(el)`    | the element's full size    | Returns `{ width, height }` at a scale of 1, or `null` to not open yet.                               |
| `label(el)`   | `aria-label`, then `title` | The name passed to `text`.                                                                            |
| `minScale`    | `1`                        | Smallest scale the copy is shown at. Below it the copy scrolls. Use `0` for pictures that can shrink. |
| `maxScale`    | `1`                        | Largest scale the copy is shown at.                                                                   |
| `openOnClick` | `true`                     | Clicking the element opens the dialog too.                                                            |
| `text`        | English                    | `enlarge(label)`, `enlarged(label)` and `close`: the accessible names, for translation.               |

`root`, `closeOn`, `observe`, `tooltips` and `icons` work as they do for images, and `zoom` as in [Zoom](#zoom). It returns `{ dialog, refresh(), open(el), close(), destroy() }`. `enhanceImages()` is `enhanceLightbox()` with image settings: its `copy` asks for the widest `srcset` candidate and its `size` is the image's natural size. When two calls match the same element, the first one to wrap it keeps it.

`copyWithUniqueIds(el)`, the default `copy`, is exported for a hook that changes the copy afterwards.

## Markup you already have

If a diagram already sits in a `.mermaid-figure` with a `.mermaid-enlarge` button, the library uses them and adds nothing:

```html
<div class="mermaid-figure">
  <pre class="mermaid">flowchart LR …</pre>
  <button
    type="button"
    class="mermaid-enlarge"
    aria-haspopup="dialog"
    data-label="flowchart"
    aria-label="Enlarge flowchart"
  ></button>
</div>
```

The button's `data-label` names the diagram. The stylesheet hides the button until the diagram is drawn, so it never shows without JavaScript.

## Frameworks that re-render

The default, `placement: 'wrap'`, moves each diagram into a new wrapper element. That is fine for static HTML and for Markdown-based site generators. Where a framework owns the diagram's place in the page (React, Vue), use `placement: 'inside'`: the button goes inside the element Mermaid draws into, and nothing is moved. Either way, a button that a re-render removes is put back.

Wrapping also changes what the diagram's siblings are, which can affect CSS such as `pre + p`. `placement: 'inside'` avoids that too.

The [Vue demo](https://merfolk-mermaid-lightbox.jasonworden.com/vue.html) and its browser test cover this: Mermaid redrawing into the same element, Vue replacing and removing elements, and Vue rewriting a diagram's `class` attribute.

## Other packages

Three packages do something similar, each for one docs framework. As of December 2026:

| Package                                                                                                      | Enlarged copy                                                                    | Dialog                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [vitepress-mermaid-zoom](https://www.npmjs.com/package/vitepress-mermaid-zoom) 1.0.2                         | None: the diagram itself moves into an overlay, so IDs stay unique.              | `role="dialog"`, Escape closes, focus returns. Focus isn't kept inside, and it opens only on a click: there's no button.   |
| [docsify-mermaid-zoom](https://www.npmjs.com/package/docsify-mermaid-zoom) 3.0.0                             | None: pan and zoom in place, with d3.                                            | None. Its two buttons are icons with no accessible name.                                                                   |
| [docusaurus-plugin-mermaid-pan-zoom](https://www.npmjs.com/package/docusaurus-plugin-mermaid-pan-zoom) 1.7.0 | A plain `cloneNode(true)`, so every ID in the diagram is duplicated in the page. | A `<div>` overlay with no dialog role; focus isn't moved into it or returned. Escape closes, and its buttons are labelled. |

The Docusaurus plugin also copies the source to the clipboard. That is here too, if you [turn it on](#source-in-the-enlarged-view), and so are [pan and zoom](#zoom).

## Styling

On the page, the Enlarge and source buttons are faint icons in the text colour, so they don't draw the eye from the diagram. They get stronger while the pointer is over the diagram, image or element, and start a little stronger on a touch screen. When the pointer or the keyboard reaches one, or while the source shows, it is a round button in a tint of the background colour, 14% of the way to the text colour, with its icon in the text colour: light grey on a light page, dark grey on a dark one. The round buttons in the enlarged view always look like that, the [zoom](#zoom) buttons included. With `placement: 'inside'`, and on images and other elements, the faint icons have a faint background too, as they are over the diagram's own background or the content. Hovering over a button shows its name in the browser's own tooltip.

Set these custom properties on `:root` or any ancestor. The defaults are system colours, which follow the page's `color-scheme`.

| Property                            | Styles                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------- |
| `--mermaid-lightbox-bg`             | Panel background; the buttons' background is a tint of it                                     |
| `--mermaid-lightbox-text`           | Text colour, and the buttons' icons                                                           |
| `--mermaid-lightbox-control-bg`     | Background colour of the round buttons, on its own. The buttons on the page ignore it at rest |
| `--mermaid-lightbox-control-text`   | Icon colour of the round buttons, on its own. The buttons on the page ignore it at rest       |
| `--mermaid-lightbox-control-radius` | Corner radius of every button, `999px` by default                                             |
| `--mermaid-lightbox-rest-opacity`   | Opacity of the buttons on the page at rest, `0.45` by default, or `0.6` on a touch screen     |
| `--mermaid-lightbox-border`         | Border of the source block and panel                                                          |
| `--mermaid-lightbox-backdrop`       | Colour behind the panel                                                                       |
| `--mermaid-lightbox-image-backdrop` | Color behind an image with no panel. The default is `--mermaid-lightbox-bg`                   |
| `--mermaid-lightbox-radius`         | Corner radius of the panel                                                                    |
| `--mermaid-lightbox-gutter`         | Space above and below each diagram                                                            |
| `--mermaid-lightbox-source-gap`     | Space between a diagram and its source                                                        |

`--mermaid-lightbox-bg` must be an opaque colour, not `transparent` or a gradient: the buttons' background is mixed from it. To restyle the buttons, set the `--mermaid-lightbox-control-*` properties rather than a `background` on `.mermaid-enlarge`, which leaves the icon's colour as it was.

They're plain CSS: set them in your own stylesheet, with no option to pass. For example:

```css
:root {
  --mermaid-lightbox-radius: 0.5rem;
  --mermaid-lightbox-source-gap: 2rem;
}

/* Only the diagrams in one part of the page */
.docs-content {
  --mermaid-lightbox-gutter: 1.5rem;
}
```

The buttons sit in the space above the diagram, 2.5rem by default, so they never cover it. With `--mermaid-lightbox-gutter: 0` they sit over its top-right corner instead.

The source opens 1.5rem below the diagram; `--mermaid-lightbox-source-gap` changes that. The block the library builds goes after the diagram's figure, not inside it, so set the property on `:root`, an element that holds both, or `.mermaid-source` itself; set on `.mermaid-figure` alone, it won't reach the source.

The copy in the dialog keeps the colours Mermaid drew it with. If your theme toggle redraws diagrams, pass its event in `closeOn`.

`zoom.css` and `source.css` use the same properties, so the three `--mermaid-lightbox-control-*` ones restyle the add-ons' buttons along with the others.

### The source's box

`source.css` has more, for the box that [`sourcePanel()`](#source-in-the-enlarged-view) shows the source in:

| Property                                 | Styles                                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------------- |
| `--mermaid-lightbox-source-bg`           | Background, a 5% tint of the dialog's by default                                 |
| `--mermaid-lightbox-source-text`         | Text colour                                                                      |
| `--mermaid-lightbox-source-border`       | Colour of the border, `--mermaid-lightbox-border` by default                     |
| `--mermaid-lightbox-source-border-width` | Width of the border, `1px` by default                                            |
| `--mermaid-lightbox-source-font`         | Font of the code, as a `font` shorthand: `0.8125rem/1.6 ui-monospace, monospace` |
| `--mermaid-lightbox-source-padding`      | Space around the code, `0.875rem` by default                                     |
| `--mermaid-lightbox-source-width`        | Width beside the diagram, from `22rem` to `44rem` with the screen's by default   |

Highlighted code keeps the background its highlighter gives it, which its colours are chosen for, and that fills the box. For anything else, the classes are `.mermaid-lightbox-source-panel` for the box and `.mermaid-lightbox-source-body` in it. The button is `.mermaid-lightbox-source-toggle`, with `aria-expanded="true"` while the source shows, when its two colours change places.

### Your own icons

To change the shape of an icon, set its property to an image:

| Property                           | Icon of                                           |
| ---------------------------------- | ------------------------------------------------- |
| `--mermaid-lightbox-icon-enlarge`  | The Enlarge buttons                               |
| `--mermaid-lightbox-icon-source`   | The source buttons, on the page and in the dialog |
| `--mermaid-lightbox-icon-close`    | The dialog's close button                         |
| `--mermaid-lightbox-icon-zoom-in`  | The zoom in button                                |
| `--mermaid-lightbox-icon-zoom-out` | The zoom out button                               |
| `--mermaid-lightbox-icon-fit`      | The fit button                                    |
| `--mermaid-lightbox-icon-size`     | Width and height of every icon                    |

```css
:root {
  --mermaid-lightbox-icon-close: url("https://example.com/icons/close.svg");
}
```

The image is a mask: only its shape shows, in the colour of the other icons. Use a full address or a `data:` URL, as a relative one is looked up from the library's stylesheet, not yours. An image from another site must allow it with CORS headers.

For an icon with colours of its own, or one you have as markup, pass SVG to the `icons` option:

```js
import { enhanceMermaid } from "@merfolk-js/mermaid-lightbox";
import { zoom } from "@merfolk-js/mermaid-lightbox/zoom";

const icon = (path) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${path}" /></svg>`;

enhanceMermaid({
  icons: { close: icon("M5 5l14 14M19 5L5 19") },
  zoom: zoom({ icons: { fit: icon("M4 9V4h5M20 15v5h-5") } }),
});
```

`enhanceMermaid()` takes `enlarge`, `source` and `close`, `enhanceImages()` and `enhanceLightbox()` take `enlarge` and `close`, `zoom()` takes `zoomIn`, `zoomOut` and `fit`, and `sourcePanel()` takes `source`. An icon that is missing or an empty string stays the library's. The SVG needs a `viewBox` to scale to the icon's size, and `currentColor` in it is the colour of the other icons. Leave `id`s out of the markup: the same markup goes into that button on every diagram, so an `id` in it would be on the page more than once.

**The markup goes into the page as it is, so it must be markup you trust, never user input.** Assistive technology skips it: the buttons keep their names, from `text`. A button that [came with the page](#markup-you-already-have) keeps the contents you gave it.

Two Mermaid settings that make enlarged flowcharts read better, as suggestions:

- `flowchart.subGraphTitleMargin` adds space under subgraph titles.
- Padding on `.edgeLabel p` keeps edge labels off their lines.

## Mermaid versions

Supports Mermaid 11, 12 and 13. Every browser test runs against the latest release of each, in Chromium, Firefox and WebKit, with one diagram of each of 26 types. The library never imports Mermaid, so it works with the copy your page already loads; `mermaid` is an optional peer dependency (`^11 || ^12 || ^13`) so a package manager warns about a version outside that range.

All three build their internal IDs from the SVG's ID, and the library renames that in one pass. IDs that don't contain the SVG's ID, as in older versions, are renamed one by one with their references, so the copy stays correct either way.

## Develop

Needs Node 26 and pnpm.

| Command             | What it does                                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm test`         | Unit tests in happy-dom                                                                                                                                                                                     |
| `pnpm build`        | Builds `dist/`: ES modules, script-tag bundles, types and CSS                                                                                                                                               |
| `pnpm test:size`    | Checks the built files against their size budgets                                                                                                                                                           |
| `pnpm test:e2e`     | Browser tests against the built files in Chromium, Firefox and WebKit, each with Mermaid 11, 12 and 13                                                                                                      |
| `pnpm bench`        | Timings in Chromium, written to `bench/results.md`                                                                                                                                                          |
| `pnpm demo`         | Serves the demo pages locally ([hosted copy](https://merfolk-mermaid-lightbox.jasonworden.com/), see [demo/](https://github.com/merfolk-js/mermaid-kit/blob/main/packages/mermaid-lightbox/demo/README.md)) |
| `pnpm lint:mermaid` | Checks the Mermaid diagrams in the Markdown files with [mermaid-lint](https://github.com/jasonworden/mermaid-lint)                                                                                          |
| `pnpm verify`       | Lint, Mermaid lint, spelling, unused code, types, unit tests, build and size budget                                                                                                                         |

The browser tests and benchmarks need Playwright's browsers once: `pnpm exec playwright install`. Each browser test project is named for its browser and Mermaid major, so `pnpm test:e2e --project=firefox-mermaid-11` runs one pair and `--project='*-mermaid-12'` one Mermaid version.

The package lives in the [mermaid-kit repository](https://github.com/merfolk-js/mermaid-kit), in `packages/mermaid-lightbox/`; run these scripts there. `pnpm verify` also needs typos, which `brew bundle` at the repository root installs. See [CONTRIBUTING.md](https://github.com/merfolk-js/mermaid-kit/blob/main/CONTRIBUTING.md) before opening a pull request. [AGENTS.md](https://github.com/merfolk-js/mermaid-kit/blob/main/packages/mermaid-lightbox/AGENTS.md) has this package's conventions, including when a pull request bumps the version. Report security problems privately, as [SECURITY.md](https://github.com/merfolk-js/mermaid-kit/blob/main/SECURITY.md) describes.

## Maintainer

mermaid-lightbox is part of [merfolk-js](https://github.com/merfolk-js) and is created and maintained by [Jason Worden](https://github.com/jasonworden). Contributions are welcome; [CONTRIBUTING.md](https://github.com/merfolk-js/mermaid-kit/blob/main/CONTRIBUTING.md) explains how.

If it saves you time, you can sponsor the work on [GitHub Sponsors](https://github.com/sponsors/jasonworden) or [Ko-fi](https://ko-fi.com/jasonworden).

## Licence

MIT
