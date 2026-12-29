import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { COMPONENT_ROUTES, FIXTURES, figureHtml, page, parse } from './fixtures.js';

/**
 * A figure and its caption, without the stylesheet link and script Expressive Code puts in
 * the first code block of each page. Which block is first differs between pages and between
 * sections of a page. On a Shiki site there is nothing to remove.
 */
function withoutPageAssets(container: Element): string {
  const copy = container.cloneNode(true) as Element;
  for (const asset of copy.querySelectorAll('.expressive-code > :is(link, script)')) {
    asset.remove();
  }
  return figureHtml(copy);
}

describe.each(FIXTURES)('<MermaidDiagram> on $name', (fixture) => {
  const component = parse(page(fixture, 'component'));

  // The site's highlighter renders the source view, as it does for a Markdown fence: Astro's
  // `<Code>` (Shiki) with the kit's grammar, or Expressive Code's `<Code>` with the site's config.
  const highlighted =
    fixture.highlighter === 'shiki'
      ? '.mermaid-source > pre.astro-code[data-language="mermaid"]'
      : '.mermaid-source > .expressive-code > figure.frame > pre[data-language="mermaid"]';

  it.each(COMPONENT_ROUTES)('renders the %s figure', (route) => {
    const section = component.getElementById(route);
    expect(section).not.toBeNull();
    const figure = section!.querySelector('div.mermaid-figure')!;
    const source = figure.querySelector(highlighted);
    expect(source).not.toBeNull();
    expect(source!.querySelector('span[style]')).not.toBeNull();
    expect(figure.classList.contains('not-content')).toBe(fixture.starlight);
  });

  if (fixture.highlighter === 'shiki') {
    it.each(COMPONENT_ROUTES)('matches the Markdown figure for %s', (route) => {
      const markdown = parse(page(fixture, route)).body;
      expect(figureHtml(component.getElementById(route)!)).toBe(figureHtml(markdown));
    });

    it('has no Expressive Code markup', () => {
      expect(component.querySelector('.expressive-code')).toBeNull();
    });
  } else {
    it.each(COMPONENT_ROUTES)('matches the Markdown figure for %s', (route) => {
      const markdown = parse(page(fixture, route)).body;
      expect(withoutPageAssets(component.getElementById(route)!)).toBe(withoutPageAssets(markdown));
    });

    it('renders the source view as Expressive Code does a fence: frame, copy button, both themes', () => {
      const source = component.querySelector('#flowchart .mermaid-source')!;
      expect(source.querySelector('.expressive-code figure.frame .copy button')).not.toBeNull();
      // One colour per theme on each token, where Shiki's `<Code>` has a single fixed colour.
      const style = source.querySelector('span[style]')!.getAttribute('style')!;
      expect(style).toMatch(/--0:#[0-9a-f]{3,8};--1:#[0-9a-f]{3,8}/i);
      expect(source.querySelector('pre.astro-code')).toBeNull();
    });

    it("loads Expressive Code's stylesheet on the component page", () => {
      const links = [...component.querySelectorAll('link[rel="stylesheet"]')].map((link) =>
        link.getAttribute('href'),
      );
      expect(links.some((href) => /\/ec\.[^/]+\.css$/.test(href ?? ''))).toBe(true);
    });

    if (fixture.starlight) {
      it('matches the Markdown figure in a Starlight page', () => {
        const starlightPage = parse(page(fixture, 'starlight-component'));
        const markdown = parse(page(fixture, 'flowchart'));
        expect(withoutPageAssets(starlightPage.getElementById('flowchart')!)).toBe(
          withoutPageAssets(markdown.querySelector('.sl-markdown-content')!),
        );
      });
    }

    it('keeps the indentation of a mindmap written in the page', () => {
      const lines = [...component.querySelectorAll('#literal-mindmap .mermaid-source .ec-line')];
      expect(lines.map((line) => line.textContent)).toEqual([
        'mindmap',
        '  root((Kit))',
        '    Figures',
        '      Captions',
        '        Links',
        '    Feeds',
        '      Images',
      ]);
    });
  }

  describe('with a part left out by its props', () => {
    const figure = (id: string) =>
      component.getElementById(id)!.querySelector('div.mermaid-figure')!;
    const caption = (id: string) => figure(id).nextElementSibling;

    it('caption={false}: no caption, everything else kept', () => {
      expect(caption('no-caption')).toBeNull();
      expect(figure('no-caption').querySelector('.mermaid-enlarge')).not.toBeNull();
      expect(figure('no-caption').querySelector('.mermaid-source')).not.toBeNull();
    });

    it('sourceView={false}: no source view, everything else kept', () => {
      expect(figure('no-source-view').querySelector('.mermaid-source')).toBeNull();
      expect(figure('no-source-view').querySelector('.mermaid-enlarge')).not.toBeNull();
      expect(caption('no-source-view')?.matches('p.mermaid-caption')).toBe(true);
    });

    it('sourcePanel={false}: only the mark the runtime reads', () => {
      const pre = figure('no-source-panel').querySelector<HTMLElement>('pre.mermaid')!;
      expect(pre.dataset.sourcePanel).toBe('off');
      expect(figure('no-source-panel').querySelector('.mermaid-source')).not.toBeNull();
      expect(figure('no-source-view').querySelector('[data-source-panel]')).toBeNull();
    });

    it('lightbox={false}: no Enlarge button and no source view, which only the lightbox shows', () => {
      expect(figure('no-lightbox').querySelector('.mermaid-enlarge')).toBeNull();
      expect(
        figure('no-lightbox').querySelector<HTMLElement>('pre.mermaid')!.dataset.lightbox,
      ).toBe('off');
      expect(figure('no-lightbox').querySelector('.mermaid-source')).toBeNull();
      expect(caption('no-lightbox')?.matches('p.mermaid-caption')).toBe(true);
    });

    it('all three off: the diagram alone in its figure', () => {
      expect([...figure('bare').children].map((child) => child.tagName)).toEqual(['PRE']);
      expect(caption('bare')).toBeNull();
      expect(figure('bare').classList.contains('not-content')).toBe(fixture.starlight);
    });

    it('all three on: the same figure as without the props', () => {
      expect(withoutPageAssets(component.getElementById('all-on')!)).toBe(
        withoutPageAssets(component.getElementById('flowchart')!),
      );
    });
  });

  it('turns each fence in an MDX page into a figure, source unchanged', () => {
    const doc = parse(page(fixture, 'mdx-page'));
    const diagrams = [...doc.querySelectorAll('div.mermaid-figure > pre.mermaid')];
    // As written in mdx-page.mdx: braces are not read as MDX expressions, and the mindmap keeps
    // the indentation JSX would trim.
    const sources = [
      'flowchart TD\n  Markdown --> MDX',
      'flowchart TD\n  A[Start] --> B{Decision}\n  B -->|Yes| C{{Prepare}}\n  B -->|No| D[Stop]',
      'mindmap\n  root((MDX))\n    Braces\n      choice{{Decision}}\n    Indentation\n      Mindmaps\n        Four levels',
    ];
    expect(diagrams.map((pre) => pre.textContent)).toEqual(sources);
    expect(diagrams.map((pre) => pre.getAttribute('data-diagram'))).toEqual(sources);
    // The page's source holds each of them, so the list above is not out of step with the file.
    const mdx = readFileSync('fixtures/shared/pages/mdx-page.mdx', 'utf8');
    for (const source of sources) expect(mdx).toContain(`\`\`\`mermaid\n${source}\n\`\`\``);
  });
});
