const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * A small SVG shaped like Mermaid 11's output: ID-scoped styles, a marker whose
 * ID is built from the SVG's, and references to both.
 */
export function mermaidSvg(id = 'mermaid-123'): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `<svg xmlns="${SVG_NS}" id="${id}" width="100%" style="max-width: 730px;" viewBox="0 0 730 682" aria-roledescription="flowchart-v2" aria-labelledby="chart-title-${id}">
    <title id="chart-title-${id}">Topology</title>
    <marker id="${id}_flowchart-v2-pointEnd"></marker>
    <clipPath id="clip"></clipPath>
    <path marker-end="url(#${id}_flowchart-v2-pointEnd)" clip-path="url(#clip)"></path>
    <use href="#clip"></use>
    <g id="clipping"></g>
  </svg>`;
  const svg = host.querySelector('svg')!;
  // happy-dom's parser drops everything after an SVG <style> tag, so add it here.
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = `#${id}{font-size:16px;}#${id} .node rect{fill:#fff;}`;
  svg.prepend(style);
  return svg;
}

/**
 * An SVG shaped like older Mermaid output, where node and marker IDs don't
 * contain the SVG's ID.
 */
export function unprefixedSvg(id = 'mermaid-9'): SVGSVGElement {
  const host = document.createElement('div');
  host.innerHTML = `<svg xmlns="${SVG_NS}" id="${id}" viewBox="0 0 200 100" aria-describedby="desc title">
    <title id="title">Flow</title>
    <desc id="desc">A to B</desc>
    <marker id="flowchart-pointEnd"></marker>
    <g id="flowchart-A-0" class="node"><rect></rect></g>
    <g id="flowchart-A-01" class="node"><rect></rect></g>
    <path id="L-A-B-0" marker-end="url(#flowchart-pointEnd)"></path>
    <g id="1a.b"></g>
  </svg>`;
  const svg = host.querySelector('svg')!;
  const style = document.createElementNS(SVG_NS, 'style');
  style.textContent = `#${id} .node rect{fill:#fff;}#flowchart-A-0 rect{stroke:#333;}#flowchart-A-01 rect{stroke:#abc;}#${CSS.escape('1a.b')}{opacity:1;}`;
  svg.prepend(style);
  return svg;
}

/** Every `#id` a copy refers to from `url(#…)` or `href`. */
export function referencedIds(svg: SVGSVGElement): string[] {
  const ids: string[] = [];
  for (const el of [svg, ...svg.querySelectorAll('*')]) {
    for (const attr of [...el.attributes]) {
      for (const [, id] of attr.value.matchAll(/url\(#([^)]+)\)/g)) ids.push(id!);
      if (attr.name.endsWith('href') && attr.value.startsWith('#')) ids.push(attr.value.slice(1));
    }
  }
  return ids;
}
