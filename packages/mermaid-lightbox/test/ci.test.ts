// @vitest-environment node
// The CI workflow names things that are set elsewhere in the repo; these keep them in step.
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ci = read('../../.github/workflows/ci.yml');

it('runs a CI browser job for each Mermaid major the browser tests support', () => {
  const helpers = /MERMAID_MAJORS = \[([^\]]*)\]/.exec(read('e2e/helpers.ts'));
  const matrix = /^ {8}mermaid: \[([^\]]*)\]$/m.exec(ci);
  const list = (match: RegExpExecArray | null) =>
    match?.[1]?.split(',').map((major) => major.trim());
  expect(list(matrix)).toEqual(list(helpers));
  expect(list(helpers)?.length).toBeGreaterThan(0);
});

it('runs the browser jobs in the Playwright image for the installed @playwright/test', () => {
  // The image's browsers only work with the Playwright version they were built for.
  const installed = /^ {2}'@playwright\/test@([\d.]+)':$/m.exec(read('../../pnpm-lock.yaml'))?.[1];
  const images = [...ci.matchAll(/image: mcr\.microsoft\.com\/playwright:v([\d.]+)-/g)].map(
    (match) => match[1],
  );
  expect(installed).toBeDefined();
  expect(images.length).toBeGreaterThan(0);
  for (const version of images) expect(version).toBe(installed);
});

it('publishes to npm only from the jobs in the main-only environment', () => {
  // The trusted publisher on npmjs.com names the `npm` environment. A job with `id-token: write`
  // outside it could not publish, and the jobs inside it must be the publish jobs alone.
  const jobs = read('../../.github/workflows/release.yml')
    .split(/^ {2}(?=[\w-]+:$)/m)
    .slice(1);
  const named = (pattern: RegExp) =>
    jobs.filter((job) => pattern.test(job)).map((job) => job.slice(0, job.indexOf(':')));
  const withToken = named(/^ {6}id-token: write/m);
  expect(withToken).toContain('publish-lightbox');
  expect(named(/^ {4}environment: npm$/m)).toEqual(withToken);
  for (const job of withToken) expect(job).toMatch(/^publish(-|$)/);
});
