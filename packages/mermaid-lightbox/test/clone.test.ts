import { describe, expect, it } from 'vitest';
import { cloneForLightbox } from '../src/index';
import { mermaidSvg, referencedIds, unprefixedSvg } from './fixtures';

/** Put a diagram and its copy on the page and return every ID there. */
function idsOnPage(svg: SVGSVGElement, clone: SVGSVGElement): string[] {
  document.body.replaceChildren(svg, clone);
  return [...document.querySelectorAll('[id]')].map((el) => el.id);
}

describe('cloneForLightbox', () => {
  it('leaves the original diagram untouched', () => {
    const svg = mermaidSvg();
    const before = svg.outerHTML;
    cloneForLightbox(svg);
    expect(svg.outerHTML).toBe(before);
  });

  it('gives the copy IDs that do not clash with the original', () => {
    const svg = mermaidSvg();
    const ids = idsOnPage(svg, cloneForLightbox(svg));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps ID-scoped styles, markers and labels pointing at the renamed copy', () => {
    const clone = cloneForLightbox(mermaidSvg());
    expect(clone.id).toBe('mermaid-123-lightbox');
    expect(clone.querySelector('style')!.textContent).toBe(
      '#mermaid-123-lightbox{font-size:16px;}#mermaid-123-lightbox .node rect{fill:#fff;}',
    );
    expect(clone.querySelector('path')!.getAttribute('marker-end')).toBe(
      'url(#mermaid-123-lightbox_flowchart-v2-pointEnd)',
    );
    expect(clone.querySelector('marker')!.id).toBe('mermaid-123-lightbox_flowchart-v2-pointEnd');
    expect(clone.getAttribute('aria-labelledby')).toBe('chart-title-mermaid-123-lightbox');
    expect(clone.querySelector('title')!.id).toBe('chart-title-mermaid-123-lightbox');
  });

  it("renames IDs that don't carry the diagram's ID, along with references to them", () => {
    const clone = cloneForLightbox(mermaidSvg());
    expect(clone.querySelector('clipPath')!.id).toBe('clip-lightbox');
    expect(clone.querySelector('path')!.getAttribute('clip-path')).toBe('url(#clip-lightbox)');
    expect(clone.querySelector('use')!.getAttribute('href')).toBe('#clip-lightbox');
    // `#clip` must not be rewritten inside the longer ID `clipping`.
    expect(clone.querySelector('g')!.id).toBe('clipping-lightbox');
  });

  it("drops Mermaid's inline max-width so the copy can grow", () => {
    const clone = cloneForLightbox(mermaidSvg());
    expect(clone.style.maxWidth).toBe('');
    expect(clone.hasAttribute('width')).toBe(false);
  });

  it('makes every reference in the copy resolve inside the copy', () => {
    for (const svg of [mermaidSvg(), unprefixedSvg()]) {
      const clone = cloneForLightbox(svg);
      const references = referencedIds(clone);
      expect(references.length).toBeGreaterThan(0);
      for (const id of references) {
        expect(clone.querySelector(`[id="${id}"]`), `#${id}`).not.toBeNull();
      }
    }
  });

  describe("with IDs that don't contain the diagram's ID (other Mermaid versions)", () => {
    it('renames every ID without clashes', () => {
      const svg = unprefixedSvg();
      const clone = cloneForLightbox(svg);
      const ids = idsOnPage(svg, clone);
      expect(new Set(ids).size).toBe(ids.length);
      expect(clone.querySelectorAll('[id]:not([id$="-lightbox"])').length).toBe(0);
    });

    it('rewrites references in styles, url() and ID lists', () => {
      const clone = cloneForLightbox(unprefixedSvg());
      expect(clone.querySelector('path')!.getAttribute('marker-end')).toBe(
        'url(#flowchart-pointEnd-lightbox)',
      );
      expect(clone.getAttribute('aria-describedby')).toBe('desc-lightbox title-lightbox');
      const css = clone.querySelector('style')!.textContent;
      expect(css).toContain('#mermaid-9-lightbox .node rect{fill:#fff;}');
      // One ID is the start of another; each keeps its own rule.
      expect(css).toContain('#flowchart-A-0-lightbox rect{stroke:#333;}');
      expect(css).toContain('#flowchart-A-01-lightbox rect{stroke:#abc;}');
    });

    it('rewrites an ID that a stylesheet has to write escaped', () => {
      const clone = cloneForLightbox(unprefixedSvg());
      expect(clone.querySelector('style')!.textContent).toContain(
        `#${CSS.escape('1a.b-lightbox')}{opacity:1;}`,
      );
      expect(clone.querySelector('[id="1a.b-lightbox"]')).not.toBeNull();
    });

    it('leaves colours alone', () => {
      const css = cloneForLightbox(unprefixedSvg()).querySelector('style')!.textContent;
      expect(css).toContain('fill:#fff;');
      expect(css).toContain('stroke:#abc;');
    });
  });

  it("does not rename a short SVG ID by replacing it inside other attributes' values", () => {
    const svg = mermaidSvg('d');
    svg.querySelector('path')!.setAttribute('d', 'M0 0 d 10 10');
    svg.querySelector('g')!.setAttribute('class', 'node default');
    const clone = cloneForLightbox(svg);
    expect(clone.id).toBe('d-lightbox');
    expect(clone.querySelector('path')!.getAttribute('d')).toBe('M0 0 d 10 10');
    expect(clone.querySelector('g')!.getAttribute('class')).toBe('node default');
    expect(clone.querySelector('style')!.textContent).toContain('#d-lightbox .node rect');
    const ids = idsOnPage(svg, clone);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('copies a diagram that has no IDs at all', () => {
    const host = document.createElement('div');
    host.innerHTML = '<svg viewBox="0 0 10 10"><rect></rect></svg>';
    const clone = cloneForLightbox(host.querySelector('svg')!);
    expect(clone.id).toBe('');
    expect(clone.querySelector('rect')).not.toBeNull();
  });
});
