// Moves this repository to the newest VitePress 1 and the newest VitePress 2: the versions the
// fixtures and the tests run on, and the ones the docs name. Run `pnpm install` after it. The
// `vitepress` workflow does the same every week, to test them. See "VitePress 1 and 2" in
// CONTRIBUTING.md.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
/** @param {string} path */
const read = (path) => readFileSync(new URL(path, root), 'utf8');

/** The fixture that runs on each major version. Its package.json has the version in use now. */
export const FIXTURES = { 1: 'fixtures/vitepress', 2: 'fixtures/vitepress-2' };
/** Every file that names one of the two versions. */
const FILES = [
  ...Object.values(FIXTURES).map((folder) => `${folder}/package.json`),
  'packages/vitepress-mermaid-kit/package.json',
  'packages/vitepress-mermaid-kit/README.md',
  'docs-site/src/content/docs/vitepress.md',
];

/** Sorts versions, the newest last. Only for two releases, or two prereleases. */
export const byVersion = (/** @type {string} */ a, /** @type {string} */ b) =>
  a.localeCompare(b, 'en', { numeric: true });

/**
 * The newest version of a major, or its newest prerelease if it has no release yet.
 *
 * @param {Record<string, string>} published Each version, and when it came out.
 * @param {string} major
 * @param {number} before Leaves out what came out after this time, in milliseconds.
 */
export function newest(published, major, before) {
  const versions = Object.keys(published)
    .filter((version) => version.startsWith(`${major}.`))
    .filter((version) => Date.parse(published[version] ?? '') <= before)
    .sort(byVersion);
  const last = versions.findLast((version) => !version.includes('-')) ?? versions.at(-1);
  if (!last) throw new Error(`npm has no VitePress ${major}.`);
  return last;
}

/**
 * A file's text with the pin moved from one version to another.
 *
 * A prerelease is also the oldest VitePress 2 that the package allows and the one that the docs name,
 * so it moves everywhere. A release moves only where it is pinned: a site can stay on an older one.
 *
 * @param {string} text
 * @param {string} now
 * @param {string} next
 */
export function move(text, now, next) {
  if (now.includes('-')) return text.replaceAll(now, next);
  return text
    .replaceAll(`"vitepress": "${now}"`, `"vitepress": "${next}"`)
    .replaceAll(`"npm:vitepress@${now}"`, `"npm:vitepress@${next}"`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const published = JSON.parse(
    execFileSync('npm', ['view', 'vitepress', 'time', '--json'], { encoding: 'utf8' }),
  );
  // pnpm refuses to install a version newer than this.
  const minutes = Number(/^minimumReleaseAge: (\d+)/m.exec(read('pnpm-workspace.yaml'))?.[1]);
  if (!minutes) throw new Error('pnpm-workspace.yaml has no minimumReleaseAge.');
  const before = Date.now() - minutes * 60_000;

  for (const [major, fixture] of Object.entries(FIXTURES)) {
    const now = JSON.parse(read(`${fixture}/package.json`)).dependencies.vitepress;
    const next = newest(published, major, before);
    console.log(now === next ? `VitePress ${now} is the newest.` : `VitePress ${now} -> ${next}`);
    for (const file of FILES) {
      writeFileSync(new URL(file, root), move(read(file), now, next));
    }
  }
}
