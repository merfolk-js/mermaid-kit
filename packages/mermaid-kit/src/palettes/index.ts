import { neutral } from './neutral.js';
import { roseTeal } from './rose-teal.js';
import type { MermaidPalette, PaletteOption, PalettePair, PresetName } from './types.js';

export { neutral, roseTeal };
export { themeVariables } from './theme-variables.js';
export type { ThemeVariables } from './theme-variables.js';
export type {
  FigureColours,
  MermaidPalette,
  Mode,
  PaletteOption,
  PalettePair,
  PresetName,
  ResolvedPalette,
} from './types.js';

/** The kit's palettes, by preset name. */
export const PRESETS: Record<PresetName, PalettePair> = {
  neutral,
  'rose-teal': roseTeal,
};

/** Identity function that types a palette option in `astro.config.mjs`. */
export function definePalette(option: PaletteOption): PaletteOption {
  return option;
}

const HEX = /^#[0-9a-f]{6}$/i;

function fail(message: string): never {
  throw new Error(`mermaid-kit: palette ${message}`);
}

function isPreset(name: unknown): name is PresetName {
  return typeof name === 'string' && Object.hasOwn(PRESETS, name);
}

function merge(
  base: MermaidPalette,
  overrides: Partial<MermaidPalette> | undefined,
): MermaidPalette {
  return { ...base, ...overrides, series: [...(overrides?.series ?? base.series)] };
}

function validate(mode: string, palette: MermaidPalette): void {
  for (const [role, value] of Object.entries(palette)) {
    if (role === 'series') continue;
    if (typeof value !== 'string' || !HEX.test(value)) {
      fail(`${mode}.${role} must be a six-digit hex colour like #1a2b3c, got ${String(value)}`);
    }
  }
  const { series } = palette;
  if (series.length !== 8 || new Set(series.map((c) => String(c).toLowerCase())).size !== 8) {
    fail(`${mode}.series must be eight distinct colours`);
  }
  for (const colour of series) {
    if (!HEX.test(colour)) {
      fail(`${mode}.series must be six-digit hex colours, got ${String(colour)}`);
    }
  }
}

/**
 * Turns the `palette` option into a full light and dark pair: a preset
 * (default `neutral`) with any per-role overrides applied. Throws on a
 * non-hex colour, an unknown preset, or a `series` that is not eight distinct
 * colours. Throws on `'mermaid'` too, which is Mermaid's own themes and has no pair.
 */
export function resolvePalette(option: PaletteOption = 'neutral'): PalettePair {
  // In the type, so that a site's own `palette` option can be passed as it is.
  if (option === 'mermaid') {
    fail(
      "'mermaid' means Mermaid's own themes, which have no colours of the kit's to resolve; " +
        'resolveMermaidConfig() gives the config drawn with',
    );
  }
  const {
    preset = 'neutral',
    light,
    dark,
  } = typeof option === 'string' ? { preset: option } : option;
  if ((preset as string) === 'mermaid') {
    fail(
      "preset \"mermaid\" is not a preset: write palette: 'mermaid' for Mermaid's own themes. " +
        'They take no per-role overrides; set their colours in mermaidConfig.themeVariables',
    );
  }
  if (!isPreset(preset)) {
    fail(`preset "${String(preset)}" is unknown; use one of ${Object.keys(PRESETS).join(', ')}`);
  }
  const base = PRESETS[preset];
  const resolved = { light: merge(base.light, light), dark: merge(base.dark, dark) };
  validate('light', resolved.light);
  validate('dark', resolved.dark);
  return resolved;
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio between two `#rrggbb` colours. */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// Surfaces that Mermaid draws labels on.
const TEXT_SURFACES = [
  'page',
  'node',
  'secondary',
  'tertiary',
  'edgeLabel',
  'cluster',
  'band',
  'bandAlt',
  'done',
  'critical',
  'excluded',
  'note',
  'rowOdd',
  'rowEven',
] as const;

// Lines and borders that need 3:1 against the page (WCAG non-text contrast).
const NON_TEXT_ON_PAGE = [
  'line',
  'accent',
  'secondaryBorder',
  'tertiaryBorder',
  'doneBorder',
  'criticalBorder',
] as const;

/** The contrast checks a palette fails; empty when it passes all of them. */
export function checkPalette(
  p: MermaidPalette,
): { check: string; ratio: number; needed: number }[] {
  const failures: { check: string; ratio: number; needed: number }[] = [];
  const run = (check: string, fg: string, bg: string, needed: number) => {
    const ratio = contrast(fg, bg);
    if (ratio < needed) failures.push({ check, ratio, needed });
  };
  for (const surface of TEXT_SURFACES) run(`text on ${surface}`, p.text, p[surface], 4.5);
  run('clusterTitle on cluster', p.clusterTitle, p.cluster, 4.5);
  p.series.forEach((colour, i) => run(`onSeries on series ${i}`, p.onSeries, colour, 4.5));
  for (const role of NON_TEXT_ON_PAGE) run(`${role} on page`, p[role], p.page, 3);
  p.series.forEach((colour, i) => run(`series ${i} on page`, colour, p.page, 3));
  return failures;
}
