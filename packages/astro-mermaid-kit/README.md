# astro-mermaid-kit

An [Astro](https://astro.build/) integration for [Mermaid](https://mermaid.js.org/) diagrams. It turns
every `mermaid` code fence in Markdown and MDX into a figure: the diagram, drawn in the browser in
the page's light or dark colours; a caption naming the diagram type, with a link to its Mermaid docs;
an Enlarge button that opens the diagram in a dialog; and a button that shows the highlighted
source. A `<MermaidDiagram>` component does the same in `.astro` files. For RSS feeds, a helper
swaps each figure for a PNG or SVG of the diagram, drawn at build time.

Documentation, with every diagram type drawn by the kit: <https://merfolk-astro.jasonworden.com>.

> **Status:** 0.13.0. The package stays on 0.x while its options and markup settle,
> so options may change in a minor release.

## Install

```bash
pnpm add @merfolk-js/astro-mermaid-kit mermaid
```

Up to 0.3.0 this package was published as `astro-mermaid-kit`, which is now deprecated. To move,
install the new name and change your imports; nothing else changed.

## Set up

```ts
// astro.config.ts
import { defineConfig } from 'astro/config';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';

export default defineConfig({
  integrations: [mermaidKit()],
});
```

Then write a fence:

````md
```mermaid
flowchart LR
  A[Write a fence] --> B[Build] --> C[Read the diagram]
```
````

The integration works on both of Astro 7's Markdown processors, Sätteri (the default) and unified.
It adds its plugin first in the processor's list, before Shiki or Expressive Code see the fence, so
the order of `integrations` does not matter. Fences in `.mdx` files are covered too.

A page without a diagram does not download Mermaid or the lightbox.

## Options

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

| Option          | Type                                                                     | Default                                                               | Notes                                                                                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `palette`       | `'neutral' \| 'rose-teal' \| 'mermaid'`, or `{ preset?, light?, dark? }` | `'neutral'`                                                           | See [Palettes](#palettes). Checked when the config loads: every colour six-digit hex, `series` eight distinct colours. `'mermaid'` draws with Mermaid's own themes: see [Mermaid's own look](#mermaids-own-look).                                                                                                                         |
| `darkSelector`  | CSS selector                                                             | `html[data-theme='dark']`                                             | Matched against `<html>` itself, so outside quotes and attribute brackets it cannot hold a space, `>`, `+`, `~` or a comma: `html.dark` and `html[data-theme='dark']` work, `body.dark` and `html .dark` do not. Diagrams are drawn again when `<html>` starts or stops matching. Starlight uses the default.                             |
| `captions`      | `boolean \| { mermaid?, types?, generated?, order?, separator? }`        | `true`                                                                | "A Mermaid flowchart" under each diagram, with the type linked to its Mermaid docs. The link opens in a new tab with `rel="noreferrer noopener"`. The keyword is inline `code` in a dotted box, a rule with no specificity so any inline-code rule of your site's wins. An object rewords types: see [Caption wording](#caption-wording). |
| `lightbox`      | `boolean`                                                                | `true`                                                                | The Enlarge button and dialog. `false` also turns off the source view, which only the lightbox's `</>` button shows, and a page then loads neither the lightbox's JavaScript nor its CSS. See [Enlarge images too](#enlarge-images-too).                                                                                                  |
| `tooltips`      | `boolean`                                                                | `true`                                                                | Whether the Enlarge, source and close buttons show their names in the browser's own tooltips, from `title`. `false` leaves `title` off, for a site that shows tooltips of its own; each button keeps its `aria-label`.                                                                                                                    |
| `zoom`          | `boolean`                                                                | `true`                                                                | Whether the dialog zooms: zoom in, zoom out and fit buttons, pinch, drag, double-click, and the `+`, `-` and `0` keys. About 3.8 kB of JavaScript, on a page with a diagram, and 1.5 kB of CSS, gzipped. With `false` a page loads neither. Always off with `lightbox: false`.                                                            |
| `sourcePanel`   | `boolean`                                                                | `true`                                                                | Whether the dialog can show the diagram's source: a `</>` button there opens a panel with the source. About 1.4 kB of JavaScript, on a page with a diagram, and 1.4 kB of CSS, gzipped. With `false` a page loads neither. Always off with `lightbox: false`. Separate from `sourceView`, the source on the page.                         |
| `sourceView`    | `'auto' \| 'shiki' \| 'expressive-code' \| false`                        | `'auto'`                                                              | The highlighted source behind the `</>` button. `'auto'` picks Expressive Code when `astro-expressive-code` or Starlight is listed in `integrations`, otherwise Shiki, or plain text with `syntaxHighlight: false`. Always off with `lightbox: false`.                                                                                    |
| `figureClass`   | `string`                                                                 | none                                                                  | Extra classes for the figure and the caption, such as `not-prose` on a Tailwind Typography site. Under Starlight the kit adds `not-content` itself.                                                                                                                                                                                       |
| `langs`         | `string[]`                                                               | `['mermaid']`                                                         | The fence languages that become figures. The list replaces the default: `['mermaid', 'mmd']` draws both, `['mmd']` leaves a `mermaid` fence a code block. Names match exactly. On a Shiki site the other names become aliases of the Mermaid grammar.                                                                                     |
| `fences`        | `'all' \| 'marked'`                                                      | `'all'`                                                               | Which fences in `langs` become figures. `'all'` draws every one but a fence with the word `code` after its language. `'marked'` draws only a fence with the word `diagram`; the others stay highlighted code blocks. See [Leave a fence as code](#leave-a-fence-as-code).                                                                 |
| `validate`      | `false \| 'mermaid-lint' \| { onInvalid: 'code-block' \| 'error' }`      | `false`                                                               | See [Validation](#validation).                                                                                                                                                                                                                                                                                                            |
| `feed`          | `false \| { mode?, format?, scale?, onUnavailable? }`                    | `{ mode: 'image', format: 'png', scale: 2, onUnavailable: 'source' }` | See [Feeds](#feeds). `scale` is the device pixel ratio PNGs are drawn at. `onUnavailable` is `'source'` or `'error'`: what image modes do without Playwright's Chromium.                                                                                                                                                                  |
| `mermaidConfig` | Mermaid config object                                                    | `{}`                                                                  | Deep-merged over the kit's pinned defaults (below). Objects merge; arrays and other values replace.                                                                                                                                                                                                                                       |
| `iconPacks`     | `Array<{ name, url } \| { name, icons }>`                                | `[]`                                                                  | Iconify icon sets for architecture diagrams and flowchart icon shapes, sent to the browser as data. See [Icon packs](#icon-packs).                                                                                                                                                                                                        |
| `motion`        | `boolean`                                                                | `false`                                                               | **Opt-in.** `true` draws flowchart edges that have Mermaid's `animate` or `step` with the kit's motion: pulses on the edge, and nodes that light in step order. A still diagram for a reader who asked for reduced motion. Off, a page loads nothing for it; on, about 3 kB gzipped on a page with a diagram. See [Motion](#motion).      |
| `autoRegister`  | `boolean`                                                                | `true`                                                                | `false` leaves the Markdown plugin for you to add. See [Manual setup](#manual-setup).                                                                                                                                                                                                                                                     |
| `inject`        | `boolean \| { styles?, palette?, runtime? }`                             | `true`                                                                | What the integration adds to every page: `styles` (the stylesheet), `palette` (the palette's custom properties) and `runtime` (the browser script). See [Where the assets go](#where-the-assets-go).                                                                                                                                      |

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
has the styles for both, and both take a `tooltips` option. Don't call `enhanceMermaid()` on a page
where the kit runs: the kit calls it for you.

To zoom images too, pass `zoom()` to `enhanceImages()` or `enhanceLightbox()`. It has a `tooltips` option
of its own:

```ts
import { enhanceImages } from '@merfolk-js/astro-mermaid-kit/lightbox';
import { zoom } from '@merfolk-js/astro-mermaid-kit/lightbox/zoom';

enhanceImages({ zoom: zoom() });
```

With `lightbox: false`, the stylesheet the kit adds has none of these styles. Import the whole one
beside the script as well:

```ts
import '@merfolk-js/astro-mermaid-kit/styles.css';
```

### Per-diagram settings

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
- [`<MermaidDiagram>`](#components) takes the same three as props.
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

#### Leave a fence as code

Two words after the language say whether a fence is drawn. Each is a bare word, with no `=`:

````md
```mermaid code
flowchart LR
  Shown --> AsCode
```
````

| Word      | What it does                                                                                              |
| --------- | --------------------------------------------------------------------------------------------------------- |
| `code`    | The fence stays an ordinary code block, highlighted as Mermaid. It is not drawn and has no figure.        |
| `diagram` | The fence is drawn. Only [`fences: 'marked'`](#options) needs it; without that option it changes nothing. |

- The kit takes the word off the line before the highlighter sees the fence, and keeps the other
  words: `mermaid code title="flow.mmd"` reaches the highlighter as `mermaid title="flow.mmd"`. On
  a line that had the word, the space between the words that stay becomes a single space. Space
  inside quotes, braces, square brackets or a `/pattern/` is kept.
- Only a word on its own counts. `title="the code"`, `{code}`, `[the code]` and `/diagram/` are
  left alone.
- The two words have this meaning on every fence the kit reads, so a caption with one of them must
  be quoted. `caption=Source code` without quotes is the caption "Source" and the word `code`: the
  fence is left as code. Write `caption="Source code"`.
- A fence left as code is not [validated](#validation), so it can show source that does not parse.
  A `caption`, `width` or `align` on it is not read.
- It is a code block in a [feed](#feeds) too, with no image.
- A fence with both words fails the build, with an error that says to keep one.
- All three Markdown plugins read the words the same way, so they work on Sätteri, unified and
  markdown-it, and with Shiki, Expressive Code or another highlighter.

The kit pins these Mermaid settings, which keep the label sizing and the theme the palettes were
tuned for: `flowchart: { wrappingWidth: 200, minNodeWidth: 0, subGraphTitleMargin: { top: 4 } }`,
`theme: 'base'` and a system sans-serif font stack. It also pins `startOnLoad: false` and
`suppressErrorRendering: true`. `mermaidConfig` can override any of them;
`mermaidConfig.themeVariables` is merged over the palette's. The kit's stylesheet sets label
weight to 500. The kit names no `layout`: Mermaid 13 picks the layout for each diagram type, and
ELK, a much larger download, stays opt-in: see [The ELK layout](#the-elk-layout).

With [`palette: 'mermaid'`](#mermaids-own-look) the kit pins only `startOnLoad: false`,
`suppressErrorRendering: true` and the `theme`: `default` in light mode, `dark` in dark. It leaves
out the flowchart sizing, the font stack and the label weight, so a diagram is laid out and drawn
as Mermaid does it.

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
  ELK diagram as to any other, in both colour modes, and [feed images](#feeds) are drawn with
  the layout the page uses.
- **What changes.** Node positions and edge routes, so check a few of your diagrams in both
  modes.

A diagram that fails to draw in the browser keeps its source visible, and the console logs an error
starting with `[mermaid-kit]`. The other diagrams on the page still draw.

## Caption wording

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

That reads "A Mermaid `flowchart`: Login flow". [`<MermaidDiagram>`](#components) takes the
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
flow, sequence diagram"). [Wording for a type](#caption-wording) changes it too. A diagram whose source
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

## Palettes

Two presets ship in the first release:

- **`neutral`** (the default): cool grey surfaces with one indigo accent.
- **`rose-teal`**: the palette from
  [astro-mermaid-starter](https://github.com/merfolk-js/astro-mermaid-starter). Three of its
  light values are slightly darker than the starter's (two series colours and `doneBorder`), so it
  passes every contrast check.

A palette has 27 roles per mode: `page`, `text`, `line`, `node`, `accent`, `secondary`,
`secondaryBorder`, `tertiary`, `tertiaryBorder`, `edgeLabel`, `cluster`, `clusterTitle`, `band`,
`bandAlt`, `grid`, `done`, `doneBorder`, `activeBorder`, `critical`, `criticalBorder`, `excluded`,
`today`, `note`, `rowOdd`, `rowEven`, `series` (eight colours) and `onSeries`. Every colour is
six-digit hex, because Mermaid's colour engine reads only hex.

Override some roles of a preset per mode. Roles you leave out come from the preset, `neutral` when
`preset` is not given. A `series` you set replaces all eight colours.

```ts
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { definePalette } from '@merfolk-js/astro-mermaid-kit/palettes';

const palette = definePalette({
  preset: 'rose-teal',
  // Set `page` to your site's page background in that mode. It colours pie slice gaps and
  // git label backgrounds.
  dark: { page: '#0f172a' },
});

mermaidKit({ palette });
```

### Mermaid's own look

`palette: 'mermaid'` draws every diagram with Mermaid's own themes: `default` in light mode and
`dark` in dark mode. Choose it when diagrams should look as they do in stock Mermaid.

```ts
mermaidKit({ palette: 'mermaid' });
```

The figure works as it does with a palette: the caption, the Enlarge dialog, the source view, and
the redraw when the page changes colour mode. These differ:

- **The Mermaid config** has the `theme`, and none of the kit's theme variables, font or flowchart
  sizing: see [the pinned settings](#per-diagram-settings). [`mermaidConfig`](#options) is still
  merged over it. `mermaidConfig: { theme: 'forest' }` draws both modes with `forest`, and
  `mermaidConfig.themeVariables` reaches Mermaid as you wrote it.
- **The stylesheet** leaves the drawing alone. Its label weight, and its styling of subgraph titles
  and sequence messages, are for the kit's palettes.
- **The figure's colours** are those of `default` and `dark`. The page behind an enlarged diagram
  is the theme's background, `#ffffff` in light mode and `#13141f` in dark. The caption takes the
  theme's line and text colour, `#1f2240` and `#e8e9f7`. They stay those two themes' colours when
  `mermaidConfig.theme` names another theme: see [below](#the-figure-with-another-theme).
- **The CSS custom properties** are `--mermaid-page`, `--mermaid-text` and `--mermaid-line`, with
  the values above. The other roles are not written, because Mermaid is not drawing with them.
- **[Motion](#motion)** has no accent or critical colour to take, so the pulses, the highlight
  and the lit nodes use the drawing's own colours.
- **[Feed](#feeds) images** are drawn in light mode, so they use the `default` theme.

#### The figure with another theme

The kit does not read the colours of the theme you name in `mermaidConfig`, so the three custom
properties keep the values of `default` and `dark`. With `mermaidConfig: { theme: 'forest' }`, a
light theme drawn in both modes, dark mode would put the dark page of `dark` behind an enlarged
diagram. Set the three properties in your own CSS to suit the theme:

```css
/* `forest` draws on white in both modes. */
:root:root {
  --mermaid-page: #ffffff; /* behind an enlarged diagram */
  --mermaid-text: #333333; /* the dialog's text, and a caption link on hover */
  --mermaid-line: #000000; /* captions */
}
```

`:root:root` out-ranks the kit's own two rules, on `:root` and on `darkSelector`, wherever your CSS
loads, so one rule covers both modes. For a theme with a different look in each mode, write a rule
for each: `:root:root` for light and your `darkSelector` with `:root` added, such as
`:root:root[data-theme='dark']`, for dark.

It is a string only. `{ preset: 'mermaid' }` fails when the config loads, because there are no
roles to override: change Mermaid's colours with `mermaidConfig.themeVariables`.
`resolveMermaidConfig()` takes it. `resolvePalette()`, `themeVariables()` and `checkPalette()` are
for the kit's palettes and do not.

`@merfolk-js/astro-mermaid-kit/palettes` also exports the presets (`neutral`, `roseTeal`), `resolvePalette()`,
`themeVariables()` (see [below](#drawing-a-diagram-outside-a-figure)), `contrast(a, b)` and
`checkPalette()`. `checkPalette()` checks one mode and lists the contrast
checks it fails:

```ts
import { checkPalette, roseTeal } from '@merfolk-js/astro-mermaid-kit/palettes';

checkPalette(roseTeal.light); // [{ check: 'onSeries on series 2', ratio: ..., needed: 4.5 }, ...]
```

The palette is also written as CSS custom properties: each role as `--mermaid-<role>` in kebab case
(`--mermaid-cluster-title`), and each series colour as `--mermaid-series-0` to `--mermaid-series-7`.
The light values are set on `:root` and the dark ones under `darkSelector`, so your own CSS can use
the diagram colours.

### Drawing a diagram outside a figure

A page that draws a diagram with Mermaid itself, such as a live playground, can use the kit's
colours and settings, so its diagram matches the site's figures. Pass `resolveMermaidConfig()` the
same options you give `mermaidKit()`, and the colour mode. It returns the whole config the kit
passes to `mermaid.initialize()`: the pinned settings, the palette's theme variables, and your
`mermaidConfig` merged over them.

```ts
// src/mermaid-options.ts, imported by astro.config.ts and by the playground
import type { MermaidKitOptions } from '@merfolk-js/astro-mermaid-kit';

export const mermaidOptions: MermaidKitOptions = { palette: 'rose-teal' };
```

```ts
// in the playground's <script>
import mermaid from 'mermaid';
import { resolveMermaidConfig } from '@merfolk-js/astro-mermaid-kit/mermaid-config';
import { mermaidOptions } from '../mermaid-options';

const dark = document.documentElement.matches("html[data-theme='dark']");
mermaid.initialize(resolveMermaidConfig(mermaidOptions, dark ? 'dark' : 'light'));
const { svg } = await mermaid.render('preview', source);
```

In browser code, import it from `@merfolk-js/astro-mermaid-kit/mermaid-config`, as above. That entry loads
nothing from Node and none of the integration, and also exports `themeVariables()`,
`resolvePalette()`, `definePalette()`, the presets and the palette types. The main entry exports
`resolveMermaidConfig()` too, for code that runs in Node, such as `astro.config.ts`.

For the theme variables alone, `themeVariables(palette, mode)`, from either entry above or from
`@merfolk-js/astro-mermaid-kit/palettes`, turns one mode of a resolved palette into Mermaid's `themeVariables` for the `base` theme:

```ts
import { resolvePalette, themeVariables } from '@merfolk-js/astro-mermaid-kit/mermaid-config';

const variables = themeVariables(resolvePalette('rose-teal').dark, 'dark');
```

## Icon packs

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
that include it (see [Where the assets go](#where-the-assets-go)). Keep an inline pack to the icons the site uses.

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
colour of the text around the diagram, so they follow the mode. The [Gallery](https://merfolk-astro.jasonworden.com/gallery/#architecture-with-icons) mixes the
two: full-colour `logos` icons, and Astro's mark from `simple-icons`, because `logos:astro-icon` is
a dark rocket that vanishes on a dark page.

## Motion

Type: `boolean`. Default: `false`.

**Motion is opt-in.** It is off by default, and nothing on your site moves or changes until you
set `motion: true`. With the option off, every diagram is drawn as before and no page loads any
code for it. See [What it costs](#what-it-costs).

`motion: true` adds a small layer of motion to flowcharts, from the Mermaid text you already have:
you mark edges with Mermaid's own `animate` and `step`, and the kit changes how they are drawn.

````md
```mermaid
flowchart LR
  client[Client] e1@--> gateway{Gateway}
  gateway e2@--> api[API]
  gateway e3@--> rejected[Rejected]:::fail
  api e4@-.-> queue([Queue])
  e1@{ step: 1 }
  e2@{ step: 2 }
  e3@{ step: 2 }
  e4@{ animate: true }
```
````

- **Edges with `animate: true` or `animation: fast | slow`.** Mermaid draws them as marching
  dashes. With `motion`, the edge keeps its own line, solid or dotted, and two small pulses travel
  it, half a lap apart. A `slow` edge's pulses take two and a half times as long.
- **Edges with `step: n`.** Mermaid plays the steps in order: a dot travels each step's edges
  while a highlight shows them. With `motion`, the dot and the highlight take the palette's
  `accent`, the highlight is a solid line with its arrowhead in the same colour, and each node
  lights as the story reaches it: an edge's source for the whole of its step, its target for the
  second half. A lit node gets a solid outline over a light tint, inside a wider ring, with hard
  edges and no blur. The loop is Mermaid's own, so `flowchart.stepDuration` still sets its pace.
- **A node with the class `fail`** (`:::fail` after the node) lights in the palette's
  `criticalBorder` in place of the accent.

The colours come from the palette of the mode the page is in, the diagram is drawn again when the
mode changes, and the enlarged copy in the lightbox has the same motion. Only flowcharts with such
an edge change: every other diagram is drawn exactly as without the option.

With [`palette: 'mermaid'`](#mermaids-own-look) there is no accent or critical colour: the
pulses, the dot, the highlight and the lit outlines take the drawing's own colours, and a `fail`
node lights like any other. To give the motion those two colours, set `nodeBorder` and
`critBorderColor`, as hex, in `mermaidConfig.themeVariables`.

For a reader whose system asks for reduced motion (`prefers-reduced-motion: reduce`), the kit adds
no pulses, no lit nodes and no coloured arrowheads, and takes the marching dashes and Mermaid's
step dot and highlight away, so the diagram is a still picture. Feed images are stills the same
way, in SVG too, and turning the option on gives a diagram's feed image a new file name.

It adds no syntax and no controls. An edge coloured with `linkStyle` keeps that colour on its step
dot, highlight and arrowhead, and a theme colour that is not hex (set through `mermaidConfig.themeVariables`)
is not used for the motion.

### What it costs

Little, and only on a site that turns it on.

| Your site                           | What a page loads for motion                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------- |
| Option off, the default             | Nothing: no request and no file                                                        |
| Option on, a page without a diagram | Nothing: such a page loads neither Mermaid nor the motion code                         |
| Option on, a page with a diagram    | One more script, about 3 kB gzipped (7 kB minified), fetched beside Mermaid and cached |

For scale: on the kit's test page with one flowchart, the browser loads about 205 kB of gzipped
JavaScript, nearly all of it Mermaid. The motion script is 3 kB of that, about 1.5%. These sizes are
from the kit's own test builds; yours will be close.

- **No CSS and no markup in your pages.** The stylesheet is the same with the option on. The motion
  is drawn in the browser, into the SVG of a flowchart that has an `animate` or `step` edge: a few
  SVG elements for each such edge and node. Every other diagram's SVG is what it was.
- **No script runs while it plays.** The motion is SVG animation that the browser plays itself.
  The kit sets no timer and does no work per frame.
- **With the option off**, the only trace is in the runtime script every site already loads: it is
  about 0.2 kB larger, gzipped, than in 0.6.1, for the code that reads the option.

## Starlight

A Starlight site can use a plugin, `@merfolk-js/starlight-mermaid`, in place of `mermaidKit()` and the
grammar setup below. See [Starlight](https://merfolk-astro.jasonworden.com/starlight/) for its setup.

## Expressive Code

On a site with Expressive Code, including Starlight, the source view is a real `mermaid` code block
that Expressive Code highlights. Register the kit's two grammars in your Expressive Code config. `mermaidGrammar`
is Shiki's Mermaid grammar plus rules for `timeline` and the diagram types that grammar does not
know. `mermaidInMarkdown` highlights a `mermaid` fence shown inside a Markdown or MDX code block,
which Shiki's Markdown grammar leaves in one colour.

```ts
import { defineConfig } from 'astro/config';
import expressiveCode from 'astro-expressive-code';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/astro-mermaid-kit/grammar';

export default defineConfig({
  integrations: [
    mermaidKit(),
    expressiveCode({ shiki: { langs: [mermaidGrammar, mermaidInMarkdown] } }),
  ],
});
```

On Starlight, the same setting goes in
`starlight({ expressiveCode: { shiki: { langs: [mermaidGrammar, mermaidInMarkdown] } } })`.

On a Shiki site the kit adds both to `markdown.shikiConfig.langs` itself.

## `<MermaidDiagram>`

For diagrams in `.astro` files:

```astro
---
import { MermaidDiagram } from '@merfolk-js/astro-mermaid-kit/components';
---

<MermaidDiagram code={`flowchart TD\n  A --> B`} />
```

It emits the same figure as a Markdown fence. These options apply to it: `palette`, `darkSelector`,
`captions`, `lightbox`, `figureClass`, `mermaidConfig` and `sourceView`. `validate` does not: the
component does not check its diagram, so a broken one fails in the browser.

Its source view is rendered by the highlighter the site's `sourceView` resolves to, as a fence's
is:

- On an Expressive Code site, Starlight included, it is Expressive Code's `<Code>` component. It
  has the site's themes, frame and copy button, and it uses the grammar you registered with
  Expressive Code. The kit takes the component from the copy of `astro-expressive-code` the site
  runs: the one Starlight depends on when Starlight added Expressive Code, the site's own
  otherwise. There is nothing more to install. Where Expressive Code is not enabled after all, as
  on Starlight with `expressiveCode: false`, the component uses Shiki as below and the build logs
  a warning; set `sourceView: 'shiki'` so fences use Shiki with the kit's grammar too.
- On a Shiki site it is Astro's `<Code>` with the kit's grammar and the site's code themes from
  `markdown.shikiConfig` (`theme`, or `themes` with `defaultColor`, and `wrap`), as a fence's
  source view has: with a light and a dark theme, it follows the site theme too. With neither set,
  that is Astro's default, `github-dark`. `astro-expressive-code` is not needed and is not loaded. `sourceView: 'shiki'` gives this on
  an Expressive Code site too.
- With `syntaxHighlight: false` the source is plain `pre > code`, as in the Markdown figure.
- `sourceView: false` leaves it out.

### Leaving a part out

`caption` takes this diagram's own caption, as a fence takes `caption="…"`: inline Markdown, shown
beside the generated caption as the [`captions`](#captions-written-per-diagram) option says. For any HTML or
components, fill the `caption` slot, which wins over the string:

```astro
<MermaidDiagram code={code} caption="Login flow, from the [auth spec](/specs/auth)" />

<MermaidDiagram code={code}>
  <Fragment slot="caption">Login flow, from the <a href="/specs/auth">auth spec</a></Fragment>
</MermaidDiagram>
```

`width` and `align` size and place one diagram, as they do on a fence: `width` is the most the
figure takes, a number of pixels or a CSS length, and `align` is `'left'`, `'center'` or `'right'`.
See [Per-diagram settings](#per-diagram-settings).

```astro
<MermaidDiagram code={code} width={400} align="left" />
```

Four optional props turn a part off for one diagram: `caption={false}`, `sourceView={false}`,
`sourcePanel={false}` and `lightbox={false}`. To show a diagram's source nowhere, turn off both
`sourceView` and `sourcePanel`. They cannot turn on a part the site config turned off. The source view is
shown only by the lightbox's `</>` button, and the source panel is in its dialog, so `lightbox={false}` leaves out both.
For a bare diagram, with no caption, source view or Enlarge button, as in a demo that shows and
hides it with its own controls:

```astro
<MermaidDiagram code={code} caption={false} lightbox={false} />
```

A diagram with `lightbox={false}` does not open in the dialog when clicked either.

### Prerendering

It needs a prerendered page: on a page rendered on demand it throws, because the kit's build-time
state is not there.

It works with any `compressHTML` setting, Astro's default `'jsx'` included: the source is a prop,
written out as an expression, so its line breaks and indentation are kept.

## Where the assets go

By default the integration adds three things to every page: the stylesheet (the kit's rules and
mermaid-lightbox's), the palette's custom properties, and the browser runtime, a small script.
Mermaid and the lightbox themselves load only on pages with a diagram. The `inject` option turns
any of them off, for two reasons:

- **Put the stylesheet in your own cascade layer**, so your CSS wins over it. Injected, it is
  unlayered, and unlayered rules beat every layered one, such as Tailwind's. Turn off `styles`
  alone and import the stylesheet into a layer; the palette and the runtime stay injected, so
  nothing else is needed:

  ```ts
  mermaidKit({ inject: { styles: false } });
  ```

  Mind which layer. On a site with Tailwind Typography, the `prose` rules for `pre` sit in the
  `utilities` layer, after `components`. Imported into `components`, the kit's `pre.mermaid` rules
  lose to `.prose pre`, and every diagram gets a dark code-block box. Either keep the figures out
  of `prose`:

  ```ts
  mermaidKit({ inject: { styles: false }, figureClass: 'not-prose' });
  ```

  ```css
  @import 'tailwindcss';
  @import '@merfolk-js/astro-mermaid-kit/styles.css' layer(components);
  ```

  or import the stylesheet in a layer that comes after the typography rules, where the kit's
  `pre.mermaid` (one class and one element) beats `.prose :where(pre)` (one class):

  ```css
  @import 'tailwindcss';
  @import '@merfolk-js/astro-mermaid-kit/styles.css' layer(utilities);
  ```

  The caption keyword's box has no specificity, so the prose's inline code style, where it
  applies, wins over it in either layer.

- **Keep diagram assets off pages without diagrams**, such as a home page with its own CSS budget.
  Turn everything off, import the stylesheet in the layouts of pages with diagrams (or in a
  stylesheet only they load), and place `<MermaidAssets />` in those layouts:

  ```ts
  mermaidKit({ inject: false }); // styles, palette and runtime all off
  ```

  ```astro
  ---
  // src/layouts/Post.astro
  import '@merfolk-js/astro-mermaid-kit/styles.css';
  import { MermaidAssets } from '@merfolk-js/astro-mermaid-kit/components';
  ---

  <html>
    <head>
      <MermaidAssets />
    </head>
    <body><slot /></body>
  </html>
  ```

`inject` is `true`, `false`, or `{ styles?, palette?, runtime? }`, each `true` unless set.
`<MermaidAssets />` emits only what injection was turned off for, and nothing for `styles`, which
is yours to import:

- with `palette: false`, the palette's custom properties, as an inline `<style>`: they come from
  your config, so they cannot be a static file.
- with `runtime: false`, the browser runtime: the same script, with the same config, that the
  integration would inject. Its config is written into the page as a JSON `<script>`.

With injection on it emits nothing, and on a page that includes it twice the runtime still starts
once. It needs a prerendered page to emit anything: on a page rendered on demand it renders
nothing and logs one warning. Markdown figures are built on every page whatever `inject` says: a
figure on a page without the runtime shows its source as text.

The stylesheet `@merfolk-js/astro-mermaid-kit/styles.css` is self-contained: the lightbox's rules
are inlined in it, so your CSS pipeline has no `@import` to resolve.

With `zoom: false`, import `@merfolk-js/astro-mermaid-kit/styles-no-zoom.css` in its place: the same stylesheet
without the zoom rules.

With `sourcePanel: false`, import `styles-no-source-panel.css` from the same place, or
`styles-no-zoom-no-source-panel.css` with both off.

With `lightbox: false`, import `@merfolk-js/astro-mermaid-kit/styles-no-lightbox.css` in its place. It
is the same stylesheet without the rules of the lightbox and the source view: about 1 kB gzipped, where
the whole one is about 8 kB.

A site with a strict Content Security Policy must allow the inline `<style>` and the JSON
`<script>` that `<MermaidAssets />` writes, for example with a hash or a nonce, or keep injection
on: injected assets are files.

## Feeds

A feed route passes each post's rendered HTML to `feedHtml()`. Each figure and its caption become an
image of the diagram, linked to the post. The example builds absolute links from `context.site`, so
it needs Astro's `site` set in `astro.config`:

```ts
// src/pages/rss.xml.ts
import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import { getCollection, render } from 'astro:content';
import { feedHtml } from '@merfolk-js/astro-mermaid-kit/feed';

export const GET = async (context: APIContext) => {
  const container = await AstroContainer.create();
  const posts = await getCollection('blog');
  return rss({
    title: 'My blog',
    description: 'Posts with diagrams',
    site: context.site,
    items: await Promise.all(
      posts.map(async (post) => {
        const link = new URL(`blog/${post.id}/`, context.site).href;
        const { Content } = await render(post);
        const html = await container.renderToString(Content);
        return { title: post.data.title, link, content: await feedHtml(html, { url: link }) };
      }),
    ),
  });
};
```

- `feedHtml(html, { url, mode?, format? })` swaps each figure and its caption and returns the HTML.
  It changes nothing else.
- `feedFigure(element, { url, mode?, format? })` swaps one `div.mermaid-figure` hast element and
  returns the nodes to put in its place. Its caption is a sibling, so removing it is up to you. Use
  it if you already walk the tree.
- Both are async. `url` is the absolute URL of the post; anything else throws. `mode` and `format`
  default to the integration's `feed` option. `format` is `png` or `svg`.
- Both need a prerendered feed route: rendered on demand they throw, because the kit's build-time
  state is not there.
- `feedImagePath(source, { format? })` returns the path an image is served at. See
  [Image paths](#image-paths).

| `mode`             | A figure becomes                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| `image` (default)  | `<p><a href="POST"><img src="IMAGE" alt="ALT"></a></p>`                                          |
| `source`           | `<pre><code class="language-mermaid">SOURCE</code></pre>`, then the caption as a plain paragraph |
| `image-and-source` | The image, then the source in a collapsed `<details>`                                            |
| `link`             | `<p><a href="POST">ALT</a></p>`                                                                  |

The alt text, and the link text in `link` mode, is the diagram's `accTitle` and `accDescr` when it
has them, otherwise its type in words: "A flowchart", "A sequence diagram", "An XY chart". The
visible caption keeps the keyword as code.

Images are drawn after the build, in `astro:build:done`. The kit serves the build output locally,
opens each page the feed links to in Playwright's Chromium in light mode, and saves each diagram to
`<base>_mermaid/<hash>.<format>`. The hash covers the source, the light palette, the Mermaid config,
the format and the scale, so the same diagram on two pages is one file. PNGs are cropped to the
diagram plus 16px of padding. A diagram that overflows its box, or any render failure, fails the
build, because the feed already links to the image. Only prerendered pages get images.

Images are written under the site's `base`: with `base: '/docs/'`, to `dist/_mermaid/`, served at
`/docs/_mermaid/`.

Without Playwright or its Chromium, image modes fall back to `source` for the whole build and log
one warning. Set `feed: { onUnavailable: 'error' }` to fail the build instead. Choose `'error'` when
the site depends on the images, for example a blog whose feed readers expect them: a deploy job that
loses its Chromium install then fails, where the default would publish diagram source. The setting
fails the build only: under `astro dev` the feed falls back to source with the warning.

### Image paths

`feedImagePath(source, { format? })` returns the path a diagram's image is served at, under the
site's base and without the origin: `/_mermaid/<hash>.png`, or `/docs/_mermaid/<hash>.png` with
`base: '/docs/'`. It is the path the feed links to. `format` defaults to the integration's
`feed.format`.

- The path is computed, not looked up: the file exists only if a feed helper linked that diagram,
  in that format, during the build.
- `source` must be the diagram's source exactly as the fence holds it: the lines between the
  opening and closing fence, with no trailing newline.
- Call it from code that runs during the build, such as a prerendered route. Like the feed
  helpers, it throws where the kit's build-time state is not there. With `feed: false` it throws,
  because no image is drawn.

The hash changes with the palette and the Mermaid config, so image URLs a feed reader has cached go
stale when either changes. To keep older URLs working, redirect them. This route writes a
`_redirects` file (Cloudflare and Netlify read it) from a list the site keeps of its published
diagrams and their older URLs. Astro skips page files whose names start with `_`, so the route is
`[file].ts` and its parameter names the output:

```ts
// src/pages/[file].ts
import { feedImagePath } from '@merfolk-js/astro-mermaid-kit/feed';
// [{ "from": "/blog/first-post/diagrams/0123456789abcdef.png", "source": "flowchart LR\n  A --> B" }]
import published from '../published-diagrams.json';

export const getStaticPaths = () => [{ params: { file: '_redirects' } }];

export const GET = () =>
  new Response(
    published.map(({ from, source }) => `${from} ${feedImagePath(source)} 301\n`).join(''),
  );
```

The kit's tests build this exact route. If your site already has a `public/_redirects`, move its
lines into the route, as both would write the same file.

## Validation

With `validate: 'mermaid-lint'`, the build checks each fence with
[`@mermaid-lint/core`](https://www.npmjs.com/package/@mermaid-lint/core), which asks mermaid.js
whether it parses:

```bash
pnpm add -D @mermaid-lint/core
```

A fence that fails stays an ordinary code block, and the build logs a warning with the file and line.
`validate: { onInvalid: 'error' }` fails the build instead. A fence
[left as code](#leave-a-fence-as-code) is not checked. If `@mermaid-lint/core` is not installed,
the build stops when the config loads and names the install command.

The line in the warning is the fence's line in the file, counted from the top, frontmatter
included. That holds on both processors, Sätteri and unified, for `.md` and `.mdx` files alike.
(Astro compiles a content collection's `.md` file without its frontmatter, so the processor counts
from the body; the kit finds the body in the file and adds the lines before it.)

## Manual setup

`autoRegister: false` skips only the Markdown plugin. The integration still injects the stylesheet,
the palette variables and the browser runtime (unless [`inject`](#where-the-assets-go) says
otherwise), and on a Shiki site it still registers the grammar.
Add the plugin yourself, with the options you want it to use (it does not read the integration's):

```ts
import { unified } from '@astrojs/markdown-remark';
import { defineConfig } from 'astro/config';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { remarkMermaid } from '@merfolk-js/astro-mermaid-kit/remark';

export default defineConfig({
  markdown: {
    processor: unified({ remarkPlugins: [[remarkMermaid, { captions: false }]] }),
  },
  integrations: [mermaidKit({ autoRegister: false })],
});
```

On Sätteri, add `satteriMermaid(options)` from `@merfolk-js/astro-mermaid-kit/satteri` to the processor's
`mdastPlugins`. Both take `captions` (a boolean or the wording object, as
`mermaidKit()` takes it), `lightbox`, `sourceView` (`'shiki'`, `'expressive-code'`,
`'plain'` or `false`), `figureClasses` (an array), `langs` and `fences`. As with the integration,
`lightbox: false` leaves out the source view too.

With `autoRegister: false`, the `validate` option on `mermaidKit()` does nothing: validation runs in
the Markdown plugin. Pass it to the plugin instead, as `validate: { onInvalid: 'code-block' }` (or
`'error'`) together with `isValid`, an async function that says whether a diagram parses. The kit
does not export its own checker, so build one from `@mermaid-lint/core`:

```ts
import { validateWithMermaidJS } from '@mermaid-lint/core';

const options = {
  validate: { onInvalid: 'code-block' as const },
  isValid: async (source: string) => (await validateWithMermaidJS(source)).ok,
};
// [remarkMermaid, options] or satteriMermaid(options)
```

Invalid fences are reported with `console.warn`, or pass `onInvalid: ({ file, line }) => ...` to
report them yourself.

The stylesheet is also exported as `@merfolk-js/astro-mermaid-kit/styles.css`, for sites that import it
themselves, and without the lightbox's rules as `@merfolk-js/astro-mermaid-kit/styles-no-lightbox.css`,
for sites with `lightbox: false`. See [Where the assets go](#where-the-assets-go).

## Outside Astro

The Markdown plugins, the browser runtime and the stylesheet are in a package of their own,
[`@merfolk-js/mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/mermaid-kit),
which has nothing from Astro in it. This package is built on it. A site built another way sets up by
hand what the integration does on an Astro site. It needs a bundler, such as
[Vite](https://vite.dev/), for the browser code.

This package's own subpaths still work, with the same exports: `/remark`, `/satteri`,
`/markdown-it`, `/client`, `/lightbox`, `/setup`, `/palettes`, `/mermaid-config`, `/grammar`, `/feed` and
`/styles.css` and `/styles-no-lightbox.css`. Nothing that imports them has to change, on an Astro site or on another, and `astro`
is still an optional peer dependency.

For a VitePress site, use
[`@merfolk-js/vitepress-mermaid-kit`](https://merfolk-astro.jasonworden.com/vitepress/) instead, and
for an Eleventy site
[`@merfolk-js/eleventy-mermaid-kit`](https://merfolk-astro.jasonworden.com/eleventy/): they do all of
this for you.

```bash
pnpm add @merfolk-js/mermaid-kit mermaid satteri
```

With another Markdown processor, install that instead of `satteri`.

### Resolve the options

`resolveAssets()` from `@merfolk-js/mermaid-kit/setup` takes the `palette`, `darkSelector`,
`lightbox`, `tooltips`, `zoom`, `sourcePanel`, `mermaidConfig` and `iconPacks` [options](#options) and returns what a page needs:
`clientConfig` for the browser runtime, and `paletteCss`, the palette's custom properties. It uses
no Node API, so call it from one module that both the build and the browser code import:

```js
// kit.js
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';

export const kit = resolveAssets({ darkSelector: 'html.dark' });
```

### Add the Markdown plugin

With [Sätteri](https://satteri.bruits.org/docs/):

```js
// build.js
import { satteriMermaid } from '@merfolk-js/mermaid-kit/satteri';
import { markdownToHtml } from 'satteri';
import { kit } from './kit.js';

const { html } = markdownToHtml(markdown, { mdastPlugins: [satteriMermaid()] });
const head = `<style>${kit.paletteCss}</style>`;
```

With unified, add `remarkMermaid` from `@merfolk-js/mermaid-kit/remark` before
`remark-rehype`. The plugins' own options are under [Manual setup](#manual-setup). They do not read
the ones given to `resolveAssets()`: to turn the lightbox off, pass `lightbox: false` to both.

Put `paletteCss` in the page's `<head>`, so the colours are there before anything is drawn.

#### markdown-it

With [markdown-it](https://github.com/markdown-it/markdown-it) 14 or later, use
`markdownItMermaid`:

```js
// build.js
import { markdownItMermaid } from '@merfolk-js/mermaid-kit/markdown-it';
import MarkdownIt from 'markdown-it';

const md = new MarkdownIt().use(markdownItMermaid);
const html = md.render(markdown);
```

It gives the same figure as the other two plugins. Every other fence goes to the fence rule that was
there before, so your highlighter still runs on it. If a plugin replaces the fence rule instead of
wrapping it, add that plugin first.

Its options, the second argument of `use()`, are `captions`, `lightbox`, `figureClasses`,
[`langs`](#options) and [`fences`](#options), as for the [other plugins](#manual-setup), and two of
its own:

- `sourceView`: `'highlight'` (the default) shows what your `highlight` function returns for the
  language `mermaid`, if that starts with `<pre`, and otherwise the source without colours. `'plain'`
  never calls `highlight`. `false` leaves the source view out.
- `attributes`: extra attributes for the figure and its caption, such as `{ 'v-pre': '' }` where Vue
  compiles the page. For classes, use `figureClasses`.

It does not take `validate`, and throws if you pass it: markdown-it renders synchronously, and
checking a diagram is asynchronous. Check the diagrams in a separate step, or use one of the other
plugins.

### Start the browser runtime

In the script every page loads:

```js
import { start } from '@merfolk-js/mermaid-kit/client';
import '@merfolk-js/mermaid-kit/styles.css';
import { kit } from './kit.js';

const runtime = start(kit.clientConfig);
```

`start()` draws the page's diagrams, and draws them again when `<html>` starts or stops matching
`darkSelector`. Mermaid and the lightbox are loaded only on a page that has a diagram.

With `zoom: false`, import `@merfolk-js/mermaid-kit/styles-no-zoom.css` in place of `styles.css`: the same
stylesheet without the zoom rules.

With `sourcePanel: false`, import `styles-no-source-panel.css` from the same place, or
`styles-no-zoom-no-source-panel.css` with both off. `resolveAssets()` returns the name of the right
one as `stylesheet`.

With `lightbox: false`, import `@merfolk-js/mermaid-kit/styles-no-lightbox.css` in place of
`styles.css`: the same stylesheet without the lightbox's rules. A page that calls `enhanceImages()` or
`enhanceLightbox()` itself still needs `styles.css`.

If your site swaps in new content without a reload, call `refresh()` afterwards to draw the
diagrams in it:

```js
await runtime.refresh();
```

It also closes the lightbox if the diagram it shows is no longer on the page.

A second `start()` starts nothing again and returns the same `runtime`.

### What needs Astro

- [`<MermaidDiagram>`](#mermaiddiagram) and [`<MermaidAssets>`](#where-the-assets-go), which are Astro
  components.
- The automatic setup: `mermaidKit()` registers the plugin and adds the stylesheet, the palette and
  the runtime to every page.
- The [feed helpers](#feeds), which read what the integration records during an Astro build.

The source view is not highlighted unless your own pipeline highlights its `language-mermaid` code
block. `mermaidGrammar` from `@merfolk-js/mermaid-kit/grammar` is the grammar for Shiki.

## Coming from astro-mermaid

1. Remove `astro-mermaid` from your dependencies and its `mermaid()` call from `integrations`.
2. Add `mermaidKit()`. It can go anywhere in the list, before or after Starlight.
3. Your fences need no change.

Its options map like this:

- `theme` and `autoTheme`: use `palette` and `darkSelector`. The kit draws with Mermaid's `base`
  theme and colours it from the palette, in both modes. For Mermaid's own themes, `default` in
  light mode and `dark` in dark, set [`palette: 'mermaid'`](#mermaids-own-look).
- `mermaidConfig`: same name. It is merged over the kit's pinned defaults.
- `iconPacks`: same name, with each pack given as data. A loader that fetches JSON,
  `{ name, loader: () => fetch(url).then((res) => res.json()) }`, becomes `{ name, url }`. A loader
  that imports a package becomes `{ name, icons }`, with the JSON imported in `astro.config.ts`.
  Other `loader` functions have no equivalent: the kit sends packs to the browser as data, and
  refuses a function when the config loads. See [`iconPacks`](#icon-packs).
- The ELK layout: `astro-mermaid` turns it on when you install `@mermaid-js/layout-elk`. Here
  the kit installs that package itself, and ELK is off by default, so no page downloads the ELK
  chunk (about 1.5 MB) unless you ask. Set `mermaidConfig: { layout: 'elk' }` for the whole
  site, or ask for it in one diagram's frontmatter and leave the rest on Mermaid's own layout.
  Remove `@mermaid-js/layout-elk` from your dependencies. See [The ELK layout](#the-elk-layout) for the
  cost and the reasoning.
- `enableLog`: no equivalent. The kit logs only errors.

## Diagram types

Mermaid itself draws the diagrams, so the kit handles the types Mermaid 13 draws, ZenUML among
them. The [Gallery](https://merfolk-astro.jasonworden.com/gallery/) shows most of them drawn by the kit.

Mermaid 13 draws labels as SVG text. Line breaks, bold and italic work in a label; other HTML
is shown as written, and `$$…$$` math is not typeset, because the kit does not load Mermaid's HTML
labels and math extensions.

## Requirements

- Astro 7 (`astro` `^7.0.0`), unless you use the kit [outside Astro](#outside-astro)
- Mermaid 13 (`mermaid` `^13.0.0`), installed by the site. Releases up to 0.4.1 need Mermaid 12
  (`^12.4.0`).
- Node 22.12 or later
- Browsers: the kit's browser code and stylesheet stay within
  [Baseline Widely available](https://web.dev/baseline): features that every major browser has had
  for two and a half years. For this release that means Chrome and Edge 125, Firefox 127 and Safari
  17.5, or later. They are tested in current Chromium, Firefox and WebKit. Mermaid itself may need a
  newer browser.

## Maintainer

The kit is part of [merfolk-js](https://github.com/merfolk-js), created and maintained by
[Jason Worden](https://github.com/jasonworden). Contributions are welcome: to work on it, see
[CONTRIBUTING.md](https://github.com/merfolk-js/mermaid-kit/blob/main/CONTRIBUTING.md).

If it saves you time, you can sponsor the work on [GitHub Sponsors](https://github.com/sponsors/jasonworden) or [Ko-fi](https://ko-fi.com/jasonworden).

## Licence

MIT
