// Which of ci.yml's jobs a change needs, from the files it changes.
//
// ci.yml's `changes` job pipes in the changed paths, one per line (a moved file under both its old
// path and its new one), and appends the answer to $GITHUB_OUTPUT as `name=value` lines:
//
//   full        Whether `quality` runs every step. If not, it runs only the checks that read the guides.
//   nodes       JSON list of the Node versions for the `test` job. Empty skips it.
//   e2e         Whether to run `e2e`, the browser tests on the fixtures and the docs site.
//   e2e-dev     Whether to run `e2e-dev`, the packed packages in dev servers.
//   lightbox    Whether to run mermaid-lightbox's lint and size job.
//   lightbox-browsers  Whether to run its browser jobs.
//   benchmarks  Whether to run mermaid-lightbox's benchmarks.
//
// It only takes jobs away for paths it recognises. Any other path (a root config, a workflow, the
// lockfile, a new package), or no path at all, runs everything but the benchmarks. The benchmarks
// only print timings, so they run only for a change to mermaid-lightbox's code.
//
// A push to main (`--main`) follows the rules only for the lightbox and the benchmarks, and runs the
// rest whatever it changes: a release waits for that run, and `test` and `e2e` do more there than on
// a pull request. The lightbox jobs do not, and a pull request has to be up to date with main to
// merge, so they have passed on the same files.
//
// `quality` always runs. It checks what this skips tests for: it builds the docs site, and its unit
// tests and packed install read the changelogs and the packages' READMEs. Nothing reads the guides
// for contributors, so a pull request that changes only those skips its builds and tests too.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** The oldest and newest Node versions the packages support, which pull requests run. */
export const PR_NODES = ['22', '26'];
/** Every Node version the packages support, which pushes to main run. */
export const ALL_NODES = ['22', '24', '26'];

const LIGHTBOX = /^packages\/mermaid-lightbox\//;
/** Text about the repository or a package. Markdown elsewhere is a page of a site or a fixture. */
const PROSE =
  /^(packages\/[^/]+\/)?([^/]+\.md|LICENSE|THIRD-PARTY-LICENSES)$|^\.github\/(ISSUE_TEMPLATE\/|CODEOWNERS$)/;
const DOCS_SITE = /^docs-site\//;
/**
 * Guides for contributors: in no package, on no site, and read by no build or test. Exact paths, so
 * a new file runs the builds and tests until it is named here.
 */
export const GUIDES = [
  'AGENTS.md',
  'CLAUDE.md',
  'CODE_OF_CONDUCT.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'packages/mermaid-lightbox/AGENTS.md',
];
/**
 * Code that mermaid-lightbox's own jobs never load. The core copies the lightbox's build, not the
 * other way round, and the lightbox depends on no other package here.
 */
const NOT_IN_LIGHTBOX = [
  /^packages\/(mermaid-kit|astro-mermaid-kit|starlight-mermaid|vitepress-mermaid-kit|eleventy-mermaid-kit)\//,
  /^(fixtures|tests)\//,
  /^scripts\/(dev-check|packed-copy|packed-install|public-docs|release-notes|release-workflow|update-vitepress)(\.test)?\.mjs$/,
];

/**
 * @param {string[]} paths Changed files, relative to the repository, with forward slashes.
 * @param {{ node: string, main?: boolean }} options `node` is the version in .nvmrc.
 */
export function scope(paths, { node, main = false }) {
  const files = paths.map((path) => path.trim()).filter(Boolean);
  /** @param {(path: string) => boolean} test */
  const all = (test) => files.length > 0 && files.every(test);
  /** @param {(path: string) => boolean} test */
  const only = (test) => !main && all(test);

  const isProse = (/** @type {string} */ path) => PROSE.test(path);
  const isText = (/** @type {string} */ path) => isProse(path) || DOCS_SITE.test(path);
  const skipsLightbox = (/** @type {string} */ path) =>
    !LIGHTBOX.test(path) && (isText(path) || NOT_IN_LIGHTBOX.some((known) => known.test(path)));

  let nodes = main ? ALL_NODES : PR_NODES;
  // One version is enough for the docs site: its build does not differ by Node version.
  if (only(isText)) nodes = [node];
  if (only(isProse)) nodes = [];

  return {
    full: !only((path) => GUIDES.includes(path)),
    nodes,
    e2e: !only(isProse),
    'e2e-dev': !only(isText),
    lightbox: !all(skipsLightbox),
    // Its lint job checks its Markdown. The browser tests load none.
    'lightbox-browsers': !all((path) => skipsLightbox(path) || isProse(path)),
    benchmarks: files.some((path) => LIGHTBOX.test(path) && !isProse(path)),
  };
}

/** @param {ReturnType<typeof scope>} result */
export function outputs(result) {
  return Object.entries(result)
    .map(([name, value]) => `${name}=${JSON.stringify(value)}`)
    .join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const node = readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8').trim();
  const paths = readFileSync(0, 'utf8').split('\n');
  console.log(outputs(scope(paths, { node, main: process.argv[2] === '--main' })));
}
