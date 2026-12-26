// Checks the tarball `pnpm pack` made before release.yml publishes it with `npm publish`, which
// ships it as it is. Usage: node scripts/check-package.mjs <tarball> <version>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [tarball, version] = process.argv.slice(2);
if (!tarball || !version) {
  console.error('Usage: node scripts/check-package.mjs <tarball> <version>');
  process.exit(2);
}

const source = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const files = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
  .split('\n')
  .filter((entry) => entry && !entry.endsWith('/'))
  .map((entry) => entry.replace(/^package\//, ''))
  .sort();
const manifest = JSON.parse(
  execFileSync('tar', ['-xzOf', tarball, 'package/package.json'], { encoding: 'utf8' }),
);

const problems = [];
if (manifest.name !== source.name) problems.push(`name is ${manifest.name}, not ${source.name}`);
if (manifest.version !== version) problems.push(`version is ${manifest.version}, not ${version}`);

// pnpm replaces these protocols when it packs; npm would publish them as they are.
for (const field of [
  'dependencies',
  'peerDependencies',
  'optionalDependencies',
  'devDependencies',
]) {
  for (const [name, range] of Object.entries(manifest[field] ?? {})) {
    if (/^(workspace|catalog):/.test(range)) problems.push(`${field}.${name} is "${range}"`);
  }
}

// Each export must point into dist/, and its target must ship.
const targets = [];
const collect = (value) => {
  if (typeof value === 'string') targets.push(value);
  else if (value && typeof value === 'object') Object.values(value).forEach(collect);
};
collect(manifest.exports);
if (targets.length === 0) problems.push('package.json has no exports');
for (const target of targets) {
  const path = target.replace(/^\.\//, '');
  if (!path.startsWith('dist/')) problems.push(`export ${target} is outside dist/`);
  if (!files.includes(path)) problems.push(`export ${target} is not in the tarball`);
}

// Only the build and the files npm always includes.
const allowed = /^(dist\/.+|package\.json|README\.md|LICENSE)$/;
for (const file of files) {
  if (!allowed.test(file)) problems.push(`unexpected file ${file}`);
}

console.log(`${manifest.name}@${manifest.version}: ${files.length} files`);
for (const file of files) console.log(`  ${file}`);
if (problems.length > 0) {
  for (const problem of problems) console.error(`FAIL ${problem}`);
  process.exit(1);
}
console.log('ok   the tarball is ready to publish');
