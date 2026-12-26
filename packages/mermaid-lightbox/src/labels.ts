/** Label used when a diagram's type is unknown. */
export const FALLBACK_LABEL = 'diagram';

/**
 * Readable names for the diagram types Mermaid reports in an SVG's
 * `aria-roledescription`, keyed by that value in lower case without
 * punctuation or a version suffix (`flowchart-v2` → `flowchart`).
 * Labels are lower case (proper nouns aside) to read in "Enlarge <label>".
 */
const LABELS: Record<string, string> = {
  flowchart: 'flowchart',
  flowchartelk: 'flowchart',
  graph: 'flowchart',
  sequence: 'sequence diagram',
  sequencediagram: 'sequence diagram',
  zenuml: 'ZenUML sequence diagram',
  class: 'class diagram',
  classdiagram: 'class diagram',
  state: 'state diagram',
  statediagram: 'state diagram',
  er: 'entity-relationship diagram',
  erdiagram: 'entity-relationship diagram',
  journey: 'user journey',
  gantt: 'Gantt chart',
  pie: 'pie chart',
  quadrantchart: 'quadrant chart',
  requirement: 'requirement diagram',
  requirementdiagram: 'requirement diagram',
  gitgraph: 'Git graph',
  c4: 'C4 diagram',
  c4context: 'C4 diagram',
  c4container: 'C4 diagram',
  c4component: 'C4 diagram',
  c4dynamic: 'C4 diagram',
  c4deployment: 'C4 diagram',
  mindmap: 'mindmap',
  timeline: 'timeline',
  sankey: 'Sankey diagram',
  xychart: 'XY chart',
  block: 'block diagram',
  packet: 'packet diagram',
  kanban: 'Kanban board',
  architecture: 'architecture diagram',
  radar: 'radar chart',
  treemap: 'treemap',
  venn: 'Venn diagram',
  ishikawa: 'Ishikawa diagram',
  cynefin: 'Cynefin diagram',
  wardley: 'Wardley map',
};

const normalise = (type: string) =>
  type
    .toLowerCase()
    .replace(/-(v\d+|beta)$/, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * A readable name for a rendered diagram, from the `aria-roledescription`
 * Mermaid sets on its SVG. `custom` maps exact `aria-roledescription` values
 * to labels and wins over the built-in table.
 */
export function diagramLabel(svg: Element | null, custom: Record<string, string> = {}): string {
  const type = svg?.getAttribute('aria-roledescription')?.trim();
  if (!type) return FALLBACK_LABEL;
  return custom[type] ?? LABELS[normalise(type)] ?? FALLBACK_LABEL;
}
