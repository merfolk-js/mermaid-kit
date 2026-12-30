# Changelog

All notable changes to `@merfolk-js/starlight-mermaid` are listed here. The kit it sets up has its
own list, [CHANGELOG.md](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md) at
the repository root. The package is on 0.x, so a minor release may change options.

## Unreleased

## 0.3.4

### Changed

- The kit it sets up is 0.13.0 or later. Diagrams are as they were. An image that you enlarge with
  `enhanceImages()` has no panel around it, and shows its caption. See
  [the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#0130).

## 0.3.3

### Changed

- The kit it sets up is 0.12.0 or later, whose enlarged view can show the diagram's source. `sourcePanel: false` turns that off. See
  [the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#0120).

## 0.3.2

### Changed

- The kit it sets up is 0.11.0 or later. The enlarged view zooms; `zoom: false` turns that off. See
  [the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#0110).

## 0.3.1

### Changed

- The kit it sets up is 0.10.0 or later. With `lightbox: false`, pages no longer load the lightbox's
  CSS. See
  [the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#0100).

## 0.3.0

### Changed

- The kit it sets up is 0.9.0 or later. The Enlarge and source buttons look different, there is a
  `tooltips` option, and the browser support is Baseline Widely available. See
  [the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#090) for
  the rest.

## 0.2.0

### Added

- `/components`, `/palettes` and `/mermaid-config`, which pass on the kit's entries of the same names.
  A site can import `<MermaidDiagram>`, `definePalette()` and `resolveMermaidConfig()` from this
  package, and no longer has to install `@merfolk-js/astro-mermaid-kit` beside it.

## 0.1.0

### Added

- The Starlight plugin: `starlight({ plugins: [starlightMermaid()] })` adds `mermaidKit()` with the
  options given, and the kit's Mermaid grammars to Starlight's Expressive Code settings.
