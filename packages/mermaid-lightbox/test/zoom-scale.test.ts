import { describe, expect, it } from 'vitest';
import type { ScaleLimits, Size } from '../src/scale';
import {
  atFit,
  canZoom,
  clampScale,
  openingScale,
  stepScale,
  toggleScale,
  zoomRange,
  type ZoomRange,
} from '../src/zoom-scale';

interface Case {
  name: string;
  natural: Size;
  available: Size;
  limits: ScaleLimits;
  opening: number;
  cap: number;
  range: Omit<ZoomRange, 'home'>;
}

const diagramLimits = { min: 0.75, max: 2 };

const desktop: Case = {
  name: 'diagram on a desktop',
  natural: { width: 980, height: 560 },
  available: { width: 1040, height: 620 },
  limits: diagramLimits,
  opening: 1.0612,
  cap: 4,
  range: { fit: 1.0612, floor: 0.75, ceiling: 4, closer: 2.1224 },
};

const phone: Case = {
  name: 'wide diagram on a phone',
  natural: { width: 980, height: 560 },
  available: { width: 358, height: 770 },
  limits: diagramLimits,
  opening: 0.75,
  cap: 4,
  range: { fit: 0.3653, floor: 0.3653, ceiling: 4, closer: 0.75 },
};

const smallImage: Case = {
  name: 'small image',
  natural: { width: 200, height: 100 },
  available: { width: 1000, height: 600 },
  limits: { min: 0, max: 1 },
  opening: 1,
  cap: 1,
  range: { fit: 1, floor: 1, ceiling: 1, closer: 1 },
};

const cases: Case[] = [
  desktop,
  phone,
  {
    name: 'small diagram',
    natural: { width: 100, height: 50 },
    available: { width: 1000, height: 600 },
    limits: diagramLimits,
    opening: 2,
    cap: 4,
    range: { fit: 2, floor: 0.75, ceiling: 4, closer: 4 },
  },
  {
    name: 'diagram that opens smaller than fit',
    natural: { width: 855, height: 403 },
    available: { width: 1710, height: 900 },
    limits: { ...diagramLimits, open: 1.25 },
    opening: 1.25,
    cap: 4,
    range: { fit: 2, floor: 0.75, ceiling: 4, closer: 2.5 },
  },
  {
    name: 'diagram whose fit is past the cap',
    natural: { width: 855, height: 403 },
    available: { width: 1710, height: 900 },
    limits: { ...diagramLimits, open: 1.25 },
    opening: 1.25,
    cap: 1.5,
    range: { fit: 1.5, floor: 0.75, ceiling: 1.5, closer: 1.5 },
  },
  {
    name: 'large image',
    natural: { width: 4000, height: 2000 },
    available: { width: 1000, height: 600 },
    limits: { min: 0, max: 1 },
    opening: 0.25,
    cap: 1,
    range: { fit: 0.25, floor: 0.25, ceiling: 1, closer: 0.5 },
  },
  smallImage,
  {
    name: 'content larger than the view',
    natural: { width: 2000, height: 1000 },
    available: { width: 1000, height: 600 },
    limits: { min: 1, max: 1 },
    opening: 1,
    cap: 4,
    range: { fit: 0.5, floor: 0.5, ceiling: 4, closer: 1 },
  },
  {
    name: 'no space yet',
    natural: { width: 100, height: 50 },
    available: { width: 0, height: 0 },
    limits: diagramLimits,
    opening: 0.75,
    cap: 4,
    range: { fit: 0.75, floor: 0.75, ceiling: 4, closer: 1.5 },
  },
  {
    name: 'diagram that opens above the cap',
    natural: { width: 100, height: 50 },
    available: { width: 1000, height: 600 },
    limits: diagramLimits,
    opening: 2,
    cap: 1.5,
    range: { fit: 2, floor: 0.75, ceiling: 2, closer: 2 },
  },
  {
    name: 'image with less than twice fit to go',
    natural: { width: 1200, height: 600 },
    available: { width: 1000, height: 600 },
    limits: { min: 0, max: 1 },
    opening: 0.8333,
    cap: 1,
    range: { fit: 0.8333, floor: 0.8333, ceiling: 1, closer: 1 },
  },
];

function rangeOf({ natural, available, limits, opening, cap }: Case): ZoomRange {
  return zoomRange(natural, available, limits, opening, cap);
}

describe('zoomRange', () => {
  it.each(cases)('works out the range for a $name', (testCase) => {
    const range = rangeOf(testCase);
    expect(range.fit).toBeCloseTo(testCase.range.fit, 4);
    expect(range.floor).toBeCloseTo(testCase.range.floor, 4);
    expect(range.ceiling).toBeCloseTo(testCase.range.ceiling, 4);
    expect(range.closer).toBeCloseTo(testCase.range.closer, 4);
  });
});

describe('openingScale', () => {
  const natural = { width: 1000, height: 600 };
  const open = (width: number, height: number, min: number, opening: number) =>
    openingScale(natural, { width, height }, { min, max: 2 }, opening);

  it('is lowered as far as it takes to fit, and no further', () => {
    expect(open(2000, 540, 0.75, 1)).toBeCloseTo(0.9, 4);
    expect(open(2000, 900, 0.75, 1)).toBe(1);
  });

  it('is never lower than the smallest scale', () => {
    expect(open(358, 700, 0.75, 0.75)).toBe(0.75);
    expect(open(2000, 300, 0.75, 1)).toBe(0.75);
    expect(open(2000, 300, 0, 1)).toBeCloseTo(0.5, 4);
  });

  it('is left alone when there is no space yet', () => {
    expect(open(0, -76, 0.75, 0.75)).toBe(0.75);
  });
});

describe('atFit', () => {
  it('takes a hair either side of fit for fit', () => {
    const range = rangeOf(phone);
    expect([-0.006, -0.004, 0, 0.004, 0.006].map((off) => atFit(range.fit + off, range))).toEqual([
      false,
      true,
      true,
      true,
      false,
    ]);
  });
});

describe('canZoom', () => {
  it.each(cases)('tells whether there is anything to zoom for a $name', (testCase) => {
    expect(canZoom(rangeOf(testCase))).toBe(testCase !== smallImage);
  });
});

describe('clampScale', () => {
  it('holds a scale to the ceiling', () => {
    expect(clampScale(9, rangeOf(desktop))).toBeCloseTo(4, 4);
  });
});

describe('stepScale', () => {
  it('zooms in a step', () => {
    expect(stepScale(1.0612, 1, rangeOf(desktop))).toBeCloseTo(1.3265, 4);
  });

  it('stops at the ceiling and the floor', () => {
    expect(stepScale(3.9, 1, rangeOf(desktop))).toBeCloseTo(4, 4);
    expect(stepScale(0.8, -1, rangeOf(desktop))).toBeCloseTo(0.75, 4);
  });
});

describe('toggleScale', () => {
  it('zooms closer from fit', () => {
    expect(toggleScale(1.0612, rangeOf(desktop))).toBeCloseTo(2.1224, 4);
    expect(toggleScale(0.3653, rangeOf(phone))).toBeCloseTo(0.75, 4);
  });

  it('goes back to fit from any closer scale', () => {
    expect(toggleScale(2.61, rangeOf(desktop))).toBeCloseTo(1.0612, 4);
    expect(toggleScale(0.75, rangeOf(phone))).toBeCloseTo(0.3653, 4);
  });

  it('goes back to the opening scale, not fit, where that is smaller', () => {
    const range = rangeOf(
      cases.find(({ name }) => name === 'diagram that opens smaller than fit')!,
    );
    expect(toggleScale(1.25, range)).toBeCloseTo(2.5, 4);
    expect(toggleScale(2.5, range)).toBeCloseTo(1.25, 4);
    expect(toggleScale(range.fit, range)).toBeCloseTo(1.25, 4);
  });
});
