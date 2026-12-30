# mermaid-kit

[Mermaid](https://mermaid.js.org/) diagrams for a site built with any tool. It turns every `mermaid`
code fence into a figure: the diagram, drawn in the browser in the page's light or dark colours; a
caption naming the diagram type; an Enlarge button that opens the diagram in a dialog; and a button
that shows the source.

If one of these fits your site, use it instead. It is built on this package and does the setup for
you:

- [`@merfolk-js/astro-mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/astro-mermaid-kit)
  for Astro
- [`@merfolk-js/vitepress-mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/vitepress-mermaid-kit)
  for VitePress
- [`@merfolk-js/eleventy-mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/eleventy-mermaid-kit)
  for Eleventy (not on npm yet)

Documentation: <https://merfolk-astro.jasonworden.com/outside-astro/>.

> **Status:** 0.5.0. The package stays on 0.x while its options and exports settle, so a minor release
> may change them.

## Install

```bash
pnpm add @merfolk-js/mermaid-kit mermaid
```

You need Mermaid 13, Node 22.12 or later, a bundler such as [Vite](https://vite.dev/) for the
browser code, and one of these Markdown processors:

| Processor                                                             | Import                                | Plugin              |
| --------------------------------------------------------------------- | ------------------------------------- | ------------------- |
| [unified](https://unifiedjs.com/) (remark)                            | `@merfolk-js/mermaid-kit/remark`      | `remarkMermaid`     |
| [Sätteri](https://satteri.bruits.org/docs/) 0.11                      | `@merfolk-js/mermaid-kit/satteri`     | `satteriMermaid()`  |
| [markdown-it](https://github.com/markdown-it/markdown-it) 14 or later | `@merfolk-js/mermaid-kit/markdown-it` | `markdownItMermaid` |

## Set up

Resolve the options in one module that the build and the browser code both import:

```js
// kit.js
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';

export const kit = resolveAssets({ darkSelector: 'html.dark' });
```

Add the plugin to the Markdown processor, and put the palette's CSS in each page's `<head>`:

```js
// build.js
import { remarkMermaid } from '@merfolk-js/mermaid-kit/remark';
import rehypeStringify from 'rehype-stringify';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';
import { kit } from './kit.js';

const html = await unified()
  .use(remarkParse)
  .use(remarkMermaid)
  .use(remarkRehype)
  .use(rehypeStringify)
  .process(markdown);
const head = `<style>${kit.paletteCss}</style>`;
```

Start the runtime in the script every page loads:

```js
import { start } from '@merfolk-js/mermaid-kit/client';
import '@merfolk-js/mermaid-kit/styles.css';
import { kit } from './kit.js';

start(kit.clientConfig);
```

[Outside Astro](https://merfolk-astro.jasonworden.com/outside-astro/) has the rest: the other two
processors, the plugins' options, and content swapped in without a reload.

## Exports

| Import                                 | What it has                                                                                                                                                         |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./remark`                             | `remarkMermaid`                                                                                                                                                     |
| `./satteri`                            | `satteriMermaid`                                                                                                                                                    |
| `./markdown-it`                        | `markdownItMermaid`                                                                                                                                                 |
| `./setup`                              | `resolveAssets()`: the runtime's config and the palette's CSS                                                                                                       |
| `./client`                             | `start()`, the browser runtime                                                                                                                                      |
| `./client/dev-deps`                    | What the runtime loads on demand, for a dev server's dependency optimiser to name                                                                                   |
| `./lightbox`                           | `enhanceImages()` and `enhanceLightbox()`, which give images and other elements the same Enlarge button and dialog, and `enhanceMermaid()`, which the runtime calls |
| `./lightbox/zoom`                      | `zoom()`, to pass to those functions as their `zoom` option                                                                                                         |
| `./lightbox/source`                    | `sourcePanel()`, to pass to `enhanceMermaid()` as its `sourcePanel` option                                                                                          |
| `./styles.css`                         | The stylesheet                                                                                                                                                      |
| `./styles-no-lightbox.css`             | The stylesheet without the rules of the lightbox and the source view, for a site with `lightbox: false`                                                             |
| `./styles-no-zoom.css`                 | The stylesheet without the zoom rules, for a site with `zoom: false`                                                                                                |
| `./styles-no-source-panel.css`         | The stylesheet without the source panel's rules, for a site with `sourcePanel: false`                                                                               |
| `./styles-no-zoom-no-source-panel.css` | The stylesheet without the rules of either, for a site with both off                                                                                                |
| `./palettes`                           | The presets, `definePalette()`, `checkPalette()` and other palette helpers                                                                                          |
| `./mermaid-config`                     | `resolveMermaidConfig()`: the Mermaid config the kit draws with                                                                                                     |
| `./grammar`                            | `mermaidGrammar` and `mermaidInMarkdown`, for Shiki                                                                                                                 |
| `./feed`                               | `feedHtml()`, `feedFigure()` and `feedImagePath()`. They read what a framework package records during a build, so they do not work on their own                     |

`./internal` and `./internal/build` are for the packages in this repository and can change in any
release.

## Browsers

The browser code and the stylesheet stay within
[Baseline Widely available](https://web.dev/baseline): features that every major browser has had for
two and a half years. For this release that means Chrome and Edge 125, Firefox 127 and Safari 17.5,
or later. They are tested in current Chromium, Firefox and WebKit. Mermaid itself may need a newer
browser.

## Licence

MIT
