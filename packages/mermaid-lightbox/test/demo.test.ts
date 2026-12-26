// @vitest-environment node
// The hosted demo's link previews and crawler files: each page links the share
// card, and the sitemap lists exactly the pages' canonical addresses.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const SITE = 'https://merfolk-mermaid-lightbox.jasonworden.com';
const demo = new URL('../demo/', import.meta.url);
const read = (file: string) => readFileSync(new URL(file, demo));
const pages = readdirSync(demo).filter((file) => file.endsWith('.html'));

describe.each(pages)('demo/%s', (page) => {
  const html = read(page).toString('utf8');

  it('links the share card with its size and alt text, and a large-image preview', () => {
    expect(html.replace(/\s+/g, ' ')).toContain(
      `<meta property="og:image" content="${SITE}/og-card.png" />`,
    );
    expect(html).toContain('<meta property="og:image:width" content="1200" />');
    expect(html).toContain('<meta property="og:image:height" content="630" />');
    expect(html).toMatch(/<meta property="og:image:alt" content="[^"]+" \/>/);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it('links only icons that are in demo/', () => {
    const icons = [...html.matchAll(/<link rel="(?:icon|apple-touch-icon)" href="([^"]+)"/g)];
    expect(icons.length).toBeGreaterThan(0);
    for (const [, href = ''] of icons) expect(() => read(href), href).not.toThrow();
  });
});

describe('crawler files', () => {
  it('has a 1200x630 share card', () => {
    const card = read('og-card.png');
    // A PNG's IHDR holds its width and height at bytes 16 and 20.
    expect([card.readUInt32BE(16), card.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it("lists exactly the pages' canonical addresses in the sitemap", () => {
    const canonicals = pages.map(
      (page) =>
        read(page)
          .toString('utf8')
          .match(/<link rel="canonical" href="([^"]+)"/)?.[1],
    );
    const sitemap = read('sitemap.xml').toString('utf8');
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
    expect(locs.sort()).toEqual(canonicals.sort());
  });

  it('names the sitemap in robots.txt and lets every crawler in', () => {
    const robots = read('robots.txt').toString('utf8');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).not.toMatch(/^Disallow: \/\s*$/m);
    expect(robots.split('\n')).toContain(`Sitemap: ${SITE}/sitemap.xml`);
  });
});
