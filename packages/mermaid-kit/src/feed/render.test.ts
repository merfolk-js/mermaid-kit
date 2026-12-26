// @vitest-environment happy-dom
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { Server, get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveOptions } from '../options.js';
import type { ResolvedOptions } from '../options.js';
import { STATE_ENV, initState, recordFeedImage } from '../state.js';
import type { ChromiumLauncher, FeedLocator, FeedPage, PageRegion } from './chromium.js';
import { findChromium } from './chromium.js';
import { diagramImagePath } from './image-path.js';
import { renderFeedImages } from './render.js';

vi.mock('./chromium.js', () => ({ findChromium: vi.fn() }));

const A = 'flowchart LR\n  A --> B';
const B = 'sequenceDiagram\n  A->>B: hi';

let root: string;
let dist: string;
let previousState: string | undefined;
let resolved: ResolvedOptions;
const logger = { info: vi.fn(), warn: vi.fn() };

/** What the fake browser saw. */
interface Recorded {
  visited: string[];
  screenshots: { path: string; clip: PageRegion }[];
  /** For each screenshot: the hiding style in the page, and the source of the diagram kept. */
  hidden: string[];
  /** What each browser context was opened with. */
  contexts: object[];
  closed: boolean;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface FakeOptions {
  /** Make every diagram wider than its box. */
  overflow?: boolean;
  /** Where each diagram's SVG is drawn, by source. */
  rects?: Record<string, Rect>;
  /** A script error the page reports, after which no diagram finishes drawing. */
  pageError?: string;
  /** Console messages the page logs when it loads, as [type, text]. */
  console?: Array<[string, string]>;
  launch?: 'reject';
  close?: 'reject';
}

const DEFAULT_RECT: Rect = { left: 200, top: 100, width: 300.4, height: 80.2 };

const domRect = ({ left, top, width, height }: Rect) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
    x: left,
    y: top,
  }) as DOMRect;

/**
 * A stand-in for Playwright's Chromium over this test's happy-dom document. Every page shows
 * `sources` as `pre.mermaid > svg`, and the functions the renderer runs in the page run here.
 */
function fakeChromium(
  sources: string[],
  options: FakeOptions = {},
): { chromium: ChromiumLauncher; seen: Recorded } {
  const seen: Recorded = { visited: [], screenshots: [], hidden: [], contexts: [], closed: false };
  const root = document.documentElement;
  Object.defineProperty(root, 'scrollWidth', { value: 1280, configurable: true });
  Object.defineProperty(root, 'scrollHeight', { value: 1000, configurable: true });
  document.body.replaceChildren(
    ...sources.map((source) => {
      const pre = document.createElement('pre');
      pre.className = 'mermaid';
      pre.setAttribute('data-diagram', source);
      pre.getBoundingClientRect = () => domRect({ left: 0, top: 0, width: 1280, height: 1000 });
      if (options.overflow) {
        Object.defineProperty(pre, 'scrollWidth', { value: 2000 });
        Object.defineProperty(pre, 'clientWidth', { value: 1280 });
      }
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 300 80');
      svg.setAttribute('width', '100%');
      svg.getBoundingClientRect = () => domRect(options.rects?.[source] ?? DEFAULT_RECT);
      pre.append(svg);
      return pre;
    }),
  );
  const one = (element: Element): FeedLocator => ({
    count: async () => 1,
    nth: () => one(element),
    locator: (selector) => one(element.querySelector(selector)!),
    waitFor: async () => {
      if (options.pageError) throw new Error('Timeout 15000ms exceeded');
    },
    getAttribute: async (name) => element.getAttribute(name),
    evaluate: async (fn) => fn(element),
  });
  const all: FeedLocator = {
    count: async () => document.querySelectorAll('pre.mermaid').length,
    nth: (i) => one(document.querySelectorAll('pre.mermaid')[i]!),
    locator: () => all,
    waitFor: async () => {},
    getAttribute: async () => null,
    evaluate: async () => undefined as never,
  };
  let onError: ((error: Error) => void) | undefined;
  let onConsole: ((message: { type(): string; text(): string }) => void) | undefined;
  const page: FeedPage = {
    on: ((event: string, listener: never) => {
      if (event === 'console') onConsole = listener;
      else onError = listener;
    }) as FeedPage['on'],
    goto: async (url) => {
      seen.visited.push(url);
      if (options.pageError) onError?.(new Error(options.pageError));
      for (const [type, text] of options.console ?? []) {
        onConsole?.({ type: () => type, text: () => text });
      }
      // The renderer's own server answers, so its status codes are real.
      const status = await statusOf(url);
      return { ok: () => status < 400, status: () => status };
    },
    locator: () => all,
    evaluate: async (fn, arg) => fn(arg),
    screenshot: async ({ path, clip }) => {
      seen.screenshots.push({ path, clip });
      seen.hidden.push(
        document.getElementById('mermaid-kit-feed-style')?.textContent ?? '',
        document.querySelector('[data-mermaid-kit-feed]')?.getAttribute('data-diagram') ?? '',
      );
      writeFileSync(path, 'png');
    },
  };
  const chromium: ChromiumLauncher = {
    launch: async () => {
      if (options.launch === 'reject') throw new Error('Chromium would not start');
      return {
        newContext: async (context) => {
          seen.contexts.push(context);
          return { newPage: async () => page };
        },
        close: async () => {
          seen.closed = true;
          if (options.close === 'reject') throw new Error('Chromium would not close');
        },
      };
    },
  };
  return { chromium, seen };
}

/** The HTTP status `url` answers with. */
const statusOf = (url: string) =>
  new Promise<number>((resolve, reject) => {
    get(url, (response) => {
      response.resume();
      resolve(response.statusCode ?? 0);
    }).on('error', reject);
  });

/** The servers the renderer starts, so a test can check they were closed. */
function watchServers(): Server[] {
  const servers: Server[] = [];
  const listen = Server.prototype.listen;
  vi.spyOn(Server.prototype, 'listen').mockImplementation(function (this: Server, ...args) {
    servers.push(this);
    return listen.apply(this, args as never);
  });
  return servers;
}

function record(page: string, source: string, format: 'png' | 'svg' = 'png') {
  const path = diagramImagePath(source, resolved, format);
  recordFeedImage({ page, source, path });
  return path;
}

const run = () =>
  renderFeedImages({
    dir: pathToFileURL(`${dist}/`),
    logger,
  });

beforeEach(() => {
  previousState = process.env[STATE_ENV];
  root = mkdtempSync(join(tmpdir(), 'amk-render-'));
  dist = join(root, 'dist');
  for (const page of ['a', 'b']) {
    mkdirSync(join(dist, 'blog', page), { recursive: true });
    writeFileSync(join(dist, 'blog', page, 'index.html'), '<!doctype html>');
  }
  resolved = resolveOptions({});
  initState(pathToFileURL(`${root}/cache/`), resolved, { base: '/' });
  vi.mocked(findChromium).mockReset();
  logger.info.mockReset();
  logger.warn.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
  if (previousState === undefined) delete process.env[STATE_ENV];
  else process.env[STATE_ENV] = previousState;
  rmSync(root, { recursive: true, force: true });
});

describe('renderFeedImages', () => {
  it('does nothing when the manifest is empty', async () => {
    expect(await run()).toEqual({ rendered: 0, reused: 0 });
    expect(findChromium).not.toHaveBeenCalled();
  });

  it('screenshots each recorded diagram into the build output', async () => {
    const { chromium, seen } = fakeChromium([A, B]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const a = record('https://x.test/blog/a/', A);
    const b = record('https://x.test/blog/a/', B);
    expect(await run()).toEqual({ rendered: 2, reused: 0 });
    expect(seen.visited).toHaveLength(1);
    expect(seen.visited[0]).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/blog\/a\/$/);
    expect(seen.screenshots.map((shot) => shot.path)).toEqual([join(dist, a), join(dist, b)]);
    expect(seen.closed).toBe(true);
  });

  it('opens the page light, at the feed scale, and with motion as the reader set it', async () => {
    const { chromium, seen } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    await run();
    expect(seen.contexts).toEqual([
      { colorScheme: 'light', deviceScaleFactor: 2, viewport: { width: 1280, height: 800 } },
    ]);
  });

  it('asks for reduced motion on a site with the motion option, so the image is a still', async () => {
    resolved = resolveOptions({ motion: true });
    initState(pathToFileURL(`${root}/cache/`), resolved, { base: '/' });
    const { chromium, seen } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
    expect(seen.contexts).toEqual([
      {
        colorScheme: 'light',
        deviceScaleFactor: 2,
        viewport: { width: 1280, height: 800 },
        reducedMotion: 'reduce',
      },
    ]);
  });

  it('counts an image that already exists as reused and does not screenshot it', async () => {
    const { chromium, seen } = fakeChromium([A, B]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const a = record('https://x.test/blog/a/', A);
    const b = record('https://x.test/blog/a/', B);
    mkdirSync(join(dist, '_mermaid'));
    writeFileSync(join(dist, a), 'old');
    expect(await run()).toEqual({ rendered: 1, reused: 1 });
    expect(seen.screenshots.map((shot) => shot.path)).toEqual([join(dist, b)]);
  });

  it('draws a diagram shared by two pages once', async () => {
    const { chromium, seen } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    record('https://x.test/blog/b/', A);
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
    expect(seen.visited).toHaveLength(1);
  });

  it('writes both images when one page asks for the same diagram as png and svg', async () => {
    const { chromium, seen } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const png = record('https://x.test/blog/a/', A, 'png');
    const svg = record('https://x.test/blog/a/', A, 'svg');
    expect(await run()).toEqual({ rendered: 2, reused: 0 });
    expect(seen.visited).toHaveLength(1);
    expect(existsSync(join(dist, png))).toBe(true);
    expect(readFileSync(join(dist, svg), 'utf8')).toMatch(/^<svg /);
  });

  it.each([
    ['a page written as <path>.html', 'https://x.test/blog/c'],
    ['a page written as <path>.html, linked with a trailing slash', 'https://x.test/blog/c/'],
    ['a folder page linked without a trailing slash', 'https://x.test/blog/a'],
  ])('serves %s', async (_name, page) => {
    writeFileSync(join(dist, 'blog', 'c.html'), '<!doctype html>');
    const { chromium } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const a = record(page, A);
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
    expect(existsSync(join(dist, a))).toBe(true);
  });

  it('rejects when a diagram overflows its box, and still closes the browser', async () => {
    const { chromium, seen } = fakeChromium([A], { overflow: true });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const a = record('https://x.test/blog/a/', A);
    await expect(run()).rejects.toThrow(/doesn't fit its box/);
    expect(existsSync(join(dist, a))).toBe(false);
    expect(seen.closed).toBe(true);
  });

  it('rejects when a recorded diagram is not on its page', async () => {
    const { chromium } = fakeChromium([B]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    await expect(run()).rejects.toThrow(/not found on \/blog\/a\//);
  });

  it('rejects when the page is not in the build output', async () => {
    const { chromium } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/missing/', A);
    await expect(run()).rejects.toThrow(/answered 404 for it/);
  });

  it('answers 400 for a malformed path instead of crashing the server', async () => {
    const { chromium } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/%E0%A4%A/', A);
    await expect(run()).rejects.toThrow(/answered 400 for it/);
  });

  it('crops a PNG to the drawn diagram and 16 px around it, within the page', async () => {
    const rects = { [A]: DEFAULT_RECT, [B]: { left: 5, top: 2, width: 1270, height: 40 } };
    const { chromium, seen } = fakeChromium([A, B], { rects });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    record('https://x.test/blog/a/', B);
    await run();
    const [a, b] = seen.screenshots.map((shot) => shot.clip);
    expect(a!.x).toBe(184);
    expect(a!.y).toBe(84);
    expect(a!.width).toBeCloseTo(332.4);
    expect(a!.height).toBeCloseTo(112.2);
    // Clipped to the page's edges: 1280 wide.
    expect(b).toEqual({ x: 0, y: 0, width: 1280, height: 58 });
    // Only the diagram being drawn is visible while its picture is taken, and the page is
    // put back afterwards.
    expect(seen.hidden[0]).toContain('body * { visibility: hidden !important; }');
    expect(seen.hidden[1]).toBe(A);
    expect(seen.hidden[3]).toBe(B);
    expect(document.getElementById('mermaid-kit-feed-style')).toBeNull();
    expect(document.querySelector('[data-mermaid-kit-feed]')).toBeNull();
  });

  it('writes an SVG sized in px from the drawn diagram', async () => {
    const { chromium, seen } = fakeChromium([A]);
    vi.mocked(findChromium).mockResolvedValue(chromium);
    const path = record('https://x.test/blog/a/', A, 'svg');
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
    expect(seen.screenshots).toEqual([]);
    const svg = readFileSync(join(dist, path), 'utf8');
    expect(svg).toMatch(/^<svg /);
    expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(svg).toContain('width="301"');
    expect(svg).toContain('height="81"');
    expect(svg).toContain('viewBox="0 0 300 80"');
    expect(svg).not.toContain('100%');
  });

  it('adds the page’s own errors to an error thrown while drawing it', async () => {
    const { chromium } = fakeChromium([A], { pageError: 'mermaid is not defined' });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    const error = (await run().then(
      () => new Error('resolved'),
      (e: unknown) => e,
    )) as Error;
    expect(error.message).toMatch(/^mermaid-kit: Timeout 15000ms exceeded/);
    expect(error.message).toMatch(/Errors on \/blog\/a\/ while drawing:\nmermaid is not defined/);
  });

  it('fails when an icon pack fails to load, so no image shows placeholder icons', async () => {
    const { chromium } = fakeChromium([A], {
      console: [['error', '[mermaid-kit] Icon pack "logos" failed to load from /logos.json.']],
    });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    await expect(run()).rejects.toThrow(
      /errors on \/blog\/a\/ while drawing feed images:\n\[mermaid-kit\] Icon pack "logos"/,
    );
  });

  it('ignores other console messages', async () => {
    const { chromium } = fakeChromium([A], {
      console: [
        ['error', 'something unrelated'],
        ['warning', '[mermaid-kit] Icon pack "x" is a warning, not an error'],
      ],
    });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
  });

  it('closes the server when Chromium will not start', async () => {
    const servers = watchServers();
    const { chromium } = fakeChromium([A], { launch: 'reject' });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    await expect(run()).rejects.toThrow(/would not start/);
    expect(servers).toHaveLength(1);
    expect(servers[0]!.listening).toBe(false);
  });

  it('closes the server, and keeps the images, when the browser will not close', async () => {
    const servers = watchServers();
    const { chromium } = fakeChromium([A], { close: 'reject' });
    vi.mocked(findChromium).mockResolvedValue(chromium);
    record('https://x.test/blog/a/', A);
    expect(await run()).toEqual({ rendered: 1, reused: 0 });
    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/would not close/));
    expect(servers).toHaveLength(1);
    expect(servers[0]!.listening).toBe(false);
  });

  it('rejects when Chromium is missing but the feed links to images', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    record('https://x.test/blog/a/', A);
    await expect(run()).rejects.toThrow(/Chromium/);
  });
});
