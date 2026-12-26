# Demo

Two pages that show the library working. Both are hosted at
<https://merfolk-mermaid-lightbox.jasonworden.com/>.

| Page                     | Hosted                                                                                                         | What it shows                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| [index.html](index.html) | [merfolk-mermaid-lightbox.jasonworden.com](https://merfolk-mermaid-lightbox.jasonworden.com/)                  | Four diagrams on a static page, with the default `placement: 'wrap'`                                                      |
| [vue.html](vue.html)     | [merfolk-mermaid-lightbox.jasonworden.com/vue.html](https://merfolk-mermaid-lightbox.jasonworden.com/vue.html) | A Vue app that re-renders its diagrams in several ways, with `placement: 'inside'`; each keeps one working Enlarge button |

Both turn on the two add-ons for the enlarged view: zoom, and the diagram's source.

Each header has a light and dark toggle. It follows the system until pressed, then keeps the
choice in `localStorage` and reloads, because Mermaid draws with its theme once (`color-mode.js`).

Both use Mermaid 13. Add `?mermaid=11` or `?mermaid=12` to the address to use Mermaid 11 or 12 instead.

## Run them locally

`pnpm demo` builds the library and serves the repository at <http://localhost:4174/demo/>.

## How they're published

The `lightbox-demo` workflow (`.github/workflows/lightbox-demo.yml` at the repository root) runs
on each push to `main` that changes this package, once the repository variable
`LIGHTBOX_DEMO_ENABLED` is `true`. It runs `pnpm demo:build`, which builds the library and copies the pages to the root of `_site/`,
along with the only files they load: `dist/`, and the browser builds of Mermaid 11, 12 and 13 and
Vue from `node_modules/`. The pages are copied unchanged; their `../dist/` and
`../node_modules/` paths resolve from the site root. GitHub Pages then serves `_site/`.

A page that loads a new file needs that file added to `scripts/build-demo.mjs`.

Mermaid loads each diagram type from its own file. If one of those requests fails, as it can
while a deploy is replacing the files, Mermaid draws "Syntax error in text" and the browser keeps
the failed import until the page reloads. Both pages draw through `runMermaid()` in
`load-error.js`, which puts "Couldn't load part of Mermaid" and a reload button there instead.

Beside the pages are the files for link previews and crawlers: `og-card.png`, the 1200×630 share
card both pages link in `og:image` (drawn with merfolk-js/brand's card layout); the merfolk-js
favicon set; and `robots.txt` and `sitemap.xml`. A new page needs its address added to
`sitemap.xml`; `test/demo.test.ts` checks that the sitemap lists exactly the pages' canonical
addresses.

## Why there's no docs site

The [README](../README.md) is the documentation, and the site links to it (Docs, in the header)
instead of copying it. It's short, it covers the whole API, and npm and GitHub already show it.
If the docs outgrow one README, with guides or per-framework pages, copy the Starlight docs site
that [mermaid-lint](https://github.com/jasonworden/mermaid-lint) builds from its Markdown.
