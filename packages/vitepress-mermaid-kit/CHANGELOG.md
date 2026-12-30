# Changelog

All notable changes to `@merfolk-js/vitepress-mermaid-kit` are listed here. The core it is built on is
in the kit's list, [CHANGELOG.md](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md) at
the repository root. The package is on 0.x, so a minor release may change options.

## Unreleased

## 0.4.0

The core it is built on is `@merfolk-js/mermaid-kit` 0.5.0. Diagrams are as they were: its changes are to
images enlarged with `enhanceImages()`. See
[the kit's changelog](https://github.com/merfolk-js/mermaid-kit/blob/main/CHANGELOG.md#0130).

## 0.3.1

The core it is built on is `@merfolk-js/mermaid-kit` 0.4.1.

### Changed

- A click in the space above or below a diagram opens it too, down to the caption if it has one.

### Fixed

- The Enlarge button no longer lights up when a dialog opened with the mouse or a finger is closed with Escape.

## 0.3.0

The core it is built on is `@merfolk-js/mermaid-kit` 0.4.0.

### Added

- The enlarged view can show the diagram's source. `sourcePanel: false` turns it off, and then no page loads
  its code or styles. A site with `sourceView: false` has it too, unless it adds that. See
  [sourcePanel](https://merfolk-astro.jasonworden.com/options/#sourcepanel).

## 0.2.0

The core it is built on is `@merfolk-js/mermaid-kit` 0.3.0.

### Added

- The enlarged view zooms. `zoom: false` turns that off, and leaves its code and styles out. See
  [zoom](https://merfolk-astro.jasonworden.com/options/#zoom).

## 0.1.0

The first release on npm. The core it is built on is `@merfolk-js/mermaid-kit` 0.2.0.

### Added

- `withMermaidKit()`, which wraps a VitePress config, and `enhanceAppWithMermaidKit()` from
  `@merfolk-js/vitepress-mermaid-kit/theme`. Every `mermaid` fence becomes a figure, with a caption, an
  Enlarge button and a source view. Diagrams follow VitePress's appearance switch, draw after
  client-side navigation, and may contain `{{ }}`. See
  [VitePress](https://merfolk-astro.jasonworden.com/vitepress/) for the setup.
- It is one package for VitePress 1.6 and for the alpha of VitePress 2, from 2.0.0-alpha.21. A site that
  moves up changes nothing. A later alpha can break it.
