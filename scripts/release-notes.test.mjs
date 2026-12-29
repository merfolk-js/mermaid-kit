import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { changelogSection, releaseNotes, unwrap } from './release-notes.mjs';

const root = new URL('../', import.meta.url);
/** @param {string} path */
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const published = readdirSync(new URL('packages/', root), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `packages/${entry.name}`)
  .map((dir) => ({ dir, ...JSON.parse(read(`${dir}/package.json`)) }))
  .filter((manifest) => !manifest.private);

test('a section ends at the next version', () => {
  const changelog =
    '# Changelog\n\n## Unreleased\n\n## 0.10.0\n\nNew.\n\n### Added\n\n- A\n\n## 0.1.0\n\nOld.\n';
  assert.equal(changelogSection(changelog, '0.10.0'), 'New.\n\n### Added\n\n- A');
  assert.equal(changelogSection(changelog, '0.1.0'), 'Old.');
});

test('a version without an entry throws', () => {
  assert.throws(() => changelogSection('## Unreleased\n\n## 0.1.0\n\nOld.\n', '0.2.0'), /0\.2\.0/);
  assert.throws(() => changelogSection('## 0.2.0\n\n## 0.1.0\n\nOld.\n', '0.2.0'), /0\.2\.0/);
});

test('wrapped lines are joined, and code is not', () => {
  assert.equal(
    unwrap('One\ntwo.\n\n- a\n  b\n- c\n\n### H\n\nEnd'),
    'One two.\n\n- a b\n- c\n\n### H\n\nEnd',
  );
  assert.equal(
    unwrap('Run\nthis:\n\n```bash\na\nb\n```\nThen\nthat'),
    'Run this:\n\n```bash\na\nb\n```\nThen that',
  );
});

test('some packages are published', () => assert.ok(published.length >= 3));

for (const { dir, name, version } of published) {
  test(`${name} ${version} has release notes`, () => assert.ok(releaseNotes(dir)));

  test(`${name}'s README gives its version, if any`, () => {
    const status = read(`${dir}/README.md`).match(/\*\*Status:\*\* (\d+\.\d+\.\d+)/);
    if (status) assert.equal(status[1], version);
  });
}
