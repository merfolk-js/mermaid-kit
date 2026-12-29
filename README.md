# astro-mermaid-kit

[![ci](https://github.com/merfolk-js/mermaid-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/merfolk-js/mermaid-kit/actions/workflows/ci.yml)

An Astro integration that turns `mermaid` code fences into captioned, themed, enlargeable figures,
and gives RSS feeds an image of each diagram.

Documentation: <https://merfolk-astro.jasonworden.com>. The package and its README are in
[`packages/astro-mermaid-kit`](packages/astro-mermaid-kit/README.md).

## Starlight

On a [Starlight](https://starlight.astro.build/) site, the plugin in
[`packages/starlight-mermaid`](packages/starlight-mermaid/README.md) sets the kit up in one line:

```ts
starlight({
  title: 'My docs',
  plugins: [starlightMermaid()],
});
```

See [Starlight](https://merfolk-astro.jasonworden.com/starlight/) for its setup.

## VitePress, Eleventy and other tools

For VitePress sites there is
[`packages/vitepress-mermaid-kit`](packages/vitepress-mermaid-kit/README.md), and for Eleventy sites
[`packages/eleventy-mermaid-kit`](packages/eleventy-mermaid-kit/README.md). All are built on
[`packages/mermaid-kit`](packages/mermaid-kit/README.md), which has the Markdown plugins, the browser
runtime and the stylesheet for a site built with any other tool. The VitePress and Eleventy packages
are not on npm yet.

## In this repository

- `docs-site/`: the documentation site, a Starlight site built with the kit.
- `packages/mermaid-lightbox/`: [the enlarged view](packages/mermaid-lightbox/README.md). The core
  ships a copy of it. It was published on its own up to 0.11.0.
- `fixtures/`: twelve sites the tests build: seven Astro sites, for each Markdown processor,
  highlighter and setup, a VitePress site on VitePress 1 and again on 2, an Eleventy site, and two
  with none of these.
- `tests/`: build-output tests (Vitest) and browser tests (Playwright) that run on the fixtures.

astro-mermaid-kit is part of [merfolk-js](https://github.com/merfolk-js), created and maintained by
[Jason Worden](https://github.com/jasonworden). Contributions are welcome: to work on it, see
[CONTRIBUTING.md](CONTRIBUTING.md). Changes are listed in [CHANGELOG.md](CHANGELOG.md) and in each
version's [GitHub Release](https://github.com/merfolk-js/mermaid-kit/releases).

If it saves you time, you can sponsor the work on [GitHub Sponsors](https://github.com/sponsors/jasonworden) or [Ko-fi](https://ko-fi.com/jasonworden).

MIT licence.
