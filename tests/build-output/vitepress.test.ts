import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { figureHtml, parse, VITEPRESS_SITES } from './fixtures.js';

describe.each(VITEPRESS_SITES)('the $name site', ({ name, dir }) => {
  const dist = join(dir, 'dist');
  const html = (route: string) => readFileSync(join(dist, `${route}.html`), 'utf8');

  /** The body of the page's `mermaid` fence, as written. */
  const sourceOf = (route: string) =>
    /```mermaid.*\n([^]*?)\n```/.exec(readFileSync(join(dir, `${route}.md`), 'utf8'))![1]!;

  it.each(['flowchart', 'mustache', 'mindmap', 'elk', 'written-caption'])(
    'has the full figure on /%s, with the source as written',
    (route) => {
      const doc = parse(html(route));
      const source = sourceOf(route);
      const pre = doc.querySelector('div.mermaid-figure > pre.mermaid')!;
      expect(pre.getAttribute('data-diagram')).toBe(source);
      expect(pre.textContent).toBe(source);

      const figure = pre.parentElement!;
      expect(figure.querySelector(':scope > button.mermaid-enlarge')).not.toBeNull();
      const view = figure.querySelector(':scope > div.mermaid-source')!;
      expect(view.hasAttribute('hidden')).toBe(true);
      expect(view.textContent).toBe(source);
      // Highlighted by VitePress, in more than one colour.
      const colours = [...view.querySelectorAll('pre.shiki span[style]')].map((span) =>
        span.getAttribute('style'),
      );
      expect(new Set(colours).size).toBeGreaterThan(1);
      expect(figure.nextElementSibling!.matches('p.mermaid-caption')).toBe(true);
    },
  );

  it('keeps `{{ }}` in a diagram and its caption, and still reads it elsewhere on the page', () => {
    const doc = parse(html('mustache'));
    expect(figureHtml(doc.body)).toContain('A{{Prepare}} --&gt; B{{ 1 + 1 }}');
    expect(doc.querySelector('p.mermaid-caption')!.textContent).toBe(
      'A Mermaid flowchart: Before {{ x }} after',
    );
    expect(doc.querySelector('.vp-doc p')!.textContent).toBe(
      "The page's own interpolation still works: 42.",
    );
  });

  it('leaves a code fence to VitePress', () => {
    const doc = parse(html('code'));
    const block = doc.querySelector('.vp-doc div.language-js')!;
    expect(block.querySelector('button.copy')).not.toBeNull();
    expect(block.querySelector('pre.shiki span[style]')).not.toBeNull();
    expect(doc.querySelector('.mermaid-figure')).toBeNull();
  });

  it('leaves a mermaid fence with code to VitePress too, without the word', () => {
    const doc = parse(html('code'));
    const block = doc.querySelector('.vp-doc div.language-mermaid')!;
    // VitePress 2 has the second class on a block with one theme for both modes, not on this one.
    expect(block.className.replace(' vp-adaptive-theme', '')).toBe('language-mermaid');
    expect(block.querySelector('span.lang')!.textContent).toBe('mermaid');
    expect(block.querySelector('button.copy')).not.toBeNull();
    const pre = block.querySelector('pre.shiki')!;
    expect(pre.textContent).toBe('flowchart LR\n  Shown --> AsCode');
    const colours = [...pre.querySelectorAll('span[style]')].map((span) =>
      span.getAttribute('style'),
    );
    expect(new Set(colours).size).toBeGreaterThan(1);
    expect(doc.querySelector('.mermaid-figure, pre.mermaid, .mermaid-caption')).toBeNull();
  });

  it('links a stylesheet with the kit, the palette and the dark selector on every page', () => {
    const href = parse(html('index'))
      .querySelector('link[rel~="stylesheet"][href*="style"]')!
      .getAttribute('href')!;
    const css = readFileSync(join(dist, href), 'utf8');
    expect(css).toContain('.mermaid-enlarge');
    expect(css).toMatch(/:root\{--mermaid-page:/);
    expect(css).toMatch(/html\.dark\{--mermaid-page:/);
  });

  it('does not load Mermaid with the page', () => {
    const doc = parse(html('code'));
    const loaded = [...doc.querySelectorAll('script[src], link[rel="modulepreload"]')].map((el) =>
      readFileSync(join(dist, el.getAttribute('src') ?? el.getAttribute('href')!), 'utf8'),
    );
    // Guards the check: the kit's runtime is in there.
    expect(loaded.join('')).toContain('data-diagram');
    expect(loaded.join('')).not.toContain('sequenceDiagram');
  });
});
