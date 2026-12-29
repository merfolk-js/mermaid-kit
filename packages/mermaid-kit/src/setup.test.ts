import { readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { importGraph } from '../tests/import-graph.js';
import { resolveMermaidConfig } from './options.js';
import { paletteCss } from './palettes/css.js';
import { neutral, roseTeal } from './palettes/index.js';
import { resolveAssets } from './setup.js';

const SRC = dirname(fileURLToPath(import.meta.url));

describe('resolveAssets', () => {
  it('gives the default client config and palette CSS', () => {
    const { clientConfig, paletteCss: css } = resolveAssets();
    expect(clientConfig).toEqual({
      darkSelector: "html[data-theme='dark']",
      lightbox: true,
      light: resolveMermaidConfig({}, 'light'),
      dark: resolveMermaidConfig({}, 'dark'),
    });
    expect(css).toBe(paletteCss(neutral, "html[data-theme='dark']"));
  });

  it('uses a custom dark selector in the client config and the palette CSS', () => {
    const { clientConfig, paletteCss: css } = resolveAssets({ darkSelector: 'html.dark' });
    expect(clientConfig.darkSelector).toBe('html.dark');
    expect(css).toContain('}html.dark{--mermaid-');
    expect(css).not.toContain('data-theme');
  });

  it('takes the lightbox tooltips, and sends the key only when they are off', () => {
    expect(resolveAssets({ tooltips: true }).clientConfig).not.toHaveProperty('tooltips');
    expect(resolveAssets({ tooltips: false }).clientConfig.tooltips).toBe(false);
  });

  it('takes the source panel, and sends the key only when it is off', () => {
    expect(resolveAssets({}).clientConfig).not.toHaveProperty('sourcePanel');
    expect(resolveAssets({ sourcePanel: false }).clientConfig.sourcePanel).toBe(false);
    expect(resolveAssets({ sourcePanel: false, lightbox: false }).clientConfig).not.toHaveProperty(
      'sourcePanel',
    );
  });

  it.each([
    [{}, 'styles.css'],
    [{ zoom: false }, 'styles-no-zoom.css'],
    [{ sourcePanel: false }, 'styles-no-source-panel.css'],
    [{ zoom: false, sourcePanel: false }, 'styles-no-zoom-no-source-panel.css'],
    [{ lightbox: false }, 'styles-no-lightbox.css'],
    [{ lightbox: false, zoom: false, sourcePanel: false }, 'styles-no-lightbox.css'],
  ])('names the stylesheet for %j: %s', (options, stylesheet) => {
    expect(resolveAssets(options).stylesheet).toBe(stylesheet);
  });

  it('takes the lightbox zoom, and sends the key only when it alone is off', () => {
    expect(resolveAssets({ zoom: true }).clientConfig).not.toHaveProperty('zoom');
    expect(resolveAssets({ zoom: false }).clientConfig.zoom).toBe(false);
    expect(resolveAssets({ zoom: false, lightbox: false }).clientConfig).not.toHaveProperty('zoom');
  });

  it('takes the palette, the lightbox, the Mermaid config and the icon packs', () => {
    const iconPacks = [{ name: 'logos', url: '/icons/logos.json' }];
    const { clientConfig, paletteCss: css } = resolveAssets({
      palette: 'rose-teal',
      lightbox: false,
      mermaidConfig: { layout: 'elk' },
      iconPacks,
    });
    expect(css).toBe(paletteCss(roseTeal, "html[data-theme='dark']"));
    expect(clientConfig).toMatchObject({
      lightbox: false,
      light: { layout: 'elk' },
      dark: { layout: 'elk' },
      iconPacks,
    });
  });

  it("gives Mermaid's own look its themes, the mark for the runtime and the figure's three colours", () => {
    const { clientConfig, paletteCss: css } = resolveAssets({
      palette: 'mermaid',
      darkSelector: 'html.dark',
    });
    expect(clientConfig).toMatchObject({
      palette: 'mermaid',
      light: { theme: 'default' },
      dark: { theme: 'dark' },
    });
    expect(clientConfig.light).not.toHaveProperty('themeVariables');
    expect(css).toBe(paletteCss('mermaid', 'html.dark'));
    expect(css.match(/--mermaid-/g)).toHaveLength(6);
  });

  it('gives a client config that survives JSON, so a build can write it into a page', () => {
    const { clientConfig } = resolveAssets();
    expect(JSON.parse(JSON.stringify(clientConfig))).toEqual(clientConfig);
  });

  it('throws on a dark selector that cannot match the root element', () => {
    expect(() => resolveAssets({ darkSelector: 'html .dark' })).toThrow(/darkSelector/);
  });

  it('throws on a bad palette', () => {
    expect(() => resolveAssets({ palette: { light: { node: 'red' } } })).toThrow(
      /palette light\.node/,
    );
  });
});

/** The subpaths a project without Astro uses, with the source each is compiled from. */
const { exports } = JSON.parse(readFileSync(join(SRC, '..', 'package.json'), 'utf8')) as {
  exports: Record<string, { default: string } | string>;
};
const ASTRO_FREE = [
  './satteri',
  './remark',
  './markdown-it',
  './client',
  './lightbox',
  './palettes',
  './mermaid-config',
  './grammar',
  './setup',
];

function graphOf(subpath: string) {
  const entry = exports[subpath];
  if (typeof entry !== 'object') throw new Error(`package.json exports no ${subpath}`);
  const file = entry.default.replace('./dist/', '').replace(/\.js$/, '.ts');
  return importGraph(join(SRC, file));
}

describe('the subpaths for projects without Astro', () => {
  it.each(ASTRO_FREE)('%s loads nothing from Astro', (subpath) => {
    for (const [file, specifiers] of graphOf(subpath)) {
      for (const specifier of specifiers) {
        expect(specifier, `imported by ${relative(SRC, file)}`).not.toMatch(
          /^(astro([:/]|$)|astro-|@astrojs\/)|\.astro$/,
        );
      }
    }
  });

  it('./setup loads no package and no Node builtin, so it runs in a browser too', () => {
    const bare = [...graphOf('./setup').values()]
      .flat()
      .filter((specifier) => !specifier.startsWith('.'));
    expect(bare).toEqual([]);
  });
});
