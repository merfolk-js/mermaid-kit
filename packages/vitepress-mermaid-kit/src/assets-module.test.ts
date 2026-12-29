import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { roseTeal } from '@merfolk-js/mermaid-kit/palettes';
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';
import type { UserConfig } from 'vitepress';
import { describe, expect, it } from 'vitest';
import { withMermaidKit } from './index.js';
import type { VitePressKitOptions } from './index.js';

interface Hooks {
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
  onLog(level: string, log: { code: string; id: string }): boolean | undefined;
  config(): {
    optimizeDeps: { include: string[]; exclude: string[] };
    ssr: { noExternal: string[] };
  };
}

/** The Vite plugin the config gets. */
const plugin = (options?: VitePressKitOptions): Hooks =>
  withMermaidKit<UserConfig>({}, options).vite!.plugins![0] as unknown as Hooks;

/** What a module gets when it imports `id`. */
function load(id: string, options?: VitePressKitOptions): string {
  const hooks = plugin(options);
  return hooks.load(hooks.resolveId(id)!)!;
}

/** A stylesheet of the core's. */
const coreCss = (file: string): string =>
  readFileSync(fileURLToPath(import.meta.resolve(`@merfolk-js/mermaid-kit/${file}`)), 'utf8');

describe('the virtual modules', () => {
  it("hold the runtime config, and the stylesheet and palette, on VitePress's dark selector", () => {
    const { clientConfig, paletteCss } = resolveAssets({ darkSelector: 'html.dark' });
    expect(load('virtual:vitepress-mermaid-kit')).toBe(
      `export const clientConfig = ${JSON.stringify(clientConfig)};`,
    );
    expect(
      load('virtual:vitepress-mermaid-kit/styles.css').startsWith(
        `${coreCss('styles.css')}\n${paletteCss}\n`,
      ),
    ).toBe(true);
  });

  it("give the source view the background of VitePress's code blocks", () => {
    expect(load('virtual:vitepress-mermaid-kit/styles.css')).toContain(
      '.mermaid-source > pre.shiki{background-color:var(--vp-code-block-bg)}',
    );
  });

  it("have none of the lightbox's or the source view's rules with lightbox: false", () => {
    const { paletteCss } = resolveAssets({ darkSelector: 'html.dark' });
    expect(load('virtual:vitepress-mermaid-kit/styles.css', { lightbox: false })).toBe(
      `${coreCss('styles-no-lightbox.css')}\n${paletteCss}\n`,
    );
  });

  it('have no zoom styles, and tell the runtime, with zoom: false', () => {
    const css = load('virtual:vitepress-mermaid-kit/styles.css', { zoom: false });
    expect(css.startsWith(coreCss('styles-no-zoom.css'))).toBe(true);
    expect(css).not.toContain('.mermaid-lightbox-zoom');
    expect(load('virtual:vitepress-mermaid-kit', { zoom: false })).toContain('"zoom":false');
  });

  it('have the source panel, and tell the runtime, with sourcePanel: true', () => {
    const css = load('virtual:vitepress-mermaid-kit/styles.css', { sourcePanel: true });
    expect(css.startsWith(`${coreCss('styles.css')}\n${coreCss('source-panel.css')}`)).toBe(true);
    expect(load('virtual:vitepress-mermaid-kit', { sourcePanel: true })).toContain(
      '"sourcePanel":true',
    );
    expect(load('virtual:vitepress-mermaid-kit/styles.css')).not.toContain(
      '.mermaid-lightbox-source-',
    );
  });

  it('follow the options', () => {
    const options: VitePressKitOptions = {
      palette: 'rose-teal',
      darkSelector: "html[data-theme='dark']",
      lightbox: false,
      mermaidConfig: { layout: 'elk' },
      iconPacks: [{ name: 'logos', url: '/logos.json' }],
      // Not the runtime's: must not reach the browser.
      figureClass: 'wide',
    };
    const css = load('virtual:vitepress-mermaid-kit/styles.css', options);
    expect(css).toContain(roseTeal.light.node);
    expect(css).toContain("}html[data-theme='dark']{");
    const code = load('virtual:vitepress-mermaid-kit', options);
    expect(code).toContain('"lightbox":false');
    expect(code).toContain('"layout":"elk"');
    expect(code).toContain('"url":"/logos.json"');
    expect(code).not.toContain('wide');
  });

  it('leaves every other module alone', () => {
    const hooks = plugin();
    expect(hooks.resolveId('virtual:other')).toBeUndefined();
    expect(hooks.load('/src/a.js')).toBeUndefined();
  });
});

it("drops Rollup's warning about a comment in Mermaid, and no other", () => {
  const { onLog } = plugin();
  const id = '/node_modules/@mermaid-js/core/dist/a.js';
  expect(onLog('warn', { code: 'INVALID_ANNOTATION', id })).toBe(false);
  expect(onLog('warn', { code: 'INVALID_ANNOTATION', id: '/src/a.js' })).toBeUndefined();
  expect(onLog('warn', { code: 'CIRCULAR_DEPENDENCY', id })).toBeUndefined();
});

describe('the Vite settings', () => {
  it('bundle both packages for SSR, where Node cannot import the virtual modules or find the kit', () => {
    expect(plugin().config().ssr.noExternal).toEqual([
      '@merfolk-js/vitepress-mermaid-kit',
      '@merfolk-js/mermaid-kit',
    ]);
  });

  it('pre-bundle what the runtime loads, but not the theme entry, which imports virtual modules', () => {
    const { include, exclude } = plugin().config().optimizeDeps;
    expect(exclude).toEqual(['@merfolk-js/vitepress-mermaid-kit']);
    // Through this package: under pnpm the site cannot resolve the kit itself.
    expect(include).toHaveLength(2);
    for (const id of include) expect(id).toMatch(/^@merfolk-js\/vitepress-mermaid-kit > /);
  });
});
