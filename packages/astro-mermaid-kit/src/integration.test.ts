import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/mermaid-kit/grammar';
import { STATE_ENV, isResolvedWording } from '@merfolk-js/mermaid-kit/internal/build';
import type { CaptionWording, MermaidKitOptions } from '@merfolk-js/mermaid-kit/internal/build';
import { remarkMermaid } from '@merfolk-js/mermaid-kit/remark';
import type { Code, Root } from 'mdast';
import type { MdastPluginDefinition, MdastPluginEntry, PluginFactoryContext } from 'satteri';
import { VFile } from 'vfile';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXPRESSIVE_CODE_STUB } from './expressive-code.js';
import type { ExpressiveCodeModulePlugin } from './expressive-code.js';
import { mermaidKit } from './integration.js';
import { resolveMermaidConfig } from './index.js';

let cacheRoot: string;
let previous: string | undefined;

beforeEach(() => {
  previous = process.env[STATE_ENV];
  cacheRoot = mkdtempSync(join(tmpdir(), 'amk-integration-'));
});

afterEach(() => {
  if (previous === undefined) delete process.env[STATE_ENV];
  else process.env[STATE_ENV] = previous;
  rmSync(cacheRoot, { recursive: true, force: true });
  vi.doUnmock('@mermaid-lint/core');
  vi.resetModules();
});

interface FakeSite {
  processor?: { name: string; options: Record<string, unknown[] | undefined> };
  integrations?: string[];
  syntaxHighlight?: unknown;
  command?: 'build' | 'dev';
}

/** Calls the `astro:config:setup` hook with a fake site and records what it did. */
async function setup(options: MermaidKitOptions = {}, site: FakeSite = {}) {
  const processor = site.processor ?? { name: 'satteri', options: { mdastPlugins: [] } };
  const config = {
    base: '/',
    root: pathToFileURL(`${cacheRoot}/`),
    cacheDir: pathToFileURL(`${cacheRoot}/`),
    compressHTML: true,
    integrations: (site.integrations ?? []).map((name) => ({ name, hooks: {} })),
    markdown: {
      processor,
      syntaxHighlight: site.syntaxHighlight ?? { type: 'shiki', excludeLangs: ['math'] },
      shikiConfig: { langs: [] },
    },
  };
  const updateConfig = vi.fn();
  const injectScript = vi.fn();
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
  const integration = mermaidKit(options);
  await integration.hooks['astro:config:setup']!({
    config,
    command: site.command ?? 'build',
    updateConfig,
    injectScript,
    logger,
  } as never);
  return { config, processor, updateConfig, injectScript, logger, integration };
}

/** The Sätteri plugin definition behind an entry the kit added. */
function satteriDefinition(entry: unknown): MdastPluginDefinition {
  const factory = entry as MdastPluginEntry;
  return typeof factory === 'function'
    ? (factory as (ctx: PluginFactoryContext) => MdastPluginDefinition)({} as PluginFactoryContext)
    : (factory as MdastPluginDefinition);
}

describe('registering the Markdown plugin', () => {
  it('puts the Sätteri plugin first in mdastPlugins', async () => {
    const other = { name: 'other-plugin' };
    const processor = { name: 'satteri', options: { mdastPlugins: [other] } };
    await setup({}, { processor });
    expect(processor.options.mdastPlugins).toHaveLength(2);
    expect(satteriDefinition(processor.options.mdastPlugins[0]).name).toBe('mermaid-kit');
    expect(processor.options.mdastPlugins[1]).toBe(other);
  });

  it('puts the remark plugin first in remarkPlugins', async () => {
    const other = () => undefined;
    const processor = { name: 'unified', options: { remarkPlugins: [other] } };
    await setup({}, { processor });
    const [entry] = processor.options.remarkPlugins as unknown[];
    expect(Array.isArray(entry) ? entry[0] : entry).toBe(remarkMermaid);
    expect(processor.options.remarkPlugins[1]).toBe(other);
  });

  it('creates a missing plugin list on the existing options object', async () => {
    const options: Record<string, unknown[] | undefined> = {};
    const processor = { name: 'satteri', options };
    await setup({}, { processor });
    expect(processor.options).toBe(options);
    expect(options.mdastPlugins).toHaveLength(1);
  });

  it('adds neither plugin with autoRegister: false', async () => {
    const satteri = { name: 'satteri', options: { mdastPlugins: [] } };
    await setup({ autoRegister: false }, { processor: satteri });
    expect(satteri.options.mdastPlugins).toEqual([]);
    const unified = { name: 'unified', options: { remarkPlugins: [] } };
    await setup({ autoRegister: false }, { processor: unified });
    expect(unified.options.remarkPlugins).toEqual([]);
  });

  it('logs an error naming the manual exports for an unknown processor', async () => {
    const { logger } = await setup({}, { processor: { name: 'other', options: {} } });
    expect(logger.error).toHaveBeenCalledTimes(1);
    const message = String(logger.error.mock.calls[0]![0]);
    expect(message).toContain('@merfolk-js/astro-mermaid-kit/satteri');
    expect(message).toContain('@merfolk-js/astro-mermaid-kit/remark');
  });
});

describe('detecting the highlighter', () => {
  /** The options the kit passed to its remark plugin. */
  async function sourceViewFor(site: FakeSite, options: MermaidKitOptions = {}) {
    const processor = { name: 'unified', options: { remarkPlugins: [] as unknown[] } };
    const result = await setup(options, { ...site, processor });
    const [, pluginOptions] = processor.options.remarkPlugins[0] as [
      typeof remarkMermaid,
      Parameters<typeof remarkMermaid>[0],
    ];
    return { ...result, pluginOptions };
  }

  it.each(['astro-expressive-code', '@astrojs/starlight'])(
    'uses expressive-code when %s is an integration',
    async (name) => {
      const { pluginOptions, updateConfig } = await sourceViewFor({ integrations: [name] });
      expect(pluginOptions?.sourceView).toBe('expressive-code');
      expect(updateConfig).not.toHaveBeenCalledWith(
        expect.objectContaining({ markdown: expect.anything() }),
      );
    },
  );

  it('adds not-content under Starlight', async () => {
    const { pluginOptions } = await sourceViewFor({ integrations: ['@astrojs/starlight'] });
    expect(pluginOptions?.figureClasses).toContain('not-content');
  });

  it('uses none when syntaxHighlight is false', async () => {
    const { pluginOptions, updateConfig } = await sourceViewFor({ syntaxHighlight: false });
    expect(pluginOptions?.sourceView).toBe('plain');
    expect(updateConfig).not.toHaveBeenCalledWith(
      expect.objectContaining({ markdown: expect.anything() }),
    );
  });

  it('uses shiki otherwise and registers mermaidGrammar', async () => {
    const { pluginOptions, updateConfig } = await sourceViewFor({});
    expect(pluginOptions?.sourceView).toBe('shiki');
    expect(updateConfig).toHaveBeenCalledWith({
      markdown: { shikiConfig: { langs: [mermaidGrammar, mermaidInMarkdown] } },
    });
  });
});

describe('langs', () => {
  it('registers the grammar with the other fence languages as aliases on a Shiki site', async () => {
    const { updateConfig } = await setup({ langs: ['mermaid', 'mmd', 'diagram'] });
    expect(updateConfig).toHaveBeenCalledWith({
      markdown: {
        shikiConfig: {
          langs: [{ ...mermaidGrammar, aliases: ['mmd', 'diagram'] }, mermaidInMarkdown],
        },
      },
    });
  });

  it('hands langs to the Markdown plugin', async () => {
    const processor = { name: 'unified', options: { remarkPlugins: [] as unknown[] } };
    await setup({ langs: ['mmd'] }, { processor });
    const [, pluginOptions] = processor.options.remarkPlugins[0] as [unknown, { langs: string[] }];
    expect(pluginOptions.langs).toEqual(['mmd']);
  });

  it('throws on a bad list when the config loads', async () => {
    await expect(setup({ langs: ['two words'] })).rejects.toThrow(/langs holds "two words"/);
  });
});

describe('fences', () => {
  const pluginOptions = async (options: MermaidKitOptions) => {
    const processor = { name: 'unified', options: { remarkPlugins: [] as unknown[] } };
    await setup(options, { processor });
    return (processor.options.remarkPlugins[0] as [unknown, { fences: string }])[1];
  };

  it("hands the Markdown plugin 'all' by default, and 'marked' when set", async () => {
    expect((await pluginOptions({})).fences).toBe('all');
    expect((await pluginOptions({ fences: 'marked' })).fences).toBe('marked');
  });

  it('throws on a bad value when the config loads', async () => {
    await expect(setup({ fences: 'none' as never })).rejects.toThrow(/fences must be/);
  });
});

describe('injecting the runtime and the stylesheet', () => {
  it('injects the client with its config inlined', async () => {
    const { injectScript } = await setup({ lightbox: false, darkSelector: 'html.dark' });
    const call = injectScript.mock.calls.find(([stage]) => stage === 'page');
    expect(call).toBeDefined();
    const script = String(call![1]);
    expect(script).toContain("from '@merfolk-js/astro-mermaid-kit/client'");
    const json = /start\((.*)\);?\s*$/s.exec(script)?.[1];
    expect(json).toBeDefined();
    const config = JSON.parse(json!) as Record<string, Record<string, unknown>>;
    expect(config.darkSelector).toBe('html.dark');
    expect(config.lightbox).toBe(false);
    expect(config.light!.theme).toBe('base');
    expect(config.dark!.themeVariables).toBeDefined();
    expect(config.light!.themeVariables).not.toEqual(config.dark!.themeVariables);
  });

  it('gives the runtime what resolveMermaidConfig returns, in both modes', async () => {
    const options: MermaidKitOptions = {
      palette: { preset: 'rose-teal', dark: { page: '#0f172b' } },
      mermaidConfig: { flowchart: { curve: 'step' } },
    };
    const { injectScript } = await setup(options);
    const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page')![1]);
    const config = JSON.parse(/start\((.*)\);?\s*$/s.exec(script)![1]!);
    expect(config.light).toEqual(resolveMermaidConfig(options, 'light'));
    expect(config.dark).toEqual(resolveMermaidConfig(options, 'dark'));
  });

  it('inlines icon packs in the injected config, with < escaped', async () => {
    const icons = { icons: { box: { body: '<rect/></script>' } } };
    const { injectScript } = await setup({
      iconPacks: [
        { name: 'kit', icons },
        { name: 'web', url: '/w.json' },
      ],
    });
    const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page')![1]);
    expect(script).not.toContain('</script>');
    const config = JSON.parse(/start\((.*)\);?\s*$/s.exec(script)![1]!);
    expect(config.iconPacks).toEqual([
      { name: 'kit', icons },
      { name: 'web', url: '/w.json' },
    ]);
  });

  it('fails at config time on an icon pack with a loader', async () => {
    const loader = () => Promise.resolve({ icons: {} });
    await expect(setup({ iconPacks: [{ name: 'logos', loader } as never] })).rejects.toThrow(
      /loader function, which cannot be sent to the browser/,
    );
  });

  it('injects the stylesheet and the palette variables into page-ssr', async () => {
    const { injectScript } = await setup();
    const call = injectScript.mock.calls.find(([stage]) => stage === 'page-ssr');
    expect(call).toBeDefined();
    const script = String(call![1]);
    expect(script).toContain("import '@merfolk-js/astro-mermaid-kit/styles.css';");
    const palette = join(cacheRoot, 'mermaid-kit', 'palette.css');
    expect(script).toContain(`import ${JSON.stringify(palette)};`);
  });

  it("injects the stylesheet without the lightbox's rules with lightbox: false", async () => {
    const { injectScript } = await setup({ lightbox: false });
    const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page-ssr')![1]);
    expect(script).toContain("import '@merfolk-js/astro-mermaid-kit/styles-no-lightbox.css';");
    expect(script).not.toContain('/styles.css');
  });

  it.each([true, false])(
    "injects the source panel's styles after the kit's, with sourcePanel: true and zoom: %s",
    async (zoom) => {
      const { injectScript } = await setup({ sourcePanel: true, zoom });
      const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page-ssr')![1]);
      expect(script).toContain(
        `import '@merfolk-js/astro-mermaid-kit/${zoom ? 'styles' : 'styles-no-zoom'}.css';\n` +
          "import '@merfolk-js/astro-mermaid-kit/source-panel.css';",
      );
    },
  );

  it("does not inject the source panel's styles by default", async () => {
    const { injectScript } = await setup();
    const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page-ssr')![1]);
    expect(script).not.toContain('source-panel.css');
  });

  it("injects the stylesheet without zoom's rules with zoom: false", async () => {
    const { injectScript } = await setup({ zoom: false });
    const script = String(injectScript.mock.calls.find(([stage]) => stage === 'page-ssr')![1]);
    expect(script).toContain("import '@merfolk-js/astro-mermaid-kit/styles-no-zoom.css';");
    expect(script).not.toContain('/styles.css');
  });
});

describe("where <MermaidDiagram> gets Expressive Code's <Code> from", () => {
  /**
   * What the kit's Vite plugin serves in place of the stub, without resolving anything, once
   * `astro:config:done` has run with the integrations in `final` (default: the site's own).
   */
  async function moduleFor(site: FakeSite, options: MermaidKitOptions = {}, final?: string[]) {
    const { config, updateConfig, integration, logger } = await setup(options, site);
    const plugins = updateConfig.mock.calls.flatMap(
      ([update]) =>
        (update as { vite?: { plugins?: ExpressiveCodeModulePlugin[] } }).vite?.plugins ?? [],
    );
    expect(plugins).toHaveLength(1);
    const plugin = plugins[0]!;
    const resolve = vi.fn(async (source: string, _importer: string) => ({
      id: `/resolved/${source}`,
    }));
    const load = () => plugin.load.call({ resolve }, EXPRESSIVE_CODE_STUB);
    const beforeDone = await load();
    const integrations = final ? final.map((name) => ({ name, hooks: {} })) : config.integrations;
    integration.hooks['astro:config:done']!({
      config: { ...config, integrations },
      logger,
    } as never);
    return { code: await load(), beforeDone, resolve, logger, plugin };
  }
  const COMPONENT = 'export { Code } from "/resolved/astro-expressive-code/components";';

  it("is the site's own package on a site with astro-expressive-code", async () => {
    const { code, beforeDone, resolve, logger } = await moduleFor({
      integrations: ['astro-expressive-code'],
    });
    expect(code).toBe(COMPONENT);
    // Not before every integration's setup has run.
    expect(beforeDone).toBeUndefined();
    // Resolved from the site's root, not from the kit.
    expect(resolve.mock.calls[0]).toEqual([
      'astro-expressive-code/components',
      join(cacheRoot, 'astro.config.mjs'),
    ]);
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it("warns through the logger about a stub that is not the integration's own", async () => {
    const { plugin, resolve, logger } = await moduleFor({
      integrations: ['astro-expressive-code'],
    });
    const other = '/elsewhere/astro-mermaid-kit/src/components/expressive-code-stub.ts';
    expect(await plugin.load.call({ resolve }, other)).toBeUndefined();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining(other));
  });

  it("is Starlight's copy when Starlight added Expressive Code", async () => {
    const { code, resolve } = await moduleFor({ integrations: ['@astrojs/starlight'] }, {}, [
      '@astrojs/starlight',
      'astro-expressive-code',
    ]);
    expect(code).toBe(COMPONENT);
    expect(resolve.mock.calls.map(([source]) => source)).toEqual([
      '@astrojs/starlight/components',
      'astro-expressive-code/components',
    ]);
    expect(resolve.mock.calls[1]![1]).toBe('/resolved/@astrojs/starlight/components');
  });

  it("is the site's own package when it lists astro-expressive-code beside Starlight", async () => {
    const { code, resolve } = await moduleFor({
      integrations: ['astro-expressive-code', '@astrojs/starlight'],
    });
    expect(code).toBe(COMPONENT);
    expect(resolve.mock.calls[0]![0]).toBe('astro-expressive-code/components');
  });

  it('is the stub, with a warning, when Starlight has Expressive Code turned off', async () => {
    // Starlight with `expressiveCode: false` adds no astro-expressive-code integration.
    const { code, resolve, logger } = await moduleFor({ integrations: ['@astrojs/starlight'] });
    expect(code).toBeUndefined();
    expect(resolve).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining("sourceView: 'shiki'"));
  });

  it.each([
    ['a Shiki site', {}, {}],
    ['a site with syntaxHighlight: false', { syntaxHighlight: false }, {}],
    [
      'an Expressive Code site with sourceView: false',
      { integrations: ['astro-expressive-code'] },
      { sourceView: false },
    ],
    [
      'an Expressive Code site with lightbox: false',
      { integrations: ['astro-expressive-code'] },
      { lightbox: false },
    ],
    [
      "an Expressive Code site with sourceView: 'shiki'",
      { integrations: ['astro-expressive-code'] },
      { sourceView: 'shiki' },
    ],
  ] as [string, FakeSite, MermaidKitOptions][])(
    'is the stub, with no warning, on %s',
    async (_name, site, options) => {
      const { code, resolve, logger } = await moduleFor(site, options);
      expect(code).toBeUndefined();
      expect(resolve).not.toHaveBeenCalled();
      expect(logger.warn).not.toHaveBeenCalled();
    },
  );
});

describe("Vite's dependency optimiser in astro dev", () => {
  // Astro keeps the kit, a package with .astro files, out of the optimiser. The runtime that
  // <MermaidAssets> loads starts inside the kit, so without these entries Mermaid's CommonJS
  // dependencies reach the browser unbundled and the diagrams fail to draw.
  const includes = async (options: MermaidKitOptions = {}) => {
    const { updateConfig } = await setup(options);
    return updateConfig.mock.calls.flatMap(
      ([update]) =>
        (update as { vite?: { optimizeDeps?: { include?: string[] } } }).vite?.optimizeDeps
          ?.include ?? [],
    );
  };

  it('pre-bundles the client, and Mermaid with its extensions through dev-deps', async () => {
    // Mermaid is not named itself: as an optimiser entry it keeps stale diagram chunks after
    // Vite bundles again (see src/client/dev-deps.ts).
    expect(await includes()).toEqual([
      '@merfolk-js/astro-mermaid-kit/client',
      '@merfolk-js/astro-mermaid-kit/client/dev-deps',
    ]);
  });

  it.each([{ inject: false }, { autoRegister: false }] as const)(
    'does so with %j too',
    async (options) => {
      expect(await includes(options)).toHaveLength(2);
    },
  );
});

describe('caption wording', () => {
  /** The remark plugin the integration registered, and the options it gave it. */
  async function registered(options: MermaidKitOptions) {
    const processor = { name: 'unified', options: { remarkPlugins: [] as unknown[] } };
    await setup(options, { processor });
    return processor.options.remarkPlugins[0] as [
      typeof remarkMermaid,
      Parameters<typeof remarkMermaid>[0],
    ];
  }

  /** The caption text and Enlarge label the registered plugin writes for `source`. */
  async function rendered(options: MermaidKitOptions, source: string) {
    const [plugin, pluginOptions] = await registered(options);
    const code: Code = { type: 'code', lang: 'mermaid', value: source };
    const tree: Root = { type: 'root', children: [code] };
    await plugin(pluginOptions)(tree, new VFile({ path: '/site/a.md' }), () => {});
    return JSON.stringify(tree);
  }

  it('hands the adapter the wording it resolved, marked as resolved', async () => {
    const [, pluginOptions] = await registered({
      captions: { types: { kanban: { label: 'task board' } } },
    });
    const wording = (pluginOptions as { captionWording?: unknown }).captionWording;
    expect(isResolvedWording(wording)).toBe(true);
    expect((wording as CaptionWording).types.kanban!.label).toBe('task board');
  });

  it("words the registered plugin's figures with the site's table", async () => {
    const out = await rendered(
      { captions: { mermaid: false, types: { kanban: { label: 'task board' } } } },
      'kanban\n  todo',
    );
    expect(out).toContain('Enlarge task board');
    expect(out).not.toContain('A Mermaid ');
  });

  it('leaves the caption out, but names the diagram, with captions: false', async () => {
    const out = await rendered({ captions: false }, 'kanban\n  todo');
    expect(out).toContain('Enlarge kanban board');
    expect(out).not.toContain('mermaid-caption');
  });

  it('the adapters refuse a captionWording that resolveCaptions did not make', () => {
    const forged = { captions: true, captionWording: { mermaid: true, types: {} } };
    expect(() => remarkMermaid(forged as never)).toThrow('captionWording is internal');
  });
});

describe('the inject option', () => {
  /** The stages injected into, and what the page-ssr script imports. */
  const injected = async (options: MermaidKitOptions) => {
    const { injectScript } = await setup(options);
    const ssr = injectScript.mock.calls.find(([stage]) => stage === 'page-ssr');
    return {
      stages: injectScript.mock.calls.map(([stage]) => String(stage)).sort(),
      styles: String(ssr?.[1] ?? '').includes("import '@merfolk-js/astro-mermaid-kit/styles.css'"),
      palette: String(ssr?.[1] ?? '').includes('palette.css'),
    };
  };

  it.each([
    [undefined, ['page', 'page-ssr'], true, true],
    [true, ['page', 'page-ssr'], true, true],
    [{}, ['page', 'page-ssr'], true, true],
    [{ styles: false }, ['page', 'page-ssr'], false, true],
    [{ palette: false }, ['page', 'page-ssr'], true, false],
    [{ styles: false, palette: false }, ['page'], false, false],
    [{ runtime: false }, ['page-ssr'], true, true],
    [false, [], false, false],
  ] as const)('with inject: %j injects into %j', async (inject, stages, styles, palette) => {
    expect(await injected(inject === undefined ? {} : { inject })).toEqual({
      stages,
      styles,
      palette,
    });
  });

  it('still writes the state MermaidAssets reads when nothing is injected', async () => {
    await setup({ inject: false });
    const { readState } = await import('@merfolk-js/mermaid-kit/internal');
    expect(readState().options.inject).toEqual({ styles: false, palette: false, runtime: false });
  });

  it.each(['build', 'dev'] as const)(
    'records the %s command for the feed helpers',
    async (command) => {
      await setup({}, { command });
      const { readState } = await import('@merfolk-js/mermaid-kit/internal');
      expect(readState().command).toBe(command);
    },
  );
});

describe('validation', () => {
  it("rejects with the install message when validate is 'mermaid-lint' and the package is missing", async () => {
    vi.resetModules();
    vi.doMock('@mermaid-lint/core', () => {
      throw new Error('Cannot find module');
    });
    const { mermaidKit: freshKit } = await import('./integration.js');
    const hook = freshKit({ validate: 'mermaid-lint' }).hooks['astro:config:setup']!;
    await expect(
      hook({
        config: {
          base: '/',
          root: pathToFileURL(`${cacheRoot}/`),
          cacheDir: pathToFileURL(`${cacheRoot}/`),
          compressHTML: true,
          integrations: [],
          markdown: {
            processor: { name: 'satteri', options: { mdastPlugins: [] } },
            syntaxHighlight: false,
          },
        },
        updateConfig: vi.fn(),
        injectScript: vi.fn(),
        logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
      } as never),
    ).rejects.toThrow('Install it: pnpm add -D @mermaid-lint/core');
  });

  it('reports each invalid fence through the integration logger with file and line', async () => {
    vi.resetModules();
    vi.doMock('@mermaid-lint/core', () => ({
      validateWithMermaidJS: async () => ({ ok: false }),
    }));
    const { mermaidKit: freshKit } = await import('./integration.js');
    const processor = { name: 'unified', options: { remarkPlugins: [] as unknown[] } };
    const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() };
    await freshKit({ validate: 'mermaid-lint' }).hooks['astro:config:setup']!({
      config: {
        base: '/',
        root: pathToFileURL(`${cacheRoot}/`),
        cacheDir: pathToFileURL(`${cacheRoot}/`),
        compressHTML: true,
        integrations: [],
        markdown: { processor, syntaxHighlight: false },
      },
      updateConfig: vi.fn(),
      injectScript: vi.fn(),
      logger,
    } as never);

    const [plugin, pluginOptions] = processor.options.remarkPlugins[0] as [
      typeof remarkMermaid,
      Parameters<typeof remarkMermaid>[0],
    ];
    const code: Code = {
      type: 'code',
      lang: 'mermaid',
      value: 'not a diagram',
      position: { start: { line: 3, column: 1 }, end: { line: 5, column: 4 } },
    };
    const tree: Root = { type: 'root', children: [code] };
    await plugin(pluginOptions)(tree, new VFile({ path: '/site/src/pages/a.md' }), () => {});
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(String(logger.warn.mock.calls[0]![0])).toContain('/site/src/pages/a.md:3');
    expect(tree.children[0]).toBe(code);
  });
});

describe('astro:build:start', () => {
  it('empties the feed manifest', async () => {
    const { integration } = await setup();
    const { recordFeedImage, readManifest } =
      await import('@merfolk-js/mermaid-kit/internal/build');
    recordFeedImage({ page: '/a/', source: 's', path: '/x.png' });
    expect(readManifest()).toHaveLength(1);
    await integration.hooks['astro:build:start']!({} as never);
    expect(readManifest()).toEqual([]);
  });
});

describe('astro:build:done', () => {
  it('does nothing when the feed named no image', async () => {
    const { integration, logger } = await setup();
    const dir = pathToFileURL(`${cacheRoot}/dist/`);
    await integration.hooks['astro:build:done']!({ dir, logger } as never);
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe('mermaidKit() on a site twice', () => {
  /**
   * Runs `mermaidKit()` twice on one site, as Astro does: every setup hook in list order, then the
   * later hooks. Each integration is copied into the list, as Astro and Starlight do.
   */
  async function setupTwo(first: MermaidKitOptions, second: MermaidKitOptions) {
    const remarkPlugins: unknown[] = [];
    const kits = [mermaidKit(first), mermaidKit(second, { wrappedBy: 'a-plugin' })];
    const config = {
      base: '/',
      root: pathToFileURL(`${cacheRoot}/`),
      cacheDir: pathToFileURL(`${cacheRoot}/`),
      integrations: kits.map(({ name, hooks }) => ({ name, hooks: { ...hooks } })),
      markdown: { processor: { name: 'unified', options: { remarkPlugins } }, shikiConfig: {} },
    };
    const calls = kits.map(() => ({
      updateConfig: vi.fn(),
      injectScript: vi.fn(),
      logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
    }));
    for (const [i, { hooks }] of config.integrations.entries()) {
      await hooks['astro:config:setup']!({ config, command: 'build', ...calls[i]! } as never);
    }
    return { kits, config, calls, remarkPlugins };
  }

  it('sets up the first and ignores the second, with one warning', async () => {
    const { calls, remarkPlugins } = await setupTwo({ langs: ['one'] }, { langs: ['two'] });
    expect(remarkPlugins).toHaveLength(1);
    expect(remarkPlugins[0]).toEqual([remarkMermaid, expect.objectContaining({ langs: ['one'] })]);
    const [first, second] = calls;
    expect(first!.injectScript).toHaveBeenCalled();
    expect(first!.logger.warn).not.toHaveBeenCalled();
    expect(second!.injectScript).not.toHaveBeenCalled();
    expect(second!.updateConfig).not.toHaveBeenCalled();
    expect(second!.logger.warn).toHaveBeenCalledTimes(1);
    expect(second!.logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('remove mermaidKit() from integrations'),
    );
    const { readState } = await import('@merfolk-js/mermaid-kit/internal');
    expect(readState().options.langs).toEqual(['one']);
  });

  it("leaves the first one's feed manifest alone", async () => {
    const { kits, calls } = await setupTwo({}, {});
    const { recordFeedImage, readManifest } =
      await import('@merfolk-js/mermaid-kit/internal/build');
    await kits[0]!.hooks['astro:build:start']!({} as never);
    recordFeedImage({ page: '/a/', source: 's', path: '/x.png' });
    await kits[1]!.hooks['astro:build:start']!({} as never);
    expect(readManifest()).toHaveLength(1);
    const dir = pathToFileURL(`${cacheRoot}/dist/`);
    await kits[1]!.hooks['astro:build:done']!({ dir, logger: calls[1]!.logger } as never);
    expect(calls[1]!.logger.info).not.toHaveBeenCalled();
  });

  it('still runs when something replaced its hooks in the list', async () => {
    // The fake site lists two kits, neither with this kit's own hook.
    const { logger, processor } = await setup(
      {},
      { integrations: ['astro-mermaid-kit', 'astro-mermaid-kit'] },
    );
    expect(processor.options.mdastPlugins).toHaveLength(1);
    expect(logger.warn).not.toHaveBeenCalled();
  });
});

describe('a kit that another package adds', () => {
  it('names its optimiser entries through that package and adds its module resolver', async () => {
    const updateConfig = vi.fn();
    const kit = mermaidKit({}, { wrappedBy: '@merfolk-js/starlight-mermaid' });
    await kit.hooks['astro:config:setup']!({
      config: {
        base: '/',
        root: pathToFileURL(`${cacheRoot}/`),
        cacheDir: pathToFileURL(`${cacheRoot}/`),
        integrations: [],
        markdown: { processor: { name: 'satteri', options: {} }, shikiConfig: {} },
      },
      command: 'dev',
      updateConfig,
      injectScript: vi.fn(),
      logger: { warn: vi.fn() },
    } as never);
    const { vite } = updateConfig.mock.calls[0]![0];
    expect(vite.plugins.map(({ name }: { name: string }) => name)).toEqual([
      'astro-mermaid-kit:expressive-code',
      'astro-mermaid-kit:modules',
    ]);
    expect(vite.optimizeDeps.include).toEqual([
      '@merfolk-js/starlight-mermaid > @merfolk-js/astro-mermaid-kit/client',
      '@merfolk-js/starlight-mermaid > @merfolk-js/astro-mermaid-kit/client/dev-deps',
    ]);
  });
});
