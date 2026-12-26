// @vitest-environment node
// Release and documentation drift: the places that name the current version agree.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

const { version } = JSON.parse(read('package.json')) as { version: string };
const headings = [...read('CHANGELOG.md').matchAll(/^## (.+)$/gm)].map((match) => match[1]);

describe('release docs', () => {
  it('opens the CHANGELOG with "Unreleased", then the version in package.json', () => {
    expect(headings.slice(0, 2)).toEqual(['Unreleased', version]);
  });

  it('lists each version in the CHANGELOG once', () => {
    expect(new Set(headings).size).toBe(headings.length);
  });
});
