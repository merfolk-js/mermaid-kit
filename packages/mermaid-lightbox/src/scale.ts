/**
 * Smallest scale the lightbox shows a diagram at. Mermaid draws labels at 16px,
 * so this keeps them at 12px or more; a diagram that would need to be smaller
 * to fit (a wide flowchart on a phone) scrolls instead.
 */
export const MIN_SCALE = 0.75;

/**
 * Largest scale a diagram opens at, for labels of 20px. Filling the space
 * would make a simple diagram's text as large as the screen allows.
 */
export const OPEN_SCALE = 1.25;

/** Largest scale that fitting a diagram to the space takes it to. */
export const MAX_SCALE = 2;

/** A width and a height, in CSS pixels. */
export interface Size {
  /** The width, in CSS pixels. */
  width: number;
  /** The height, in CSS pixels. */
  height: number;
}

/** The range a scale stays in. */
export interface ScaleLimits {
  /** The smallest scale. */
  min: number;
  /** The largest scale. */
  max: number;
  /** Largest scale to open at, if that is less than `max`. `min` wins over it. */
  open?: number;
}

/**
 * Scale to open a diagram of `natural` size at in `available` space: the one
 * that fits it, clamped to `limits` (by default [MIN_SCALE, MAX_SCALE]).
 */
export function lightboxScale(
  natural: Size,
  available: Size,
  limits: ScaleLimits = { min: MIN_SCALE, max: MAX_SCALE },
): number {
  const fit = Math.min(available.width / natural.width, available.height / natural.height);
  if (!Number.isFinite(fit) || fit <= 0) return limits.min;
  return Math.min(limits.max, Math.max(limits.min, Math.min(limits.open ?? limits.max, fit)));
}

/** A diagram's natural size, from its viewBox. */
export function naturalSize(svg: SVGSVGElement): Size | null {
  const [, , width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number);
  return width && height ? { width, height } : null;
}
