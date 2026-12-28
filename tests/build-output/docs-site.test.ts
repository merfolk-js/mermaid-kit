import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pageScripts, parse, sourceOf } from './fixtures.js';

// The docs site is built by `pnpm docs:build`, which `pnpm build:fixtures` runs too.
const DIST = 'docs-site/dist';

const PAGES = [
  '',
  'getting-started',
  'options',
  'palettes',
  'motion',
  'feeds',
  'validation',
  'components',
  'manual-setup',
  'outside-astro',
  'vitepress',
  'eleventy',
  'coming-from-astro-mermaid',
  'gallery',
  'ai-tools',
];

/** The shared content page each Gallery diagram is copied from: one per diagram type. */
const GALLERY_ROUTES = [
  'architecture',
  'block',
  'c4-context',
  'c4-container',
  'c4-component',
  'c4-dynamic',
  'c4-deployment',
  'class-diagram',
  'er-diagram',
  'flowchart',
  'gantt',
  'git-graph',
  'journey',
  'kanban',
  'mindmap',
  'packet',
  'pie',
  'quadrant-chart',
  'radar',
  'requirement-diagram',
  'sankey',
  'sequence-diagram',
  'state-diagram',
  'timeline',
  'treemap',
  'xychart',
];

function docsPage(route: string) {
  const file = join(DIST, route, 'index.html');
  if (!existsSync(file)) {
    throw new Error(`${file} is missing; run pnpm docs:build first`);
  }
  return parse(readFileSync(file, 'utf8'));
}

describe('the docs site', () => {
  it.each(PAGES)('builds /%s', (route) => {
    const doc = docsPage(route);
    expect(doc.querySelector('h1, .hero h1')).not.toBeNull();
  });

  it('sends only the four icons the Gallery uses, inline, with the runtime', () => {
    const doc = docsPage('gallery');
    const code = pageScripts(DIST, doc).join('\n');
    for (const name of ['cloudflare-icon', 'github-actions', 'postgresql', 'astro']) {
      expect(code).toContain(name);
    }
    // Icons the site does not use, from the same sets.
    expect(code).not.toContain('nginx');
    expect(code).not.toContain('astro-icon');
    expect(code).not.toContain('githubactions');
  });

  it('draws the home page diagram as a kit figure', () => {
    expect(docsPage('').querySelectorAll('div.mermaid-figure')).toHaveLength(1);
  });

  it('draws the hero art on the home page only, hidden from assistive technology', () => {
    const art = docsPage('').querySelectorAll('.hero ~ svg.kit-hero-art');
    expect(art).toHaveLength(1);
    expect(art[0]!.getAttribute('aria-hidden')).toBe('true');
    expect(art[0]!.getAttribute('focusable')).toBe('false');
    // The headline and its buttons are still Starlight's.
    expect(docsPage('').querySelector('.hero h1#_top')).not.toBeNull();
    const github = docsPage('').querySelector('.hero a[href^="https://github.com/"]');
    expect(github?.getAttribute('target')).toBe('_blank');
    const notFound = parse(readFileSync(join(DIST, '404.html'), 'utf8'));
    for (const doc of [notFound, ...PAGES.filter(Boolean).map(docsPage)]) {
      expect(doc.querySelector('.kit-hero-art')).toBeNull();
    }
  });

  it('has one mermaid-figure per diagram type on the Gallery page', () => {
    const figures = docsPage('gallery').querySelectorAll('div.mermaid-figure');
    // One per type, and the architecture diagram drawn with icons from the `logos` pack.
    expect(figures).toHaveLength(GALLERY_ROUTES.length + 1);

    // Each figure holds the source of its own shared content page, so no type is missing or
    // repeated.
    const sources = [...figures].map((figure) => figure.querySelector('pre.mermaid')!.textContent);
    const withIcons = sources.filter((source) => source!.includes('(logos:'));
    expect(withIcons).toHaveLength(1);
    expect(withIcons[0]).toMatch(/^architecture-beta\n/);
    expect(sources.filter((source) => !withIcons.includes(source))).toEqual(
      GALLERY_ROUTES.map(sourceOf),
    );
  });
});

describe("the docs site's header, footer and phone menu", () => {
  it.each(PAGES)('has the llms.txt button and the Built with line on /%s', (route) => {
    const doc = docsPage(route);
    const button = doc.querySelector('header a.llms-link');
    expect(button?.getAttribute('href')).toBe('/ai-tools/');
    expect(button?.textContent).toContain('llms.txt');
    const credits = doc
      .querySelector('.site-footer .credits p')
      ?.textContent?.replace(/\s+/g, ' ')
      .trim();
    expect(credits).toMatch(
      /^Built with Astro, Starlight, Mermaid, mermaid-lint and mermaid-lightbox\.$/,
    );
  });

  it('adds a phone menu of the sidebar links to the home page, which has no sidebar', () => {
    const doc = docsPage('');
    const button = doc.querySelector('button[popovertarget="site-menu"]');
    const menu = doc.querySelector('nav#site-menu[popover]');
    expect(button).not.toBeNull();
    expect(menu).not.toBeNull();
    // Starlight's own sidebar list, which src/styles/sidebar.css draws as rows.
    const hrefs = [...menu!.querySelectorAll('ul.top-level a')].map((a) => a.getAttribute('href'));
    // Every sidebar page, in the sidebar's order, Getting started first.
    expect(hrefs[0]).toBe('/getting-started/');
    for (const route of PAGES.filter(Boolean)) expect(hrefs).toContain(`/${route}/`);
    expect(menu!.querySelector('summary .group-label')?.textContent?.trim()).toBe('Guide');
    // Starlight's own menu footer: the llms.txt button, GitHub and the theme switch.
    expect(menu!.querySelector('.mobile-preferences a.llms-link')).not.toBeNull();
  });

  it.each(PAGES)(
    'has the one-button theme switch, not the Dark / Light / Auto menu, on /%s',
    (route) => {
      const doc = docsPage(route);
      expect(doc.querySelector('header theme-toggle button')).not.toBeNull();
      expect(doc.querySelector('starlight-theme-select')).toBeNull();
    },
  );

  it.each(PAGES)('credits the maker and links to a new issue on /%s', (route) => {
    const doc = docsPage(route);
    const madeBy = doc.querySelector('.site-footer .made-by');
    expect(madeBy?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Made by Jason Worden.');
    expect(madeBy?.querySelector('a')?.getAttribute('href')).toBe('https://jasonworden.com/');
    expect(doc.querySelector('.site-footer .row p')?.textContent).toBe(
      'MIT licensed. Not affiliated with Mermaid or Mermaid Chart.',
    );
    const links = [...doc.querySelectorAll('.site-footer .links a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['npm', 'https://www.npmjs.com/package/@merfolk-js/astro-mermaid-kit'],
      ['GitHub', 'https://github.com/merfolk-js/mermaid-kit'],
      ['Report an issue', 'https://github.com/merfolk-js/mermaid-kit/issues/new'],
    ]);
  });

  it.each(PAGES)('opens every link to another site in a new tab on /%s', (route) => {
    const doc = docsPage(route);
    const external = [...doc.querySelectorAll('a[href^="http"]')].filter(
      (a) => new URL(a.getAttribute('href')!).host !== 'merfolk-astro.jasonworden.com',
    );
    expect(external.length).toBeGreaterThan(0);
    for (const a of external) {
      expect(a.getAttribute('target'), a.getAttribute('href')!).toBe('_blank');
      expect(a.getAttribute('rel'), a.getAttribute('href')!).toMatch(/\bnoopener\b/);
    }
  });

  it("links each docs page's source on GitHub from Edit page", () => {
    const edit = docsPage('getting-started').querySelector('a[href*="/edit/"]');
    expect(edit?.getAttribute('href')).toBe(
      'https://github.com/merfolk-js/mermaid-kit/edit/main/docs-site/src/content/docs/getting-started.md',
    );
    expect(edit?.textContent).toContain('Edit page');
  });

  it('offers no Edit page link on the home page, which is a landing page', () => {
    expect(docsPage('').querySelector('a[href*="/edit/"]')).toBeNull();
  });

  it.each(PAGES)('lists pages that exist to start from in the search dialog on /%s', (route) => {
    // Search.astro's script moves the list into the dialog in the browser.
    const template = docsPage(route).querySelector('template#search-start');
    const list = parse(template?.innerHTML ?? '');
    expect(list.querySelector('nav[aria-labelledby="search-start-label"]')).not.toBeNull();
    expect(list.querySelector('#search-start-label')?.textContent).toBe('Start here');
    const hrefs = [...list.querySelectorAll('li a')].map((a) => a.getAttribute('href')!);
    expect(hrefs).toEqual(['/getting-started/', '/options/', '/palettes/', '/gallery/']);
    for (const href of hrefs) expect(existsSync(join(DIST, href, 'index.html')), href).toBe(true);
  });

  it("leaves the docs pages to Starlight's own phone menu", () => {
    expect(docsPage('getting-started').querySelector('#site-menu')).toBeNull();
  });
});

describe("the docs site's home page", () => {
  it("links both starters' live demos from the setup section", () => {
    const hrefs = [...docsPage('').querySelectorAll('.setup a.starter-cta')].map((a) =>
      a.getAttribute('href'),
    );
    expect(hrefs).toEqual([
      'https://merfolk-astro-starter.jasonworden.com/',
      'https://merfolk-starlight-starter.jasonworden.com/',
    ]);
  });
});

describe("the docs site's llms.txt files", () => {
  const read = (file: string) => readFileSync(join(DIST, file), 'utf8');

  it('writes the index and links the other two', () => {
    const index = read('llms.txt');
    expect(index).toMatch(/^# astro-mermaid-kit\n/);
    expect(index).toContain('https://merfolk-astro.jasonworden.com/llms-full.txt');
    expect(index).toContain('https://merfolk-astro.jasonworden.com/llms-small.txt');
  });

  it('keeps one copy of each drawn diagram, as a mermaid fence', () => {
    const full = read('llms-full.txt');
    // The home page comes first: from its title to the next page's.
    const start = full.indexOf('# Mermaid diagrams for Astro, from a plain code fence\n');
    expect(start).toBeGreaterThan(-1);
    const home = full.slice(start, full.indexOf('\n# ', start + 1));
    // The home page shows its diagram's fence as an example, then the drawn figure. The figure
    // comes out once, from its source view, and not from pre.mermaid's text as well.
    expect(home.match(/fence\["A mermaid fence"\] --> kit/g)).toHaveLength(2);
    expect(home).toContain('```mermaid\nflowchart TD');
  });
});

describe("the docs site's link previews and search tags", () => {
  const SITE = 'https://merfolk-astro.jasonworden.com';
  const meta = (doc: ReturnType<typeof docsPage>, attr: string, name: string) =>
    doc.querySelector(`meta[${attr}="${name}"]`)?.getAttribute('content');

  it('ships a 1200x630 share card', () => {
    const card = readFileSync(join(DIST, 'og-card.png'));
    // A PNG's IHDR holds its width and height at bytes 16 and 20.
    expect([card.readUInt32BE(16), card.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it.each(PAGES)('links the card, with its size and alt text, from /%s', (route) => {
    const doc = docsPage(route);
    expect(meta(doc, 'property', 'og:image')).toBe(`${SITE}/og-card.png`);
    expect(meta(doc, 'property', 'og:image:width')).toBe('1200');
    expect(meta(doc, 'property', 'og:image:height')).toBe('630');
    expect(meta(doc, 'property', 'og:image:alt')).toBeTruthy();
    expect(meta(doc, 'name', 'robots')).toBeUndefined();
  });

  it('gives the home page a title that does not repeat the site name', () => {
    expect(docsPage('').querySelector('title')?.textContent).toBe(
      'astro-mermaid-kit: Mermaid diagrams for Astro, from a plain code fence',
    );
  });

  it('keeps the 404 page out of the index, with no canonical address', () => {
    const doc = parse(readFileSync(join(DIST, '404.html'), 'utf8'));
    expect(meta(doc, 'name', 'robots')).toBe('noindex, follow');
    expect(doc.querySelector('link[rel="canonical"]')).toBeNull();
    expect(meta(doc, 'property', 'og:url')).toBeUndefined();
  });

  it("names the sitemap's absolute address in robots.txt", () => {
    const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots.split('\n')).toContain(`Sitemap: ${SITE}/sitemap-index.xml`);
  });
});

/** Each docs page's Markdown version (docs-site/src/pages/[...slug].md.ts). */
describe('the docs pages as Markdown', () => {
  const SITE = 'https://merfolk-astro.jasonworden.com';
  const SOURCE = 'docs-site/src/content/docs';
  const slugs = readdirSync(SOURCE)
    .filter((file) => file.endsWith('.md'))
    .map((file) => file.slice(0, -3))
    .sort();
  const markdown = (slug: string) => readFileSync(join(DIST, `${slug}.md`), 'utf8');

  it('has one for every page but the home page and the 404 page', () => {
    const built = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.md'))
      .map((file) => file.slice(0, -3))
      .sort();
    expect(built).toEqual(slugs);
    const notFound = parse(readFileSync(join(DIST, '404.html'), 'utf8'));
    for (const doc of [docsPage(''), notFound]) {
      expect(doc.querySelector('page-actions, link[type="text/markdown"]')).toBeNull();
    }
  });

  it.each(slugs)('links /%s.md from the page, in its head and under its title', (slug) => {
    const doc = docsPage(slug);
    const alternate = doc.querySelector('link[rel="alternate"][type="text/markdown"]');
    expect(alternate?.getAttribute('href')).toBe(`${SITE}/${slug}.md`);
    expect(doc.querySelector('page-actions')?.getAttribute('data-href')).toBe(`/${slug}.md`);
    expect(doc.querySelector('page-actions a')?.getAttribute('href')).toBe(`/${slug}.md`);
  });

  // Without it, browsers read `Sätteri` as `SÃ¤tteri`. Only the live site shows that: the local
  // runtime adds a charset of its own.
  it('is sent as UTF-8, and so are the llms.txt files', () => {
    const headers = readFileSync(join(DIST, '_headers'), 'utf8');
    expect(headers).toMatch(/^\/\*\.md\n {2}Content-Type: text\/markdown; charset=utf-8$/m);
    expect(headers).toMatch(/^\/\*\.txt\n {2}Content-Type: text\/plain; charset=utf-8$/m);
  });

  it('opens with the title and the description', () => {
    expect(markdown('ai-tools')).toMatch(/^# Use with AI tools\n\n> The plain-text copies .+\n\n/);
  });

  it('keeps each diagram as its mermaid source', () => {
    const fences = (text: string) => text.match(/^```mermaid\n[\s\S]*?^```$/gm);
    const source = readFileSync(join(SOURCE, 'gallery.md'), 'utf8');
    expect(fences(markdown('gallery'))).toHaveLength(GALLERY_ROUTES.length + 1);
    expect(fences(markdown('gallery'))).toEqual(fences(source));
  });

  it.each(slugs)(
    'makes the links to this site in /%s.md absolute, and each leads to a file',
    (slug) => {
      const text = markdown(slug)
        .replace(/^[ \t]*(`{3,}).*\n[\s\S]*?^[ \t]*\1/gm, '')
        // Code that shows a link is not one.
        .replace(/`[^`\n]*\]\([^`\n]*`/g, '');
      expect(text).not.toMatch(/\]\((?:\.|\/|#)/);
      for (const [, address] of text.matchAll(/\]\((https:\/\/merfolk-astro\.[^)\s]*)/g)) {
        const { pathname } = new URL(address!);
        const file = pathname.endsWith('/') ? `${pathname}index.html` : pathname;
        expect(existsSync(join(DIST, file)), address).toBe(true);
      }
    },
  );
});
