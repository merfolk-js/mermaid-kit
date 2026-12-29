import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ALL_NODES, GUIDES, outputs, PR_NODES, scope } from './ci-scope.mjs';

/** @param {string} path */
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const node = read('.nvmrc').trim();
/** @param {string[]} paths */
const pr = (...paths) => scope(paths, { node });

const EVERYTHING = {
  full: true,
  nodes: PR_NODES,
  e2e: true,
  'e2e-dev': true,
  lightbox: true,
  'lightbox-browsers': true,
  benchmarks: false,
};
const NO_LIGHTBOX = { lightbox: false, 'lightbox-browsers': false };

test('a path it does not recognise runs everything but the benchmarks', () => {
  for (const path of [
    'pnpm-lock.yaml',
    'package.json',
    'playwright.config.ts',
    '.nvmrc',
    '.github/workflows/ci.yml',
    '.github/actions/setup/action.yml',
    'scripts/ci-scope.mjs',
    'packages/a-new-package/src/index.ts',
    'a-new-folder/README.md',
    // How git prints a path with a character outside ASCII.
    '"docs-site/src/caf\\303\\251.md"',
  ]) {
    assert.deepEqual(pr(path), EVERYTHING, path);
    assert.deepEqual(pr('README.md', path), EVERYTHING, `README.md and ${path}`);
  }
});

test('no paths at all runs everything but the benchmarks', () => {
  assert.deepEqual(pr(), EVERYTHING);
  assert.deepEqual(pr('', ' '), EVERYTHING);
});

test('text about the repository or a package needs only quality', () => {
  const result = pr(
    'CONTRIBUTING.md',
    'CHANGELOG.md',
    'LICENSE',
    'packages/mermaid-kit/README.md',
    '.github/ISSUE_TEMPLATE/bug.yml',
  );
  assert.deepEqual(result, {
    full: true,
    nodes: [],
    e2e: false,
    'e2e-dev': false,
    lightbox: false,
    'lightbox-browsers': false,
    benchmarks: false,
  });
});

test('guides for contributors need only the checks that read them', () => {
  const none = { full: false, nodes: [], e2e: false, 'e2e-dev': false, benchmarks: false };
  assert.deepEqual(pr('AGENTS.md', 'CONTRIBUTING.md'), { ...none, ...NO_LIGHTBOX });
  // Its lint job checks its Markdown.
  assert.deepEqual(pr('packages/mermaid-lightbox/AGENTS.md'), {
    ...none,
    lightbox: true,
    'lightbox-browsers': false,
  });
  // A README is in a package or on a site, so the builds and tests run.
  assert.equal(pr('AGENTS.md', 'README.md').full, true);
  assert.equal(pr('AGENTS.md', 'docs-site/src/a.md').full, true);
  // A release waits for the run on main.
  assert.deepEqual(scope(['AGENTS.md'], { node, main: true }), {
    ...EVERYTHING,
    nodes: ALL_NODES,
    ...NO_LIGHTBOX,
  });
  for (const guide of GUIDES) assert.ok(read(guide), guide);
});

test('the docs site runs its tests, on one Node version', () => {
  const result = pr('docs-site/src/content/docs/index.mdx', 'CHANGELOG.md');
  assert.deepEqual(result, {
    full: true,
    nodes: [node],
    e2e: true,
    'e2e-dev': false,
    lightbox: false,
    'lightbox-browsers': false,
    benchmarks: false,
  });
});

test('the other packages, the fixtures and the tests skip only the lightbox jobs', () => {
  for (const path of [
    'packages/mermaid-kit/src/index.ts',
    'packages/astro-mermaid-kit/package.json',
    // Markdown, but a fixture.
    'fixtures/shared/content/flowchart.md',
    'tests/e2e/smoke.spec.ts',
    'scripts/packed-install.mjs',
    'scripts/update-vitepress.test.mjs',
  ]) {
    assert.deepEqual(pr(path), { ...EVERYTHING, ...NO_LIGHTBOX }, path);
  }
});

test('mermaid-lightbox runs its own jobs, and everything that uses its build', () => {
  const change = pr('packages/mermaid-lightbox/src/index.ts', 'CHANGELOG.md');
  assert.deepEqual(change, { ...EVERYTHING, benchmarks: true });
  // Its lint job checks its Markdown.
  const readme = pr('packages/mermaid-lightbox/README.md');
  assert.equal(readme.lightbox, true);
  assert.equal(readme['lightbox-browsers'], false);
  assert.equal(readme.benchmarks, false);
});

test('a push to main skips only the lightbox jobs', () => {
  /** @param {string[]} paths */
  const main = (...paths) => scope(paths, { node, main: true });
  const all = { ...EVERYTHING, nodes: ALL_NODES };
  for (const path of ['README.md', 'docs-site/src/a.md', 'packages/mermaid-kit/src/index.ts']) {
    assert.deepEqual(main(path), { ...all, ...NO_LIGHTBOX }, path);
  }
  assert.deepEqual(main('pnpm-lock.yaml'), all);
  assert.deepEqual(main('README.md', 'package.json'), all);
  assert.deepEqual(main(), all);
  assert.deepEqual(main('packages/mermaid-lightbox/src/index.ts'), { ...all, benchmarks: true });
});

test('mermaid-lightbox depends on no other package here', () => {
  // If it did, a change to that package would need the lightbox jobs.
  assert.doesNotMatch(read('packages/mermaid-lightbox/package.json'), /"workspace:/);
});

test("the Node versions include .nvmrc's", () => {
  assert.ok(PR_NODES.includes(node));
  assert.ok(ALL_NODES.includes(node));
});

test('ci.yml passes on every output', () => {
  const ci = read('.github/workflows/ci.yml');
  for (const name of Object.keys(pr())) {
    assert.ok(ci.includes(`${name}: \${{ steps.scope.outputs.${name} }}`), name);
  }
});

test('the script reads paths and prints outputs', () => {
  const script = fileURLToPath(new URL('ci-scope.mjs', import.meta.url));
  const run = (/** @type {string} */ input, /** @type {string[]} */ ...args) =>
    execFileSync(process.execPath, [script, ...args], { input, encoding: 'utf8' }).trim();
  assert.equal(run('README.md\n'), outputs(pr('README.md')));
  assert.match(run('README.md\n'), /^full=true\nnodes=\[\]\ne2e=false\n/);
  assert.match(run('README.md\n', '--main'), /^full=true\nnodes=\["22","24","26"\]\ne2e=true\n/);
});
