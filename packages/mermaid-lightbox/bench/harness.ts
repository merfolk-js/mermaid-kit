// Benchmark page: run with `pnpm bench`, which drives it from bench.spec.ts.
import mermaid from 'mermaid-12';
// The helper this library's started from, as the baseline.
import { cloneForLightbox as siteClone } from './baseline-clone';
import { cloneForLightbox, enhanceMermaid } from '../src/index';

export interface CloneResult {
  elements: number;
  ids: number;
  /** Median milliseconds per copy. */
  plainClone: number;
  library: number;
  site: number;
}

const main = document.getElementById('main')!;

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]!;

/** Median time of one call, from samples of enough calls to outlast the timer's resolution. */
function time(run: () => void, samples = 15): number {
  run();
  let batch = 1;
  for (;;) {
    const start = performance.now();
    for (let i = 0; i < batch; i++) run();
    if (performance.now() - start >= 20 || batch >= 4096) break;
    batch *= 2;
  }
  // A call that takes this long needs fewer samples for a steady median.
  if (batch === 1) samples = 5;
  return median(
    Array.from({ length: samples }, () => {
      const start = performance.now();
      for (let i = 0; i < batch; i++) run();
      return (performance.now() - start) / batch;
    }),
  );
}

async function draw(sources: string[]): Promise<HTMLElement[]> {
  const nodes = sources.map((source) => {
    const pre = document.createElement('pre');
    pre.className = 'mermaid';
    pre.textContent = source;
    main.append(pre);
    return pre;
  });
  await mermaid.run({ nodes });
  return nodes;
}

/** Give the diagram IDs that don't contain the SVG's ID, as older Mermaid versions did. */
function unprefix(svg: SVGSVGElement): SVGSVGElement {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const html = copy.innerHTML.split(`${svg.id}-`).join('').split(`${svg.id}_`).join('');
  copy.innerHTML = html;
  copy.id = 'old';
  return copy;
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const nextTask = () => new Promise((resolve) => setTimeout(resolve));

/** Count `scan()` calls: each starts with one `root.querySelectorAll(selector)`. */
function countScans(root: Element, selector = '.mermaid') {
  const counter = { scans: 0 };
  const original = root.querySelectorAll.bind(root);
  root.querySelectorAll = ((query: string) => {
    if (query === selector) counter.scans++;
    return original(query);
  }) as typeof root.querySelectorAll;
  return counter;
}

const bench = {
  async clone(source: string, unprefixed = false): Promise<CloneResult> {
    main.replaceChildren();
    const [pre] = await draw([source]);
    let svg = pre!.querySelector('svg')!;
    if (unprefixed) {
      svg = unprefix(svg);
      pre!.replaceChildren(svg);
    }
    return {
      elements: svg.querySelectorAll('*').length,
      ids: svg.querySelectorAll('[id]').length,
      plainClone: time(() => svg.cloneNode(true)),
      library: time(() => cloneForLightbox(svg)),
      site: time(() => siteClone(svg)),
    };
  },

  /** Milliseconds to enhance `count` drawn diagrams, to rescan them, and to open the largest. */
  async enhance(count: number, source: string, large: string) {
    main.replaceChildren();
    const nodes = await draw([...Array.from({ length: count }, () => source), large]);
    let start = performance.now();
    const lightbox = enhanceMermaid({ observe: false });
    const first = performance.now() - start;
    const rescan = time(() => lightbox.refresh());
    start = performance.now();
    lightbox.open(nodes.at(-1)!);
    // Force layout, so the time includes sizing the copy.
    void lightbox.dialog.getBoundingClientRect();
    const open = performance.now() - start;
    lightbox.close();
    await nextTask();
    start = performance.now();
    lightbox.open(nodes.at(-1)!);
    void lightbox.dialog.getBoundingClientRect();
    const reopen = performance.now() - start;
    lightbox.destroy();
    return { first, rescan, open, reopen, buttons: count + 1 };
  },

  /** Scans the observer runs while Mermaid draws diagrams, and for page changes outside them. */
  async observer(source: string, drawn: number, changes: number) {
    main.replaceChildren();
    const counter = countScans(main);
    const lightbox = enhanceMermaid({ root: main });
    const initial = counter.scans;
    await draw(Array.from({ length: drawn }, () => source));
    await nextFrame();
    await nextFrame();
    const whileDrawing = counter.scans - initial;

    const before = counter.scans;
    const start = performance.now();
    for (let i = 0; i < changes; i++) {
      const p = document.createElement('p');
      p.textContent = `change ${i}`;
      main.append(p);
      await nextTask();
    }
    await nextFrame();
    await nextFrame();
    const unrelated = counter.scans - before;
    const unrelatedMs = performance.now() - start;
    lightbox.destroy();
    return { drawn, changes, whileDrawing, unrelated, unrelatedMs };
  },
};

declare global {
  interface Window {
    bench: typeof bench;
  }
}

mermaid.initialize({ startOnLoad: false, maxEdges: 2000 });
window.bench = bench;
