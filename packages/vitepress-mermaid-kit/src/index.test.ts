import { createMarkdownRenderer, disposeMdItInstance, mergeConfig } from 'vitepress';
import type { MarkdownRenderer, Plugin, UserConfig } from 'vitepress';
import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from 'vitepress/package.json' with { type: 'json' };
import { withMermaidKit } from './index.js';
import type { VitePressKitOptions } from './index.js';

const FLOWCHART = '```mermaid\nflowchart LR\n  A --> B\n```\n';

/** VitePress's own renderer, with all of its plugins, for a site's config. */
const renderer = (config: UserConfig): Promise<MarkdownRenderer> =>
  createMarkdownRenderer(import.meta.dirname, config.markdown);

const isVitePress2 = manifest.version.startsWith('2.');

/** What VitePress makes of a page. VitePress 2's renderer is asynchronous. */
const toHtml = async (md: MarkdownRenderer, markdown: string): Promise<string> =>
  'renderAsync' in md
    ? (md.renderAsync as (markdown: string) => Promise<string>)(markdown)
    : md.render(markdown);

const render = async (markdown: string, options?: VitePressKitOptions): Promise<string> =>
  toHtml(await renderer(withMermaidKit({}, options)), markdown);

// VitePress keeps one renderer for the process.
afterEach(() => disposeMdItInstance());

describe("withMermaidKit, in VitePress's Markdown renderer", () => {
  it('turns a mermaid fence into the figure, with v-pre on the figure and the caption', async () => {
    const html = await render(FLOWCHART);
    expect(html).toMatch(/^<div class="mermaid-figure" v-pre="">/);
    expect(html).toContain('data-diagram="flowchart LR\n  A --> B"');
    expect(html).toContain('<p class="mermaid-caption" v-pre="">');
    // Not in the frame VitePress puts around a code block.
    expect(html).not.toContain('class="copy"');
  });

  it("highlights the source view with VitePress's highlighter", async () => {
    const html = await render(FLOWCHART);
    const view = html.slice(html.indexOf('class="mermaid-source"'));
    expect(view).toMatch(/<pre class="shiki /);
    // The keyword has a colour of its own: Shiki's own Mermaid grammar colours only a fence inside
    // Markdown.
    expect(view).toMatch(/<span style="--shiki-light:[^"]*">flowchart<\/span>/);
  });

  it('leaves every other fence to VitePress', async () => {
    const html = await render('```js\nconst a = 1;\n```\n');
    expect(html).toMatch(/^<div class="language-js(?: vp-adaptive-theme)?"(?: dir="ltr")?><button/);
    expect(html).not.toContain('mermaid');
  });

  it('passes the figure options on', async () => {
    const html = await render('```mmd\nflowchart LR\n```\n', {
      langs: ['mmd'],
      figureClass: ' wide  tall ',
      captions: { mermaid: false },
      sourceView: 'plain',
    });
    expect(html).toContain('<div class="mermaid-figure wide tall" v-pre="">');
    expect(html).toMatch(/>A <a [^>]*><code>flowchart<\/code>/);
    expect(html).toContain('<pre><code>flowchart LR</code></pre>');
  });

  it('leaves a fence with code to VitePress, without the word', async () => {
    const html = await render(FLOWCHART.replace('mermaid', 'mermaid code'));
    expect(html).toMatch(
      /^<div class="language-mermaid(?: vp-adaptive-theme)?"(?: dir="ltr")?><button/,
    );
    expect(html).toContain('<span class="lang">mermaid</span>');
    expect(html).not.toContain('mermaid-figure');
  });

  it("with fences: 'marked', draws only a fence with diagram", async () => {
    const html = await render(`${FLOWCHART}\n${FLOWCHART.replace('mermaid', 'mermaid diagram')}`, {
      fences: 'marked',
    });
    expect(html.match(/<div class="mermaid-figure"/g)).toHaveLength(1);
    expect(html).toMatch(
      /^<div class="language-mermaid(?: vp-adaptive-theme)?"(?: dir="ltr")?><button/,
    );
  });

  it('throws on a fences option that is not a mode, when VitePress makes its renderer', async () => {
    await expect(render(FLOWCHART, { fences: 'some' as never })).rejects.toThrow(
      /fences must be 'all' or 'marked'/,
    );
  });

  it('leaves out the Enlarge button and the source view without the lightbox', async () => {
    const html = await render(FLOWCHART, { lightbox: false });
    expect(html).toContain('mermaid-figure');
    expect(html).not.toContain('<button');
    expect(html).not.toContain('mermaid-source');
  });
});

describe("withMermaidKit, on the site's config", () => {
  it('returns a new config and keeps everything in the one it is given', () => {
    const plugin: Plugin = { name: 'own' };
    const config = {
      title: 'Docs',
      markdown: { lineNumbers: true },
      vite: { plugins: [plugin], build: { minify: false } },
    } satisfies UserConfig;
    const result = withMermaidKit(config);
    expect(result).toMatchObject({
      title: 'Docs',
      markdown: { lineNumbers: true },
      vite: { build: { minify: false } },
    });
    expect(result.vite.plugins[0]).toBe(plugin);
    expect(result.vite.plugins).toHaveLength(2);
    expect(config.vite.plugins).toEqual([plugin]);
    expect(config.markdown).toEqual({ lineNumbers: true });
  });

  it("keeps the site's languages, and lets its own Mermaid grammar win", async () => {
    const patterns = [{ match: 'LR', name: 'keyword' }];
    const mermaid = { name: 'mermaid', scopeName: 'source.own', patterns, repository: {} };
    const md = await renderer(withMermaidKit({ markdown: { languages: [mermaid] } }));
    expect(await toHtml(md, FLOWCHART)).toMatch(
      /">flowchart <\/span><span style="[^"]*">LR<\/span>/,
    );
  });

  it("runs the site's own markdown.config first, so its fence rule cannot replace the kit's", async () => {
    const own = vi.fn((md: MarkdownRenderer) => {
      md.renderer.rules.fence = () => '<p>own fence</p>\n';
    });
    const md = await renderer(withMermaidKit({ markdown: { config: own } }));
    expect(own).toHaveBeenCalledTimes(1);
    expect(await toHtml(md, '```js\n```\n')).toBe('<p>own fence</p>\n');
    expect(await toHtml(md, FLOWCHART)).toContain('mermaid-figure');
  });

  // VitePress 1 does not wait for one, so the kit's plugin cannot either.
  it.runIf(isVitePress2)('waits for a markdown.config that is asynchronous', async () => {
    const own = async (md: MarkdownRenderer) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      md.renderer.rules.fence = () => '<p>own fence</p>\n';
    };
    const md = await renderer(withMermaidKit({ markdown: { config: own } }));
    expect(await toHtml(md, '```js\n```\n')).toBe('<p>own fence</p>\n');
    expect(await toHtml(md, FLOWCHART)).toContain('mermaid-figure');
  });

  it("runs both the site's own markdown.config and an inherited one only where VitePress does", async () => {
    const calls: string[] = [];
    const setup = (name: string): UserConfig => ({
      markdown: { config: () => void calls.push(name) },
    });
    const config = withMermaidKit<UserConfig>({ extends: setup('inherited'), ...setup('own') });
    const base = await (config.extends as () => Promise<UserConfig>)();
    await renderer(mergeConfig(base, config));
    expect(calls).toEqual(isVitePress2 ? ['inherited', 'own'] : ['own']);
  });

  it('keeps a markdown.config the site inherits through `extends`', async () => {
    const inherited = vi.fn();
    const grandparent: UserConfig = { markdown: { config: inherited } };
    const config = withMermaidKit<UserConfig>({ extends: () => ({ extends: grandparent }) });
    // What VitePress does with `extends`: the site's own keys replace the inherited ones.
    const base = await (config.extends as () => Promise<UserConfig>)();
    const md = await renderer(mergeConfig(mergeConfig(grandparent, base), config));
    expect(inherited).toHaveBeenCalledExactlyOnceWith(md);
    expect(await toHtml(md, FLOWCHART)).toContain('mermaid-figure');
  });

  it('fails when the config loads on an option the kit cannot use', () => {
    expect(() => withMermaidKit({}, { darkSelector: 'html .dark' })).toThrow(/darkSelector/);
  });
});
