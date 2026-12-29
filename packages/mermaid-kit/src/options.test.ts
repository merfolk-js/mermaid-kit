import { readFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  clientConfig,
  mermaidInitConfig,
  resolveMermaidConfig,
  resolveOptions,
} from './options.js';
import type { SiteEnv } from './options.js';
import { BUILT_IN_TYPES } from './diagram-meta.js';
import { resolvePalette } from './palettes/index.js';
import { themeVariables } from './palettes/theme-variables.js';

const plain: SiteEnv = { highlighter: 'none' };

describe('resolveOptions', () => {
  it('applies the documented defaults', () => {
    expect(resolveOptions({}, plain)).toEqual({
      palette: resolvePalette('neutral'),
      darkSelector: "html[data-theme='dark']",
      captions: true,
      captionWording: {
        mermaid: true,
        types: BUILT_IN_TYPES,
        generated: 'always',
        order: 'generated-first',
        separator: ': ',
      },
      lightbox: true,
      sourceView: 'plain',
      figureClasses: [],
      langs: ['mermaid'],
      fences: 'all',
      validate: false,
      feed: { mode: 'image', format: 'png', scale: 2, onUnavailable: 'source' },
      mermaidConfig: {},
      iconPacks: [],
      motion: false,
      tooltips: true,
      zoom: true,
      sourcePanel: true,
      autoRegister: true,
      inject: { styles: true, palette: true, runtime: true },
    });
  });

  it.each([
    [undefined, { styles: true, palette: true, runtime: true }],
    [true, { styles: true, palette: true, runtime: true }],
    [false, { styles: false, palette: false, runtime: false }],
    [{}, { styles: true, palette: true, runtime: true }],
    [{ styles: false }, { styles: false, palette: true, runtime: true }],
    [{ palette: false }, { styles: true, palette: false, runtime: true }],
    [{ runtime: false }, { styles: true, palette: true, runtime: false }],
    [
      { styles: false, palette: false, runtime: false },
      { styles: false, palette: false, runtime: false },
    ],
  ] as const)('resolves inject: %j to %j', (inject, expected) => {
    expect(resolveOptions(inject === undefined ? {} : { inject }, plain).inject).toEqual(expected);
  });

  it('resolves a palette option through resolvePalette', () => {
    expect(resolveOptions({ palette: 'rose-teal' }, plain).palette).toEqual(
      resolvePalette('rose-teal'),
    );
  });

  it.each([
    ['expressive-code', 'expressive-code'],
    ['shiki', 'shiki'],
    ['none', 'plain'],
  ] as const)('turns sourceView auto into the %s site highlighter', (highlighter, expected) => {
    const env: SiteEnv = { highlighter };
    expect(resolveOptions({ sourceView: 'auto' }, env).sourceView).toBe(expected);
  });

  it('keeps an explicit sourceView and false', () => {
    expect(resolveOptions({ sourceView: 'shiki' }, plain).sourceView).toBe('shiki');
    expect(resolveOptions({ sourceView: 'expressive-code' }, plain).sourceView).toBe(
      'expressive-code',
    );
    expect(resolveOptions({ sourceView: false }, plain).sourceView).toBe(false);
  });

  it('adds not-content under Starlight and the user figureClass', () => {
    const starlight: SiteEnv = { highlighter: 'expressive-code', figureClasses: ['not-content'] };
    expect(resolveOptions({}, starlight).figureClasses).toEqual(['not-content']);
    expect(resolveOptions({ figureClass: 'not-prose' }, plain).figureClasses).toEqual([
      'not-prose',
    ]);
    expect(resolveOptions({ figureClass: 'not-prose' }, starlight).figureClasses).toEqual([
      'not-content',
      'not-prose',
    ]);
  });

  it('splits a figureClass with several classes and drops duplicates', () => {
    const starlight: SiteEnv = { highlighter: 'none', figureClasses: ['not-content'] };
    expect(
      resolveOptions({ figureClass: 'not-prose  not-content' }, starlight).figureClasses,
    ).toEqual(['not-content', 'not-prose']);
  });

  it('expands validate shorthand', () => {
    expect(resolveOptions({ validate: 'mermaid-lint' }, plain).validate).toEqual({
      onInvalid: 'code-block',
    });
    expect(resolveOptions({ validate: { onInvalid: 'error' } }, plain).validate).toEqual({
      onInvalid: 'error',
    });
    expect(resolveOptions({ validate: false }, plain).validate).toBe(false);
  });

  it('fills the feed defaults and honours false', () => {
    expect(resolveOptions({ feed: false }, plain).feed).toBe(false);
    expect(resolveOptions({ feed: { mode: 'link' } }, plain).feed).toEqual({
      mode: 'link',
      format: 'png',
      scale: 2,
      onUnavailable: 'source',
    });
    expect(resolveOptions({ feed: { format: 'svg', scale: 3 } }, plain).feed).toEqual({
      mode: 'image',
      format: 'svg',
      scale: 3,
      onUnavailable: 'source',
    });
  });

  it('keeps feed.onUnavailable, which defaults to source', () => {
    const feed = (onUnavailable: 'source' | 'error') =>
      resolveOptions({ feed: { onUnavailable } }, plain).feed;
    expect(resolveOptions({ feed: {} }, plain).feed).toMatchObject({ onUnavailable: 'source' });
    expect(feed('source')).toMatchObject({ onUnavailable: 'source' });
    expect(feed('error')).toMatchObject({ onUnavailable: 'error' });
    // `feed: false` has no images to miss.
    expect(resolveOptions({ feed: false }, plain).feed).toBe(false);
  });

  it.each([null, true, false, 'throw', 'warn', 1])(
    'throws for feed.onUnavailable: %j',
    (onUnavailable) => {
      expect(() => resolveOptions({ feed: { onUnavailable } } as never, plain)).toThrow(
        `mermaid-kit: feed.onUnavailable must be 'source' or 'error' (got ${JSON.stringify(onUnavailable)})`,
      );
    },
  );

  it('keeps langs, and throws on a bad list at config time', () => {
    expect(resolveOptions({ langs: ['mermaid', 'mmd'] }, plain).langs).toEqual(['mermaid', 'mmd']);
    expect(() => resolveOptions({ langs: [] }, plain)).toThrow(/langs must be an array/);
  });

  it('keeps fences, and throws on a bad one at config time', () => {
    expect(resolveOptions({ fences: 'marked' }, plain).fences).toBe('marked');
    expect(() => resolveOptions({ fences: 'none' as never }, plain)).toThrow(/fences must be/);
  });

  it("keeps palette: 'mermaid' as it is: there is no pair to resolve", () => {
    expect(resolveOptions({ palette: 'mermaid' }, plain).palette).toBe('mermaid');
  });

  it("rejects 'mermaid' as a preset to override, saying how to write it", () => {
    expect(() => resolveOptions({ palette: { preset: 'mermaid' as never } }, plain)).toThrow(
      /preset "mermaid" is not a preset: write palette: 'mermaid'/,
    );
  });

  it('keeps autoRegister false', () => {
    expect(resolveOptions({ autoRegister: false }, plain).autoRegister).toBe(false);
  });

  it('rejects a darkSelector that cannot match the root element', () => {
    expect(() => resolveOptions({ darkSelector: '.dark body' }, plain)).toThrow(/darkSelector/);
    expect(() => resolveOptions({ darkSelector: 'html > body' }, plain)).toThrow(/darkSelector/);
    expect(() => resolveOptions({ darkSelector: 'html, body' }, plain)).toThrow(/darkSelector/);
    expect(() => resolveOptions({ darkSelector: '  ' }, plain)).toThrow(/darkSelector/);
  });

  it.each(['html.dark', ':root[data-theme="dark"]', "html[data-theme='dark']"])(
    'accepts the darkSelector %s',
    (darkSelector) => {
      expect(resolveOptions({ darkSelector }, plain).darkSelector).toBe(darkSelector);
    },
  );
});

describe('mermaidInitConfig', () => {
  // The starter's strings (src/scripts/mermaid/theme.ts).
  const FONT_FAMILY =
    'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

  it('pins the base theme, the Mermaid 11 label sizing and the starter font', () => {
    const resolved = resolveOptions({}, plain);
    const config = mermaidInitConfig(resolved, 'light');
    expect(config).toMatchObject({
      theme: 'base',
      startOnLoad: false,
      flowchart: {
        wrappingWidth: 200,
        minNodeWidth: 0,
        subGraphTitleMargin: { top: 4 },
      },
      fontFamily: FONT_FAMILY,
    });
    expect(config.flowchart).toEqual({
      wrappingWidth: 200,
      minNodeWidth: 0,
      subGraphTitleMargin: { top: 4 },
    });
  });

  it('sets no key Mermaid 13 removed or ignores, and leaves the layout to Mermaid', () => {
    const resolved = resolveOptions({}, plain);
    for (const mode of ['light', 'dark'] as const) {
      const config = mermaidInitConfig(resolved, mode);
      // `themeCSS` and `look` each give a warning on every render. A pinned `layout` would
      // override the engines architecture and mindmap diagrams choose for themselves.
      expect(config).not.toHaveProperty('themeCSS');
      expect(config).not.toHaveProperty('look');
      expect(config).not.toHaveProperty('layout');
    }
  });

  it("turns off Mermaid's error picture, so a diagram that fails can show its source", () => {
    const resolved = resolveOptions({}, plain);
    expect(mermaidInitConfig(resolved, 'light')).toMatchObject({ suppressErrorRendering: true });
    expect(mermaidInitConfig(resolved, 'dark')).toMatchObject({ suppressErrorRendering: true });
  });

  it('builds themeVariables from the palette for the mode', () => {
    const resolved = resolveOptions({}, plain);
    const palette = resolvePalette('neutral');
    expect(resolved.palette).toEqual(palette);
    expect(mermaidInitConfig(resolved, 'light').themeVariables).toEqual(
      themeVariables(palette.light, 'light'),
    );
    expect(mermaidInitConfig(resolved, 'dark').themeVariables).toEqual(
      themeVariables(palette.dark, 'dark'),
    );
  });

  it('deep-merges the user mermaidConfig, changing only the given leaves', () => {
    const base = resolveOptions({}, plain);
    const user = resolveOptions(
      {
        mermaidConfig: {
          flowchart: { wrappingWidth: 300 },
          themeVariables: { lineColor: '#000000' },
        },
      },
      plain,
    );
    const before = mermaidInitConfig(base, 'light');
    const after = mermaidInitConfig(user, 'light');
    expect(after.flowchart).toEqual({
      wrappingWidth: 300,
      minNodeWidth: 0,
      subGraphTitleMargin: { top: 4 },
    });
    expect(after.themeVariables).toEqual({
      ...(before.themeVariables as object),
      lineColor: '#000000',
    });
    expect({
      ...after,
      flowchart: before.flowchart,
      themeVariables: before.themeVariables,
    }).toEqual(before);
  });

  it('does not mutate the resolved options', () => {
    const resolved = resolveOptions(
      { mermaidConfig: { flowchart: { wrappingWidth: 300 } } },
      plain,
    );
    const snapshot = structuredClone(resolved);
    mermaidInitConfig(resolved, 'dark');
    expect(resolved).toEqual(snapshot);
  });
});

describe("Mermaid's own look (palette: 'mermaid')", () => {
  const stock = resolveOptions({ palette: 'mermaid' }, plain);

  it("names Mermaid's default theme in light mode and its dark theme in dark mode", () => {
    expect(mermaidInitConfig(stock, 'light').theme).toBe('default');
    expect(mermaidInitConfig(stock, 'dark').theme).toBe('dark');
  });

  it.each(['light', 'dark'] as const)(
    'passes no theme variables, font or sizes of the kit in %s mode',
    (mode) => {
      expect(mermaidInitConfig(stock, mode)).toEqual({
        startOnLoad: false,
        suppressErrorRendering: true,
        theme: mode === 'light' ? 'default' : 'dark',
      });
    },
  );

  it("lets the site's mermaidConfig win, theme and theme variables included", () => {
    const own = resolveOptions(
      {
        palette: 'mermaid',
        mermaidConfig: {
          theme: 'forest',
          themeVariables: { primaryColor: '#ffeecc' },
          flowchart: { curve: 'step' },
        },
      },
      plain,
    );
    for (const mode of ['light', 'dark'] as const) {
      expect(mermaidInitConfig(own, mode)).toEqual({
        startOnLoad: false,
        suppressErrorRendering: true,
        theme: 'forest',
        themeVariables: { primaryColor: '#ffeecc' },
        flowchart: { curve: 'step' },
      });
    }
  });

  it('is what resolveMermaidConfig gives', () => {
    expect(resolveMermaidConfig({ palette: 'mermaid' }, 'dark')).toEqual(
      mermaidInitConfig(stock, 'dark'),
    );
  });

  it('tells the browser runtime, which marks the diagrams for the stylesheet', () => {
    expect(clientConfig(stock)).toEqual({
      darkSelector: "html[data-theme='dark']",
      lightbox: true,
      light: mermaidInitConfig(stock, 'light'),
      dark: mermaidInitConfig(stock, 'dark'),
      palette: 'mermaid',
    });
  });

  it("does not reach the browser with a palette of the kit's, so such a site sends the config it sent before", () => {
    expect(clientConfig(resolveOptions({}, plain))).not.toHaveProperty('palette');
    expect(clientConfig(resolveOptions({ palette: 'rose-teal' }, plain))).not.toHaveProperty(
      'palette',
    );
  });

  it('keeps motion and icon packs working beside it', () => {
    const both = resolveOptions({ palette: 'mermaid', motion: true }, plain);
    expect(clientConfig(both)).toMatchObject({ palette: 'mermaid', motion: true });
  });
});

describe('sourcePanel', () => {
  it('is on by default, whatever sourceView is, and never on without the lightbox', () => {
    expect(resolveOptions({}, plain).sourcePanel).toBe(true);
    expect(resolveOptions({ sourceView: false }, plain).sourcePanel).toBe(true);
    expect(resolveOptions({ sourcePanel: false }, plain).sourcePanel).toBe(false);
    expect(resolveOptions({ sourcePanel: false }, plain).sourceView).not.toBe(false);
    expect(resolveOptions({ sourcePanel: true, lightbox: false }, plain).sourcePanel).toBe(false);
  });

  it.each([null, 'true', 1, {}])('throws for %j', (sourcePanel) => {
    expect(() => resolveOptions({ sourcePanel } as never, plain)).toThrow(
      `mermaid-kit: sourcePanel must be a boolean (got ${JSON.stringify(sourcePanel)})`,
    );
  });
});

describe('zoom', () => {
  it('is on by default, and never on without the lightbox', () => {
    expect(resolveOptions({}, plain).zoom).toBe(true);
    expect(resolveOptions({ zoom: false }, plain).zoom).toBe(false);
    expect(resolveOptions({ zoom: true, lightbox: false }, plain).zoom).toBe(false);
  });

  it.each([null, 'true', 1, {}])('throws for %j', (zoom) => {
    expect(() => resolveOptions({ zoom } as never, plain)).toThrow(
      `mermaid-kit: zoom must be a boolean (got ${JSON.stringify(zoom)})`,
    );
  });
});

describe('tooltips', () => {
  it('are on by default and off with false', () => {
    expect(resolveOptions({}, plain).tooltips).toBe(true);
    expect(resolveOptions({ tooltips: true }, plain).tooltips).toBe(true);
    expect(resolveOptions({ tooltips: false }, plain).tooltips).toBe(false);
  });

  it.each([null, 'false', 0, {}])('throws for %j', (tooltips) => {
    expect(() => resolveOptions({ tooltips } as never, plain)).toThrow(
      `mermaid-kit: tooltips must be a boolean (got ${JSON.stringify(tooltips)})`,
    );
  });
});

describe('motion', () => {
  it('is off by default and on with true', () => {
    expect(resolveOptions({}, plain).motion).toBe(false);
    expect(resolveOptions({ motion: false }, plain).motion).toBe(false);
    expect(resolveOptions({ motion: true }, plain).motion).toBe(true);
  });

  it.each([null, 'true', 1, {}])('throws for %j', (motion) => {
    expect(() => resolveOptions({ motion } as never, plain)).toThrow(
      `mermaid-kit: motion must be a boolean (got ${JSON.stringify(motion)})`,
    );
  });

  it('reaches the browser only when it is on, so a site without it sends the config it sent before', () => {
    expect(clientConfig(resolveOptions({}, plain))).not.toHaveProperty('motion');
    expect(clientConfig(resolveOptions({ motion: false }, plain))).not.toHaveProperty('motion');
    expect(clientConfig(resolveOptions({ motion: true }, plain)).motion).toBe(true);
  });

  it('does not change what Mermaid is initialised with', () => {
    for (const mode of ['light', 'dark'] as const) {
      expect(mermaidInitConfig(resolveOptions({ motion: true }, plain), mode)).toEqual(
        mermaidInitConfig(resolveOptions({}, plain), mode),
      );
    }
  });
});

describe('inject that is neither a boolean nor an object', () => {
  it.each([null, 'false', 0, ['styles']])('throws for %j', (inject) => {
    expect(() => resolveOptions({ inject } as never, plain)).toThrow(
      'mermaid-kit: inject must be a boolean or an object',
    );
  });
});

describe('inject sub-keys that are not booleans', () => {
  it.each([
    ['styles', null],
    ['palette', 'false'],
    ['runtime', 0],
  ])('throws for inject.%s: %j', (key, value) => {
    expect(() => resolveOptions({ inject: { [key]: value } } as never, plain)).toThrow(
      `mermaid-kit: inject.${key} must be a boolean`,
    );
  });

  it('accepts a key left undefined', () => {
    expect(resolveOptions({ inject: { styles: undefined } } as never, plain).inject.styles).toBe(
      true,
    );
  });
});

describe('captions', () => {
  it('resolves the object form into captions on and the merged wording', () => {
    const resolved = resolveOptions(
      { captions: { mermaid: false, types: { kanban: { label: 'task board' } } } },
      plain,
    );
    expect(resolved.captions).toBe(true);
    expect(resolved.captionWording.mermaid).toBe(false);
    expect(resolved.captionWording.types.kanban!.label).toBe('task board');
  });

  it('throws on a bad wording at config time', () => {
    expect(() => resolveOptions({ captions: { types: { x: {} } } } as never, plain)).toThrow(
      'mermaid-kit: captions.types.x.label',
    );
  });
});

describe('lightbox off', () => {
  it.each(['auto', 'shiki', 'expressive-code'] as const)(
    'turns the source view off too, whatever sourceView says (%s)',
    (sourceView) => {
      const resolved = resolveOptions({ lightbox: false, sourceView }, plain);
      expect(resolved.lightbox).toBe(false);
      expect(resolved.sourceView).toBe(false);
    },
  );

  it('leaves sourceView alone with the lightbox on', () => {
    expect(resolveOptions({ sourceView: 'shiki' }, plain).sourceView).toBe('shiki');
  });
});

describe('resolveMermaidConfig', () => {
  const options = {
    palette: { preset: 'rose-teal', dark: { page: '#0f172b' } },
    mermaidConfig: { flowchart: { curve: 'step' }, themeVariables: { fontSize: '15px' } },
  } as const;

  it.each(['light', 'dark'] as const)(
    'is mermaidInitConfig of the resolved options in %s mode',
    (mode) => {
      expect(resolveMermaidConfig(options, mode)).toEqual(
        mermaidInitConfig(resolveOptions(options, plain), mode),
      );
    },
  );

  it('uses the defaults with no options', () => {
    expect(resolveMermaidConfig({}, 'light')).toEqual(
      mermaidInitConfig(resolveOptions({}, plain), 'light'),
    );
  });

  it('throws on a bad palette, as the integration does', () => {
    expect(() => resolveMermaidConfig({ palette: { light: { node: 'red' } } }, 'light')).toThrow(
      'mermaid-kit: palette light.node',
    );
  });
});

describe('the modules resolveMermaidConfig and themeVariables load', () => {
  // A playground calls them in the browser, so nothing they import may be a Node module.
  it('import nothing from Node', () => {
    const seen = new Set<string>();
    const visit = (file: string) => {
      if (seen.has(file)) return;
      seen.add(file);
      const code = readFileSync(file, 'utf8');
      // Type-only imports are erased, so they are skipped.
      const imports = code.matchAll(
        /^\s*(?:(?:import|export)\s(?!type\s)[^;]*?\sfrom\s+|import\s+)['"]([^'"]+)['"]/gm,
      );
      for (const [, specifier] of imports) {
        const name = specifier!.replace(/^node:/, '').split('/')[0]!;
        expect(builtinModules, `${file} imports ${specifier}`).not.toContain(name);
        if (specifier!.startsWith('.')) {
          visit(join(dirname(file), specifier!.replace(/\.js$/, '.ts')));
        }
      }
    };
    const src = dirname(fileURLToPath(import.meta.url));
    visit(join(src, 'options.ts'));
    visit(join(src, 'palettes', 'index.ts'));
    expect(seen.size).toBeGreaterThan(3);
  });
});
