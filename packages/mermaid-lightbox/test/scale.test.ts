import { describe, expect, it } from 'vitest';
import { MAX_SCALE, MIN_SCALE, lightboxScale, naturalSize } from '../src/index';
import { mermaidSvg } from './fixtures';

describe('lightboxScale', () => {
  it('scales a small diagram up to fill the space, but no further than MAX_SCALE', () => {
    expect(lightboxScale({ width: 100, height: 100 }, { width: 1000, height: 1000 })).toBe(
      MAX_SCALE,
    );
  });

  it('fits a diagram to the tighter of the two dimensions', () => {
    expect(lightboxScale({ width: 730, height: 682 }, { width: 1200, height: 780 })).toBeCloseTo(
      780 / 682,
    );
  });

  it('shrinks a slightly-too-wide diagram to fit rather than scrolling', () => {
    expect(lightboxScale({ width: 1205, height: 182 }, { width: 1168, height: 780 })).toBeCloseTo(
      1168 / 1205,
    );
  });

  it('never shrinks below MIN_SCALE, so a wide diagram on a phone scrolls instead', () => {
    expect(lightboxScale({ width: 1205, height: 182 }, { width: 343, height: 700 })).toBe(
      MIN_SCALE,
    );
  });

  it('falls back to MIN_SCALE when there is no space to measure', () => {
    expect(lightboxScale({ width: 100, height: 100 }, { width: 0, height: 0 })).toBe(MIN_SCALE);
  });

  it('opens a diagram no larger than `open`, however much space there is', () => {
    const limits = { min: 0.75, max: 2, open: 1.25 };
    const open = (width: number, height: number, custom = limits) =>
      lightboxScale({ width: 855, height: 403 }, { width, height }, custom);
    expect(open(1900, 900)).toBe(1.25);
    expect(open(900, 900)).toBeCloseTo(900 / 855);
    expect(open(1900, 900, { ...limits, max: 1 })).toBe(1);
    expect(open(1900, 900, { ...limits, min: 1.5 })).toBe(1.5);
  });

  it('clamps to custom limits', () => {
    const limits = { min: 0.5, max: 4 };
    expect(lightboxScale({ width: 100, height: 100 }, { width: 1000, height: 1000 }, limits)).toBe(
      4,
    );
    expect(lightboxScale({ width: 1000, height: 100 }, { width: 100, height: 100 }, limits)).toBe(
      0.5,
    );
    expect(lightboxScale({ width: 100, height: 100 }, { width: 0, height: 0 }, limits)).toBe(0.5);
  });
});

describe('naturalSize', () => {
  it("reads the diagram's size from its viewBox", () => {
    expect(naturalSize(mermaidSvg())).toEqual({ width: 730, height: 682 });
  });

  it('accepts a comma-separated viewBox', () => {
    const svg = mermaidSvg();
    svg.setAttribute('viewBox', '0,0,300,150');
    expect(naturalSize(svg)).toEqual({ width: 300, height: 150 });
  });

  it('returns null without a usable viewBox', () => {
    const svg = mermaidSvg();
    svg.removeAttribute('viewBox');
    expect(naturalSize(svg)).toBeNull();
    svg.setAttribute('viewBox', '0 0 0 0');
    expect(naturalSize(svg)).toBeNull();
  });
});
