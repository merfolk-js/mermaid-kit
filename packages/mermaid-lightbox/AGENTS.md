# AGENTS.md

Notes for AI agents and contributors working on this package. The repository's
[CONTRIBUTING.md](../../CONTRIBUTING.md) covers setup, commits and releases; this file covers what
is particular to the lightbox.

## What this is

`mermaid-lightbox` gives every rendered Mermaid diagram an Enlarge button that opens it in an
accessible `<dialog>`, with the copy's IDs renamed so they don't clash with the original. It has no
dependencies: the source is in `src/`, unit tests (happy-dom) in `test/`, browser tests (Playwright,
Mermaid 11, 12 and 13, Chromium, Firefox and WebKit) in `e2e/`, and benchmarks in `bench/`. It is
published on its own as `@merfolk-js/mermaid-lightbox`, and the kit in this repository depends on
it with `workspace:^`.

It lived in merfolk-js/mermaid-lightbox up to 0.10.1. That repository will be archived and keeps the
history, issues and pull requests from before the move.

## Checks

Run these in `packages/mermaid-lightbox/`.

- `pnpm verify` runs ESLint, Mermaid lint (`pnpm lint:mermaid`: the diagrams in the Markdown
  files), spelling (`pnpm lint:spelling`, typos, which `brew bundle` at the repository root
  installs), unused code and dependencies (`pnpm lint:unused`, knip), types, unit tests, the build,
  the size budgets in `scripts/check-size.mjs` and the packed tarball (`pnpm test:package`).
  `pnpm verify:node` is the same without typos.
- `pnpm test:e2e` runs the browser tests. Run it for any change that affects behaviour in the
  browser. Run `pnpm build` first: the pages load `dist/`.
- `pnpm bench` measures copying, scanning, opening and size. For a performance change, put its
  before and after numbers in the PR description.

Prettier and the workflow lints run from the repository root (`pnpm format:check`,
`pnpm lint:workflows`). In CI, the `lightbox` job runs the lints, the size budgets and the tarball
check, `lightbox browsers` runs the browser tests, one job per browser and Mermaid major, and the
`quality` job runs this package's types and unit tests with every other package's.

To ignore a false positive, do it as narrowly as possible and say why beside it: a word in
`[default.extend-words]` in a `_typos.toml` here, or an entry in `knip.jsonc`.

## Conventions

- **Keep the library dependency-free** and inside its size budgets.
- **Versioning: a PR that changes what ships bumps the version itself.** That's `src/` and the
  `exports`, `files` or dependency ranges in `package.json`. In the same PR, bump `version` (minor
  for a feature or a change in behaviour, patch for a fix or a performance change; while the version
  is 0.x, a breaking change is a minor bump too), and in `CHANGELOG.md` here rename "Unreleased" to
  the new version and start a new, empty "Unreleased" above it. `test/docs.test.ts` fails if the
  changelog doesn't open with "Unreleased" followed by the current version. Docs, CI, demo,
  benchmark and test-only PRs don't bump. Merging a bump is a release: `release.yml` publishes the
  version when `ci` passes on `main` and tags it `mermaid-lightbox-v<version>`.
- **The kit takes this package's patches on its own.** It depends on it with `workspace:^`, packed
  as `^<this version>`. A minor bump here on 0.x is outside that range for a kit already on npm, so
  sites get it with the kit's next release.
- **The Playwright image tag in `ci.yml` tracks `@playwright/test`.** The browser and benchmark
  jobs run in `mcr.microsoft.com/playwright:vX.Y.Z-noble`, whose browsers only work with that
  Playwright version. Dependabot can't update the image, so bump its tag in the PR that bumps
  `@playwright/test`; `test/ci.test.ts` fails until they match.
- **The demo pages are the package's website.** `demo/` is published by the `lightbox-demo`
  workflow ([demo/README.md](demo/README.md)). Each page keeps its search and link-preview tags: a
  title, a description, a canonical link, and `og:` tags with the share card (`demo/og-card.png`,
  drawn with merfolk-js/brand's card layout) and its size and alt text. A new page needs those
  tags, its address in `demo/sitemap.xml`, and its file in `scripts/build-demo.mjs`;
  `test/demo.test.ts` checks the tags, the icons and the sitemap. The favicon set is copied from
  merfolk-js/brand.
