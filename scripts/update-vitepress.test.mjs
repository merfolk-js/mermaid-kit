// The two VitePress fixtures: that an update keeps one on each major version, and that they are the
// same site. See "VitePress 1 and 2" in CONTRIBUTING.md.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { FIXTURES, newest } from './update-vitepress.mjs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const versionOf = (fixture) =>
  JSON.parse(read(`${fixture}/package.json`)).dependencies['vitepress'];

// An update that puts one version everywhere would drop the tests on the other, and still pass them.
test('one fixture runs on VitePress 1 and the other on VitePress 2', () => {
  assert.match(versionOf(FIXTURES[1]), /^1\./);
  assert.match(versionOf(FIXTURES[2]), /^2\./);
  // From the lockfile's `packages:` list, where each version that is installed is once.
  const installed = [...read('pnpm-lock.yaml').matchAll(/^ {2}vitepress@(\d+)[^(\n]*:$/gm)];
  assert.deepEqual(installed.map(([, major]) => major).sort(), ['1', '2']);
});

test('the package is tested with the versions the fixtures run on, and allows both', () => {
  const { devDependencies, peerDependencies } = JSON.parse(
    read('packages/vitepress-mermaid-kit/package.json'),
  );
  assert.equal(devDependencies['vitepress'], versionOf(FIXTURES[1]));
  assert.equal(devDependencies['vitepress-2'], `npm:vitepress@${versionOf(FIXTURES[2])}`);
  assert.equal(peerDependencies['vitepress'], `^1.6.0 || ^${versionOf(FIXTURES[2])}`);
});

// VitePress 2 finds a page by its real path, so the second fixture cannot link to the first's.
test('the fixtures have the same pages, config and theme', () => {
  const files = (fixture) =>
    Object.fromEntries(
      readdirSync(new URL(fixture, root), { recursive: true })
        .map((path) => path.replaceAll('\\', '/'))
        .filter((path) => !/(^|\/)(node_modules|dist|cache|\.temp)\//.test(path))
        .filter((path) => /\.(md|ts)$/.test(path))
        .sort()
        .map((path) => [path, read(`${fixture}/${path}`)]),
    );
  const first = files(FIXTURES[1]);
  assert.ok(Object.keys(first).length > 8);
  assert.deepEqual(files(FIXTURES[2]), first);
});

const published = {
  created: '2026-01-01T00:00:00.000Z',
  '1.6.4': '2026-01-01T00:00:00.000Z',
  '2.0.0-alpha.9': '2026-02-01T00:00:00.000Z',
  '2.0.0-alpha.10': '2026-03-01T00:00:00.000Z',
  '1.6.5-beta.1': '2026-04-01T00:00:00.000Z',
};
const later = Date.parse('2026-12-01');

test('the newest is the last release of VitePress 1, and the last alpha of VitePress 2', () => {
  assert.equal(newest(published, '1', later), '1.6.4');
  assert.equal(newest(published, '2', later), '2.0.0-alpha.10');
});

test('the newest VitePress 2 is a release once there is one', () => {
  const stable = {
    ...published,
    '2.0.0': '2026-05-01T00:00:00.000Z',
    '2.1.0-beta.1': '2026-06-01T00:00:00.000Z',
  };
  assert.equal(newest(stable, '2', later), '2.0.0');
});

test('the newest leaves out a version that pnpm would call too new', () => {
  assert.equal(newest(published, '2', Date.parse('2026-02-15')), '2.0.0-alpha.9');
});
