import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveMermaidConfig } from '@merfolk-js/mermaid-kit/mermaid-config';
import { describe, expect, it } from 'vitest';
import * as main from './index.js';
import * as internal from './internal.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { exports } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  exports: Record<string, { default: string } | string>;
};

/** The subpaths that are the core package's own, with the values each exports. Types are not listed. */
const FROM_CORE: Record<string, string[]> = {
  './satteri': ['SOURCE_COPY_META', 'satteriMermaid'],
  './remark': ['SOURCE_COPY_META', 'remarkMermaid'],
  './markdown-it': ['markdownItMermaid'],
  './feed': ['feedFigure', 'feedHtml', 'feedImagePath'],
  './grammar': ['mermaidGrammar', 'mermaidInMarkdown'],
  './palettes': [
    'PRESETS',
    'checkPalette',
    'contrast',
    'definePalette',
    'neutral',
    'resolvePalette',
    'roseTeal',
    'themeVariables',
  ],
  './mermaid-config': [
    'PRESETS',
    'definePalette',
    'neutral',
    'resolveMermaidConfig',
    'resolvePalette',
    'roseTeal',
    'themeVariables',
  ],
  './setup': ['resolveAssets'],
  './client': ['start'],
  './lightbox': ['enhanceImages', 'enhanceLightbox', 'enhanceMermaid'],
  './lightbox/zoom': ['zoom'],
  './lightbox/source': ['sourcePanel'],
  './client/dev-deps': ['elkLayouts', 'icons', 'mermaid'],
};

const STYLESHEETS = [
  './styles.css',
  './styles-no-zoom.css',
  './styles-no-source-panel.css',
  './styles-no-zoom-no-source-panel.css',
  './styles-no-lightbox.css',
];

/** The source file a subpath is compiled from. */
function sourceOf(subpath: string): string {
  const entry = exports[subpath];
  if (typeof entry !== 'object') throw new Error(`package.json exports no ${subpath}`);
  return join(ROOT, entry.default.replace('./dist/', 'src/').replace(/\.js$/, '.ts'));
}

describe('the subpath exports', () => {
  it('are the ones sites import', () => {
    expect(Object.keys(exports).sort()).toEqual(
      ['.', './components', './internal', ...STYLESHEETS, ...Object.keys(FROM_CORE)].sort(),
    );
  });

  it.each(Object.entries(FROM_CORE))("%s is the core's, name for name", async (subpath, names) => {
    const ours = (await import(sourceOf(subpath))) as Record<string, unknown>;
    const coreFile = import.meta.resolve(`@merfolk-js/mermaid-kit/${subpath.slice(2)}`);
    const core = (await import(/* @vite-ignore */ fileURLToPath(coreFile))) as typeof ours;
    expect(Object.keys(ours).sort()).toEqual(names);
    for (const name of names) expect(ours[name], name).toBe(core[name]);
  });

  // `export *` also carries the types, which the names above do not show. Nothing but the core is
  // loaded, so a site without Astro can go on using these.
  it.each(Object.keys(FROM_CORE))('%s only re-exports the core', (subpath) => {
    const code = readFileSync(sourceOf(subpath), 'utf8').replace(/^\/\/.*\n/gm, '');
    expect(code).toBe(`export * from '@merfolk-js/mermaid-kit/${subpath.slice(2)}';\n`);
  });

  it('. has the integration and resolveMermaidConfig', () => {
    expect(Object.keys(main).sort()).toEqual(['default', 'mermaidKit', 'resolveMermaidConfig']);
    expect(main.default).toBe(main.mermaidKit);
    expect(main.resolveMermaidConfig).toBe(resolveMermaidConfig);
  });

  it('./internal has what the components import', () => {
    const component = readFileSync(join(ROOT, 'src/components/MermaidDiagram.astro'), 'utf8');
    const [, names] = /import \{([^}]+)\} from '@merfolk-js\/astro-mermaid-kit\/internal'/.exec(
      component,
    )!;
    const imported = names!.split(',').map((name) => name.trim());
    expect(Object.keys(internal)).toEqual(
      expect.arrayContaining(['mermaidAssets', ...imported.filter(Boolean)]),
    );
  });

  it.each(STYLESHEETS)("%s is this package's own copy of the core's stylesheet", (subpath) => {
    const file = subpath.slice(2);
    expect(exports[subpath]).toBe(`./dist/${file}`);
    const core = fileURLToPath(import.meta.resolve(`@merfolk-js/mermaid-kit/${file}`));
    expect(readFileSync(join(ROOT, 'dist', file), 'utf8')).toBe(readFileSync(core, 'utf8'));
  });
});

// Vite resolves the names in the components from the site, where under pnpm the core is not found.
it('the components, which ship as source, import nothing from the core by name', () => {
  for (const file of ['MermaidAssets.astro', 'MermaidDiagram.astro', 'MermaidRuntime.astro']) {
    const code = readFileSync(join(ROOT, 'src/components', file), 'utf8');
    expect(code, file).not.toContain('@merfolk-js/mermaid-kit');
  }
});
