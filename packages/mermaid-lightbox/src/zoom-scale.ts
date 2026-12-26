import type { ScaleLimits, Size } from './scale';

/** Each step multiplies the scale, so steps feel the same size at any zoom. */
const STEP = 1.25;

/** Scales this close look the same, so there is nothing to zoom between them. */
const SAME_RANGE = 0.0005;

const AT_FIT = 0.005;

export interface ZoomRange {
  /** Scale that shows the whole content, capped at `limits.max`. */
  fit: number;
  floor: number;
  ceiling: number;
  /** Where a double-click zooms to from fit or below. */
  closer: number;
}

function fitScale(natural: Size, available: Size, limits: ScaleLimits, opening: number): number {
  const fit = Math.min(available.width / natural.width, available.height / natural.height);
  // Before layout there is no space to fit into, so take the opening scale as fit.
  return Number.isFinite(fit) && fit > 0 ? Math.min(fit, limits.max) : opening;
}

/**
 * The core's `opening` scale, lowered to fit an `available` space smaller than
 * the core knows of. Like the core's, it goes no lower than `limits.min`.
 */
export function openingScale(
  natural: Size,
  available: Size,
  limits: ScaleLimits,
  opening: number,
): number {
  return Math.min(opening, Math.max(limits.min, fitScale(natural, available, limits, opening)));
}

/** `opening` is the scale the dialog opens at; `cap` is the most the reader may zoom to. */
export function zoomRange(
  natural: Size,
  available: Size,
  limits: ScaleLimits,
  opening: number,
  cap: number,
): ZoomRange {
  const fit = fitScale(natural, available, limits, opening);
  // The reader can always get back to the whole content, even below `limits.min`.
  const floor = limits.min > 0 ? Math.min(fit, limits.min) : fit;
  // Never below the opening scale, which the reader is already looking at.
  const ceiling = Math.max(opening, cap);
  return { fit, floor, ceiling, closer: Math.min(ceiling, Math.max(opening, 2 * fit)) };
}

export function clampScale(scale: number, range: ZoomRange): number {
  return Math.min(range.ceiling, Math.max(range.floor, scale));
}

/** False when the floor and the ceiling are the same scale. */
export function canZoom(range: ZoomRange): boolean {
  return range.ceiling - range.floor > SAME_RANGE;
}

/** Whether `scale` is so close to fit that going to fit would seem to do nothing. */
export function atFit(scale: number, range: ZoomRange): boolean {
  return Math.abs(scale - range.fit) <= AT_FIT;
}

/** One button or key step: `direction` is 1 to zoom in, -1 to zoom out. */
export function stepScale(scale: number, direction: 1 | -1, range: ZoomRange): number {
  return clampScale(direction === 1 ? scale * STEP : scale / STEP, range);
}

/** Where a double-click goes from `scale`. */
export function toggleScale(scale: number, range: ZoomRange): number {
  return scale > range.fit && !atFit(scale, range) ? range.fit : range.closer;
}
