# AGENTS.md

Guidance for AI agents and contributors working in this repository.

[CONTRIBUTING.md](CONTRIBUTING.md) is the guide: read it before changing anything. It covers
setup, the scripts and the full local check in CI's order, the layout, commits and releases, and
the docs site and its deploy. [README.md](packages/astro-mermaid-kit/README.md) in the package is
what users read.

## Points that are easy to miss

- **Brand files are copies.** The docs site's lockup (`docs-site/src/assets/`), favicon set and
  share card (`docs-site/public/`) are copied from merfolk-js/brand, and the colours in
  `docs-site/src/styles/merfolk.css` are typed in from its tokens. Use them as they are. When the
  brand changes, copy them again; merfolk-js/brand's AGENTS.md lists this repository among the
  ones to update.
- **Logos in GitHub Markdown.** To show a different version per GitHub theme, embed both with
  `#gh-light-mode-only` and `#gh-dark-mode-only` fragments, not `<picture>` with a
  `prefers-color-scheme` source, which follows the reader's OS instead.
- **The packages target Baseline Widely available.** `pnpm lint:baseline` checks them. See "Browser
  support" in CONTRIBUTING.md.
- **The docs site targets Baseline 2025.** `pnpm docs:lint` flags CSS and browser JavaScript
  outside it. In CSS, write a feature that a browser can skip as a plain declaration with a
  one-line exception comment, and use `@supports` only when the CSS without it must differ, as
  "Browser support" in CONTRIBUTING.md says.
- **Changelog.** Add each change to the "Unreleased" section of `CHANGELOG.md`, which covers the
  core, the kit and the lightbox, or of the package's own: `packages/starlight-mermaid/CHANGELOG.md` or
  `packages/vitepress-mermaid-kit/CHANGELOG.md`.
- **A version bump on `main` is a release.** `release.yml` publishes it to npm once `ci` passes, then
  creates the tag and the GitHub Release. Bump a `version` only to release it, and never fix a failed
  release with an npm token. See "Commits and releases" in CONTRIBUTING.md.
- **The lightbox has its own notes.** `packages/mermaid-lightbox/` is not published: the core ships
  a copy of its build. It has its own checks. Read
  [its AGENTS.md](packages/mermaid-lightbox/AGENTS.md) before changing it.
- **The docs deploy on every push to `main`.** Workers Builds does not wait for `ci`; the ruleset
  that requires `ci` before a merge is what keeps a failing change off the site. See "Docs site"
  in CONTRIBUTING.md.
