import { describe, expect, it } from 'vitest';
import { resolveOptions } from '../options.js';
import type { MermaidKitOptions } from '../options.js';
import { diagramImagePath } from './image-path.js';

const resolve = (user: MermaidKitOptions = {}) => resolveOptions(user);
const SOURCE = 'flowchart LR\n  A --> B';
/**
 * The name of the default PNG of `SOURCE`. From 0.1.0 until the move to Mermaid 13 it was
 * `_mermaid/bb76e9c0fd7531f2.png`: the pinned Mermaid config, which the name covers, lost the
 * keys Mermaid 13 removed, and Mermaid 13 draws every picture anew anyway.
 */
const PINNED_PNG = '_mermaid/7fc4ff4f0d2d282e.png';

describe('diagramImagePath', () => {
  it('names the image _mermaid/<16 hex>.<format>, with no leading slash', () => {
    expect(diagramImagePath(SOURCE, resolve(), 'png')).toMatch(/^_mermaid\/[0-9a-f]{16}\.png$/);
    expect(diagramImagePath(SOURCE, resolve(), 'svg')).toMatch(/^_mermaid\/[0-9a-f]{16}\.svg$/);
  });

  it('is the same for the same inputs', () => {
    expect(diagramImagePath(SOURCE, resolve(), 'png')).toBe(
      diagramImagePath(SOURCE, resolve(), 'png'),
    );
  });

  const base = diagramImagePath(SOURCE, resolve(), 'png');
  const hash = (path: string) => path.replace(/\.\w+$/, '');

  it('changes with the source', () => {
    expect(diagramImagePath(`${SOURCE}\n  B --> C`, resolve(), 'png')).not.toBe(base);
  });

  it('changes with a light palette colour', () => {
    expect(
      diagramImagePath(SOURCE, resolve({ palette: { light: { node: '#123456' } } }), 'png'),
    ).not.toBe(base);
  });

  it('does not change with a dark palette colour', () => {
    expect(
      diagramImagePath(SOURCE, resolve({ palette: { dark: { node: '#123456' } } }), 'png'),
    ).toBe(base);
  });

  it("has a name of its own with Mermaid's own look, which has no palette", () => {
    const stock = diagramImagePath(SOURCE, resolve({ palette: 'mermaid' }), 'png');
    expect(stock).toMatch(/^_mermaid\/[0-9a-f]{16}\.png$/);
    expect(stock).not.toBe(base);
    expect(stock).toBe(diagramImagePath(SOURCE, resolve({ palette: 'mermaid' }), 'png'));
    // The theme is part of the picture.
    expect(
      diagramImagePath(
        SOURCE,
        resolve({ palette: 'mermaid', mermaidConfig: { theme: 'forest' } }),
        'png',
      ),
    ).not.toBe(stock);
  });

  it('changes with mermaidConfig', () => {
    expect(
      diagramImagePath(SOURCE, resolve({ mermaidConfig: { flowchart: { curve: 'step' } } }), 'png'),
    ).not.toBe(base);
  });

  it('changes with the format, not only the extension', () => {
    expect(hash(diagramImagePath(SOURCE, resolve(), 'svg'))).not.toBe(hash(base));
  });

  it('changes with the scale', () => {
    expect(diagramImagePath(SOURCE, resolve({ feed: { scale: 3 } }), 'png')).not.toBe(base);
  });

  it('does not change with feed.onUnavailable, which does not change the picture', () => {
    for (const format of ['png', 'svg'] as const) {
      const plain = diagramImagePath(SOURCE, resolve(), format);
      expect(diagramImagePath(SOURCE, resolve({ feed: { onUnavailable: 'error' } }), format)).toBe(
        plain,
      );
      expect(diagramImagePath(SOURCE, resolve({ feed: { onUnavailable: 'source' } }), format)).toBe(
        plain,
      );
    }
  });

  it('changes with the motion option when it is on: the picture is the still one', () => {
    expect(diagramImagePath(SOURCE, resolve({ motion: true }), 'png')).not.toBe(base);
    expect(diagramImagePath(SOURCE, resolve({ motion: false }), 'png')).toBe(base);
  });

  it('keeps the file names it gave before', () => {
    // Fixed values: a change here renames every feed image on every site.
    expect(diagramImagePath(SOURCE, resolve(), 'png')).toBe(PINNED_PNG);
    expect(diagramImagePath(SOURCE, resolve({ feed: { onUnavailable: 'error' } }), 'png')).toBe(
      PINNED_PNG,
    );
  });
});
