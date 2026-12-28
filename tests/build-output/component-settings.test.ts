import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { astroBuild } from './build.js';
import { COMPONENT_ROUTES, FIXTURES, figureHtml, page, parse, sourceOf } from './fixtures.js';

// Astro's defaults, with one site setting changed per build.
const fixture = FIXTURES.find((f) => f.name === 'satteri-shiki')!;

const VARIANTS = {
  jsx: { MERMAID_KIT_COMPRESS_HTML: 'jsx' },
  plain: { MERMAID_KIT_SYNTAX_HIGHLIGHT: 'false' },
  partsOff: { MERMAID_KIT_PARTS: 'off' },
  noLightbox: { MERMAID_KIT_PARTS: 'no-lightbox' },
  codeThemes: { MERMAID_KIT_CODE_THEMES: 'light-dark' },
} satisfies Record<string, Record<string, string>>;
type Variant = keyof typeof VARIANTS;

/** This process's environment without the variables Vitest sets for Vite (see feed.test.ts). */
const buildEnv = Object.fromEntries(
  Object.entries(process.env).filter(
    ([key]) =>
      !['BASE_URL', 'MODE', 'DEV', 'PROD', 'SSR', 'NODE_ENV', 'TEST'].includes(key) &&
      !key.startsWith('VITEST'),
  ),
);

const root = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-settings-'));
const outDir = (variant: Variant) => join(root, variant, 'dist');
const logs = new Map<Variant, string>();

beforeAll(async () => {
  // Side by side: each build has its own cache, where the kit keeps its state.
  await Promise.all(
    (Object.keys(VARIANTS) as Variant[]).map(async (variant) => {
      const { stdout, stderr } = await astroBuild({
        cwd: fixture.dir,
        env: {
          ...buildEnv,
          ...VARIANTS[variant],
          MERMAID_KIT_OUT: outDir(variant),
          MERMAID_KIT_CACHE: join(root, variant, 'cache'),
        },
        maxBuffer: 64 * 1024 * 1024,
      });
      logs.set(variant, stdout + stderr);
    }),
  );
}, 300_000);

afterAll(() => {
  rmSync(root, { recursive: true, force: true });
});

// Astro's default `compressHTML: 'jsx'` collapses whitespace at line breaks in template text.
// `<MermaidDiagram>` gets its source as a prop and writes it as an expression, which that leaves
// alone: whether the prop is a template literal in the page or an imported string.
describe("<MermaidDiagram> with compressHTML: 'jsx'", () => {
  const component = () => parse(page(fixture, 'component', outDir('jsx')));
  const LITERAL =
    'mindmap\n  root((Kit))\n    Figures\n      Captions\n        Links\n    Feeds\n      Images';

  it.each([
    ['literal-mindmap', 'a template literal in the page', () => LITERAL],
    ['mindmap-indent', 'an imported string', () => sourceOf('mindmap-indent')],
    ['flowchart', 'an imported string', () => sourceOf('flowchart')],
    ['html-in-source', 'an imported string', () => sourceOf('html-in-source')],
  ])('keeps the %s source, given as %s, byte for byte', (id, _how, source) => {
    const figure = component().getElementById(id)!.querySelector('div.mermaid-figure')!;
    const pre = figure.querySelector('pre.mermaid')!;
    expect(pre.textContent).toBe(source());
    expect(pre.getAttribute('data-diagram')).toBe(source());
    expect(figure.querySelector('.mermaid-source')!.textContent).toBe(source());
  });

  it('logs no compressHTML warning', () => {
    expect(logs.get('jsx')).not.toContain('compressHTML');
  });
});

describe('<MermaidDiagram> with syntaxHighlight: false', () => {
  const component = () => parse(page(fixture, 'component', outDir('plain')));

  it.each(COMPONENT_ROUTES)('writes the %s source as plain pre > code', (route) => {
    const source = component().getElementById(route)!.querySelector('.mermaid-source')!;
    const pre = source.querySelector(':scope > pre');
    expect(pre).not.toBeNull();
    expect(pre!.attributes).toHaveLength(0);
    expect(pre!.querySelector(':scope > code')!.attributes).toHaveLength(0);
    expect(source.querySelector('span[style]')).toBeNull();
  });

  it.each(COMPONENT_ROUTES)('matches the Markdown figure for %s', (route) => {
    const markdown = parse(page(fixture, route, outDir('plain'))).body;
    expect(figureHtml(component().getElementById(route)!)).toBe(figureHtml(markdown));
  });
});

// A Shiki site with a light and a dark code theme: the component's source view takes the site's
// `markdown.shikiConfig`, as a fence's does, rather than a fixed theme.
describe('<MermaidDiagram> on a site with a light and a dark code theme', () => {
  const component = () => parse(page(fixture, 'component', outDir('codeThemes')));

  it.each(COMPONENT_ROUTES)('highlights the %s source with both themes and word wrap', (route) => {
    const pre = component()
      .getElementById(route)!
      .querySelector('.mermaid-source > pre.astro-code')!;
    expect([...pre.classList]).toEqual([
      'astro-code',
      'astro-code-themes',
      'github-light',
      'github-dark',
    ]);
    expect(pre.getAttribute('style')).toMatch(/--shiki-dark:#[0-9a-f]{6}/i);
    expect(pre.getAttribute('style')).toMatch(/white-space: ?pre-wrap/);
    expect(pre.querySelector('span[style*="--shiki-dark:"]')).not.toBeNull();
  });

  it.each(COMPONENT_ROUTES)('matches the Markdown figure for %s', (route) => {
    const markdown = parse(page(fixture, route, outDir('codeThemes'))).body;
    expect(figureHtml(component().getElementById(route)!)).toBe(figureHtml(markdown));
  });
});

describe('<MermaidDiagram> props on a site with captions, lightbox and sourceView off', () => {
  const component = () => parse(page(fixture, 'component', outDir('partsOff')));

  it.each(['all-on', 'flowchart', 'bare'])(
    'cannot turn a part back on (%s): the diagram alone in its figure',
    (id) => {
      const figure = component().getElementById(id)!.querySelector('div.mermaid-figure')!;
      expect([...figure.children].map((child) => child.tagName)).toEqual(['PRE']);
      expect(figure.nextElementSibling).toBeNull();
    },
  );

  it('leaves a written caption that does not show out of the diagram name', () => {
    const doc = parse(page(fixture, 'written-caption', outDir('partsOff')));
    const names = [...doc.querySelectorAll('#markdown pre.mermaid, #component pre.mermaid')].map(
      (pre) => pre.getAttribute('data-name'),
    );
    expect(names).toEqual([
      ...['Flowchart', 'Flowchart', 'Sequence diagram', 'Flowchart', 'Flowchart'],
      ...['Flowchart', 'Flowchart', 'Sequence diagram', 'Flowchart', 'Flowchart'],
    ]);
  });
});

describe('lightbox: false on the site', () => {
  // The source view is shown only by the lightbox's </> button, so it goes too.
  it.each(['flowchart', 'mindmap'])(
    'leaves the Markdown figure on %s with no source view',
    (route) => {
      const figure = parse(page(fixture, route, outDir('noLightbox'))).querySelector(
        'div.mermaid-figure',
      )!;
      expect([...figure.children].map((child) => child.tagName)).toEqual(['PRE']);
      expect(figure.nextElementSibling?.matches('p.mermaid-caption')).toBe(true);
    },
  );

  it("loads the kit's stylesheet without the lightbox's rules", () => {
    const css = (build: string) =>
      [...parse(page(fixture, 'flowchart', build)).querySelectorAll('link[rel="stylesheet"]')]
        .map((link) => readFileSync(join(build, link.getAttribute('href')!), 'utf8'))
        .join('\n');
    const without = css(outDir('noLightbox'));
    expect(without).toContain('p.mermaid-caption');
    expect(without).toContain('--mermaid-lightbox-gutter');
    expect(without).not.toMatch(/\.mermaid-(?:lightbox|enlarge|source)/);
    // The same site with the lightbox on.
    expect(css(outDir('plain'))).toMatch(/\.mermaid-enlarge/);
  });

  it('leaves <MermaidDiagram> with no source view, whatever its props say', () => {
    const component = parse(page(fixture, 'component', outDir('noLightbox')));
    for (const id of ['flowchart', 'all-on']) {
      const figure = component.getElementById(id)!.querySelector('div.mermaid-figure')!;
      expect([...figure.children].map((child) => child.tagName)).toEqual(['PRE']);
    }
  });
});
