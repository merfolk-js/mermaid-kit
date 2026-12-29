import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { JSDOM } from 'jsdom';

export interface Fixture {
  name: string;
  /** The fixture's project folder, relative to the repository root. */
  dir: string;
  highlighter: 'shiki' | 'expressive-code';
  starlight: boolean;
  /** Whether the fixture sets `validate: 'mermaid-lint'`. */
  validate: boolean;
  /** Whether the fixture sets `motion: true` (those that use `kitOptions()`). */
  motion: boolean;
}

export const FIXTURES: Fixture[] = [
  {
    name: 'satteri-shiki',
    dir: 'fixtures/satteri-shiki',
    highlighter: 'shiki',
    starlight: false,
    validate: false,
    motion: true,
  },
  {
    name: 'satteri-ec',
    dir: 'fixtures/satteri-ec',
    highlighter: 'expressive-code',
    starlight: false,
    validate: false,
    motion: false,
  },
  {
    name: 'unified-shiki',
    dir: 'fixtures/unified-shiki',
    highlighter: 'shiki',
    starlight: false,
    validate: false,
    motion: true,
  },
  {
    name: 'starlight-satteri',
    dir: 'fixtures/starlight-satteri',
    highlighter: 'expressive-code',
    starlight: true,
    validate: true,
    motion: false,
  },
  {
    name: 'starlight-unified',
    dir: 'fixtures/starlight-unified',
    highlighter: 'expressive-code',
    starlight: true,
    validate: true,
    motion: false,
  },
  // The same two sites, set up by the Starlight plugin and not by mermaidKit().
  {
    name: 'starlight-plugin-satteri',
    dir: 'fixtures/starlight-plugin-satteri',
    highlighter: 'expressive-code',
    starlight: true,
    validate: true,
    motion: false,
  },
  {
    name: 'starlight-plugin-unified',
    dir: 'fixtures/starlight-plugin-unified',
    highlighter: 'expressive-code',
    starlight: true,
    validate: true,
    motion: false,
  },
];

/**
 * satteri-shiki built with `inject: false` into `dist-inject-off/` by `pnpm build:fixtures`. Only
 * its `/assets/` page uses the layout with `<MermaidAssets />` and the stylesheet import.
 */
export const INJECT_OFF = {
  fixture: FIXTURES[0]!,
  name: 'satteri-shiki-inject-off',
  outDir: 'dist-inject-off',
  env: { MERMAID_KIT_INJECT: 'false', MERMAID_KIT_OUT: 'dist-inject-off' },
} as const;

/**
 * satteri-shiki built with `palette: 'mermaid'` and `fences: 'marked'` into `dist-own-look/` by
 * `pnpm build:fixtures`. Its Markdown pages have code blocks where the other builds have
 * diagrams, except the fence on `/fence-flags/` with `diagram`. `<MermaidDiagram>` still draws.
 */
export const OWN_LOOK = {
  fixture: FIXTURES[0]!,
  name: 'satteri-shiki-own-look',
  outDir: 'dist-own-look',
  env: {
    MERMAID_KIT_PALETTE: 'mermaid',
    MERMAID_KIT_FENCES: 'marked',
    MERMAID_KIT_OUT: 'dist-own-look',
  },
} as const;

/**
 * The sites without Astro: a Markdown processor, its adapter and Vite. Not in `FIXTURES`, whose
 * suites and specs expect the shared pages on an Astro site. They have their own test file and
 * their own Playwright projects.
 */
export const PLAIN_SITES = [
  { name: 'plain-satteri', dir: 'fixtures/plain-satteri', processor: 'satteri' },
  { name: 'plain-markdown-it', dir: 'fixtures/plain-markdown-it', processor: 'markdown-it' },
] as const;

/**
 * The VitePress sites, built with `@merfolk-js/vitepress-mermaid-kit`: the same one on VitePress 1
 * and on the alpha of VitePress 2. They have pages of their own and, like `PLAIN_SITES`, their own
 * test file and Playwright projects.
 */
export const VITEPRESS_SITES = [
  { name: 'vitepress', dir: 'fixtures/vitepress' },
  { name: 'vitepress-2', dir: 'fixtures/vitepress-2' },
] as const;

/**
 * The Eleventy blog, built with `@merfolk-js/eleventy-mermaid-kit`. It has posts of its own and,
 * like `VITEPRESS_SITES`, its own test file and Playwright project. `pnpm build:fixtures` builds it
 * again with `inject: false` into `dist-inject-off/`, where the layout has the `mermaidKitAssets`
 * shortcode instead.
 */
export const ELEVENTY = {
  name: 'eleventy',
  dir: 'fixtures/eleventy',
  injectOffDir: 'dist-inject-off',
} as const;

const CONTENT = 'fixtures/shared/content';

/** Every page built from the shared content, by route: `flowchart`, `nested`, `plain`, ... */
export const CONTENT_ROUTES: string[] = readdirSync(CONTENT)
  .filter((file) => file.endsWith('.md'))
  .map((file) => file.slice(0, -'.md'.length))
  .sort();

/** Content pages that hold exactly one valid diagram. */
export const DIAGRAM_ROUTES = CONTENT_ROUTES.filter(
  (route) => !['broken', 'nested', 'plain'].includes(route),
);

/** The routes `component.astro` renders again with `<MermaidDiagram>`, one per section. */
export const COMPONENT_ROUTES = ['flowchart', 'mindmap-indent', 'html-in-source'];

/**
 * The first figure in `container` and its caption as HTML, re-serialised and with the whitespace
 * between tags gone. Throws when either is missing.
 */
export function figureHtml(container: Element): string {
  const figure = container.querySelector('div.mermaid-figure');
  if (!figure) throw new Error('no div.mermaid-figure');
  const caption = figure.nextElementSibling;
  if (!caption?.matches('p.mermaid-caption')) throw new Error('no p.mermaid-caption after it');
  return (figure.outerHTML + caption.outerHTML).replace(/>\s+</g, '><').replace(/\s+/g, ' ');
}

/** The body of the only `mermaid` fence in a shared content page, as written. */
export function sourceOf(route: string): string {
  const markdown = readFileSync(join(CONTENT, `${route}.md`), 'utf8');
  const match = /```mermaid\n([\s\S]*?)\n```/.exec(markdown);
  if (!match) throw new Error(`${route}.md has no mermaid fence`);
  return match[1]!;
}

/** The built HTML of a route (`flowchart`, `component`, ...) in a fixture's output folder. */
export function page(
  fixture: Pick<Fixture, 'dir'>,
  route: string,
  outDir = join(fixture.dir, 'dist'),
): string {
  return readFileSync(join(outDir, route, 'index.html'), 'utf8');
}

export type Doc = Document;

/**
 * The page as a DOM, parsed the way a browser parses it. Scripts and styles are not loaded. Not
 * happy-dom: its parser misreads text such as `A --> B` left unescaped in a `pre`.
 */
export function parse(html: string): Doc {
  return new JSDOM(html).window.document;
}

/** A built asset, by the root-relative URL the page uses for it. */
export function asset(fixture: Fixture, url: string): string {
  return readFileSync(join(fixture.dir, 'dist', url), 'utf8');
}

/**
 * The code of every module script the page runs and the modules they import statically: what
 * loads with the page. Dynamic imports (Mermaid, the lightbox) are left out.
 */
export function pageScripts(outDir: string, doc: Doc): string[] {
  const seen = new Set<string>();
  const code: string[] = [];
  const visit = (url: string) => {
    if (seen.has(url)) return;
    seen.add(url);
    const js = readFileSync(join(outDir, url), 'utf8');
    code.push(js);
    for (const [, specifier] of js.matchAll(/(?:from|import)\s*["'`](\.\/[^"'`]+)["'`]/g)) {
      visit(new URL(specifier!, `http://x${url}`).pathname);
    }
  };
  for (const script of doc.querySelectorAll('script[type="module"]')) {
    const src = script.getAttribute('src');
    if (src) visit(src);
    else code.push(script.textContent ?? '');
  }
  return code;
}
