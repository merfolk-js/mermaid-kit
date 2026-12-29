---
title: Components
description: MermaidDiagram for diagrams in .astro files, and MermaidAssets for choosing which pages get the kit's assets.
sidebar:
  order: 6
---

Fences work in Markdown and MDX. In `.astro` files, use the `<MermaidDiagram>` component.

```astro
---
import { MermaidDiagram } from '@merfolk-js/astro-mermaid-kit/components';
---

<MermaidDiagram code={`flowchart TD\n  A --> B`} />
```

It emits the same figure as a Markdown fence. These options apply to it: `palette`, `darkSelector`,
`captions`, `lightbox`, `figureClass`, `mermaidConfig` and `sourceView`. `validate` does not: the
component does not check its diagram, so a broken one fails in the browser.

The component needs a prerendered page. On a page rendered on demand it throws, because the kit's
build-time state is not there.

## Leaving a part out

`caption` takes this diagram's own caption, as a fence takes `caption="…"`: inline Markdown, shown
beside the generated caption as the [`captions`](../options/#captions-written-per-diagram) option says. For any HTML or
components, fill the `caption` slot, which wins over the string:

```astro
<MermaidDiagram code={code} caption="Login flow, from the [auth spec](/specs/auth)" />

<MermaidDiagram code={code}>
  <Fragment slot="caption">Login flow, from the <a href="/specs/auth">auth spec</a></Fragment>
</MermaidDiagram>
```

`width` and `align` size and place one diagram, as they do on a fence: `width` is the most the
figure takes, a number of pixels or a CSS length, and `align` is `'left'`, `'center'` or `'right'`.
See [Per-diagram settings](../options/#per-diagram-settings).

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

## Source view

The source view follows `sourceView`:

- `expressive-code` (what `'auto'` picks on a site with Expressive Code, Starlight included):
  Expressive Code's `<Code>` component. The panel has the site's themes, frame and copy button, and
  uses the grammar you registered with Expressive Code, as a fence's source view does. The kit
  takes the component from the copy of `astro-expressive-code` the site runs: the one Starlight
  depends on when Starlight added Expressive Code, the site's own otherwise. There is nothing
  more to install. Where Expressive Code is not enabled after all, as on Starlight with
  `expressiveCode: false`, the component uses Shiki as below and the build logs a warning; set
  `sourceView: 'shiki'` so fences use Shiki with the kit's grammar too.
- `shiki` (what `'auto'` picks on other sites): Astro's `<Code>` with the kit's grammar and the
  site's code themes from `markdown.shikiConfig` (`theme`, or `themes` with `defaultColor`, and
  `wrap`), as a fence's source view has: with a light and a dark theme, it follows the site theme
  too. With neither set, that is Astro's default, `github-dark`. `astro-expressive-code` is not
  needed and is not loaded.
- `plain` (what `'auto'` picks with `syntaxHighlight: false`): an unhighlighted `pre > code`, as in
  the Markdown figure.
- `false`: no source view. `sourceView={false}` on one diagram does the same for it.

## `compressHTML`

The component works with any `compressHTML` setting, Astro's default `'jsx'` included: the source is
a prop, written out as an expression, so its line breaks and indentation are kept.

## Where the assets go

By default the integration adds three things to every page: the stylesheet (the kit's rules and
the lightbox's), the palette's custom properties, and the browser runtime, a small script.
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
