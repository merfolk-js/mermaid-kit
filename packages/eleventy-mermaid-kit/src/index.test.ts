import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
// @ts-expect-error Eleventy 3 has no types.
import Eleventy, { HtmlBasePlugin } from '@11ty/eleventy';
import { roseTeal } from '@merfolk-js/mermaid-kit/palettes';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import mermaidKit from './index.js';
import type { EleventyConfig, EleventyKitOptions } from './index.js';

// Each test runs a real Eleventy build, on templates given in its config.

const FENCE = '```mermaid caption="Login flow"\nflowchart LR\n  A --> B\n```\n';
const LAYOUT = '<html><head><title>x</title></head><body>{{ content }}</body></html>';
const TAGS =
  '<link rel="stylesheet" href="/_mermaid-kit/styles.css">\n' +
  '<script type="module" src="/_mermaid-kit/main.js"></script>\n';

/** What a site's own highlighter does to the source before it wraps it. */
const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

let root: string;
beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'eleventy-mermaid-kit-test-'));
  mkdirSync(join(root, 'src'));
  // The plugin's state folder too, which is removed when the process exits: a test worker is killed.
  process.env.TMPDIR = root;
  // Eleventy looks for a site's files from the working directory.
  process.chdir(root);
});
const cwd = process.cwd();
afterAll(() => {
  process.chdir(cwd);
  rmSync(root, { recursive: true, force: true });
});

/** Eleventy keeps a layout by its name for the life of the process, so each site names its own. */
let sites = 0;

interface Site {
  options?: EleventyKitOptions;
  templates?: Record<string, string>;
  layout?: string;
  pathPrefix?: string;
  setup?: (config: any) => void;
  /** Run after the plugin is added. */
  after?: (config: any) => void;
  dryRun?: boolean;
}

function eleventy(
  { options, templates, layout, pathPrefix, setup, after, dryRun = false }: Site,
  output = 'out',
) {
  const base = `base-${sites++}.liquid`;
  return new Eleventy('src', output, {
    quietMode: true,
    dryRun,
    configPath: null,
    ...(pathPrefix ? { pathPrefix } : {}),
    config(config: any) {
      config.addTemplate(`_includes/${base}`, layout ?? LAYOUT);
      for (const [name, content] of Object.entries(templates ?? { 'post.md': FENCE })) {
        config.addTemplate(name, content, name.endsWith('.md') ? { layout: base } : {});
      }
      setup?.(config);
      config.addPlugin(mermaidKit, options);
      if (after) config.addPlugin(after);
    },
  } as object);
}

/** The pages a build gives, by URL. Nothing is written. */
async function render(site: Site): Promise<Record<string, string>> {
  const pages = (await eleventy(site).toJSON()) as { url: string; content: string }[];
  return Object.fromEntries(pages.map(({ url, content }) => [url, content]));
}

/** What the plugin does when it is added, without a build. */
const add = (options: EleventyKitOptions) => () => {
  const noop = () => {};
  mermaidKit(
    {
      amendLibrary: noop,
      addTransform: noop,
      addShortcode: noop,
      addAsyncFilter: noop,
      on: noop,
      getFilter: noop,
    } as unknown as EleventyConfig,
    options,
  );
};

describe('the figure', () => {
  it('comes from a fence, with the caption, Enlarge button and source view', async () => {
    const html = (await render({}))['/post/']!;
    expect(html).toContain('<div class="mermaid-figure">');
    expect(html).toContain('data-diagram="flowchart LR\n  A --> B"');
    expect(html).toContain('mermaid-enlarge');
    expect(html).toContain('<code class="language-mermaid">');
    expect(html).toContain('Login flow');
  });

  it('follows the options', async () => {
    const html = (
      await render({
        options: { captions: false, sourceView: 'plain', figureClass: 'wide card', langs: ['mmd'] },
        templates: { 'post.md': `${FENCE.replace('mermaid', 'mmd')}\n${FENCE}` },
      })
    )['/post/']!;
    expect(html.match(/<div class="mermaid-figure wide card">/g)).toHaveLength(1);
    expect(html).not.toContain('mermaid-caption');
    // The fence in `mermaid` is a code block; the source view has no language.
    expect(html.match(/<code class="language-mermaid">/g)).toHaveLength(1);
  });

  it('leaves a fence with code a code block, and loads nothing for it', async () => {
    const pages = await render({
      templates: { 'post.md': FENCE.replace('mermaid', 'mermaid code') },
    });
    const html = pages['/post/']!;
    expect(html).not.toContain('mermaid-figure');
    expect(html).toContain('<code class="language-mermaid">flowchart LR');
    expect(html).not.toContain('_mermaid-kit');
  });

  it("with fences: 'marked', draws only a fence with diagram", async () => {
    const html = (
      await render({
        options: { fences: 'marked' },
        templates: { 'post.md': `${FENCE}\n${FENCE.replace('mermaid', 'mermaid diagram')}` },
      })
    )['/post/']!;
    expect(html.match(/<div class="mermaid-figure">/g)).toHaveLength(1);
    // The fence left as code, and the drawn one's source view.
    expect(html.match(/<code class="language-mermaid">/g)).toHaveLength(2);
  });

  it('throws on a fences option that is not a mode', () => {
    expect(add({ fences: 'some' as never })).toThrow(/fences must be/);
  });

  it('has no source view without the lightbox, whose button shows it', async () => {
    const html = (await render({ options: { lightbox: false } }))['/post/']!;
    expect(html).toContain('mermaid-figure');
    expect(html).not.toContain('mermaid-enlarge');
    expect(html).not.toContain('mermaid-source');
  });

  it("highlights the source view with the site's highlighter", async () => {
    const html = (
      await render({
        setup: (config) =>
          config.addMarkdownHighlighter(
            (source: string, lang: string) =>
              `<pre class="mine-${lang}">${escapeHtml(source)}</pre>`,
          ),
      })
    )['/post/']!;
    expect(html).toContain('<div class="mermaid-source" hidden><pre class="mine-mermaid">');
  });
});

describe('bad options', () => {
  it.each<[RegExp, object]>([
    [/darkSelector/, { darkSelector: '.dark body' }],
    [/palette/, { palette: 'nope' }],
    [/inject must be a boolean/, { inject: { runtime: false } }],
    [/assetsPath/, { assetsPath: '../kit/' }],
    [/onUnavailable/, { feed: { onUnavailable: 'ignore' } }],
    // Given in a plain JavaScript config, by a site that comes from the Astro integration.
    [/does not support validate/, { validate: 'mermaid-lint' }],
  ])('throws %s when the plugin is added', (message, options) => {
    expect(add(options as EleventyKitOptions)).toThrow(message);
  });
});

describe('the tags', () => {
  it('go on a page with a diagram and on no other', async () => {
    const pages = await render({ templates: { 'post.md': FENCE, 'plain.md': 'No diagram.' } });
    expect(pages['/post/']).toContain(`<title>x</title>${TAGS}</head>`);
    expect(pages['/plain/']).not.toContain('_mermaid-kit');
  });

  it('go on HTML output only', async () => {
    const pages = await render({
      templates: { 'post.txt.liquid': '<div class="mermaid-figure"></div>' },
      setup: (config) => config.addGlobalData('permalink', () => '/post.txt'),
    });
    expect(pages['/post.txt']).toBe('<div class="mermaid-figure"></div>');
  });

  it('name assetsPath, under the pathPrefix', async () => {
    const html = (await render({ pathPrefix: '/docs/', options: { assetsPath: '/js/kit' } }))[
      '/post/'
    ]!;
    expect(html).toContain('href="/docs/js/kit/styles.css"');
    expect(html).toContain('src="/docs/js/kit/main.js"');
  });

  it("get the pathPrefix once with Eleventy's HTML base plugin", async () => {
    const setup = (config: any) => config.addPlugin(HtmlBasePlugin);
    const html = (await render({ pathPrefix: '/docs/', setup }))['/post/']!;
    expect(html).toContain('src="/docs/_mermaid-kit/main.js"');
  });
});

describe('the mermaidKitAssets shortcode', () => {
  const layout = '<html><head>{% mermaidKitAssets %}</head><body>{{ content }}</body></html>';

  it('gives the tags with inject: false, where nothing else adds them', async () => {
    const options = { inject: false };
    expect((await render({ options }))['/post/']).not.toContain('_mermaid-kit');
    expect((await render({ options, layout }))['/post/']).toContain(`<head>${TAGS}</head>`);
  });

  it('does not double the injected tags', async () => {
    const html = (await render({ layout }))['/post/']!;
    expect(html.match(/main\.js/g)).toHaveLength(1);
  });

  it.each([
    ['', undefined],
    [" with Eleventy's HTML base plugin", (config: any) => config.addPlugin(HtmlBasePlugin)],
  ])('puts the pathPrefix on once%s', async (_name, setup) => {
    const html = (
      await render({
        options: { inject: false },
        layout,
        pathPrefix: '/docs/',
        ...(setup ? { setup } : {}),
      })
    )['/post/']!;
    expect(html).toContain('href="/docs/_mermaid-kit/styles.css"');
    expect(html).toContain('src="/docs/_mermaid-kit/main.js"');
  });
});

describe('the mermaidFeed filter', () => {
  const feed = {
    'post.md': FENCE,
    'feed.njk':
      '{% for post in collections.all %}{% if post.url == "/post/" %}' +
      '{{ post.content | mermaidFeed("https://x.test/docs/post/") | safe }}' +
      '{% endif %}{% endfor %}',
  };

  it("swaps each figure for the output feed.mode names, under the post's URL", async () => {
    const pages = await render({ templates: feed, options: { feed: { mode: 'link' } } });
    expect(pages['/feed/']).toBe('<p><a href="https://x.test/docs/post/">A flowchart</a></p>\n');
  });

  it('gives the source with feed: false', async () => {
    const pages = await render({ templates: feed, options: { feed: false } });
    expect(pages['/feed/']).toContain('<pre><code class="language-mermaid">flowchart LR');
    expect(pages['/feed/']).not.toContain('mermaid-figure');
  });

  it('says what it needs when the content is missing', async () => {
    const templates = { 'feed.liquid': '{{ nothing | mermaidFeed: "https://x.test/" }}' };
    await expect(render({ templates })).rejects.toThrow(
      expect.objectContaining({
        originalError: expect.objectContaining({
          message: expect.stringContaining('the mermaidFeed filter needs'),
        }),
      }),
    );
  });

  it('drops the tags also when a transform after the plugin rewrote them', async () => {
    const pages = await render({
      templates: {
        ...feed,
        'feed.njk': feed['feed.njk'].replace('| mermaidFeed', '| renderTransforms(post.page) $&'),
      },
      options: { feed: { mode: 'link' } },
      after: (config) =>
        config.addTransform('minify', (html: string) =>
          html.replace(/ (rel|href|type|src)="([^"]*)"/g, ' $1=$2'),
        ),
    });
    expect(pages['/post/']).toContain('src=/_mermaid-kit/main.js');
    // The feed page goes through the site's transform too.
    expect(pages['/feed/']).toBe('<p><a href=https://x.test/docs/post/>A flowchart</a></p>\n');
  });

  it("drops the page's tags from content that went through the site's transforms", async () => {
    const pages = await render({
      templates: {
        ...feed,
        'feed.njk': feed['feed.njk'].replace('| mermaidFeed', '| renderTransforms(post.page) $&'),
      },
      options: { feed: { mode: 'link' } },
    });
    expect(pages['/feed/']).toBe('<p><a href="https://x.test/docs/post/">A flowchart</a></p>\n');
  });
});

describe('the assets', () => {
  it('are written under assetsPath: the stylesheet with the palette, and the runtime', async () => {
    const options: EleventyKitOptions = {
      palette: 'rose-teal',
      darkSelector: 'html.dark',
      assetsPath: '/js/kit/',
    };
    await eleventy({ options }, 'assets').write();
    const dir = join(root, 'assets/js/kit');

    const css = readFileSync(join(dir, 'styles.css'), 'utf8');
    expect(css).toContain('.mermaid-enlarge');
    expect(css).toContain(`:root{--mermaid-page:${roseTeal.light.page}`);
    expect(css).toMatch(/html\.dark\{--mermaid-page:/);

    const js = readFileSync(join(dir, 'main.js'), 'utf8');
    expect(js).toContain('html.dark');
    // Mermaid is in chunks the entry imports on demand.
    expect(statSync(join(dir, 'main.js')).size).toBeLessThan(20_000);
    expect(js).toMatch(/import\("\.\/mermaid-kit-chunks\/[^"]+\.js"\)/);
  }, 30_000);

  it("have none of the lightbox's rules with lightbox: false", async () => {
    await eleventy({ options: { lightbox: false } }, 'no-lightbox').write();
    const css = readFileSync(join(root, 'no-lightbox/_mermaid-kit/styles.css'), 'utf8');
    expect(css).toContain('pre.mermaid {');
    expect(css).toContain(':root{--mermaid-page:');
    expect(css).not.toMatch(/\.mermaid-(?:lightbox|enlarge|source)/);
  }, 30_000);

  it('leave out the styles of zoom and the source panel when they are off', async () => {
    const css = async (options: EleventyKitOptions, site: string) => {
      await eleventy({ options }, site).write();
      return readFileSync(join(root, site, '_mermaid-kit/styles.css'), 'utf8');
    };
    expect(await css({}, 'zoom')).toContain('.mermaid-lightbox-zoom > button');
    expect(await css({ zoom: false }, 'no-zoom')).not.toContain('.mermaid-lightbox-zoom > button');
    expect(await css({}, 'panel')).toContain('.mermaid-lightbox-source-panel {');
    expect(await css({ sourcePanel: false }, 'no-panel')).not.toContain(
      '.mermaid-lightbox-source-',
    );
  }, 30_000);

  it('replace the chunks of an earlier version, and leave files of the site', async () => {
    const dir = join(root, 'upgrade/assets');
    const chunks = join(dir, 'mermaid-kit-chunks');
    const options: EleventyKitOptions = { assetsPath: '/assets/' };
    await eleventy({ options }, 'upgrade').write();
    const written = readdirSync(chunks).sort();
    expect(written.length).toBeGreaterThan(10);

    writeFileSync(join(chunks, 'old-ABCDEFGH.js'), '');
    mkdirSync(join(dir, 'chunks'));
    writeFileSync(join(dir, 'chunks/site-ABCDEFGH.js'), '');
    await eleventy({ options }, 'upgrade').write();
    expect(readdirSync(chunks).sort()).toEqual(written);
    expect(readdirSync(join(dir, 'chunks'))).toEqual(['site-ABCDEFGH.js']);
  }, 30_000);

  it('are not written by a dry run, which draws no feed images either', async () => {
    const templates = {
      'post.md': FENCE,
      'feed.liquid':
        '{% for post in collections.all %}{% if post.url == "/post/" %}' +
        '{{ post.content | mermaidFeed: "https://x.test/post/" }}{% endif %}{% endfor %}',
    };
    await eleventy({ templates, dryRun: true }, 'dry').write();
    expect(existsSync(join(root, 'dry'))).toBe(false);
  });

  it('are not written by a build that writes no files', async () => {
    await eleventy({}, 'json').toJSON();
    expect(existsSync(join(root, 'json'))).toBe(false);
  });
});
