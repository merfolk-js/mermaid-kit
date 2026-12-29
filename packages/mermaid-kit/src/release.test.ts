// What .github/workflows/release.yml publishes, kept in step with the packages. The workflow runs
// only on `main` after a merge, so a mistake in it would show first in a release.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

const jobs = new Map(
  read('.github/workflows/release.yml')
    .split(/^ {2}(?=[\w-]+:$)/m)
    .slice(1)
    .map((job) => [job.slice(0, job.indexOf(':')), job]),
);
const named = (pattern: RegExp) => [...jobs].filter(([, job]) => pattern.test(job)).map(([n]) => n);
const setting = (job: string, name: string) =>
  new RegExp(`^ {6}${name}: (.+)$`, 'm').exec(jobs.get(job) ?? '')?.[1];

describe('the release workflow', () => {
  it('builds every package that is not private, and no other', () => {
    const published = readdirSync(join(ROOT, 'packages')).filter(
      (folder) => !JSON.parse(read(`packages/${folder}/package.json`)).private,
    );
    const built = named(/^ {6}PACKAGE_DIR: /m).map((job) => setting(job, 'PACKAGE_DIR'));
    expect(built.sort()).toEqual(published.map((folder) => `packages/${folder}`).sort());
  });

  it("gives each package's jobs a tag and an artifact of their own", () => {
    const builds = named(/^ {6}PACKAGE_DIR: /m);
    for (const name of ['TAG_PREFIX', 'ARTIFACT']) {
      expect(new Set(builds.map((job) => setting(job, name))).size).toBe(builds.length);
    }
    for (const job of builds) {
      expect(setting(job.replace('build', 'publish'), 'ARTIFACT'), job).toBe(
        setting(job, 'ARTIFACT'),
      );
    }
  });

  // A package's manifest names the exact version of the one before it, so that must be on npm.
  it.each([
    ['build', 'build-core', 'publish-core'],
    ['build-starlight', 'build', 'publish'],
    ['build-vitepress', 'build-core', 'publish-core'],
  ])('%s waits for %s and %s, also when there was nothing to publish', (job, build, publish) => {
    const code = jobs.get(job)!.replace(/\s+/g, ' ');
    expect(code).toContain(`needs: [${build}, ${publish}]`);
    expect(code).toContain(
      `\${{ !cancelled() && needs.${build}.result == 'success' ` +
        `&& (needs.${publish}.result == 'success' || needs.${publish}.result == 'skipped') }}`,
    );
  });

  // GitHub skips a job without a status function when any job before it was skipped, as
  // `publish-core` is whenever the core has no new version.
  it.each([
    'release-core',
    'publish',
    'release',
    'publish-starlight',
    'release-starlight',
    'publish-vitepress',
    'release-vitepress',
  ])('%s runs when an earlier package had nothing to publish', (job) => {
    expect(/^ {4}if: [^]*?\}\}$/m.exec(jobs.get(job)!)?.[0]).toContain('!cancelled()');
  });

  // A package's first version is published by hand, so its publish job is skipped.
  it.each([
    ['release-core', 'build-core', 'publish-core'],
    ['release', 'build', 'publish'],
    ['release-starlight', 'build-starlight', 'publish-starlight'],
    ['release-vitepress', 'build-vitepress', 'publish-vitepress'],
  ])('%s runs once the version is on npm, whoever published it', (job, build, publish) => {
    const code = jobs.get(job)!.replace(/\s+/g, ' ');
    expect(code).toContain(`needs: [${build}, ${publish}]`);
    expect(code).toContain(
      `needs.${build}.result == 'success' && needs.${build}.outputs.release == 'true' ` +
        `&& (needs.${publish}.result == 'success' || needs.${publish}.result == 'skipped') }}`,
    );
  });

  it("marks only the kit's GitHub Release as the latest", () => {
    expect(named(/^ {6}LATEST: /m).map((job) => [job, setting(job, 'LATEST')])).toEqual([
      ['release-core', "'false'"],
      ['release', "'true'"],
      ['release-starlight', "'false'"],
      ['release-vitepress', "'false'"],
    ]);
  });

  it('writes to the repository only from the release jobs, which cannot publish', () => {
    expect(named(/^ {6}contents: write/m)).toEqual([
      'release-core',
      'release',
      'release-starlight',
      'release-vitepress',
    ]);
  });

  it('publishes to npm only from the jobs in the main-only environment', () => {
    // The trusted publisher on npmjs.com names the `npm` environment. A job with `id-token: write`
    // outside it could not publish, and the jobs inside it must be the publish jobs alone.
    const withToken = named(/^ {6}id-token: write/m);
    expect(withToken).toEqual([
      'publish-core',
      'publish',
      'publish-starlight',
      'publish-vitepress',
    ]);
    expect(named(/^ {4}environment: npm$/m)).toEqual(withToken);
  });
});
