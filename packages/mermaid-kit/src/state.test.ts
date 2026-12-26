import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveOptions } from './options.js';
import {
  STATE_ENV,
  hasState,
  initState,
  paletteCssPath,
  readManifest,
  readState,
  recordFeedImage,
  recordShikiThemes,
  resetManifest,
} from './state.js';

const options = resolveOptions({ captions: false, figureClass: 'not-prose' });

let cacheRoot: string;
let previous: string | undefined;

beforeEach(() => {
  previous = process.env[STATE_ENV];
  delete process.env[STATE_ENV];
  cacheRoot = mkdtempSync(join(tmpdir(), 'amk-state-'));
});

afterEach(() => {
  if (previous === undefined) delete process.env[STATE_ENV];
  else process.env[STATE_ENV] = previous;
  rmSync(cacheRoot, { recursive: true, force: true });
});

const init = () => initState(pathToFileURL(`${cacheRoot}/`), options, { base: '/blog/' });

describe('state directory', () => {
  it('creates the directory, sets the env var and round-trips the options', () => {
    const dir = init();
    expect(dir).toBe(join(cacheRoot, 'mermaid-kit'));
    expect(process.env[STATE_ENV]).toBe(dir);
    expect(readState()).toEqual({ options, base: '/blog/' });
  });

  it.each(['build', 'dev'])('round-trips the %s command', (command) => {
    initState(pathToFileURL(`${cacheRoot}/`), options, { base: '/blog/', command });
    expect(readState()).toEqual({ options, base: '/blog/', command });
  });

  it('adds the code theme settings, keeping the rest of the state', () => {
    init();
    const shiki = { themes: { light: 'github-light', dark: 'github-dark' }, wrap: true };
    recordShikiThemes(shiki);
    expect(readState()).toEqual({ options, base: '/blog/', shiki });
  });

  it('writes the palette variables to palette.css', () => {
    const dir = init();
    expect(paletteCssPath()).toBe(join(dir, 'palette.css'));
    const css = readFileSync(paletteCssPath(), 'utf8');
    expect(css).toContain('--mermaid-line:');
    expect(css).toContain(options.darkSelector);
  });

  it('throws a message naming both causes when the state is not found', () => {
    const message =
      "mermaid-kit: the kit's build-time state was not found. Either mermaidKit() is " +
      'missing from integrations in astro.config, or this page is rendered on demand: ' +
      '<MermaidDiagram> and the feed helpers need prerendered pages, and <MermaidAssets> ' +
      'emits nothing without them.';
    expect(() => readState()).toThrow(message);
    expect(() => paletteCssPath()).toThrow(message);
    expect(hasState()).toBe(false);
    init();
    expect(hasState()).toBe(true);
  });
});

describe('feed manifest', () => {
  beforeEach(() => {
    init();
  });

  it('is empty before anything is recorded', () => {
    expect(readManifest()).toEqual([]);
  });

  it('reads back one entry for the same page and path recorded twice', () => {
    const entry = { page: '/a/', source: 'flowchart TD\n A-->B', path: '/img/a.png' };
    recordFeedImage(entry);
    recordFeedImage(entry);
    expect(readManifest()).toEqual([entry]);
  });

  it('keeps the same path on two pages as two entries', () => {
    recordFeedImage({ page: '/a/', source: 's', path: '/img/x.png' });
    recordFeedImage({ page: '/b/', source: 's', path: '/img/x.png' });
    expect(readManifest().map((e) => e.page)).toEqual(['/a/', '/b/']);
  });

  it('is emptied by resetManifest', () => {
    recordFeedImage({ page: '/a/', source: 's', path: '/img/x.png' });
    resetManifest();
    expect(readManifest()).toEqual([]);
  });
});
