import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Element } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { h } from 'hastscript';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveOptions } from '../options.js';
import type { MermaidKitOptions } from '../options.js';
import { STATE_ENV, initState, readState } from '../state.js';
import { findChromium } from './chromium.js';
import { diagramImagePath } from './image-path.js';
import { resetWarnings } from '../warnings.js';
import * as feed from './index.js';
import { feedFigure, feedHtml, feedImagePath } from './index.js';

vi.mock('./chromium.js', () => ({ findChromium: vi.fn() }));

const URL_ = 'https://x.test/docs/blog/a/';
const SOURCE = 'flowchart LR\n  A["<b>x</b> & </pre>"] --> B';
const ESCAPED = 'flowchart LR\n  A["&#x3C;b>x&#x3C;/b> &#x26; &#x3C;/pre>"] --> B';

let cacheRoot: string;
let previousState: string | undefined;
let resolved: ReturnType<typeof resolveOptions>;

function init(user: MermaidKitOptions = {}, base = '/docs/', command = 'build') {
  resolved = resolveOptions(user);
  initState(pathToFileURL(`${cacheRoot}/`), resolved, { base, command });
}

const manifestLines = () => {
  const file = join(cacheRoot, 'mermaid-kit', 'feed-manifest.jsonl');
  try {
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
};

/** The figure and caption as the Markdown adapters write them. */
function figureHtml(source = SOURCE, { caption = true } = {}): string {
  const figure = h('div', { className: ['mermaid-figure', 'not-prose'] }, [
    h('pre', { className: ['mermaid'], dataDiagram: source }, source),
    h('button', {
      type: 'button',
      className: ['mermaid-enlarge'],
      ariaHaspopup: 'dialog',
      ariaLabel: 'Enlarge flowchart',
    }),
    h('div', { className: ['mermaid-source'], hidden: true }, [h('pre', h('code', source))]),
  ]);
  const captionP = h('p', { className: ['mermaid-caption', 'not-prose'] }, [
    'A Mermaid ',
    h(
      'a',
      {
        href: 'https://mermaid.js.org/syntax/flowchart.html',
        target: '_blank',
        rel: 'noreferrer noopener',
      },
      [h('code', 'flowchart')],
    ),
  ]);
  return caption ? `${toHtml(figure)}\n${toHtml(captionP)}` : toHtml(figure);
}

const PLAIN_CAPTION =
  '<p>A Mermaid <a href="https://mermaid.js.org/syntax/flowchart.html" target="_blank" rel="noreferrer noopener"><code>flowchart</code></a></p>';

const imageSrc = (source = SOURCE, format: 'png' | 'svg' = 'png') =>
  `https://x.test/docs/${diagramImagePath(source, resolved, format)}`;

const imageP = (alt = 'A flowchart', source = SOURCE) =>
  `<p><a href="${URL_}"><img src="${imageSrc(source)}" alt="${alt}"></a></p>`;

const sourcePre = `<pre><code class="language-mermaid">${ESCAPED}</code></pre>`;

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  previousState = process.env[STATE_ENV];
  cacheRoot = mkdtempSync(join(tmpdir(), 'amk-feed-'));
  vi.mocked(findChromium).mockReset();
  vi.mocked(findChromium).mockResolvedValue({ launch: vi.fn() });
  resetWarnings();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  init();
});

afterEach(() => {
  warn.mockRestore();
  if (previousState === undefined) delete process.env[STATE_ENV];
  else process.env[STATE_ENV] = previousState;
  rmSync(cacheRoot, { recursive: true, force: true });
});

describe('feedHtml', () => {
  it('image: swaps the figure and its caption for a linked image', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_ });
    expect(out).toBe(imageP());
    expect(imageSrc()).toMatch(/^https:\/\/x\.test\/docs\/_mermaid\/[0-9a-f]{16}\.png$/);
    expect(out).not.toContain('width');
  });

  it('image: uses the svg format when asked', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_, format: 'svg' });
    expect(out).toContain(`src="${imageSrc(SOURCE, 'svg')}"`);
  });

  it('image: resolves the image against a site base of "/"', async () => {
    init({}, '/');
    const out = await feedHtml(figureHtml(), { url: 'https://x.test/blog/a/' });
    expect(out).toContain(`src="https://x.test/${diagramImagePath(SOURCE, resolved, 'png')}"`);
  });

  it('image: normalises a base without slashes', async () => {
    init({}, 'docs');
    const out = await feedHtml(figureHtml(), { url: URL_ });
    expect(out).toContain(`src="${imageSrc()}"`);
  });

  it('image: alt is the accessible text when the source has accTitle', async () => {
    const source = 'flowchart LR\n  accTitle: Build steps\n  accDescr: Lint then test\n  A --> B';
    const out = await feedHtml(figureHtml(source), { url: URL_ });
    expect(out).toBe(imageP('Build steps. Lint then test', source));
  });

  it.each([
    ['sequenceDiagram\n  A->>B: hi', 'A sequence diagram'],
    ['xychart-beta\n  bar [1, 2]', 'An XY chart'],
    ['journey\n  title x', 'A user journey'],
    ['kanban\n  todo', 'A kanban board'],
    ['madeUp\n  x', 'A diagram'],
  ])('image and link: the alt text names %j in words: %j', async (source, alt) => {
    expect(await feedHtml(figureHtml(source), { url: URL_ })).toBe(imageP(alt, source));
    expect(await feedHtml(figureHtml(source), { url: URL_, mode: 'link' })).toBe(
      `<p><a href="${URL_}">${alt}</a></p>`,
    );
  });

  it('image and link: a site caption table names the diagram', async () => {
    init({
      captions: { types: { kanban: { label: 'task board' }, roadmap: { label: 'Roadmap chart' } } },
    });
    for (const [source, alt] of [
      ['kanban\n  todo', 'A task board'],
      ['roadmap-beta\n  x', 'A Roadmap chart'],
    ]) {
      expect(await feedHtml(figureHtml(source), { url: URL_ })).toBe(imageP(alt, source));
      expect(await feedHtml(figureHtml(source), { url: URL_, mode: 'link' })).toBe(
        `<p><a href="${URL_}">${alt}</a></p>`,
      );
    }
  });

  it('image: a figure without a caption works', async () => {
    const out = await feedHtml(`<p>Hi</p>${figureHtml(SOURCE, { caption: false })}`, { url: URL_ });
    expect(out).toBe(`<p>Hi</p>${imageP()}`);
  });

  it('source: the escaped source, then the caption without its classes', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_, mode: 'source' });
    expect(out).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(findChromium).not.toHaveBeenCalled();
    expect(manifestLines()).toEqual([]);
  });

  it('source: a figure without a caption is just the source', async () => {
    const out = await feedHtml(figureHtml(SOURCE, { caption: false }), {
      url: URL_,
      mode: 'source',
    });
    expect(out).toBe(sourcePre);
  });

  it('image-and-source: the image, then the source in a collapsed details', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_, mode: 'image-and-source' });
    expect(out).toBe(`${imageP()}<details><summary>Diagram source</summary>${sourcePre}</details>`);
  });

  it('link: a link to the page, named by the alt text', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_, mode: 'link' });
    expect(out).toBe(`<p><a href="${URL_}">A flowchart</a></p>`);
    expect(findChromium).not.toHaveBeenCalled();
    expect(manifestLines()).toEqual([]);
  });

  it('takes the mode from the integration options when not given', async () => {
    init({ feed: { mode: 'link' } });
    expect(await feedHtml(figureHtml(), { url: URL_ })).toBe(
      `<p><a href="${URL_}">A flowchart</a></p>`,
    );
  });

  it('leaves everything outside figures as a parse and serialise round trip leaves it', async () => {
    const before =
      '<!-- note --><h2 id="x">Title &amp; more</h2>\n<p>See <a href="/rel">this</a> &lt;b&gt; <img src=a.png></p>\n<pre class="mermaid-like">x</pre>\n';
    const after =
      '\n<ul><li>one<li>two</ul><script>let a = 1 < 2;</script><p class="mermaid-caption">orphan</p>';
    const roundTrip = (html: string) => toHtml(fromHtml(html, { fragment: true }));
    const out = await feedHtml(`${before}${figureHtml()}${after}`, { url: URL_ });
    expect(out).toBe(`${roundTrip(before)}${imageP()}${roundTrip(after)}`);
    expect(await feedHtml(before + after, { url: URL_ })).toBe(roundTrip(before + after));
  });

  it('swaps figures nested inside other elements', async () => {
    const out = await feedHtml(`<blockquote>${figureHtml()}</blockquote>`, { url: URL_ });
    expect(out).toBe(`<blockquote>${imageP()}</blockquote>`);
  });

  it('records each image once per document', async () => {
    const other = 'sequenceDiagram\n  A->>B: hi';
    await feedHtml(`${figureHtml()}${figureHtml()}${figureHtml(other)}`, { url: URL_ });
    expect(manifestLines()).toEqual([
      { page: URL_, source: SOURCE, path: diagramImagePath(SOURCE, resolved, 'png') },
      { page: URL_, source: other, path: diagramImagePath(other, resolved, 'png') },
    ]);
  });

  it('does not check for Chromium when there are no figures', async () => {
    await feedHtml('<p>No diagrams</p>', { url: URL_ });
    expect(findChromium).not.toHaveBeenCalled();
  });

  it('feed: false gives source output for image mode, without a warning or images', async () => {
    init({ feed: false });
    const out = await feedHtml(figureHtml(), { url: URL_, mode: 'image' });
    expect(out).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(findChromium).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(manifestLines()).toEqual([]);
  });

  it('without Chromium: source output and exactly one warning across two calls', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    const first = await feedHtml(figureHtml(), { url: URL_ });
    const second = await feedHtml(figureHtml(), { url: URL_, mode: 'image-and-source' });
    expect(first).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(second).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/^\n\[mermaid-kit\] /);
    expect(String(warn.mock.calls[0]?.[0])).toContain('playwright install chromium');
    expect(manifestLines()).toEqual([]);
  });
});

describe("feed.onUnavailable: 'error'", () => {
  const MESSAGE =
    "mermaid-kit: feed images need Playwright's Chromium, and feed.onUnavailable is " +
    "'error'. Install it: pnpm exec playwright install chromium";

  beforeEach(() => {
    init({ feed: { onUnavailable: 'error' } });
  });

  it('carries the option in the state the helpers read', () => {
    expect(readState().options.feed).toMatchObject({ onUnavailable: 'error' });
  });

  it('without Chromium: feedHtml throws, with no warning and no image recorded', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    await expect(feedHtml(figureHtml(), { url: URL_ })).rejects.toThrow(MESSAGE);
    expect(warn).not.toHaveBeenCalled();
    expect(manifestLines()).toEqual([]);
  });

  it('without Chromium: throws on every call, not only the first', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    await expect(feedHtml(figureHtml(), { url: URL_ })).rejects.toThrow(MESSAGE);
    await expect(feedHtml(figureHtml(), { url: URL_ })).rejects.toThrow(MESSAGE);
  });

  it('without Chromium: feedFigure throws too', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    const figure = fromHtml(figureHtml(SOURCE, { caption: false }), { fragment: true })
      .children[0] as Element;
    await expect(feedFigure(figure, { url: URL_ })).rejects.toThrow(MESSAGE);
  });

  it.each(['image', 'image-and-source'] as const)(
    'without Chromium: throws for a call that asks for %s over a site mode of source',
    async (mode) => {
      init({ feed: { mode: 'source', onUnavailable: 'error' } });
      vi.mocked(findChromium).mockResolvedValue(null);
      await expect(feedHtml(figureHtml(), { url: URL_, mode })).rejects.toThrow(MESSAGE);
    },
  );

  it.each(['source', 'link'] as const)(
    'without Chromium: %s mode needs no image, so it does not throw or check',
    async (mode) => {
      vi.mocked(findChromium).mockResolvedValue(null);
      await expect(feedHtml(figureHtml(), { url: URL_, mode })).resolves.toBeTypeOf('string');
      expect(findChromium).not.toHaveBeenCalled();
    },
  );

  it('without Chromium: a document with no figures does not throw', async () => {
    vi.mocked(findChromium).mockResolvedValue(null);
    await expect(feedHtml('<p>x</p>', { url: URL_ })).resolves.toBe('<p>x</p>');
  });

  it('with Chromium: images as usual', async () => {
    expect(await feedHtml(figureHtml(), { url: URL_ })).toBe(imageP());
    expect(manifestLines()).toHaveLength(1);
  });

  it('astro build: the state carries the command, and the helper throws', async () => {
    init({ feed: { onUnavailable: 'error' } }, '/docs/', 'build');
    expect(readState().command).toBe('build');
    vi.mocked(findChromium).mockResolvedValue(null);
    await expect(feedHtml(figureHtml(), { url: URL_ })).rejects.toThrow(MESSAGE);
  });

  it('astro dev without Chromium: source output and the single warning, as with source', async () => {
    init({ feed: { onUnavailable: 'error' } }, '/docs/', 'dev');
    expect(readState().command).toBe('dev');
    vi.mocked(findChromium).mockResolvedValue(null);
    const first = await feedHtml(figureHtml(), { url: URL_ });
    const second = await feedHtml(figureHtml(), { url: URL_, mode: 'image-and-source' });
    expect(first).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(second).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain('playwright install chromium');
    expect(manifestLines()).toEqual([]);
  });

  it('astro dev without Chromium: feedFigure falls back too', async () => {
    init({ feed: { onUnavailable: 'error' } }, '/docs/', 'dev');
    vi.mocked(findChromium).mockResolvedValue(null);
    const figure = fromHtml(figureHtml(SOURCE, { caption: false }), { fragment: true })
      .children[0] as Element;
    expect(toHtml(await feedFigure(figure, { url: URL_ }))).toBe(sourcePre);
  });

  it('astro dev with Chromium: images as usual', async () => {
    init({ feed: { onUnavailable: 'error' } }, '/docs/', 'dev');
    expect(await feedHtml(figureHtml(), { url: URL_ })).toBe(imageP());
  });

  it('a state file with no command throws, as a build does', async () => {
    initState(pathToFileURL(`${cacheRoot}/`), resolved, { base: '/docs/' });
    expect(readState().command).toBeUndefined();
    vi.mocked(findChromium).mockResolvedValue(null);
    await expect(feedHtml(figureHtml(), { url: URL_ })).rejects.toThrow(MESSAGE);
  });
});

describe("feed.onUnavailable: 'source'", () => {
  it('without Chromium: the same source output and single warning as the default', async () => {
    init({ feed: { onUnavailable: 'source' } });
    vi.mocked(findChromium).mockResolvedValue(null);
    expect(await feedHtml(figureHtml(), { url: URL_ })).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(await feedHtml(figureHtml(), { url: URL_ })).toBe(`${sourcePre}${PLAIN_CAPTION}`);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('the feed entry', () => {
  it('exports feedImagePath and no internal or test helpers', () => {
    expect(Object.keys(feed).sort()).toEqual(['feedFigure', 'feedHtml', 'feedImagePath']);
  });
});

describe('feedImagePath', () => {
  it('is the path the feed links to, under the base, without the origin', async () => {
    const out = await feedHtml(figureHtml(), { url: URL_ });
    const src = /src="([^"]+)"/.exec(out)![1]!;
    expect(feedImagePath(SOURCE)).toBe(new URL(src).pathname);
    expect(feedImagePath(SOURCE)).toMatch(/^\/docs\/_mermaid\/[0-9a-f]{16}\.png$/);
  });

  it('uses the site root when the base is "/"', () => {
    init({}, '/');
    expect(feedImagePath(SOURCE)).toBe(`/${diagramImagePath(SOURCE, resolved, 'png')}`);
  });

  it('takes the format from the integration options, or from the call', async () => {
    init({ feed: { format: 'svg' } });
    expect(feedImagePath(SOURCE)).toMatch(/\.svg$/);
    expect(feedImagePath(SOURCE, { format: 'png' })).toMatch(/\.png$/);
    const out = await feedHtml(figureHtml(), { url: URL_, format: 'png' });
    expect(out).toContain(`src="https://x.test${feedImagePath(SOURCE, { format: 'png' })}"`);
  });

  it('throws with feed: false, as no feed image is ever drawn', () => {
    init({ feed: false });
    expect(() => feedImagePath(SOURCE)).toThrow(
      'mermaid-kit: feedImagePath needs feed images on (feed is false)',
    );
  });

  it('changes with the palette, as the image does', () => {
    const neutral = feedImagePath(SOURCE);
    init({ palette: 'rose-teal' });
    expect(feedImagePath(SOURCE)).not.toBe(neutral);
  });

  it('throws without the build state, like the other feed helpers', () => {
    delete process.env[STATE_ENV];
    expect(() => feedImagePath(SOURCE)).toThrow("the kit's build-time state was not found");
  });
});

describe('the post url', () => {
  it.each([
    ['a relative url', '/blog/a/'],
    ['a missing url', undefined],
  ])('rejects %s with a message naming it', async (_name, url) => {
    await expect(feedHtml(figureHtml(), { url } as never)).rejects.toThrow(
      `mermaid-kit: feed helpers need an absolute "url" for the post (got "${url}")`,
    );
    const figure = fromHtml(figureHtml(), { fragment: true }).children[0] as Element;
    await expect(feedFigure(figure, { url } as never)).rejects.toThrow(
      'mermaid-kit: feed helpers need an absolute "url"',
    );
  });
});

describe('feedFigure', () => {
  const figureElement = () =>
    fromHtml(figureHtml(SOURCE, { caption: false }), { fragment: true }).children[0] as Element;

  it('swaps one figure element', async () => {
    const out = await feedFigure(figureElement(), { url: URL_ });
    expect(toHtml({ type: 'root', children: out })).toBe(imageP());
    expect(manifestLines()).toEqual([
      { page: URL_, source: SOURCE, path: diagramImagePath(SOURCE, resolved, 'png') },
    ]);
  });

  it('gives the source for source mode', async () => {
    const out = await feedFigure(figureElement(), { url: URL_, mode: 'source' });
    expect(toHtml({ type: 'root', children: out })).toBe(sourcePre);
  });
});
