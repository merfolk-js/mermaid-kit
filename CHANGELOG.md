# Changelog

All notable changes to `@merfolk-js/astro-mermaid-kit` (published as `astro-mermaid-kit` up to 0.3.0) are listed here. The package is on 0.x, so a minor
release may change options or markup.

## Unreleased

## 0.13.0

`@merfolk-js/mermaid-kit`, the core, is 0.5.0 in this release.

### Added

- `enhanceImages()` shows an image's caption under the enlarged image, links included. It is the `<figcaption>`
  of the image's `<figure>`, and the new `caption` option says where yours is if it is something else.
  `caption: () => null` shows none.
- `--mermaid-lightbox-image-backdrop` sets the color behind an enlarged image. The default is
  `--mermaid-lightbox-bg`.

### Changed

- **An image from `enhanceImages()` opens with no panel around it:** only the image and a close button in the
  corner of the screen, on the page's background color. It grows out of its place on the page and goes back when
  it closes, except with reduced motion. A click anywhere but on the caption closes it. With `zoom`, the zoom
  buttons are beside the close button, and a click on the image leaves it open. For the panel, as before, pass
  `frame: true`. Diagrams and `enhanceLightbox()` keep it.
- `zoom({ max })` counts for images too. They stopped at their natural size whatever it said, and still do
  without it.

## 0.12.1

`@merfolk-js/mermaid-kit`, the core, is 0.4.1 in this release.

### Changed

- A click in the space above or below a diagram opens it too, as a click on the diagram does. With a caption,
  that is the space down to the caption. `openOnDiagramClick: false` turns off both.

### Fixed

- The Enlarge button no longer lights up, with a ring round it, when a dialog that was opened with the mouse
  or a finger is closed with Escape. It still takes the focus. It shows the ring for a reader who opened the
  dialog with the keyboard, or who pressed Tab in it.

## 0.12.0

`@merfolk-js/mermaid-kit`, the core, is 0.4.0 in this release.

### Added

- The enlarged view can show the diagram's source: a `</>` button in the dialog opens it beside the diagram,
  or over it on a narrow screen, highlighted as it is on the page. On by default. `sourcePanel: false` turns it off, and
  then no page loads its code or styles. It is separate from `sourceView`, the source on the page: either
  can be off without the other. **A site with `sourceView: false` now has the source in the dialog; add
  `sourcePanel: false` to keep it out.** See "sourcePanel" on the docs site's Options page.
- Custom properties style that panel to match a site: `--mermaid-lightbox-source-bg`, `-text`, `-border`,
  `-border-width`, `-font`, `-padding` and `-width`.
- `<MermaidDiagram sourcePanel={false}>` leaves the source out of one diagram's enlarged view. A diagram with
  `sourceView={false}` needs it too, to show its source nowhere.
- `styles-no-source-panel.css` and `styles-no-zoom-no-source-panel.css`, from
  `@merfolk-js/astro-mermaid-kit` and `@merfolk-js/mermaid-kit`, for a site that imports the stylesheet
  itself and turns the panel off. `resolveAssets()` returns the name of the one to load as `stylesheet`.
- `@merfolk-js/astro-mermaid-kit/lightbox/source`, and the same from `@merfolk-js/mermaid-kit`, exports
  `sourcePanel()`, to pass to `enhanceMermaid()`. Its styles are in `styles.css`.
- `enhanceMermaid()` has an `openScale` option: the largest scale a diagram opens at, 1.25 by default.

### Changed

- **A diagram opens in the dialog at a readable size, not at the size of the screen**: up to 1.25 times its
  own size, which makes Mermaid's 16px labels 20px. Before, a simple diagram on a large screen opened at up
  to twice its size. The Fit button still fills the dialog, up to `maxScale`. A double-click goes back to
  the size the diagram opened at. If you call `enhanceMermaid()` yourself, `openScale: 2` brings back the
  old size.
- A diagram larger than the view runs under the buttons to the dialog's edges, where it used to stop short
  of them. The fade that shows there is more is 1rem, not 3rem. Together these took a third of a phone's
  width.
- Editors show a description for every option and type the packages export. `sourceView`, `validate`,
  `feed` and `autoRegister` had none, nor did most types of `/lightbox` and `/palettes`.

### Fixed

- A click that opens the dialog no longer leaves a focus ring on its close button, or opens a page's own
  tooltip for it. Focus still goes there, and still shows when a key opened the dialog. Browsers did this for
  a click on the diagram itself, and Safari for the Enlarge button too.

## 0.11.0

`@merfolk-js/mermaid-kit`, the core, is 0.3.0 in this release.

### Added

- The lightbox's dialog zooms: it has zoom in, zoom out and fit buttons, and zooms with a pinch, a
  double-click and the `+`, `-` and `0` keys. It is on by default. A drag moves the diagram, so text in the
  dialog can't be selected any more. `zoom: false` leaves out its code and its styles, about 3.8 kB of
  JavaScript and 1.5 kB of CSS gzipped. The Astro, Starlight, VitePress and Eleventy packages and
  `resolveAssets()` take it. See "zoom" on the docs site's Options page.
- `@merfolk-js/astro-mermaid-kit/styles-no-zoom.css`, and the same from `@merfolk-js/mermaid-kit`: the
  stylesheet without the zoom rules, for a site that sets `zoom: false` and imports the stylesheet itself.
- `@merfolk-js/astro-mermaid-kit/lightbox/zoom`, and the same from `@merfolk-js/mermaid-kit`, exports
  `zoom()`, to pass to `enhanceImages()` and `enhanceLightbox()`.

## 0.10.0

`@merfolk-js/mermaid-kit`, the core, is 0.2.0 in this release.

### Added

- `@merfolk-js/astro-mermaid-kit/styles-no-lightbox.css`, and the same from
  `@merfolk-js/mermaid-kit`: the stylesheet without the rules of the lightbox and the source view, for
  a site that sets `lightbox: false` and imports the stylesheet itself. It is about 1 kB gzipped, where
  `styles.css` is about 6 kB. `styles.css` is unchanged.

### Changed

- With `lightbox: false`, the Astro integration, the Starlight plugin and the VitePress and Eleventy
  packages add that smaller stylesheet in place of the whole one. Diagrams and captions look the same.
  A site that turns the lightbox off and still calls `enhanceImages()` or `enhanceLightbox()` has to
  import `styles.css` as well. See "lightbox" on the docs site's Options page.

## 0.9.0

`@merfolk-js/mermaid-kit`, the core this package is now built on, is on npm from this release, as
0.1.0.

### Added

- The `tooltips` option. The Enlarge, source and close buttons show their names in the browser's own
  tooltips, as they did. `tooltips: false` leaves `title` off, for a site that shows tooltips of its
  own; each button keeps its `aria-label`. The Astro, Starlight, VitePress and Eleventy packages and
  `resolveAssets()` take it. See "tooltips" on the docs site's Options page.
- `@merfolk-js/astro-mermaid-kit/lightbox`, and the same from `@merfolk-js/mermaid-kit`, exports the
  lightbox's functions. `enhanceImages()` and `enhanceLightbox()` give a site's images and other
  elements the button and dialog its diagrams have, with no other package to install.
- `@merfolk-js/mermaid-kit`, a new package in this repository, holds everything that does not need
  Astro: the remark, Sätteri and markdown-it plugins, the browser runtime, the palettes, the
  stylesheet, the grammar and the feed helpers. Use it on a site built with another tool. See "Outside Astro" on the docs site.
- `@merfolk-js/vitepress-mermaid-kit`, a new package in this repository, gives a VitePress 1.6 site
  the kit's figures from `mermaid` fences: `withMermaidKit()` wraps the config and
  `enhanceAppWithMermaidKit()` goes in the theme. Diagrams follow VitePress's appearance switch, draw
  after client-side navigation, and may contain `{{ }}`. It is not on npm yet. See "VitePress" on the
  docs site.
- `@merfolk-js/eleventy-mermaid-kit`, a new package in this repository, is an Eleventy 3 plugin. It
  gives the site the kit's figures from `mermaid` fences, bundles and adds the stylesheet and the
  script, and has a `mermaidFeed` filter that puts an image of each diagram in the site's feed. It
  works from an ES module config and from a CommonJS one. It is not on npm yet. See "Eleventy" on the
  docs site.
- The kit works on a site without Astro. `astro` is now an optional peer dependency, and
  `resolveAssets()` from the new `@merfolk-js/astro-mermaid-kit/setup` gives the browser runtime's
  config and the palette's CSS, which the integration injects on an Astro site. See "Outside Astro"
  in the README.
- `markdownItMermaid` from the new `@merfolk-js/astro-mermaid-kit/markdown-it` is a markdown-it
  plugin (14 or later) that gives the same figure as the Sätteri and remark plugins. Its source view
  uses the site's own `highlight` function. It has no `validate`, because markdown-it renders
  synchronously. `markdown-it` is an optional peer dependency.
- `start()` from `@merfolk-js/astro-mermaid-kit/client` returns a handle. Its `refresh()` draws the
  diagrams added since the last render, for a site that swaps page content without a reload, and
  closes the lightbox if the diagram it shows is no longer on the page.
- `palette: 'mermaid'` draws diagrams with Mermaid's own themes, `default` in light mode and `dark`
  in dark mode, in place of one of the kit's palettes. The kit passes Mermaid no theme variables,
  font or flowchart sizing of its own, and its stylesheet leaves the drawing alone. The figure, the
  Enlarge dialog and the source view work as before, in the themes' own colours. It is a string
  only: `{ preset: 'mermaid' }` fails when the config loads. See "Mermaid's own look" on the docs
  site.
- The word `code` after a fence's language (` ```mermaid code `) leaves the fence an ordinary
  code block: it is highlighted, and it is not drawn or validated. The new `fences` option,
  `'all'` (the default) or `'marked'`, says which fences are drawn: with `'marked'`, only a fence
  with the word `diagram`. The kit takes both words off the line before a highlighter reads it,
  also from a fence that fails validation and stays a code block. A fence with both fails the build. All three Markdown plugins and the Astro, Starlight, VitePress
  and Eleventy packages take the option. See "Leave a fence as code" on the docs site.

### Changed

- `@merfolk-js/astro-mermaid-kit` is built on `@merfolk-js/mermaid-kit`, which it installs. Every
  option and every import, such as `@merfolk-js/astro-mermaid-kit/remark`, works as before.
- The packages' browser support is Baseline Widely available: Chrome and Edge 125, Firefox 127 and
  Safari 17.5 or later, as of this release. The stylesheet no longer has vendor prefixes, or its
  fallback for a browser without `:has()`.
- The kit ships the lightbox itself and no longer installs `@merfolk-js/mermaid-lightbox`. That
  package's last version is 0.11.0. A site that imports from it has to list it in its own
  `package.json`, or import from `@merfolk-js/astro-mermaid-kit/lightbox`. Its zoom and source panel
  add-ons are only in that package. The lightbox's code is now in this repository, in
  `packages/mermaid-lightbox/`: report its problems here.
- The Enlarge and source buttons look different on every page. They are faint icons with no
  background or border, which get stronger while the pointer is over the diagram. On hover, on
  keyboard focus and while the source shows, they are round and tinted from the page's colors.
  `--mermaid-lightbox-hover` no longer does anything, and `--mermaid-lightbox-border` no longer
  applies to the buttons. The new `--mermaid-lightbox-control-bg`, `--mermaid-lightbox-control-text`,
  `--mermaid-lightbox-control-radius` and `--mermaid-lightbox-rest-opacity` restyle them, and
  `--mermaid-lightbox-icon-enlarge`, `-source` and `-close` replace their icons.
- The bare words `code` and `diagram` after a fence's language now have a meaning, so a fence
  that already had one of them reads differently. A caption that contains either word must be
  quoted: `mermaid caption=Source code`, which was drawn with the caption "Source", is now left as
  a code block. Write `caption="Source code"`. A word inside quotes, braces, square brackets or a
  `/pattern/` is not read, and nor is one with more on it, such as `code=1`.
- The kit's errors and console messages now start with `mermaid-kit:` and `[mermaid-kit]`, where
  they started with `astro-mermaid-kit:` and `[astro-mermaid-kit]`: the VitePress and Eleventy
  packages give the same messages. The Astro integration's own Expressive Code error keeps its
  name. The
  Sätteri plugin is named `mermaid-kit`, the motion extension `mermaid-kit-motion`, and the build
  state is in `<cacheDir>/mermaid-kit/`. Change anything that matches on the old text, such as a
  test that looks for `[astro-mermaid-kit]` in the browser console.
- The environment variable that makes the feed code behave as if Playwright were not installed is
  now `MERMAID_KIT_NO_PLAYWRIGHT` (was `ASTRO_MERMAID_KIT_NO_PLAYWRIGHT`).
- The repository is now [merfolk-js/mermaid-kit](https://github.com/merfolk-js/mermaid-kit). GitHub
  redirects the old address. The packages' names on npm are unchanged.
- With a mouse, the arrow keys move through the docs site's search results and Enter opens one. In a
  window of at least 40rem by 30rem, a line at the bottom of the search dialog says which keys to use
  and has an Esc button that closes it, in place of the close button at the top.
- Each page of the docs site has a Markdown version, at its address with `.md` in place of the last
  slash, such as `/options.md`. "Copy page" and "View Markdown", two boxes on the line under the
  title, copy and open it, as on starlight-mermaid-starter. Beside the sidebar, that line and the
  footer's fade out towards it, and both now show in the light theme. The package is unchanged.

### Fixed

- A page where the lightbox is set up twice for the same diagram gets one Enlarge button and one
  dialog for it.
- A diagram source with a very long run of spaces inside it no longer holds up the page.

## 0.8.0

### Added

- A Starlight plugin, `@merfolk-js/starlight-mermaid`, sets up the kit in one line. It is its own
  package, with its own [changelog](packages/starlight-mermaid/CHANGELOG.md).
- `mermaidKit()` takes a second argument, `{ wrappedBy: '<package>' }`, for a package that adds the
  kit to a site itself, as that plugin does. The kit then finds its own modules when the site has not
  installed it, where the build used to fail on `@merfolk-js/astro-mermaid-kit/styles.css`.

### Fixed

- `mermaidKit()` on a site twice is set up once. The first in `integrations` is used, with its
  options, and the build logs a warning about the second. The build used to fail with "Identifier
  `start` has already been declared".

## 0.7.0

### Added

- The `motion` option. **It is opt-in and off by default:** a site that does not set `motion: true`
  is drawn as before, and its pages load no code for it. With `motion: true`, a flowchart edge with
  Mermaid's `animate` keeps its own line and two small pulses travel it, in place of marching
  dashes. On edges with `step`, Mermaid's travelling dot and highlight take the palette's accent,
  the highlight is a solid line with its arrowhead in the same colour, and each node lights as the
  story reaches it, with a solid outline and no blur; a node with the class `fail` lights in the
  palette's critical colour. A reader who asked for reduced motion gets a still diagram, and so does
  a feed image. Diagrams without such edges are drawn as before. On a site that turns it on, a page
  with a diagram loads one more script of about 3 kB gzipped, and a page without one loads nothing
  more; "What it costs" in the README has the details.
- `THIRD-PARTY-LICENSES`, with the notices for the Iconoir and Tabler icons in the docs site's theme
  switch. The npm package contains neither icon.

### Changed

- The docs site takes starlight-mermaid-starter's new layout. The header is a row of boxes that
  lines up with the page below it, the sidebar's list is rows from edge to edge with the current
  page's row tinted, and the search dialog has the same rows, highlights the words that matched and
  lists four pages to start from until something is typed. The package is unchanged.

### Fixed

- A flowchart with `flowchart.stepNumbers` on shows the number in each step badge. Mermaid paints
  the number in its `background` colour, which the kit sets to transparent, so each badge was a
  plain dot in both colour modes. The stylesheet now gives the badge the colour behind the diagram:
  `--mermaid-page`, or the lightbox's background in the enlarged diagram. A badge on an edge with
  its own `linkStyle` stroke keeps the number colour Mermaid picks for it.
- The docs site's header boxes and sidebar rows show their tint under the pointer. It was the same
  colour as the header and the dark sidebar, and hardly showed on the light one. The home page's
  main buttons and links in running text respond to the pointer too, and the theme switch's sun turns
  into the moon, or the moon into the sun. The package is unchanged.
- The lines around the docs site's header boxes and between its sidebar rows show in the light theme.
  They were the same colour as the header. The package is unchanged.
- The docs site's text is centered on windows narrower than 1152px too. Once it was at its full width,
  all the room left over was on its right. The package is unchanged.

## 0.6.1

### Fixed

- The colon in "A Mermaid `flowchart`: Login flow" is easier to see. It was small and slanted, right
  against the keyword's box and underline; it now has a little space before it and is upright and
  bold. Captions with `order: 'written-first'` look as they did. To change it, set your own
  `.mermaid-caption-separator` rule.

## 0.6.0

### Changed

- **Breaking:** the generated caption reads "A Mermaid `flowchart`" instead of "A `flowchart` in
  Mermaid". The type still links to its syntax docs; "Mermaid" is now plain text.
- **Breaking:** a caption written on a fence, or given to `<MermaidDiagram>`, comes after the
  generated one, joined by a colon: "A Mermaid `flowchart`: Login flow". It was "Login flow. A
  `flowchart` in Mermaid". For the old order, set `captions: { order: 'written-first' }`, whose
  separator is still `'. '` unless you give one.
- **Breaking:** `captions.mermaidLink` is replaced by `captions.mermaid`, which says whether the
  word "Mermaid" is in the generated caption. Rename `mermaidLink: false` to `mermaid: false`. A
  config that still has `mermaidLink` fails to load with a message that says so.

## 0.5.2

### Fixed

- A page opened at a `#heading` stays there when the diagrams above the heading are drawn. A
  drawing is seldom as tall as the source it replaces, and browsers don't always make up for the
  difference, so the page could end up above or below the heading. After the first drawing, the
  browser runtime now scrolls by as far as the heading has moved, at once and without animation.
  It leaves the page alone if the reader has scrolled, typed, touched or clicked, when a theme
  change redraws the diagrams, and when the address has no hash.
- Each drawn diagram has an accessible name. Mermaid draws a diagram as `<svg role="img">` and
  names it only from `accTitle`, so a screen reader said just "image" and axe reported
  `svg-img-alt`. The browser runtime now gives such an SVG an `aria-label` after every render
  (theme switches and view transitions included): the diagram's type ("Sequence diagram"), after
  the written caption when one shows ("Login flow, sequence diagram"). The figure carries it as
  `data-name` on `pre.mermaid`. A diagram with `accTitle` keeps Mermaid's name, and the lightbox's
  enlarged copy has the name too. A site that turned off axe's `svg-img-alt` rule for the kit's
  diagrams can turn it back on.

### Changed

- The docs site's home page has a drawing beside its hero, the kit as a closed case with a small
  diagram on its front, after the buttons on a phone. Its
  headline reads "Mermaid diagrams for Astro, from a plain code fence", balanced over its lines.
- The docs site's home page no longer shows an "Edit page" link; the docs pages keep theirs.
- The docs site's hero outline buttons are filled with the page colour, so the hero's dot grid no
  longer shows through them, and tint over that colour on hover.
- The docs site targets Baseline 2025 (Chrome and Edge 141, Firefox 145, Safari 26.2 and later):
  its build lowers JavaScript and CSS for those browsers rather than Vite's default, Baseline
  Widely available. The published package is unchanged.
- The docs site's "On this page" bar on narrow screens shows the section being read on the left
  and the toggle on the right, on a solid background.

### Tests

- The browser tests run axe on the built docs site (the home page, a docs page and a page with a
  diagram, each in the light and the dark theme) and fail on any violation.

### CI

- CI runs `pnpm docs:lint`, which flags CSS and browser JavaScript in the docs site that is
  outside its Baseline 2025 target.
- Releases publish from a GitHub environment that only `main` can deploy to, CI lints the workflows
  with actionlint and zizmor, and pnpm waits 3 days before resolving a newly published dependency
  version.

## 0.5.1

### Fixed

- On a Shiki site, the source view under a `<MermaidDiagram>` diagram uses the site's code themes
  from `markdown.shikiConfig` (`theme`, or `themes` with `defaultColor`, and `wrap`), as a fence's
  source view does. It always used `github-dark`, so on a site with a light and a dark code theme
  it stayed dark in light mode while fence source views switched.

### Package

- `package.json` names the author, Jason Worden, and gives `funding` links to
  [GitHub Sponsors](https://github.com/sponsors/jasonworden) and [Ko-fi](https://ko-fi.com/jasonworden),
  which `npm fund` lists. The README names the maintainer and points to CONTRIBUTING.md.

## 0.5.0

### Added

- `mermaidInMarkdown`, exported from `@merfolk-js/astro-mermaid-kit/grammar`: a grammar injection
  that highlights a `mermaid` fence shown inside a Markdown or MDX code block as Mermaid. Shiki's
  Markdown grammar left the diagram source in one colour. On a Shiki site the kit registers it
  itself; an Expressive Code or Starlight site adds it beside `mermaidGrammar` in `shiki.langs`.

### Mermaid 13

- The kit now needs Mermaid 13 (`mermaid` `^13.0.0`); it no longer runs on Mermaid 12. With
  `validate`, it needs `@mermaid-lint/core` 0.79.0 or later, the first release that checks diagrams
  with Mermaid 13.
- The kit no longer pins `layout: 'dagre'`, `look: 'classic'`, `themeCSS` or
  `flowchart.subGraphTitleMargin.bottom`. Mermaid 13 removed `themeCSS` and `look` and warned about
  each on every render; it ignores the bottom margin; and a pinned `layout` overrode the layouts
  architecture and mindmap diagrams choose for themselves. Mermaid 13's default layout is its own
  `layered` engine, not ELK, so ELK stays opt-in without a pin. The kit's stylesheet now sets
  label weight to 500, which `themeCSS` did before.
- Mermaid 13 draws diagrams anew: labels are SVG text, not HTML in a `foreignObject`, edge labels
  sit on a bordered tag, and node sizes and positions differ. Line breaks, bold and italic still
  work in a label; other HTML is shown as written and `$$…$$` math is not typeset, as the kit does
  not load Mermaid's HTML labels and math extensions. ZenUML diagrams now draw.
- Icon packs and the ELK layout are extensions in Mermaid 13. The kit depends on
  `@mermaid-js/plugin-icons` and `@mermaid-js/layout-elk` and registers them itself, so `iconPacks`
  and `layout: 'elk'` work as before with nothing to install. The icons extension is loaded only on
  a site with icon packs, and ELK only on a page with a diagram that asks for it.
- In `astro dev`, Vite pre-bundles Mermaid and the two extensions through a new module of the kit,
  `@merfolk-js/astro-mermaid-kit/client/dev-deps`, not as `mermaid` itself. With Mermaid 13 named
  directly, a diagram type first drawn after Vite had found another dependency failed to load
  (504 Outdated Optimize Dep) until the dev server restarted.
- A Gantt chart is still drawn as wide as its container. Mermaid 13 no longer measures the
  container and draws the chart 1200 px wide, which a narrower column scaled down, text included;
  the kit now sets `gantt.useWidth` to the content width of the page's first Gantt chart. A site's
  own `gantt.useWidth` in `mermaidConfig` wins.
- A kanban column's title keeps the cluster-title style (small bold capitals in the palette's
  `clusterTitle` colour), which Mermaid 13's new markup had dropped.
- Feed images get new file names, because the name covers the Mermaid config. Images from an
  earlier build are not reused.
- Captions and the Enlarge button name eleven more diagram keywords: `agentflow`, `cynefin`,
  `eventmodeling`, `ishikawa`, `json`, `yaml`, `railroad`, `treeview`, `usecase`, `venn` and
  `wardley`. A site that added one of these under `captions.types` now rewords a built-in type:
  the fields it gives still win, and the ones it leaves out come from the kit's entry.

### Docs

- The documentation site is live at <https://astro.merfolkjs.com>, with the merfolk-js logo and
  favicons. The package's `homepage` points to it.
- <https://astro-mermaid-kit.merfolkjs.com> redirects to <https://astro.merfolkjs.com>.
- The documentation site's share card gives its size and alt text, its home page has a title that doesn't repeat
  the name and a fuller description, its 404 page is kept out of search results, and it has a `robots.txt` that
  names the sitemap.
- The documentation site writes `/llms.txt`, `/llms-full.txt` and `/llms-small.txt` for AI tools,
  with the fix from the llms.txt page so each diagram comes out once. A new Use with AI tools page
  lists them, and an `llms.txt` button in the header leads to it from every page.
- The site's footer credits what it is built with, and the home page has a phone menu, which
  Starlight leaves out on pages with no sidebar. A sun/moon button replaces Starlight's
  Dark / Light / Auto menu.
- The home page shows a fence beside the figure it becomes, the setup for Astro and for Starlight,
  and what the kit adds. Beside each setup snippet, a Use the template
  button opens the live demo of astro-mermaid-starter or starlight-mermaid-starter.

## 0.4.1

### Fixes

- `astro dev` and `astro build` no longer warn `Failed to resolve dependency: astro-mermaid-kit >
mermaid-lightbox`. The kit's Vite `optimizeDeps` entry for the lightbox still used the old
  package names; it now names `@merfolk-js/astro-mermaid-kit > @merfolk-js/mermaid-lightbox`, so
  dev servers pre-bundle the lightbox again.

## 0.4.0

### Package name

- The package is now published as `@merfolk-js/astro-mermaid-kit`, and the repository has moved to
  [merfolk-js/astro-mermaid-kit](https://github.com/merfolk-js/astro-mermaid-kit). Install the new
  name and change imports from `astro-mermaid-kit` and its subpaths (`/components`, `/feed`,
  `/grammar`, `/styles.css` and the rest) to `@merfolk-js/astro-mermaid-kit/...`. Nothing else
  changed: options, markup and class names are the same. `astro-mermaid-kit` stays on npm at
  0.3.0 and is deprecated.
- The lightbox now comes from `@merfolk-js/mermaid-lightbox` 0.9 (the same library, renamed from
  `mermaid-lightbox`), so the stylesheet imports `@merfolk-js/mermaid-lightbox/style.css`.

### Docs

- The docs site has an llms.txt page: how to keep each diagram from coming out twice with
  astro-llms-md, starlight-llms-txt and other HTML-to-text tools. (#31)

## 0.3.0

### Captions

- A fence can carry its own caption: ` ```mermaid caption="Login flow" `. It is inline
  Markdown (links, strong, emphasis, code), built from tree nodes like the rest of the figure, and
  shows beside the generated one: "Login flow. A `flowchart` in Mermaid". A diagram without one is
  unchanged. (#2)
- `<MermaidDiagram>` takes the same text as a string `caption` prop, and any HTML in a `caption`
  slot. `caption={false}` still leaves the caption out. (#2)
- `captions.generated` (`'always'`, `'unless-written'` or `'never'`), `captions.order`
  (`'written-first'` or `'generated-first'`) and `captions.separator` (default `'. '`) set how a
  written caption and the generated one share the line. Each part is in a span
  (`mermaid-caption-text`, `mermaid-caption-separator`, `mermaid-caption-type`) for a site's CSS.
  (#2)

### Per-diagram width and alignment

- A fence sets its diagram's width and side: ` ```mermaid width="400" align="left" `.
  `width` is the most the figure takes, in pixels or a CSS length (`30rem`, `60%`); `align` is
  `left`, `center` or `right`. The caption follows its diagram. `<MermaidDiagram>` takes both as
  props. The keys share the fence line with `caption`, on both processors. A value the kit cannot
  read fails the build. (#6)

### ELK layout

- The ELK layout is supported as an opt-in, and now tested and documented:
  `mermaidConfig: { layout: 'elk' }` for a site, or `config: { layout: elk }` in one diagram's
  frontmatter. The palette applies as before and feed images use the same layout. ELK is a
  separate chunk of about 1.5 MB (460 kB gzipped) that only pages drawing with it download. The
  default stays `dagre`: Mermaid 12's own default is ELK, and the kit's pin is what keeps that
  chunk off pages that do not need it. (#8)

### Integration

- `langs`: the fence languages that become figures, `['mermaid']` by default. `['mermaid', 'mmd']`
  draws both; `['mmd']` leaves a `mermaid` fence a code block. `satteriMermaid()` and
  `remarkMermaid` take it too. On a Shiki site the other names are registered as aliases of the
  Mermaid grammar. (#9)

## 0.2.0

### Integration

- `iconPacks`: Iconify icon sets for architecture diagrams and flowchart icon shapes, each a
  `{ name, url }` the browser fetches on first use or a `{ name, icons }` with the JSON inline.
  The runtime registers them with Mermaid before the first render, only on pages with a diagram,
  and feed images show the same icons. Packs are checked at config time; a `loader` function is
  refused, as it cannot be sent to the browser. A pack that fails to load logs one
  `[astro-mermaid-kit]` error and leaves Mermaid's placeholder in place of its icons, and fails the
  build while drawing feed images. (#7)

### Feeds

- `feed.onUnavailable`: `'source'` (the default, as before) or `'error'`. With `'error'`, a build
  fails when feed images are wanted and Playwright's Chromium is missing, where the default writes
  the diagram's source with one warning. `astro dev` always falls back to source. The option does
  not change image file names. (#21)

### Fixes

- `<MermaidDiagram>` renders its source view with Expressive Code on sites that use it, so it
  matches a fence's: the site's themes, the frame and the copy button. Shiki sites are unchanged.
  On Starlight it uses Starlight's copy of Expressive Code, and falls back to Shiki with one
  warning when Expressive Code is turned off. `astro-expressive-code` is now an optional peer.
  (#19)
- The stylesheet keeps its layout in browsers without CSS `:has()`, such as Firefox before 121:
  a captioned figure no longer keeps extra space under the diagram, and the zoom cursor is back.
  (#22)
- The published stylesheet carries `-webkit-mask` prefixes, so the lightbox's icons show in
  Safari before 15.4 and in Chrome and Edge before 120. (#22)
- A site that uses `<MermaidDiagram>` without `mermaidKit()` in `integrations` gets the kit's own
  error naming the fix. (#23)

## 0.1.0

The first release.

### Integration

- `mermaidKit()`, an Astro 7 integration that turns each `mermaid` fence in Markdown and MDX into a
  figure with a caption, an Enlarge button and a source view. It works on the Sätteri and unified
  processors, before Shiki or Expressive Code, whatever the order of `integrations`.
- Two palettes, `neutral` (default) and `rose-teal`, both passing every contrast check of
  `checkPalette()` in both modes, with per-role overrides for light and dark, checked at config
  time, and written as `--mermaid-*` CSS custom properties.
- `darkSelector`: diagrams are drawn again when the page switches between light and dark.
- `captions`: `true`, `false`, or `{ mermaidLink?, types? }` to drop the trailing " in Mermaid" or
  reword or add diagram types (label, words around the keyword, articles, docs link). One table
  words the Markdown figure, `<MermaidDiagram>`, the Enlarge label and the feed's alt and link
  text. Bad entries fail at config time.
- `lightbox: false` turns off the Enlarge button and the dialog, and with them the source view,
  which only the lightbox's `</>` button shows.
- `inject`: `true` (the default), `false`, or `{ styles?, palette?, runtime? }`. It sets what the
  integration adds to every page: the stylesheet, the palette's custom properties and the browser
  runtime. Any other value, or a non-boolean `styles`, `palette` or `runtime`, throws.
- `<MermaidAssets />` adds the palette and the runtime where injection is off, as an inline
  `<style>` and the injected script's entry with its config in a JSON `<script>`. A page that
  includes it twice starts the runtime once. On a page rendered on demand it renders nothing and
  warns once.
- In `astro dev`, the integration has Vite pre-bundle the runtime, Mermaid and mermaid-lightbox,
  so diagrams draw on the first load, whether the runtime is injected or comes from
  `<MermaidAssets />`.
- Opt-in validation with `@mermaid-lint/core`: an invalid fence stays a code block with a warning
  that names the file and the fence's line in it, frontmatter included, or fails the build.
- `satteriMermaid()` and `remarkMermaid` for manual setup.
- `astro-mermaid-kit/styles.css`, a self-contained stylesheet: mermaid-lightbox's stylesheet is
  inlined at the top, so a site's own CSS pipeline (Tailwind, say) has no `@import` to resolve and
  always gets the version the kit was built with, named in a comment at the top.

### Components

- `<MermaidDiagram>` for `.astro` files, with the same markup as a fence. Its optional `caption`,
  `sourceView` and `lightbox` props leave a part out of one diagram; they cannot turn on a part the
  site config turned off, and `lightbox={false}` leaves out the source view too. It keeps its source exactly under any
  `compressHTML` setting, Astro's default `'jsx'` included.

### Browser code and palettes

- `astro-mermaid-kit/mermaid-config`, a browser-safe entry: `resolveMermaidConfig(options, mode)`
  returns the Mermaid config the kit draws with, typed as Mermaid's `MermaidConfig`, and it
  re-exports `themeVariables()`, the presets and the palette helpers. It loads nothing from Node
  and none of the integration. The main entry exports `resolveMermaidConfig()` too, for Node.
- `astro-mermaid-kit/palettes`: the presets, `definePalette()`, `resolvePalette()`,
  `themeVariables()`, `contrast()` and `checkPalette()`.
- `mermaidGrammar`, Shiki's Mermaid grammar with `timeline` and other missing diagram types.

### Feeds

- `feedHtml()` and `feedFigure()` swap figures for an image, the source, both, or a link. Images are
  drawn after the build with Playwright's Chromium when it is installed; without it, feeds show the
  source, with one warning on a line of its own.
- Alt text and `link`-mode text are the diagram's `accTitle` and `accDescr`, or its type in words
  with the right article ("A sequence diagram", "An XY chart").
- `feedImagePath(source, { format? })` gives the path a diagram's feed image is served at, under the
  site's base. It throws with `feed: false`. The README shows a `[file].ts` route that uses it to write `_redirects`
  from older image URLs.

### Default look

- A diagram sits on the page background, centred; one with an Enlarge button shows the zoom-in
  cursor.
- A figure followed by a caption drops mermaid-lightbox's 2.5rem gutter below it. The caption sits
  0.5rem under the diagram, or under the open source view.
- A figure without a caption keeps the 2.5rem gutter below. Its open source view sits 1.5rem under
  the diagram, with no margin of its own below it, inside that gutter.
- The kit's own source block (plain, Shiki or `<Code>`) is padded, 13px, with a 24rem maximum
  height. An Expressive Code source block keeps Expressive Code's own frame.
- The caption is small, italic and centred, in the palette's `line` colour; its links turn the
  palette's `text` colour on hover. The keyword is inline code in a dotted box, a rule of zero
  specificity that any site rule overrides. Typography plugins' backticks are removed.
- The caption-aware spacing uses `:has()`. Browsers without it (Firefox before 121) keep the 2.5rem
  gutter under captioned figures too, so their captions sit further below the diagram.
