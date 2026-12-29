---
title: Outside Astro
description: Use the Markdown plugins, the browser runtime and the stylesheet on a site built without Astro.
---

The Markdown plugins, the browser runtime and the stylesheet are in a package of their own,
`@merfolk-js/mermaid-kit`, which has nothing from Astro in it. The Astro package is built on it. A
site built another way sets up by hand what the integration does on an Astro site. It needs a
bundler, such as [Vite](https://vite.dev/), for the browser code.

For a VitePress or an Eleventy site, use the [VitePress](../vitepress/) or [Eleventy](../eleventy/)
package instead: it does all of this for you.

```bash
pnpm add @merfolk-js/mermaid-kit mermaid satteri
```

With another Markdown processor, install that instead of `satteri`.

## Resolve the options

`resolveAssets()` from `@merfolk-js/mermaid-kit/setup` takes the `palette`, `darkSelector`,
`lightbox`, `tooltips`, `zoom`, `sourcePanel`, `mermaidConfig` and `iconPacks` [options](../options/) and returns what a page needs:
`clientConfig` for the browser runtime, and `paletteCss`, the palette's custom properties. It uses
no Node API, so call it from one module that both the build and the browser code import:

```js
// kit.js
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';

export const kit = resolveAssets({ darkSelector: 'html.dark' });
```

## Add the Markdown plugin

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
`remark-rehype`. The plugins' own options are under [Manual setup](../manual-setup/). They do not read
the ones given to `resolveAssets()`: to turn the lightbox off, pass `lightbox: false` to both.

Put `paletteCss` in the page's `<head>`, so the colours are there before anything is drawn.

### markdown-it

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
[`langs`](../options/#langs) and [`fences`](../options/#fences), as for the
[other plugins](../manual-setup/), and two of its own:

- `sourceView`: `'highlight'` (the default) shows what your `highlight` function returns for the
  language `mermaid`, if that starts with `<pre`, and otherwise the source without colours. `'plain'`
  never calls `highlight`. `false` leaves the source view out.
- `attributes`: extra attributes for the figure and its caption, such as `{ 'v-pre': '' }` where Vue
  compiles the page. For classes, use `figureClasses`.

It does not take `validate`, and throws if you pass it: markdown-it renders synchronously, and
checking a diagram is asynchronous. Check the diagrams in a separate step, or use one of the other
plugins.

## Start the browser runtime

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

## What needs Astro

- [`<MermaidDiagram>`](../components/) and [`<MermaidAssets>`](../components/#where-the-assets-go), which are Astro
  components.
- The automatic setup: `mermaidKit()` registers the plugin and adds the stylesheet, the palette and
  the runtime to every page.
- The [feed helpers](../feeds/), which read what the integration records during an Astro build.

The source view is not highlighted unless your own pipeline highlights its `language-mermaid` code
block. `mermaidGrammar` from `@merfolk-js/mermaid-kit/grammar` is the grammar for Shiki.
