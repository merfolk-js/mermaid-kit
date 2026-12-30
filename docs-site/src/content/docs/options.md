---
title: Options
description: Every option of mermaidKit(), with its type and default.
sidebar:
  order: 2
---

`mermaidKit()` takes one optional object. These are the defaults:

```ts
mermaidKit({
  palette: 'neutral',
  darkSelector: "html[data-theme='dark']",
  captions: true,
  lightbox: true,
  tooltips: true,
  zoom: true,
  sourcePanel: true,
  sourceView: 'auto',
  figureClass: undefined,
  langs: ['mermaid'],
  fences: 'all',
  validate: false,
  feed: { mode: 'image', format: 'png', scale: 2 },
  mermaidConfig: {},
  iconPacks: [],
  motion: false,
  autoRegister: true,
  inject: true,
});
```

## `palette`

Type: `'neutral' | 'rose-teal' | 'mermaid'`, or `{ preset?, light?, dark? }`. Default: `'neutral'`.

See [Palettes](../palettes/). The palette is checked when the config loads: every colour must be
six-digit hex, and `series` must hold eight distinct colours. `'mermaid'` draws with Mermaid's own
themes in place of a palette: see [Mermaid's own look](../palettes/#mermaids-own-look).

## `darkSelector`

Type: CSS selector. Default: `html[data-theme='dark']`.

The selector is matched against `<html>` itself, so outside quotes and attribute brackets it cannot
hold a space, `>`, `+`, `~` or a comma. `html.dark` and `html[data-theme='dark']` work. `body.dark`
and `html .dark` do not. Diagrams are drawn again when `<html>` starts or stops matching. Starlight
uses the default.

## `captions`

Type: `boolean | { mermaid?: boolean; types?: Record<string, { label?, before?, after?, article?, labelArticle?, docUrl? }>; generated?: 'always' | 'unless-written' | 'never'; order?: 'written-first' | 'generated-first'; separator?: string }`.
Default: `true`.

Adds "A Mermaid flowchart" under each diagram, with the type linked to its Mermaid docs. The link opens in a
new tab with `rel="noreferrer noopener"`. The keyword is inline `code` in a dotted box. That rule
has no specificity, so any rule of your site's for inline code, or for `.mermaid-caption code`,
wins over it. An object turns captions on and words them: see
[Caption wording](#caption-wording) below.

### Caption wording

Captions are generated from a table of diagram types: for each keyword, a spoken label (the Enlarge
button's name and the feed's alt text), words around the keyword, an article and a docs link. Pass
an object as `captions` to reword a type, add one, or leave out the word "Mermaid":

```ts
mermaidKit({
  captions: {
    // "A flowchart" instead of "A Mermaid flowchart".
    mermaid: false,
    types: {
      // Reword a built-in type: only the fields given change.
      kanban: { label: 'task board', before: 'task ', after: '' },
      // Add a type the kit does not know yet: one Mermaid adds later, or one from an extension.
      roadmap: {
        label: 'roadmap chart',
        after: ' chart',
        docUrl: 'https://example.com/roadmap-syntax',
      },
    },
  },
});
```

- Keys match a diagram's first keyword as the built-in table does: case-insensitive, and only
  the part before the first `-` counts. `xychart` covers `xychart-beta`; `my-chart` would be the
  key `my`. Two keys that come to the same type (`Kanban` and `kanban`, or `xychart` and
  `xychart-beta`) are an error, and so is a key with a space or any of `( { : ;`, which a
  diagram's keyword can never have.
- The built-in keys are `flowchart`, `graph`, `sequencediagram`, `classdiagram`, `statediagram`,
  `erdiagram`, `journey`, `gantt`, `pie`, `quadrantchart`, `requirementdiagram`, `gitgraph`,
  `c4context`, `c4container`, `c4component`, `c4dynamic`, `c4deployment`, `mindmap`, `timeline`,
  `zenuml`, `sankey`, `xychart`, `block`, `packet`, `kanban`, `architecture`, `radar`,
  `treemap`, `agentflow`, `cynefin`, `eventmodeling`, `ishikawa`, `json`, `yaml`, `railroad`,
  `treeview`, `usecase`, `venn` and `wardley`. Each is its own entry: rewording `flowchart` leaves `graph TD` diagrams as they
  were, and each `c4…` keyword is reworded separately.
- For a built-in key, only the fields you give change. Only a new type needs a `label`; leaving
  it out of a key that is not built in is an error that says so.
- `before` and `after` are the words around the keyword. `article` is the caption's `'A'` or
  `'An'` with `mermaid: false`; left out, it is chosen from the first word (the new `before`, or
  the keyword). With "Mermaid" in the caption it is always `'A'`.
  `labelArticle` is the `'A'` or `'An'` before the `label` in the feed's alt text and `link`-mode
  text; left out, it is chosen from the label's first letter. The Enlarge button reads
  "Enlarge <label>", with no article. `docUrl`, an absolute http(s) URL, defaults to the kit's
  link for a built-in type and to Mermaid's syntax reference for a new one.
- Any other field, and any malformed value, fails when the config loads, with an
  `mermaid-kit: captions…` error.
- The wording is per diagram type, for the whole site. A caption for one diagram is written on
  its fence: see [Captions written per diagram](#captions-written-per-diagram).

### Captions written per diagram

A fence can carry its own caption, after the language on its opening line. It shows after the
generated one:

````md
```mermaid caption="Login flow"
flowchart LR
  Visitor --> Login
```
````

That reads "A Mermaid `flowchart`: Login flow". [`<MermaidDiagram>`](../components/) takes the
same text as its `caption` prop, and any HTML in its `caption` slot.

The caption is inline Markdown: `[links](/specs/auth)`, `**strong**`, `*emphasis*` and inline code.
HTML in it shows as text, since the kit never builds markup from a string. Write the value in
double or single quotes, with `\"` for a double quote inside double quotes; a single word needs
none. Other text on the line, such as a highlighter's `title="…"` or `{1,3}`, is left alone.

Two limits come from Markdown itself:

- A fence line is one line, so a caption cannot hold a line break.
- The line of a backtick fence cannot hold a backtick. For inline code in a caption, open and
  close the fence with `~~~`. Prettier turns tildes back into backticks, so put
  `<!-- prettier-ignore -->` on the line above that fence.

Three keys of the `captions` object say how the two parts share the line:

```ts
mermaidKit({
  captions: {
    // Where the generated caption shows: 'always' (default), 'unless-written' or 'never'.
    generated: 'always',
    // Which part comes first: 'generated-first' (default) or 'written-first'.
    order: 'generated-first',
    // The text between them. Default ': ', or '. ' with 'written-first'.
    separator: ': ',
  },
});
```

- `generated: 'unless-written'` shows a written caption alone, and keeps the generated one under
  diagrams without one. `'never'` shows only written captions.
- `order: 'written-first'` reads "Login flow. A Mermaid `flowchart`".
- After a written caption that ends in `.`, `!`, `?`, `:`, `;` or `,`, a separator that starts
  with one of them loses it: "Is it done? A Mermaid `sequenceDiagram`".
- `captions: false` turns off written captions too.

Each part is a `span` inside `p.mermaid-caption`: `mermaid-caption-text` for the written caption,
`mermaid-caption-separator` and `mermaid-caption-type`. A diagram without a written caption keeps
the paragraph it always had, with no spans. To put the two parts on separate lines:

```css
.mermaid-caption-separator {
  display: none;
}
.mermaid-caption-type {
  display: block;
}
```

The Enlarge button's label and the feed's alt text still come from the diagram's type, or from
`accTitle` and `accDescr` in the feed.

### Accessible names

Mermaid draws each diagram as an image (`<svg role="img">`) and names it only when the source
declares `accTitle`. The kit names every other drawn diagram, so a screen reader says more than
"image" and axe's `svg-img-alt` rule passes. The name is the diagram's type, from the same table as
the Enlarge button's label ("Sequence diagram"), after the written caption when one shows ("Login
flow, sequence diagram"). [Wording for a type](#captions) changes it too. A diagram whose source
has `accTitle` keeps Mermaid's name:

````md
```mermaid
sequenceDiagram
  accTitle: Sign-in steps
  accDescr: The visitor signs in and the server answers.
  Visitor->>Server: Sign in
```
````

The figure carries the name as `data-name` on `pre.mermaid`; the browser runtime sets it as the
SVG's `aria-label` each time the diagram is drawn. The lightbox's enlarged copy keeps it, inside a
dialog named "Enlarged sequence diagram". A diagram that fails to draw keeps its source text and
gets no name.

## `lightbox`

Type: `boolean`. Default: `true`.

The Enlarge button and dialog. `false` also turns off the source view, which only the lightbox's
`</>` button shows. A page then loads neither the lightbox's JavaScript nor its CSS.

### Enlarge images too

The kit exports the functions its lightbox is made of, so a site can give its photos and
screenshots the same button and dialog. Nothing extra is downloaded for it on a page with a
diagram. Call `enhanceImages()` from a script on the page:

```ts
import { enhanceImages } from '@merfolk-js/astro-mermaid-kit/lightbox';

enhanceImages({ selector: '.post img' });
```

An enlarged image grows out of its place on the page. It has no panel around it, only its caption and the
buttons. With `zoom()`, an image stops at its natural size unless you give a `max`. The caption is the
`<figcaption>` of its `<figure>`; the `caption` option says where yours is if it is something else.
`frame: true` puts the image in a panel, as a diagram is.

`enhanceLightbox()` does the same for any other element, such as a wide table. The kit's stylesheet
has the styles for both. Don't call `enhanceMermaid()` on a page where the kit runs: the kit calls it
for you.

With `lightbox: false`, the stylesheet the kit adds has none of these styles. Import the whole one
beside the script as well:

```ts
import '@merfolk-js/astro-mermaid-kit/styles.css';
```

## `tooltips`

Type: `boolean`. Default: `true`.

Whether the Enlarge, source and close buttons show their names in the browser's own tooltips, from
`title`. Set `false` if your site shows tooltips of its own, or readers get two. The buttons have
no `title` then, and each keeps its `aria-label`, which your tooltip can show.

`enhanceImages()` and `enhanceLightbox()` take a `tooltips` option of their own.

## `zoom`

Type: `boolean`. Default: `true`.

Whether readers can zoom in the lightbox's dialog, for a diagram that is still too small to read there. A
diagram opens at up to 1.25 times its own size, for 20px labels, and the fit button fills the dialog.
It has zoom in, zoom out and fit buttons, and zooms with a pinch, a double-click and the `+`, `-` and `0`
keys. A drag moves the diagram, so text in the dialog can't be selected. To leave zoom out:

```ts
mermaidKit({ zoom: false });
```

Zoom is about 3.8 kB of JavaScript, on a page with a diagram, and 1.5 kB of CSS, gzipped. With `false`, a
page loads neither. If you import the stylesheet yourself, import
`@merfolk-js/astro-mermaid-kit/styles-no-zoom.css` in place of `styles.css`. Zoom is always off with
`lightbox: false`.

To zoom images too, pass `zoom()` to `enhanceImages()` or `enhanceLightbox()`. It has a `tooltips` option
of its own:

```ts
import { enhanceImages } from '@merfolk-js/astro-mermaid-kit/lightbox';
import { zoom } from '@merfolk-js/astro-mermaid-kit/lightbox/zoom';

enhanceImages({ zoom: zoom() });
```

## `sourcePanel`

Type: `boolean`. Default: `true`.

Lets readers see a diagram's source in the lightbox's dialog. A `</>` button beside the close button opens
a panel with the source. On a wide screen the source is on the left of the diagram, which shrinks to fit. On a narrow
one it covers the diagram until the reader hides it. The source is highlighted as it is on the page. With
`sourceView: false` there is no highlighted source to show, and it is plain text.

This is separate from [`sourceView`](#sourceview), the highlighted source on the page. Turn off either one
and the other stays:

```ts
mermaidKit({ sourcePanel: false }); // source on the page only
mermaidKit({ sourceView: false }); // source in the dialog only
```

It adds about 1.4 kB of JavaScript, on a page with a diagram, and 1.4 kB of CSS, gzipped. With `false`, a
page loads neither. If you import the stylesheet yourself, then import
`@merfolk-js/astro-mermaid-kit/styles-no-source-panel.css` in place of `styles.css`, or
`styles-no-zoom-no-source-panel.css` with `zoom: false` too. The panel is always off with
`lightbox: false`.

To match the panel to your site, set these custom properties in your own CSS, on `:root` or on `<html>` for
one theme:

```css
:root {
  --mermaid-lightbox-source-bg: #f6f8fa;
  --mermaid-lightbox-source-text: #1f2328;
  --mermaid-lightbox-source-border: #d1d9e0;
  --mermaid-lightbox-source-border-width: 1px;
  --mermaid-lightbox-source-font: 0.875rem/1.6 ui-monospace, monospace;
  --mermaid-lightbox-source-padding: 1rem;
  --mermaid-lightbox-source-width: 24rem;
}
```

Highlighted code keeps the background its highlighter gives it. For anything the properties don't cover, style
`.mermaid-lightbox-source-panel` and `.mermaid-lightbox-source-body`.

## `sourceView`

Type: `'auto' | 'shiki' | 'expressive-code' | false`. Default: `'auto'`.

The highlighted source behind the `</>` button. `'auto'` picks Expressive Code when
`astro-expressive-code` or Starlight is listed in `integrations`. Otherwise it picks Shiki, or plain
text with `syntaxHighlight: false`. It is always off with `lightbox: false`: only the lightbox's
`</>` button shows it.

## `figureClass`

Type: `string`. Default: none.

Extra classes for the figure and the caption, such as `not-prose` on a Tailwind Typography site.
Under Starlight the kit adds `not-content` itself.

## `langs`

Type: `string[]`. Default: `['mermaid']`.

The fence languages that become figures. The list replaces the default, so keep `'mermaid'` in it
unless you want those fences left alone:

```ts
mermaidKit({ langs: ['mermaid', 'mmd'] });
```

- `['mermaid', 'mmd']` draws a fence in either language.
- `['mmd']` draws only `mmd` fences. A `mermaid` fence stays a highlighted code block, which is a
  way to show a diagram's source without drawing it.

A name is matched exactly, case included, against the first word after the backticks. The list
needs at least one name, and each must be a non-empty string without whitespace; anything else
fails when the config loads. Whatever the fence's language, the figure is the same, and its source
view is highlighted as Mermaid.

On a Shiki site the kit registers the other names as aliases of its Mermaid grammar, so a fence
that [validation](../validation/) leaves as a code block is still highlighted. On an Expressive
Code site, add them as aliases where you register the grammar:
`{ ...mermaidGrammar, aliases: ['mmd', 'diagram'] }`. Shiki already knows `mmd`.

## `fences`

Type: `'all' | 'marked'`. Default: `'all'`.

Which fences in [`langs`](#langs) become figures.

- `'all'` draws every one, except a fence with the word `code` after its language.
- `'marked'` draws only a fence with the word `diagram` after its language. The others stay
  highlighted code blocks.

```ts
mermaidKit({ fences: 'marked' });
```

Choose `'marked'` for a site that mostly shows Mermaid source, such as documentation about Mermaid
itself. See [Leave a fence as code](#leave-a-fence-as-code) for the two words. Any other value
fails when the config loads. [`<MermaidDiagram>`](../components/) always draws: the option is only
about fences.

## `validate`

Type: `false | 'mermaid-lint' | { onInvalid: 'code-block' | 'error' }`. Default: `false`.

See [Validation](../validation/).

## `feed`

Type: `false | { mode?, format?, scale?, onUnavailable? }`. Default:
`{ mode: 'image', format: 'png', scale: 2, onUnavailable: 'source' }`.

See [Feeds](../feeds/). `scale` is the device pixel ratio PNGs are drawn at.

`onUnavailable` is what the image modes do when Playwright or its Chromium is missing. `'source'`
puts the diagram source in the feed and logs one warning. `'error'` fails the build; choose it when
the site depends on the images, for example a blog whose feed readers expect them.

## `mermaidConfig`

Type: Mermaid config object. Default: `{}`.

Deep-merged over the kit's pinned defaults (below). Objects merge. Arrays and other values replace.

## `iconPacks`

Type: `Array<{ name: string; url: string } | { name: string; icons: IconifyJSON }>`. Default: `[]`.

Icon sets in [Iconify JSON](https://iconify.design/docs/types/iconify-json.html), for
[architecture diagrams](https://mermaid.js.org/syntax/architecture.html) and
[flowchart icon shapes](https://mermaid.js.org/syntax/flowchart.html#icon-shape). A pack's `name` is
the prefix diagrams use: with a pack named `logos`, `service db(logos:postgresql)[Database]` draws
the PostgreSQL logo. The runtime registers the packs with Mermaid before the first diagram on a page
draws, and only on a page with a diagram. Feed images are drawn by the same runtime, so they show
the same icons as the page.

- `{ name, icons }`: the icon set itself. It needs no request. Use it for a site that shows a
  handful of icons: take only those icons from an `@iconify-json/*` package at build time (below).
- `{ name, url }`: the browser fetches the set's JSON the first time a diagram on the page uses one
  of its icons, once per page. The URL is fetched as written, so a path from the domain root
  includes the site's `base`. A whole set is large: `@iconify-json/logos` is 8.7 MB of JSON.

Packs are sent to the browser as data, so a `loader` function is refused when the config loads.
Each `name` must be an Iconify prefix (lowercase letters, digits and single hyphens) and appear
once; each pack has exactly one of `url` (an http(s) URL or a path) and `icons` (with at least one
icon); any other key throws.

Inline icons travel in the runtime's config. With `inject: true` (the default) that config is part
of the script every page loads, diagrams or not; with `<MermaidAssets />` it is only on the pages
that include it. Keep an inline pack to the icons the site uses.

### Taking a few icons from an icon set

Install the set and Iconify's utilities as dev dependencies:

```sh
pnpm add -D @iconify-json/logos @iconify/utils
```

Then pick the icons in `astro.config.ts`. `getIcons()` leaves out a name the set does not have, so
check that every one was found:

```ts
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { getIcons } from '@iconify/utils';
import { defineConfig } from 'astro/config';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';

// Read, not imported: Astro bundles its config, and an import would inline the whole set.
const require = createRequire(import.meta.url);
const logos = JSON.parse(readFileSync(require.resolve('@iconify-json/logos/icons.json'), 'utf8'));

const names = ['astro-icon', 'cloudflare-icon', 'github-actions'];
const icons = getIcons(logos, names);
const missing = names.filter((name) => !icons?.icons[name]);
if (!icons || missing.length) throw new Error(`not in @iconify-json/logos: ${missing.join(', ')}`);

export default defineConfig({
  integrations: [mermaidKit({ iconPacks: [{ name: 'logos', icons }] })],
});
```

Only those icons reach the browser, in the runtime's config. [Icônes](https://icones.js.org/) lists
every set and icon name.

### When an icon does not draw

A pack that fails to load logs one error starting with `[mermaid-kit] Icon pack`, and its
icons draw as Mermaid's blue "?" placeholder. Other icons and diagrams still draw. While drawing
feed images, the same error fails the build, so a feed never shows placeholders. An icon name that
is not in its pack also draws as the placeholder, without a kit error, so check names against the
set.

### Icons in light and dark mode

The palette does not colour icons. Full-colour logo sets such as `logos` look the same in both
modes, and a dark mark (Astro's rocket, GitHub's Octocat) can vanish on a dark page. Check each
icon in both modes, and choose a variant that reads on both backgrounds. The kit does not recolour
brand logos.

Monochrome sets such as `simple-icons` draw with `currentColor`, which inside a figure is the
colour of the text around the diagram, so they follow the mode. The [Gallery](../gallery/#architecture-with-icons) mixes the
two: full-colour `logos` icons, and Astro's mark from `simple-icons`, because `logos:astro-icon` is
a dark rocket that vanishes on a dark page.

## `motion`

Type: `boolean`. Default: `false`.

Opt-in: with the default, every diagram is drawn as before and no page loads any code for motion.
With `true`, a page that has a diagram loads one more script of about 3 kB gzipped; see
[What it costs](../motion/#what-it-costs).

`true` changes how flowchart edges with Mermaid's `animate` and `step` are drawn: pulses travel an
`animate` edge in place of marching dashes, and on `step` edges the travelling dot takes the
palette's accent and each node lights as the story reaches it. A reader who asked for reduced
motion gets a still diagram. Other diagrams are untouched. Any value that is not a boolean throws.
See [Motion](../motion/) for a live example.

## `autoRegister`

Type: `boolean`. Default: `true`.

`false` leaves the Markdown plugin for you to add. See [Manual setup](../manual-setup/).

## `inject`

Type: `boolean | { styles?: boolean; palette?: boolean; runtime?: boolean }`. Default: `true`.

What the integration adds to every page: `styles`, the stylesheet, without the lightbox's rules when
[`lightbox`](#lightbox) is `false`; `palette`, the palette's custom properties; and `runtime`, the
browser script. Each is `true` unless set, and `false` turns all three off. Turn off `styles` to
import the stylesheet into your own cascade layer; turn off all three to keep diagram assets off
pages without diagrams, and add the palette and the runtime back with `<MermaidAssets />`. Any other
value, or a sub-key that is not a boolean, throws. See [Where the assets
go](../components/#where-the-assets-go).

## Per-diagram settings

Everything above is for the whole site. A fence sets three things for its own diagram, as
`key="value"` pairs after the language on its opening line:

````md
```mermaid caption="Checkout" width="400" align="left"
flowchart TD
  Cart --> Pay
```
````

| Key       | Value                                                                               | Default    |
| --------- | ----------------------------------------------------------------------------------- | ---------- |
| `caption` | Inline Markdown. See [Captions written per diagram](#captions-written-per-diagram). | none       |
| `width`   | The most the figure takes: pixels (`400`) or a CSS length (`30rem`, `60%`).         | full width |
| `align`   | `left`, `center` or `right`.                                                        | `center`   |

- Quotes are optional around a single word: `width=400 align=left`. The keys can come in any
  order. Other text on the line, such as a highlighter's `title="…"` or `{1,3}`, is left alone.
- `width` is a maximum. The diagram scales down to fit it and is never scaled up, and on a
  narrow screen the figure is as wide as the page allows. The units are `px`, `rem`, `em`, `ch`,
  `%` and `vw`.
- The caption takes the same width and side as its diagram.
- A `width` or `align` the kit cannot read fails the build with an error that names the value.
- [`<MermaidDiagram>`](../components/) takes the same three as props.
- Both adapters read the line the same way, so it works on Sätteri and unified, in Markdown and
  MDX, and with Shiki or Expressive Code: the kit replaces the fence before a highlighter sees it.

The figure and the caption get `data-align` and, with a width, `style="--mermaid-width: …"`. The
stylesheet reads both, so a site can restyle them:

```css
/* On a small screen, let every diagram use the full width. */
@media (max-width: 40rem) {
  .mermaid-figure[data-align],
  .mermaid-caption[data-align] {
    --mermaid-width: 100% !important;
  }
}
```

### Leave a fence as code

Two words after the language say whether a fence is drawn. Each is a bare word, with no `=`:

````md
```mermaid code
flowchart LR
  Shown --> AsCode
```
````

| Word      | What it does                                                                                             |
| --------- | -------------------------------------------------------------------------------------------------------- |
| `code`    | The fence stays an ordinary code block, highlighted as Mermaid. It is not drawn and has no figure.       |
| `diagram` | The fence is drawn. Only [`fences: 'marked'`](#fences) needs it; without that option it changes nothing. |

- The kit takes the word off the line before the highlighter sees the fence, and keeps the other
  words: `mermaid code title="flow.mmd"` reaches the highlighter as `mermaid title="flow.mmd"`. On
  a line that had the word, the space between the words that stay becomes a single space. Space
  inside quotes, braces, square brackets or a `/pattern/` is kept.
- Only a word on its own counts. `title="the code"`, `{code}`, `[the code]` and `/diagram/` are
  left alone.
- The two words have this meaning on every fence the kit reads, so a caption with one of them must
  be quoted. `caption=Source code` without quotes is the caption "Source" and the word `code`: the
  fence is left as code. Write `caption="Source code"`.
- A fence left as code is not [validated](../validation/), so it can show source that does not
  parse. A `caption`, `width` or `align` on it is not read.
- It is a code block in a [feed](../feeds/) too, with no image.
- A fence with both words fails the build, with an error that says to keep one.
- All three Markdown plugins read the words the same way, so they work on Sätteri, unified and
  markdown-it, and with Shiki, Expressive Code or another highlighter.

## Pinned Mermaid settings

The kit pins these Mermaid settings, which keep the label sizing and the theme the palettes were
tuned for:

- `flowchart: { wrappingWidth: 200, minNodeWidth: 0, subGraphTitleMargin: { top: 4 } }`
- `theme: 'base'`
- a system sans-serif font stack

It also pins `startOnLoad: false` and `suppressErrorRendering: true`. `mermaidConfig` can override
any of them. `mermaidConfig.themeVariables` is merged over the palette's. The kit's stylesheet sets
label weight to 500.

With [`palette: 'mermaid'`](../palettes/#mermaids-own-look) the kit pins only `startOnLoad: false`,
`suppressErrorRendering: true` and the `theme`: `default` in light mode, `dark` in dark. It leaves
out the flowchart sizing, the font stack and the label weight, so a diagram is laid out and drawn
as Mermaid does it.

The kit names no `layout`: Mermaid 13 picks the layout for each diagram type. ELK, a much larger
download, stays opt-in: see [The ELK layout](#the-elk-layout).

### The ELK layout

ELK is supported as an opt-in, for a site or for one diagram. It can untangle a large or dense
flowchart that Mermaid's own layout draws with crossing edges.

**Why it is opt-in.** ELK is a separate chunk of about 1.5 MB, 440 kB gzipped, against 80 kB for
the `layered` layout Mermaid 13 uses for a flowchart by default. The download is paid per page, and
only where a diagram is drawn with ELK, so a site can use it for the one diagram that needs it and
pay nothing elsewhere. Nothing is installed to turn it on: the kit depends on
`@mermaid-js/layout-elk` and registers it with Mermaid, which loads ELK on demand.

For every diagram on the site:

```ts
mermaidKit({ mermaidConfig: { layout: 'elk' } });
```

For one diagram, in its own frontmatter, on a site that keeps Mermaid's own layout:

````md
```mermaid
---
config:
  layout: elk
---
flowchart LR
  Request --> Router --> Origin
```
````

- **What it costs.** ELK is a separate chunk of about 1.5 MB, 440 kB gzipped (Mermaid 13.0). A
  page downloads it only when one of its diagrams is drawn with ELK. With the site-wide setting
  that is every page with a flowchart or another diagram type Mermaid lays out with it; a page
  with only a sequence diagram, say, does not.
- **What stays the same.** The palette, the fonts and the kit's other pinned settings apply to an
  ELK diagram as to any other, in both colour modes, and [feed images](../feeds/) are drawn with
  the layout the page uses.
- **What changes.** Node positions and edge routes, so check a few of your diagrams in both
  modes.

## When a diagram fails

A diagram that fails to draw in the browser keeps its source visible, and the console logs an error
starting with `[mermaid-kit]`. The other diagrams on the page still draw.
