import { describe, expect, it } from 'vitest';
import { diagramLabel } from '../src/index';

function svgWith(type?: string): Element {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  if (type !== undefined) svg.setAttribute('aria-roledescription', type);
  return svg;
}

describe('diagramLabel', () => {
  it.each([
    ['flowchart-v2', 'flowchart'],
    ['flowchart', 'flowchart'],
    ['sequence', 'sequence diagram'],
    ['classDiagram', 'class diagram'],
    ['class', 'class diagram'],
    ['stateDiagram', 'state diagram'],
    ['er', 'entity-relationship diagram'],
    ['journey', 'user journey'],
    ['gantt', 'Gantt chart'],
    ['pie', 'pie chart'],
    ['quadrantChart', 'quadrant chart'],
    ['requirement', 'requirement diagram'],
    ['gitGraph', 'Git graph'],
    ['c4', 'C4 diagram'],
    ['mindmap', 'mindmap'],
    ['timeline', 'timeline'],
    ['sankey', 'Sankey diagram'],
    ['xychart', 'XY chart'],
    ['block', 'block diagram'],
    ['venn', 'Venn diagram'],
    ['ishikawa', 'Ishikawa diagram'],
    ['cynefin', 'Cynefin diagram'],
    ['wardley', 'Wardley map'],
    ['packet', 'packet diagram'],
    ['kanban', 'Kanban board'],
    ['architecture', 'architecture diagram'],
    ['radar', 'radar chart'],
    ['treemap', 'treemap'],
    ['xychart-beta', 'XY chart'],
  ])('reads %s as "%s"', (type, label) => {
    expect(diagramLabel(svgWith(type))).toBe(label);
  });

  it('falls back to "diagram" for an unknown, empty or missing type', () => {
    expect(diagramLabel(svgWith('error'))).toBe('diagram');
    expect(diagramLabel(svgWith(' '))).toBe('diagram');
    expect(diagramLabel(svgWith())).toBe('diagram');
    expect(diagramLabel(null)).toBe('diagram');
  });

  it('prefers a custom label for the exact type', () => {
    const custom = { 'flowchart-v2': 'Flussdiagramm', wardley: 'Wardley map' };
    expect(diagramLabel(svgWith('flowchart-v2'), custom)).toBe('Flussdiagramm');
    expect(diagramLabel(svgWith('wardley'), custom)).toBe('Wardley map');
    expect(diagramLabel(svgWith('pie'), custom)).toBe('pie chart');
  });
});
