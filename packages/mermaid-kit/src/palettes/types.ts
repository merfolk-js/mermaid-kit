// Palette types. Every colour is a hex string: Mermaid's colour engine (khroma)
// cannot parse oklch() or CSS custom properties.

/** The site's colour mode. */
export type Mode = 'light' | 'dark';

/**
 * One mode's colours. Every value is a hex colour: Mermaid's colour engine
 * (khroma) cannot parse `oklch()` or CSS custom properties.
 */
export interface MermaidPalette {
  /** The page behind the diagrams: pie slice strokes, git and tag label backgrounds. */
  page: string;
  /** Labels, node text, titles and Gantt task text. */
  text: string;
  /** Arrows and edges. */
  line: string;
  /** Node fill: flowchart nodes, sequence actors, classes, Gantt tasks. */
  node: string;
  /** Accent border on nodes, subgraphs and Gantt tasks. */
  accent: string;
  /** Mermaid's secondary fill; also the active Gantt task fill. */
  secondary: string;
  /** Border around `secondary`. */
  secondaryBorder: string;
  /** Mermaid's tertiary fill. */
  tertiary: string;
  /** Border around `tertiary`. */
  tertiaryBorder: string;
  /** Background behind edge labels. */
  edgeLabel: string;
  /** Subgraph and cluster fill. */
  cluster: string;
  /**
   * Subgraph title text, on `cluster`. Page CSS only (through the
   * `--mermaid-cluster-title` variable): it is often a darker `accent`, since
   * small uppercase titles need 4.5:1 contrast with the subgraph fill.
   */
  clusterTitle: string;
  /** Gantt section bands, which alternate with `bandAlt`. */
  band: string;
  /** Every other Gantt section band. */
  bandAlt: string;
  /** Gantt grid lines. */
  grid: string;
  /** Gantt done tasks. */
  done: string;
  /** Border of done Gantt tasks. */
  doneBorder: string;
  /** Border of active Gantt tasks (their fill is `secondary`). */
  activeBorder: string;
  /** Gantt critical tasks. */
  critical: string;
  /** Border of critical Gantt tasks. */
  criticalBorder: string;
  /** Gantt excluded days, such as weekends. */
  excluded: string;
  /** Gantt "today" line. */
  today: string;
  /** Note fill in sequence, state and class diagrams. */
  note: string;
  /** ER attribute rows, which alternate with `rowEven`. */
  rowOdd: string;
  /** Every other ER attribute row. */
  rowEven: string;
  /** Eight distinct hues for pie slices, git branches and xychart plots. */
  series: readonly string[];
  /** Text drawn on a series colour: pie slice labels, git branch labels. */
  onSeries: string;
}

/** Light and dark colours for one palette. */
export interface PalettePair {
  /** The colours in light mode. */
  light: MermaidPalette;
  /** The colours in dark mode. */
  dark: MermaidPalette;
}

/** The name of one of the kit's palettes. */
export type PresetName = 'neutral' | 'rose-teal';

/**
 * A preset name, a preset (default `neutral`) with per-role overrides, or `'mermaid'`: no palette
 * of the kit's, so Mermaid draws with its own themes, `default` in light mode and `dark` in dark
 * mode. `'mermaid'` is not a preset: it has no roles to override.
 */
export type PaletteOption =
  | PresetName
  | 'mermaid'
  | {
      preset?: PresetName;
      light?: Partial<MermaidPalette>;
      dark?: Partial<MermaidPalette>;
    };

/** The `palette` option resolved: a full pair, or `'mermaid'` for Mermaid's own themes. */
export type ResolvedPalette = PalettePair | 'mermaid';

/** The roles the figure's own styles read: the dialog's background, the caption and its links. */
export type FigureColours = Pick<MermaidPalette, 'page' | 'text' | 'line'>;
