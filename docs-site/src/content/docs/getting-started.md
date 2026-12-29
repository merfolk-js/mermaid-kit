---
title: Getting started
description: Install astro-mermaid-kit, add the integration and write your first diagram.
sidebar:
  order: 1
---

`astro-mermaid-kit` is an [Astro](https://astro.build/) integration for
[Mermaid](https://mermaid.js.org/) diagrams. It turns every `mermaid` code fence in Markdown and
MDX into a figure: the diagram, drawn in the browser in the page's light or dark colours; a caption
naming the diagram type, with a link to its Mermaid docs; an Enlarge button that opens the diagram in
a dialog; and a button that shows the highlighted source.

## Requirements

- Astro 7 (`astro` `^7.0.0`), unless you use the kit [outside Astro](../outside-astro/)
- Mermaid 13 (`mermaid` `^13.0.0`), installed by the site. Releases up to 0.4.1 need Mermaid 12
  (`^12.4.0`).
- Node 22.12 or later

## Install

```bash
pnpm add @merfolk-js/astro-mermaid-kit mermaid
```

Each version's changes are in its
[GitHub Release](https://github.com/merfolk-js/mermaid-kit/releases). Before 1.0, a minor version can
change how the kit behaves, so a `^` range takes only patches: `^0.12.0` takes 0.12.1, not 0.13.0.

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

This is the result:

```mermaid
flowchart LR
  A[Write a fence] --> B[Build] --> C[Read the diagram]
```

The integration works on both of Astro 7's Markdown processors, Sätteri (the default) and unified.
It adds its plugin first in the processor's list, before Shiki or Expressive Code see the fence, so
the order of `integrations` does not matter. Fences in `.mdx` files are covered too.

A page without a diagram does not download Mermaid or the lightbox.

If a diagram fails to draw in the browser, its source stays visible and the console logs an error
starting with `[mermaid-kit]`. The other diagrams on the page still draw.

## Expressive Code and Starlight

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
`starlight({ expressiveCode: { shiki: { langs: [mermaidGrammar, mermaidInMarkdown] } } })`. This
site does exactly that. The [Starlight](../starlight/) plugin does both steps for you.

On a Shiki site the kit adds both to `markdown.shikiConfig.langs` itself.

## Diagram types

Mermaid itself draws the diagrams, so the kit handles the types Mermaid 13 draws, ZenUML among
them. The [Gallery](../gallery/) shows one diagram of most types; `graph` is left out as an alias
of `flowchart`.

Mermaid 13 draws labels as SVG text. Line breaks, bold and italic work in a label; other HTML
is shown as written, and `$$…$$` math is not typeset, because the kit does not load Mermaid's HTML
labels and math extensions.

## Next

- [Starlight](../starlight/) sets up a Starlight site in one line.
- [Options](../options/) lists every setting.
- [Palettes](../palettes/) changes the colours.
- [Feeds](../feeds/) puts diagrams in an RSS feed.
