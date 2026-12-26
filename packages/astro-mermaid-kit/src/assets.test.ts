import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clientConfig, paletteCss, resetWarnings } from '@merfolk-js/mermaid-kit/internal';
import { STATE_ENV, initState, resolveOptions } from '@merfolk-js/mermaid-kit/internal/build';
import type { MermaidKitOptions } from '@merfolk-js/mermaid-kit/internal/build';
import { mermaidAssets } from './assets.js';

let cacheRoot: string;
let previous: string | undefined;

beforeEach(() => {
  previous = process.env[STATE_ENV];
  cacheRoot = mkdtempSync(join(tmpdir(), 'amk-assets-'));
});

afterEach(() => {
  if (previous === undefined) delete process.env[STATE_ENV];
  else process.env[STATE_ENV] = previous;
  rmSync(cacheRoot, { recursive: true, force: true });
});

function init(user: MermaidKitOptions) {
  const resolved = resolveOptions(user);
  initState(pathToFileURL(`${cacheRoot}/`), resolved, { base: '/' });
  return resolved;
}

describe('mermaidAssets', () => {
  it('emits nothing while the integration injects both', () => {
    init({});
    expect(mermaidAssets()).toEqual({});
  });

  it('emits nothing for the stylesheet alone: the site imports it, the palette is injected', () => {
    init({ inject: { styles: false } });
    expect(mermaidAssets()).toEqual({});
  });

  it('emits the palette variables when the palette is not injected', () => {
    const resolved = init({ inject: { palette: false }, palette: 'rose-teal' });
    expect(mermaidAssets()).toEqual({
      paletteCss: paletteCss(resolved.palette, resolved.darkSelector),
    });
  });

  it('emits the runtime config the injected script gets when the runtime is not injected', () => {
    const resolved = init({ inject: { runtime: false }, lightbox: false });
    const { clientConfigJson, paletteCss: css } = mermaidAssets();
    expect(css).toBeUndefined();
    expect(JSON.parse(clientConfigJson!)).toEqual(clientConfig(resolved));
  });

  it('emits both with inject: false', () => {
    init({ inject: false });
    expect(Object.keys(mermaidAssets()).sort()).toEqual(['clientConfigJson', 'paletteCss']);
  });

  it('cannot end the element it is written into', () => {
    // A dark selector may quote any text, and mermaidConfig may hold any string.
    init({
      inject: false,
      darkSelector: "html[data-x='</style><b>']",
      mermaidConfig: { themeCSS: '</script><b>' },
    });
    const { clientConfigJson, paletteCss: css } = mermaidAssets();
    expect(css).not.toContain('<');
    expect(clientConfigJson).not.toContain('<');
    expect(JSON.parse(clientConfigJson!).light.themeCSS).toBe('</script><b>');
  });

  it('carries inline icon packs, with their SVG markup escaped', () => {
    const icons = { icons: { box: { body: '<rect/></script>' } } };
    init({
      inject: false,
      iconPacks: [
        { name: 'kit', icons },
        { name: 'web', url: '/w.json' },
      ],
    });
    const { clientConfigJson } = mermaidAssets();
    expect(clientConfigJson).not.toContain('<');
    expect(JSON.parse(clientConfigJson!).iconPacks).toEqual([
      { name: 'kit', icons },
      { name: 'web', url: '/w.json' },
    ]);
  });
});

describe('mermaidAssets without the build state', () => {
  // A page rendered on demand runs in the server, where the integration did not run.
  it('emits nothing and warns once, naming <MermaidAssets> and prerendering', () => {
    delete process.env[STATE_ENV];
    resetWarnings();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(mermaidAssets()).toEqual({});
      expect(mermaidAssets()).toEqual({});
      expect(warn).toHaveBeenCalledTimes(1);
      const message = String(warn.mock.calls[0]![0]);
      expect(message).toMatch(/^\n\[mermaid-kit\] <MermaidAssets>/);
      expect(message).toContain('prerendered');
    } finally {
      warn.mockRestore();
    }
  });
});
