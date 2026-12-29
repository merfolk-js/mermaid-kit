---
title: Manual setup
description: Add the Markdown plugin yourself with autoRegister set to false.
sidebar:
  order: 7
---

`autoRegister: false` skips only the Markdown plugin. The integration still injects the stylesheet,
the palette variables and the browser runtime (unless [`inject`](../components/#where-the-assets-go)
says otherwise), and on a Shiki site it still registers the grammar.

## Add the plugin

Add the plugin yourself, with the options you want it to use. It does not read the integration's:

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
`'plain'` or `false`), `figureClasses` (an array), [`langs`](../options/#langs) and
[`fences`](../options/#fences). As with the integration, `lightbox: false` leaves out the source
view too.

## Validation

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

## The stylesheet

The stylesheet is also exported as `@merfolk-js/astro-mermaid-kit/styles.css`, for sites that import it
themselves. `@merfolk-js/astro-mermaid-kit/styles-no-zoom.css` is the same without the zoom rules, for sites
with `zoom: false`, and without all the lightbox's rules it is
`@merfolk-js/astro-mermaid-kit/styles-no-lightbox.css`,
for sites with `lightbox: false`. For `sourcePanel: false` it is `styles-no-source-panel.css`, or
`styles-no-zoom-no-source-panel.css` with zoom off too. See [Where the assets go](../components/#where-the-assets-go).
