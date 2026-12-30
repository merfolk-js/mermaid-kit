# vitepress-mermaid-kit

[Mermaid](https://mermaid.js.org/) diagrams for [VitePress](https://vitepress.dev/) sites. It turns
every `mermaid` code fence into a figure: the diagram, drawn in the browser in the page's light or
dark colours; a caption naming the diagram type; an Enlarge button that opens the diagram in a
dialog; and a button that shows the highlighted source.

It uses the Markdown plugin, browser runtime and stylesheet of
[`@merfolk-js/mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/mermaid-kit).
It does not need `astro`.

Documentation: <https://merfolk-astro.jasonworden.com/vitepress/>.

> **Status:** 0.4.0. The package stays on 0.x while its options settle, so a minor release may change them.

## Install

```bash
pnpm add -D @merfolk-js/vitepress-mermaid-kit mermaid
```

You need VitePress 1.6 or later, Mermaid 13 and Node 22.12 or later. VitePress 2 is still an alpha: the
package works on it, and is tested with 2.0.0-alpha.21. A later alpha can break it.

## Set up

There are two steps. First, wrap the config:

```ts
// .vitepress/config.ts
import { withMermaidKit } from '@merfolk-js/vitepress-mermaid-kit';
import { defineConfig } from 'vitepress';

export default withMermaidKit(
  defineConfig({
    title: 'My docs',
  }),
);
```

Then call the kit from the theme. If the site has no theme file yet, create this one:

```ts
// .vitepress/theme/index.ts
import DefaultTheme from 'vitepress/theme';
import { enhanceAppWithMermaidKit } from '@merfolk-js/vitepress-mermaid-kit/theme';

export default {
  extends: DefaultTheme,
  enhanceApp(ctx) {
    enhanceAppWithMermaidKit(ctx);
  },
};
```

Keep the kit's import after `vitepress/theme`: its stylesheet then comes after the theme's, whose
rules for paragraphs and links would otherwise restyle the captions.

Now write a fence:

````md
```mermaid caption="Login flow"
flowchart LR
  Visitor --> Login
```
````

Each `mermaid` fence is now a figure, as on an Astro site: the diagram in the page's colours, a
caption, an Enlarge button, and a button that shows the source, highlighted by VitePress. Diagrams
are drawn again when a reader uses VitePress's appearance switch, and drawn on pages opened without
a reload. Mermaid is loaded only on a page that has a diagram.

`{{ }}`, which is a hexagon in Mermaid and an expression in Vue, is left alone in a diagram and its
caption. Everywhere else on the page it works as usual.

## Options

`withMermaidKit(config, options)` takes these, all optional:

| Option          | Type                                                                     | Default       |
| --------------- | ------------------------------------------------------------------------ | ------------- |
| `palette`       | `'neutral' \| 'rose-teal' \| 'mermaid'`, or `{ preset?, light?, dark? }` | `'neutral'`   |
| `darkSelector`  | CSS selector that `<html>` matches in dark mode                          | `'html.dark'` |
| `captions`      | `boolean \| { mermaid?, types?, generated?, order?, separator? }`        | `true`        |
| `lightbox`      | `boolean`                                                                | `true`        |
| `tooltips`      | `boolean`                                                                | `true`        |
| `zoom`          | `boolean`                                                                | `true`        |
| `sourcePanel`   | `boolean`                                                                | `true`        |
| `sourceView`    | `'highlight' \| 'plain' \| false`                                        | `'highlight'` |
| `figureClass`   | `string`                                                                 | none          |
| `langs`         | `string[]`                                                               | `['mermaid']` |
| `fences`        | `'all' \| 'marked'`                                                      | `'all'`       |
| `mermaidConfig` | Mermaid config object                                                    | `{}`          |
| `iconPacks`     | `Array<{ name, url } \| { name, icons }>`                                | `[]`          |

They mean what they do in the Astro integration: see [Options](https://merfolk-astro.jasonworden.com/options/). Two differ:

- `darkSelector` defaults to the class VitePress's own switch sets. Change it only if the theme
  marks dark mode another way.
- `sourceView: 'highlight'` colours the source with VitePress's highlighter, in the site's code
  themes. `'plain'` shows it without colours. `false` leaves the source button out, and so does
  `lightbox: false`.

A fence can also set its own `caption`, `width` and `align`, and the word `code` after its
language leaves it a code block: see [Per-diagram settings](https://merfolk-astro.jasonworden.com/options/#per-diagram-settings).

## With the rest of your config

- Your own `markdown.config` still runs, before the kit's plugin is added. So does one from a config
  you `extends`: in VitePress 2 always, and in VitePress 1 when you don't have your own, as without the
  kit.
- The kit registers its Mermaid grammar with VitePress's highlighter, so a Mermaid code block has
  colours. A language named `mermaid` in your own `markdown.languages` replaces it.
- To show a diagram's source without drawing it, use the language `mmd` on the fence.
- An imported snippet (`<<< @/flow.mermaid`) stays a code block.
- Do not put a `mermaid` fence in a `::: code-group`. The tabs only switch code blocks, so the
  figure would show under every tab.
- The theme needs Vue's Options API, which is on by default. If your config turns it off with
  `__VUE_OPTIONS_API__: false`, no diagram is drawn. Vue warns about it in
  `vitepress dev`, but the built site shows no error.

## Not included

There is no Vue component for diagrams, no build-time validation and no feed images. Those are
[parts of the Astro package](https://merfolk-astro.jasonworden.com/).

## Licence

MIT
