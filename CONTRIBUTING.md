# Contributing

## Setup

You need Node 22.12 or later (`.nvmrc` has the version CI uses) and pnpm 10.

```bash
pnpm install
pnpm exec playwright install chromium firefox webkit
```

Chromium is needed by the browser tests and by the feed tests in the build-output suite. Firefox
and WebKit are needed by the browser tests only.

## Scripts

Run these from the repository root.

| Script                   | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`             | Compiles each package in `packages/` to its `dist/`, the core first: the Astro, VitePress and Eleventy packages are compiled and tested against the core's `dist/`, and the Starlight plugin against the Astro package's.                                                                                                                                                                                                                               |
| `pnpm typecheck`         | Builds the core and the lightbox it uses, then type-checks the packages, tests included.                                                                                                                                                                                                                                                                                                                                                                |
| `pnpm test`              | The packages' unit tests (Vitest). Run `pnpm build` first. Then `pnpm test:scripts`, which checks that each published version has its changelog entry, the rules for which CI jobs run, and that one fixture is on each VitePress.                                                                                                                                                                                                                      |
| `pnpm build:fixtures`    | Builds every fixture site, satteri-shiki and eleventy again with `inject: false` into `dist-inject-off/`, and satteri-shiki once more with `palette: 'mermaid'`, `fences: 'marked'`, `zoom: false` and `sourcePanel: false` into `dist-own-look/`. Run `pnpm build` first.                                                                                                                                                                              |
| `pnpm test:build-output` | Checks each fixture's `dist/`. Some tests build fixtures again with other settings.                                                                                                                                                                                                                                                                                                                                                                     |
| `pnpm test:e2e`          | Browser tests (Playwright) on a preview of each fixture and of the docs site: every spec in Chromium, the smoke spec in Firefox and WebKit on two fixtures, one spec each on the two plain sites, the two VitePress sites and the Eleventy site, and axe on the docs site. Then `pnpm test:dev`.                                                                                                                                                        |
| `pnpm test:dev`          | Packs the packages, installs them into two copies of satteri-shiki, one of starlight-satteri, one of starlight-plugin-satteri and one each of vitepress and vitepress-2 outside the workspace, and checks in Chromium that a diagram draws in `astro dev` (with the injected runtime, with `<MermaidAssets />`, and from `<MermaidDiagram>` with an Expressive Code source view) and in `vitepress dev`. A workspace link would hide dev-only failures. |
| `pnpm test:packed`       | Packs the packages, installs the tarballs into copies of satteri-shiki, satteri-ec, starlight-satteri, starlight-plugin-unified, plain-satteri, plain-markdown-it, vitepress, vitepress-2 and eleventy outside the workspace, each with its own install, and builds them. The installs of the last five have strict peer dependencies on, so they fail if the core requires `astro` or a Markdown processor the site does not use.                      |
| `pnpm format:check`      | Prettier. `pnpm format` rewrites the files.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `pnpm lint:baseline`     | The packages' Baseline check (ESLint): CSS and JavaScript outside their browser support target. See "Browser support" below.                                                                                                                                                                                                                                                                                                                            |
| `pnpm docs:lint`         | The docs site's Baseline check (ESLint): CSS and browser JavaScript outside its browser support target. See "Browser support" below.                                                                                                                                                                                                                                                                                                                    |
| `pnpm lint:workflows`    | actionlint and zizmor on `.github`. Neither is on npm: `brew bundle` installs them.                                                                                                                                                                                                                                                                                                                                                                     |

A full local check, in the order CI runs it (`pnpm lint:workflows` needs actionlint and zizmor,
which `brew bundle` installs):

```bash
pnpm lint:workflows && pnpm typecheck && pnpm format:check && pnpm lint:baseline && pnpm docs:lint && pnpm build && pnpm test && pnpm test:packed
pnpm build:fixtures && pnpm test:build-output && pnpm test:e2e
```

A pull request runs only the CI jobs it can affect. The `changes` job decides, from the files the pull
request changes, by the rules in `scripts/ci-scope.mjs`:

| The pull request changes only                                         | Jobs that run                               |
| --------------------------------------------------------------------- | ------------------------------------------- |
| Guides for contributors, such as this file (`GUIDES` in the script)   | `quality`, without its builds and tests     |
| Root and package Markdown, licenses, issue templates, CODEOWNERS      | `quality`                                   |
| Those, or `docs-site/`                                                | `quality`, `test` on `.nvmrc`'s Node, `e2e` |
| Those, `fixtures/`, `tests/` or a package other than mermaid-lightbox | Everything but the lightbox jobs            |
| Anything else, or a file the rules don't name                         | Everything (see below for the benchmarks)   |

The lightbox benchmarks only print timings, so they run only when mermaid-lightbox's code changes,
and a change to its Markdown alone runs its lint job but not its browser tests. A push to `main` skips the lightbox jobs by
the same rules, and runs everything else, on every Node version and with the full browser tests: a
release waits for that run. Skipping them there is safe because a pull request has to be up to date
with `main` to merge, so they have passed on the same files. **Keep that setting on in the branch
ruleset.** The `ci` check, the one a merge requires, accepts a skipped job only when `changes` said
to skip it.

**A new package or top-level folder runs everything until the script names it**; name it only where
the skipped jobs cannot read it. GitHub's Free plan runs 20 jobs at once, and a pull request that
runs everything starts about that many with CodeQL's two, so count the jobs before you add one.

Locally, Playwright reuses a server that is already on one of its ports. If another checkout of this
repository may be running its own, set `E2E_PORT_BASE` (default `4401`) to move the ports, or the
tests run against the other checkout's build. The preview servers take the ports from there up, and
the dev-mode checks from 100 above:

```bash
E2E_PORT_BASE=4601 pnpm test:e2e
```

## Layout

In each package, unit tests sit beside the code as `*.test.ts`, and `tsc` compiles the TypeScript.

- `packages/mermaid-kit/`: the core, with everything that does not need Astro: the figure builder,
  the Markdown adapters, the browser runtime, the palettes, the stylesheet, the grammar, the options,
  the feed code and the build state. Its `dist/lightbox/` is a copy of the package below, made by
  `scripts/build-lightbox.mjs`. `scripts/build-styles.mjs` writes the stylesheet three times: whole,
  without zoom's rules, for a site with `zoom: false`, and without what only the lightbox uses, for one
  with `lightbox: false`. A unit test fails if any
  module in it names an Astro package, even for a type. `./internal` (for code that runs while a page
  renders) and `./internal/build` (for the build around it) are for the packages below, not for sites.
- `packages/mermaid-lightbox/`: `@merfolk-js/mermaid-lightbox`, the enlarged view. It is private:
  the core copies its build, so a change to it ships with the core. It was published on its own up to
  0.11.0. It has no dependencies and does not follow the layout above: its tests are in `test/`
  and `e2e/`, Vite builds it, and it has its own lints, size budgets and demo pages. [Its AGENTS.md](packages/mermaid-lightbox/AGENTS.md) has its
  checks and conventions.
- `packages/astro-mermaid-kit/`: the published package, on top of the core: the integration, the
  `.astro` components, which ship as source, and what only they use. Its other subpaths are files
  that re-export the core's, and the stylesheets in its `dist/` are copies of the core's. Under pnpm a site
  cannot resolve the core by name, so whatever a component, an injected script or `optimizeDeps`
  names goes through this package.
- `packages/starlight-mermaid/`: the Starlight plugin, a thin wrapper that depends on the Astro
  package. Rendering, and the check that the kit runs once, stay in that package.
- `packages/vitepress-mermaid-kit/`: the VitePress package. It depends on the core. `src/index.ts` is
  the config side and runs in Node; `src/theme.ts` is the browser side; `src/assets-module.ts` is the
  Vite plugin that passes the options from one to the other.
- `packages/eleventy-mermaid-kit/`: the Eleventy plugin, private until its first release. It depends
  on the core. `src/index.ts` is the plugin; `src/tags.ts` puts the stylesheet and script tags in a
  page; `src/assets.ts` writes those files, bundling the browser runtime with esbuild. Its unit tests
  run Eleventy.
- `fixtures/`: twelve sites that depend on the packages as `workspace:*`. All but `plain-satteri`,
  `plain-markdown-it`, `vitepress`, `vitepress-2` and `eleventy` are Astro sites.
  - `satteri-shiki`: Astro's defaults. Also built with `inject: false`, where only its `/assets/`
    page uses the layout with `<MermaidAssets />`.
  - `satteri-ec`: Sätteri with Expressive Code, and an RSS feed for the feed tests.
  - `unified-shiki`: the unified processor with Shiki.
  - `starlight-satteri` and `starlight-unified`: Starlight on each processor, with validation on.
    Their `/starlight-component/` page is `<MermaidDiagram>` in a Starlight page.
  - `starlight-plugin-satteri` and `starlight-plugin-unified`: the same two, set up by the Starlight
    plugin. The kit is a dev dependency, for the build that lists `mermaidKit()` as well. A
    workspace always resolves the kit, so only the packed and dev checks show what a site that
    installed the plugin alone can import.
  - `plain-satteri` and `plain-markdown-it`: no Astro. Each `build.mjs` compiles the pages in
    `shared/plain/content/` with its Markdown processor, and `shared/plain/build.mjs` bundles the
    browser entry with Vite. plain-markdown-it uses markdown-it 14, the oldest the kit supports; the
    unit tests use 15.
  - `vitepress` and `vitepress-2`: a VitePress site with pages of its own, on VitePress 1 and again on
    VitePress 2. It depends on the VitePress package and not on the core, as a real site does.
  - `eleventy`: a blog with an Atom feed, on the Eleventy package. Also built with `inject: false`,
    where the layout has the `mermaidKitAssets` shortcode.
  - `shared/`: the Markdown pages, layout and `<MermaidDiagram>` page every Astro fixture builds, and
    in `plain/` what the two sites without Astro share.
- `tests/build-output/`: Vitest suites that read the fixtures' `dist/`. `fixtures.ts` lists the
  fixtures: the Astro ones in `FIXTURES`, which most suites loop over, and the others in
  `PLAIN_SITES`, `VITEPRESS_SITES` and `ELEVENTY`. `INJECT_OFF` and `OWN_LOOK` are satteri-shiki's two
  other builds.
- `tests/e2e/`: Playwright specs, one project per Astro fixture, one for each plain site that runs
  only `plain.spec.ts`, one for each VitePress site that runs only `vitepress.spec.ts`, one for each
  build of the Eleventy site that runs only `eleventy.spec.ts`, one for satteri-shiki's inject-off
  build that runs only `inject-off.spec.ts`, one for its own-look build (`palette: 'mermaid'`,
  `fences: 'marked'`, `zoom: false` and `sourcePanel: false`) that runs only `own-look.spec.ts`, and one for the built docs site that runs
  only the `docs-*.spec.ts` specs: axe on three pages and the search dialog in both themes, the site's
  header and sidebar, the search dialog with its arrow keys and line of keys, and the boxes under a
  page's title and the footer's line. Those run in Chromium. Four more projects run only
  `smoke.spec.ts`, in Firefox and WebKit, on satteri-shiki and satteri-ec.
- `scripts/update-vitepress.mjs`: moves the VitePress versions. See "VitePress 1 and 2" below.
- `scripts/ci-scope.mjs`: decides which CI jobs a change needs, for `ci.yml`.
- `scripts/public-docs.test.mjs`: fails when something a package exports has no JSDoc comment, or a
  member of an exported type has none. Editors show these comments to the people who use the package.
  What only `./internal` exports needs one too, but its members do not.
- `scripts/release-notes.mjs`: takes a GitHub Release's notes from the changelog, for `release.yml`.
- `scripts/packed-install.mjs`: the packed-install check. `scripts/packed-copy.mjs` packs and installs
  the copy it and `scripts/dev-check.mjs` use; `tests/e2e-dev/` and `playwright.dev.config.ts` are
  the dev-mode checks.

## VitePress 1 and 2

One package, `@merfolk-js/vitepress-mermaid-kit`, works on VitePress 1 and on the alpha of VitePress
2, so there is no package, branch or npm tag for VitePress 2. What the package does for one of them
only says so in a comment.

`fixtures/vitepress-2` is `fixtures/vitepress` again, on VitePress 2, and every check that runs on one
runs on both. The files are copies, because VitePress 2 finds a page by its real path, not by a link's.
`pnpm test:scripts` fails when they differ. The package's unit tests and types also run on both.

Both versions are pinned, VitePress 2 to one alpha, because the next one can change anything. To move
to the newest of each, in the `package.json` files and in the docs that name one:

```bash
pnpm vitepress:update
```

Then run `pnpm install` and the checks. Dependabot is told to skip version updates of `vitepress`,
because it puts one version in both fixtures. `pnpm test:scripts` fails if anything does.

A site can install a newer VitePress before this repository moves to it. So each Monday the `vitepress`
workflow does the same update and runs the package's checks on it, without changing anything here. If
it fails, a new VitePress broke the package, and GitHub emails you. GitHub turns a schedule off after 60
days without a commit to the repository. You can also start it by hand:

```bash
gh workflow run vitepress.yml
```

Once VitePress 2 has a stable release, the same command moves to it, and no longer to a prerelease. The
docs then need new words by hand. After that, it leaves the oldest version that the package allows alone.

## Commits and releases

Commits follow [Conventional Commits](https://www.conventionalcommits.org/). Add changes to the
"Unreleased" section of `CHANGELOG.md`, or of the package's own `CHANGELOG.md` for the Starlight plugin
and the VitePress package. The one at the root covers the kit, the core and the lightbox, and its versions are the
kit's.

**The packages are not in lockstep.** Each has its own version, and a release bumps only the packages
that need it. The dependencies between them decide which go together:

| You release           | Also release                                                                   | Why                                     |
| --------------------- | ------------------------------------------------------------------------------ | --------------------------------------- |
| The core              | The kit and the VitePress package, and the plugin if the kit's bump is a minor | Both depend on the core's exact version |
| The kit, a minor      | The plugin                                                                     | `^0.9.0` does not take 0.10.0           |
| The kit, a patch      | Nothing                                                                        | The plugin's range takes it             |
| The plugin            | Nothing                                                                        | Nothing depends on it                   |
| The VitePress package | Nothing                                                                        | Nothing depends on it                   |

To release a package, give it a new `version` in its `package.json` in a pull request:

1. Bump the version. A change to the core or a kit minor needs more than one package bumped: see "When
   the core needs a release" and "When the Starlight plugin needs a release" below.
2. In the package's changelog, put `## <version>` under "Unreleased", above the changes. The core's
   changes go under the kit's version, with the core's own version in the first line.
3. Update the version in the "Status" line of the package's README, if it has one, and the browser
   versions the README names (`pnpm --filter docs-site exec browserslist "baseline widely available"`
   lists them).
4. Merge once `ci` passes. Nothing else is done by hand, apart from a package's first release.

`pnpm test` fails if a version has no changelog entry, or if a README's "Status" line gives another.

When `ci` has passed on `main`, [`release.yml`](.github/workflows/release.yml) publishes each version
that is not on npm yet, by npm trusted publishing, so there is no npm token. Then it tags the commit
`ci` tested and creates a [GitHub Release](https://github.com/merfolk-js/mermaid-kit/releases), with
the changelog's entry as its notes:

| Package                                  | Jobs                                                                                           | Tag and GitHub Release             |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------- |
| The core, `packages/mermaid-kit`         | `build-core`, `publish-core`, `tag-core`, `wait-core`, `release-core`                          | `mermaid-kit-v<version>`           |
| The kit, `packages/astro-mermaid-kit`    | `build`, `publish`, `tag`, `wait`, `release`                                                   | `v<version>`, marked "Latest"      |
| The plugin, `packages/starlight-mermaid` | `build-starlight`, `publish-starlight`, `tag-starlight`, `wait-starlight`, `release-starlight` | `starlight-mermaid-v<version>`     |
| `packages/vitepress-mermaid-kit`         | `build-vitepress`, `publish-vitepress`, `tag-vitepress`, `wait-vitepress`, `release-vitepress` | `vitepress-mermaid-kit-v<version>` |

All four are built first, at the same time, so a build that fails publishes nothing. Then the first
three are published in that order, as each depends on the one above it. The VitePress package depends on
the core alone, and is published after that. A plugin whose publish fails does not stop the kit's. Each
package has five jobs:

- `build` (read-only): checks whether the version is on npm and has a GitHub Release, and stops if it
  has no changelog entry. Then it installs, builds and packs the tarball, checks that its
  `package.json` has no `workspace:` or `catalog:` ranges, and uploads it as an artifact.
- `publish`: the only job with `id-token: write`, in the `npm` environment. It checks out nothing and
  installs nothing: it downloads the tarball, checks its SHA-256 and runs
  `npm publish --ignore-scripts` on it, so no dependency or build script runs while it can get a
  publish token.
- `tag`: tags the commit as soon as npm has the tarball, with `contents: write` and no `id-token`.
- `wait`: waits up to an hour for npm to list the version, with no permissions. npm
  [scans a version](https://github.blog/changelog/2026-07-28-npm-publish-time-malware-scanning-and-dual-use-metadata/)
  after it accepts it, which takes about five minutes, or 15 and more at busy times. Until npm lists it,
  nobody can install a package that depends on it, so those are published after this job.
- `release`: creates the GitHub Release once npm lists the version, with the same permissions as `tag`.
  It runs too when the version is on npm already and has no GitHub Release. It skips what is there, and
  creates the tag if there is none.

One release runs at a time, and later ones queue behind it.

The repository variable `NPM_RELEASE_ENABLED` (Settings, Secrets and variables, Actions, Variables)
is `true`. Any other value turns releases off.

### If a release fails

`main` has the new version and npm does not. Sites are not affected, but the packages after the failed
one wait for it. Fix the cause and re-run the failed jobs of the same run: no new version or pull
request is needed.

```bash
gh run rerun <run-id> --failed -R merfolk-js/mermaid-kit
```

If `wait` fails, npm has accepted the version and not listed it for an hour: it may be holding it for a
review, or have blocked it, which it may tell the package's owners by email. The packages that depend on
it are not published, so nobody gets a broken install. Once `npm view <package>@<version>` finds it, the
same command goes on from there. It is safe before that too: it waits for another hour.

Re-running works for 7 days, while the run's tarballs are kept. After that, re-run all its jobs, which
builds them again.

If `publish` fails with E404 or ENEEDAUTH, the cause is almost always the package's trusted publisher:
there is none, it has expired, or it doesn't match. Add `--debug` to the command above for npm's
verbose log. There, "OIDC token exchange error - package not found" means that no trusted publisher on
the package matches, even though the package exists.

### Trusted publishers

Each package has a trusted publisher of its own on npmjs.com, under the package's Settings. One
package's does nothing for another. All of them have the same values:

| Field                       | Value                                                     |
| --------------------------- | --------------------------------------------------------- |
| Publisher                   | GitHub Actions                                            |
| Organization and repository | `merfolk-js`, `mermaid-kit`                               |
| Workflow filename           | `release.yml`                                             |
| Environment name            | `npm`                                                     |
| Allow `npm publish`         | on; npm has it off by default, and `release.yml` needs it |
| Allow `npm dist-tag`        | off                                                       |

`npm` is a GitHub environment (Settings, Environments) that only `main` can deploy to, and the
`publish` jobs run in it, so a copy of the workflow on another branch can't publish. Don't rename
`release.yml` or the environment without changing every package's trusted publisher too.

To see a package's, or to add it from a terminal, signed in to npm with 2FA as an owner of
`merfolk-js`:

```bash
npm trust list @merfolk-js/mermaid-kit
npm trust github @merfolk-js/mermaid-kit --file release.yml \
  --repo merfolk-js/mermaid-kit --env npm --allow-publish
```

A new one is "Pending validation", and expires after 2 days unless a publish through it succeeds. An
expired one can't be renewed: delete it on npmjs.com and create it again.

### A package's first release

The Eleventy package has not had its first release. In that release's pull request, besides the steps
above:

- Take `"private": true` out of the package's `package.json`, and "not on npm yet" out of its README
  and its page on the docs site.
- Give it five jobs in `release.yml`, copied from the Starlight plugin's. Its `publish` job needs the
  `wait` job of the package it depends on, and every `publish` job needs its `build` job.
  `pnpm test:scripts` checks both.
- Add it and its changelog to `CHANGELOGS` in `scripts/release-notes.mjs`.

npm only lets you add a trusted publisher to a package that exists, so the first version is published
by hand. Do it from the release's branch, once `ci` has passed and right before the merge, signed in
to npm with 2FA as an owner of `merfolk-js`. For the Eleventy package:

```bash
pnpm --filter @merfolk-js/eleventy-mermaid-kit... build
pnpm --filter @merfolk-js/eleventy-mermaid-kit publish --access public --no-git-checks
```

Merge once `npm view @merfolk-js/eleventy-mermaid-kit version` finds it, which can take some minutes.
Otherwise the workflow tries to publish it too, and fails.

After the merge the workflow finds that version on npm, skips the publish, and creates its tag and
GitHub Release. Add the trusted publisher right before the package's second version merges, not now:
an unused one expires. Without it that release fails.

### When the core needs a release

The kit and the VitePress package depend on the core with `workspace:*`, which is packed as the core's
exact version. A change to the core, or to the lightbox it ships, reaches sites only with a release of
all three: bump the core, the kit and the VitePress package in the same pull request.

### When the Starlight plugin needs a release

The plugin and the kit have their own versions. The plugin depends on the kit with `workspace:^`, which
is packed as `^<the kit's version>`. On 0.x that range takes the kit's patches but not its next minor:
`^0.9.0` takes 0.9.1, not 0.10.0.

- A kit patch needs no plugin release.
- A kit minor needs one in the same pull request, or Starlight sites stay on the old kit. Bump the
  plugin's minor if the kit's release breaks something for its users, and its patch if not. The
  workflow publishes the kit first.

## Docs site

`docs-site/` is the documentation at <https://merfolk-astro.jasonworden.com>, a Starlight site built with the
kit. `pnpm docs:dev` serves it locally; `pnpm build && pnpm docs:build` builds it to
`docs-site/dist/`.

Cloudflare Workers Builds deploys it from this repository on each push to `main`, as the Worker
`astro-mermaid-kit-docs`. Its build command is `pnpm build && pnpm docs:build` and its deploy
command is `pnpm exec wrangler deploy`, both run from the repository root with the Node version in
`.nvmrc` and the pnpm version in `packageManager`. [`wrangler.jsonc`](wrangler.jsonc) serves
`docs-site/dist/` as static assets and attaches the custom domains. The second,
`astro-mermaid-kit.merfolkjs.com`, only redirects: a redirect rule in the merfolkjs.com zone's
dashboard (Rules → Redirect Rules) sends it to `astro.merfolkjs.com` with a 301, keeping the path
and query. Workers Builds does not wait for
`ci`; the ruleset on `main`, which requires `ci`, is what keeps a failing change from going live.
Builds of other branches are off, so pull requests get no preview.

### Browser support

There are two targets.

**The packages target Baseline Widely available**: the features every major browser has had for two
and a half years. Sites choose their own target, and many use Vite's or Astro's default, which is
this one, so the packages can't ask for more. `pnpm lint:baseline` flags CSS and JavaScript outside
it in `packages/*/src`, with the rules below, from `eslint.config.mjs` at the root; CI runs it in
the `quality` job. It checks every module, including those that only run in Node.

- **The target moves by itself.** The lint reads it from data its plugins depend on, so it changes
  when Dependabot updates them, and only ever lets more through.
- **The stylesheet ships as written**, with no Autoprefixer: nothing in the target needs a prefix
  that `src/` doesn't have.
- **The READMEs name browser versions.** Update them when you release: list them with
  `pnpm --filter docs-site exec browserslist "baseline widely available"`.

**The docs site targets [Baseline](https://web.dev/baseline) 2025**: the features that became
Baseline by the end of 2025. Today that means Chrome and Edge 141 or later, Firefox 145 or later,
and Safari 26.2 or later on macOS and iOS; `pnpm --filter docs-site exec browserslist` lists them.

Readers often arrive from a search, on a work machine whose browser is managed and updated late.
A fixed target about a year old keeps the site readable for them and still allows modern CSS.
Vite's own default target is Baseline Widely available, older than this, so the site sets its
target explicitly and the build doesn't lower and prefix CSS for browsers it doesn't target.

A browser older than the target still gets every page. It may miss what's newer than it.

| Where                                                    | What it does                                                                                          |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `browserslist` in `docs-site/package.json`               | The query, `baseline 2025`                                                                            |
| `vite.build.target` in `docs-site/astro.config.ts`       | Read from the query. What Vite lowers and prefixes CSS for, and lowers `<script>` blocks' own code to |
| `baseline-js/use-baseline` (`eslint-plugin-baseline-js`) | Flags JavaScript features outside the target in `.astro` `<script>` blocks and `src/scripts/`         |
| `css/use-baseline` (`@eslint/css`)                       | Flags CSS features outside the target in `.css` files                                                 |

`pnpm docs:lint` runs both rules, from `docs-site/eslint.config.mjs`; CI runs it in the `quality`
job. `BASELINE` there and the query in `docs-site/package.json` name the same target: change them
together.

Some things don't follow it:

- **Not linted:** `<style>` blocks in `.astro` files, because `@eslint/css` reads only `.css`
  files; HTML elements and attributes; Starlight's own components and styles; and code that runs
  at build time in Node rather than in a browser (the components' frontmatter, `src/*.ts` and the
  config). Vite still builds all of the site's CSS and JavaScript for the target.
- **A year doesn't move.** Unlike "Widely available", `baseline 2025` names the same features
  every year; bump it by hand, in both places, when the site should use newer ones. The browser
  versions in it still grow with each release: browserslist reads them from
  `baseline-browser-mapping`, which Dependabot updates with browserslist (the `browsers` group).
  If the build warns that the data is more than two months old, update both.

#### A feature outside the target

A feature outside the target is fine to use if the page still works without it.

**If a browser can just skip it, write it plainly.** A browser drops a declaration it doesn't
understand and keeps the rest of the rule, so a property or value that only adds to the page needs
no guard. `css/use-baseline` still flags it, so add a one-line exception that says what happens
without it:

```css
.sl-markdown-content p {
  hyphens: auto;
  /* eslint-disable-next-line css/use-baseline -- Limited availability; without it, paragraphs wrap as usual. */
  text-wrap: pretty;
}
```

Don't wrap a line like that in `@supports` just to quiet the lint: the browser skips it anyway, so
the wrapper only adds CSS.

**Use `@supports` when support changes what else the CSS says:** a different rule for browsers
without the feature, declarations that only make sense together, or a new selector, since a browser
that doesn't know a selector drops the whole rule. `css/use-baseline` accepts a feature inside an
`@supports` block that tests for it.

The exception comment is also the answer when `@supports` can't test a feature safely:

- A font keyword such as `ui-rounded`: `font-family` accepts any name, so
  `@supports (font-family: ui-rounded)` is true everywhere. A browser without it moves on to the
  next font in the list.
- JavaScript: `baseline-js/use-baseline` flags a feature even behind a check such as
  `'requestIdleCallback' in window`, so give it a fallback and an exception.

```css
/* eslint-disable-next-line css/use-baseline -- Limited availability; a browser without ui-rounded skips to system-ui. */
```

In a `<script>` block, the same with `// eslint-disable-next-line baseline-js/use-baseline -- …`.
Keep ignores to one line; `git grep "use-baseline --"` lists them all.

The logo, favicons and share card come from [merfolk-js/brand](https://github.com/merfolk-js/brand):
`logo/projects/astro-mermaid-kit-on-*.svg` in `docs-site/src/assets/`, `favicon/*` and the card
from `pnpm og` in `docs-site/public/`. Copy them again when the brand changes.

The header, sidebar and search dialog follow
[starlight-mermaid-starter](https://github.com/merfolk-js/starlight-mermaid-starter). Their styles
are `header.css`, `sidebar.css` and `search.css` in `docs-site/src/styles/`, each loaded through
`customCss` and each able to go without the others. Without `search.css`, take the `search-keys`
template and script out of `docs-site/src/components/Search.astro` too: their styles are in it. That
component also lists the pages the search dialog offers before a search, in `startPages`.

With a mouse (`(hover: hover) and (pointer: fine)`), the arrow keys move one highlight through the
search results and "Load more results" while focus stays in the field, and Enter opens the
highlighted one (the [combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/);
`docs-site/src/scripts/search-keys.ts`). Down and Up also walk the pages to start from. In a window
of at least 40rem by 30rem, a line at the bottom of the dialog, the `search-keys` template in
`Search.astro`, says which keys to use and ends in an Esc button, which takes the place of the close
button at the top. Without a mouse the script adds nothing.

The dialog's markup is Pagefind's, and the script and `search.css` go by its class names, so check
them when Starlight is bumped. The script takes the results to be for what the field held when
Pagefind last showed its "Searching" line. Search works in a built site only, not in
`pnpm docs:dev`: run `pnpm docs:build`, then `pnpm --filter docs-site exec astro preview`.

Each page but the home page has a Markdown version, at its address with `.md` in place of the last
slash: `docs-site/src/pages/[...slug].md.ts` writes it from the page's source, through
`docs-site/src/page-markdown.ts`, and `docs-site/public/_headers` names the page as its canonical
address. `PageTitle.astro` adds "Copy page" and "View Markdown", which copy and open it. They stand on
the bottom edge of the title's `.content-panel`, which keeps room for them with `--actions-height`.
Beside the sidebar, the line there and the one over the footer are `--fading-line` in `merfolk.css`.

Search and link-preview tags: `head` in `docs-site/astro.config.ts` links the icons and the share
card, with the card's size and alt text. The home page sets its own `title` in its frontmatter, so it
doesn't read "astro-mermaid-kit | astro-mermaid-kit", and its `description` is the search snippet and
preview text. `docs-site/src/pages/robots.txt.ts` writes `robots.txt`, naming the sitemap, and
`docs-site/src/route-data.ts` (Starlight route middleware) links each page's Markdown
version in its head, marks the 404 page `noindex, follow` and drops its canonical link. `tests/build-output/docs-site.test.ts` checks all of these.
