import type { MermaidPalette, PalettePair } from './types.js';

// The kit's original palette: pink and green accents on a slate dark page, from
// astro-mermaid-starter. Three light values are slightly darker than the starter's so the preset
// passes every contrast check: series 2 (#b0661c) and series 5 (#2e8a4e) under white labels,
// and doneBorder (#9aa4ac) on the white page.

const light: MermaidPalette = {
  page: '#ffffff',
  text: '#2b2e33',
  line: '#566066',
  node: '#f3eef7',
  accent: '#c24c66',
  secondary: '#e7f1ec',
  secondaryBorder: '#5d8682',
  tertiary: '#f5f5f8',
  tertiaryBorder: '#5d8682',
  edgeLabel: '#f5f5f8',
  cluster: '#f0f0f4',
  // A darker accent: #c24c66 is only 4.1:1 on the subgraph fill.
  clusterTitle: '#b3405f',
  band: '#f5f5f8',
  bandAlt: '#ffffff',
  grid: '#d5d8dc',
  done: '#e4e6ea',
  doneBorder: '#8b949b',
  activeBorder: '#2f7f78',
  critical: '#f8dcd6',
  criticalBorder: '#c0392b',
  excluded: '#eceef1',
  today: '#c24c66',
  note: '#fdf1dc',
  rowOdd: '#ffffff',
  rowEven: '#f5f5f8',
  // Deep hues that hold white text and read on the light page.
  series: ['#c24c66', '#2f7f78', '#ac641b', '#4c63b6', '#8a4fb0', '#2c844b', '#b5477f', '#5f6670'],
  onSeries: '#ffffff',
};

const dark: MermaidPalette = {
  // Tailwind's slate-900, the dark page background in Base.astro.
  page: '#0f172b',
  text: '#d3d6db',
  line: '#9aa4ac',
  node: '#2b2f37',
  accent: '#5dc49b',
  secondary: '#2f3a39',
  secondaryBorder: '#db8ab0',
  tertiary: '#262b33',
  tertiaryBorder: '#5dc49b',
  edgeLabel: '#22262e',
  cluster: '#262b33',
  clusterTitle: '#5dc49b',
  band: '#22262e',
  bandAlt: '#1b1e24',
  grid: '#3a4048',
  done: '#3a4048',
  doneBorder: '#9aa4ac',
  activeBorder: '#5dc49b',
  critical: '#4a2a2d',
  criticalBorder: '#f08f7f',
  excluded: '#2b2f37',
  today: '#f08f7f',
  note: '#3b3424',
  rowOdd: '#22262e',
  rowEven: '#2b2f37',
  // Bright hues that hold dark text and read on the dark page.
  series: ['#5dc49b', '#db8ab0', '#e0b45c', '#7fa8f0', '#b996e6', '#6cc4d4', '#f08f7f', '#a3aab2'],
  onSeries: '#1b1e24',
};

/** The `'rose-teal'` preset: pink and green accents, on a slate page in dark mode. */
export const roseTeal: PalettePair = { light, dark };
