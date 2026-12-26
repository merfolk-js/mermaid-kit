// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mermaidInitConfig, resolveOptions } from '../options.js';
import type { ClientConfig } from './index.js';
import { createRenderer, currentMode, nameDiagram, withGanttWidth } from './render.js';

const mermaidApi = vi.hoisted(() => ({
  initialize: vi.fn(),
  run: vi.fn(),
  registerIconPacks: vi.fn(),
  registerPlugins: vi.fn(async () => {}),
  registerLayoutLoaders: vi.fn(),
}));
vi.mock('mermaid', () => ({ default: mermaidApi }));

const config: ClientConfig = {
  darkSelector: 'html.dark',
  lightbox: true,
  light: { theme: 'base', marker: 'light' },
  dark: { theme: 'base', marker: 'dark' },
};

const PRE = '<pre class="mermaid" data-diagram="graph TD">graph TD</pre>';

beforeEach(() => {
  // A successful run draws an <svg> into each diagram.
  mermaidApi.run.mockImplementation(async () => {
    for (const pre of document.querySelectorAll('pre.mermaid')) pre.innerHTML = '<svg></svg>';
  });
  document.body.innerHTML = PRE;
});

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.className = '';
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe('withGanttWidth', () => {
  const GANTT = 'gantt\n  title Plan\n  section One\n  Task :a, 2026-01-01, 7d';
  function pre(clientWidth: number, padding = '0px'): HTMLElement {
    const el = document.createElement('pre');
    el.style.paddingLeft = padding;
    el.style.paddingRight = padding;
    Object.defineProperty(el, 'clientWidth', { value: clientWidth });
    document.body.append(el);
    return el;
  }

  it("gives a Gantt chart the content width of the page's first one", () => {
    const base = { theme: 'base', gantt: { barHeight: 20 } };
    const out = withGanttWidth(base, [pre(900), pre(640, '8px')], ['graph TD', GANTT]);
    expect(out).toEqual({ theme: 'base', gantt: { barHeight: 20, useWidth: 624 } });
    expect(base).toEqual({ theme: 'base', gantt: { barHeight: 20 } });
  });

  it('finds a Gantt chart behind front matter', () => {
    const out = withGanttWidth({}, [pre(500)], [`---\ntitle: Plan\n---\n${GANTT}`]);
    expect(out).toEqual({ gantt: { useWidth: 500 } });
  });

  it('leaves the config alone on a page without a Gantt chart', () => {
    const base = { theme: 'base' };
    expect(withGanttWidth(base, [pre(500)], ['graph TD\n  gantt --> b'])).toBe(base);
  });

  it("keeps the site's own gantt.useWidth", () => {
    const base = { gantt: { useWidth: 1000 } };
    expect(withGanttWidth(base, [pre(500)], [GANTT])).toBe(base);
  });

  it('leaves the config alone when the chart has no width yet', () => {
    const base = { theme: 'base' };
    expect(withGanttWidth(base, [pre(0)], [GANTT])).toBe(base);
  });
});

describe('currentMode', () => {
  it('is light when the dark selector does not match <html>', () => {
    expect(currentMode('html.dark')).toBe('light');
  });

  it('is dark when the dark selector matches <html>', () => {
    document.documentElement.classList.add('dark');
    expect(currentMode('html.dark')).toBe('dark');
  });

  it('accepts an attribute selector', () => {
    document.documentElement.setAttribute('data-theme', 'dark');
    expect(currentMode("html[data-theme='dark']")).toBe('dark');
    document.documentElement.removeAttribute('data-theme');
  });
});

describe('createRenderer', () => {
  it('initializes mermaid with the config for the mode, then runs it', async () => {
    const renderer = createRenderer(config);
    await renderer.render('dark');
    expect(mermaidApi.initialize).toHaveBeenCalledWith(config.dark);
    expect(mermaidApi.run).toHaveBeenCalledWith({
      querySelector: 'pre.mermaid',
      suppressErrors: true,
    });
  });

  it('restores each diagram source as text before rendering, so arrows are never parsed as HTML', async () => {
    document.body.innerHTML =
      '<pre class="mermaid" data-processed="true" data-diagram="A --> B"><svg></svg></pre>';
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mermaidApi.run.mockResolvedValueOnce(undefined); // draws nothing
    await createRenderer(config).render('light');
    const pre = document.querySelector('pre.mermaid')!;
    expect(pre.textContent).toBe('A --> B');
    expect(pre.hasAttribute('data-processed')).toBe(false);
    expect(pre.querySelector('svg')).toBeNull();
  });

  it('does not import or initialize mermaid on a page without diagrams', async () => {
    document.body.innerHTML = '<p>No diagrams</p>';
    await createRenderer(config).render('light');
    expect(mermaidApi.initialize).not.toHaveBeenCalled();
    expect(mermaidApi.run).not.toHaveBeenCalled();
  });

  it('applies a mode change that arrives mid-render afterwards, and only the last one', async () => {
    let release!: () => void;
    mermaidApi.run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    const renderer = createRenderer(config);
    const first = renderer.render('light');
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));

    void renderer.render('dark');
    void renderer.render('light');
    void renderer.render('dark');
    release();
    await first;
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(1, config.light);
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(2, config.dark);
  });

  it('draws again after a redraw that arrives mid-render, though the mode is the same', async () => {
    let release!: () => void;
    mermaidApi.run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    const renderer = createRenderer(config);
    const first = renderer.render('light');
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));

    void renderer.redraw('light');
    void renderer.redraw('light');
    release();
    await first;
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 20));

    // Once for the two requests, and not again after that.
    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(2, config.light);
  });

  it('redraws at once when nothing is being rendered', async () => {
    const renderer = createRenderer(config);
    await renderer.render('dark');
    await renderer.redraw('dark');
    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(2, config.dark);
  });

  it('does not repeat a render when the queued mode is the one just shown', async () => {
    let release!: () => void;
    mermaidApi.run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    const renderer = createRenderer(config);
    const first = renderer.render('light');
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    void renderer.render('dark');
    void renderer.render('light');
    release();
    await first;
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
  });

  it('leaves the source in place and recovers on the next render when mermaid fails', async () => {
    mermaidApi.run.mockRejectedValueOnce(new Error('Syntax error'));
    const renderer = createRenderer(config);
    await expect(renderer.render('light')).resolves.toBeUndefined();
    expect(document.querySelector('pre.mermaid')!.textContent).toBe('graph TD');
    await renderer.render('dark');
    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
  });

  it('logs once when mermaid fails to load or render', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const failure = new Error('Syntax error');
    mermaidApi.run.mockRejectedValueOnce(failure);
    await createRenderer(config).render('light');
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining('[mermaid-kit]'), failure);
  });

  it('logs when afterRender fails, and goes on rendering', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const renderer = createRenderer(config, () => Promise.reject(new Error('lightbox')));
    await renderer.render('light');
    expect(error).toHaveBeenCalledTimes(1);
    await renderer.render('dark');
    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
  });

  it('runs with suppressErrors, and logs how many diagrams kept their source', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML =
      '<pre class="mermaid" data-diagram="bad">bad</pre><pre class="mermaid" data-diagram="graph TD">graph TD</pre>';
    // With suppressErrors Mermaid draws the later diagram and leaves the failed one's text.
    mermaidApi.run.mockImplementationOnce(async () => {
      document.querySelectorAll('pre.mermaid')[1]!.innerHTML = '<svg></svg>';
    });
    await createRenderer(config).render('light');
    expect(mermaidApi.run).toHaveBeenCalledWith(
      expect.objectContaining({ querySelector: 'pre.mermaid', suppressErrors: true }),
    );
    expect(error).toHaveBeenCalledTimes(1);
    expect(error.mock.calls[0]![0]).toContain('1 of 2');
    const [bad] = document.querySelectorAll('pre.mermaid');
    expect(bad!.textContent).toBe('bad');
  });

  it('puts back the source of a diagram that failed, which Mermaid leaves empty', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML =
      '<pre class="mermaid" data-diagram="A -->">A --&gt;</pre><pre class="mermaid" data-diagram="graph TD">graph TD</pre>';
    // With suppressErrorRendering, Mermaid empties a diagram that fails and draws nothing.
    mermaidApi.run.mockImplementationOnce(async () => {
      const [bad, good] = document.querySelectorAll('pre.mermaid');
      bad!.replaceChildren();
      good!.innerHTML = '<svg></svg>';
    });
    await createRenderer(config).render('light');
    const [bad, good] = document.querySelectorAll('pre.mermaid');
    expect(bad!.textContent).toBe('A -->');
    expect(good!.querySelector('svg')).not.toBeNull();
  });

  it('calls afterRender once per render, also after a failed one', async () => {
    const afterRender = vi.fn();
    mermaidApi.run.mockRejectedValueOnce(new Error('Syntax error'));
    const renderer = createRenderer(config, afterRender);
    await renderer.render('light');
    await renderer.render('dark');
    expect(afterRender).toHaveBeenCalledTimes(2);
  });

  it('does not call afterRender on a page without diagrams', async () => {
    document.body.innerHTML = '<p>No diagrams</p>';
    const afterRender = vi.fn();
    await createRenderer(config, afterRender).render('light');
    expect(afterRender).not.toHaveBeenCalled();
  });
});

// Ported from the starter's theme-render.test.ts. That test checked the Mermaid
// settings the starter's own theme module passed to mermaid.initialize(); here the
// same settings come from the kit's mermaidInitConfig(), which the runtime must pass
// through unchanged. Mermaid stays mocked, as it was there.
describe('rendering with the kit init config', () => {
  const options = resolveOptions({}, { highlighter: 'none' });
  const real: ClientConfig = {
    darkSelector: options.darkSelector,
    lightbox: true,
    light: mermaidInitConfig(options, 'light'),
    dark: mermaidInitConfig(options, 'dark'),
  };

  it('passes the light and dark init config to mermaid unchanged', async () => {
    const renderer = createRenderer(real);
    await renderer.render('light');
    await renderer.render('dark');
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(1, real.light);
    expect(mermaidApi.initialize).toHaveBeenNthCalledWith(2, real.dark);
  });

  it('pins the base theme and the Mermaid 11 label sizing and leaves room above subgraph titles', async () => {
    await createRenderer(real).render('light');
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(
      expect.objectContaining({
        startOnLoad: false,
        theme: 'base',
        flowchart: expect.objectContaining({
          wrappingWidth: 200,
          minNodeWidth: 0,
          subGraphTitleMargin: expect.objectContaining({ top: 4 }),
        }),
      }),
    );
  });
});

describe("Mermaid's own look", () => {
  const stock: ClientConfig = {
    darkSelector: 'html.dark',
    lightbox: true,
    light: { theme: 'default' },
    dark: { theme: 'dark' },
    palette: 'mermaid',
  };

  it('marks each diagram before Mermaid draws it, and each drawing after', async () => {
    let markedBeforeDrawing: boolean | undefined;
    mermaidApi.run.mockImplementation(async () => {
      const pre = document.querySelector('pre.mermaid')!;
      markedBeforeDrawing = pre.getAttribute('data-palette') === 'mermaid';
      pre.innerHTML = '<svg></svg>';
    });
    await createRenderer(stock).render('light');
    expect(markedBeforeDrawing).toBe(true);
    expect(document.querySelector('pre.mermaid > svg')!.getAttribute('data-palette')).toBe(
      'mermaid',
    );
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith({ theme: 'default' });
  });

  it('marks each drawing as Mermaid draws it, while the others are still to come', async () => {
    document.body.innerHTML = PRE + PRE;
    const firstWhileSecondIsDrawn: (string | null)[] = [];
    mermaidApi.run.mockImplementation(
      async (options: { postRenderCallback?: (id: string) => unknown }) => {
        const [first, second] = [...document.querySelectorAll('pre.mermaid')];
        // As Mermaid does: the <svg> goes in, then the callback is called with its id.
        first!.innerHTML = '<svg id="mermaid-0"><svg class="icon"></svg></svg>';
        await options.postRenderCallback?.('mermaid-0');
        firstWhileSecondIsDrawn.push(first!.querySelector('svg')!.getAttribute('data-palette'));
        second!.innerHTML = '<svg id="mermaid-1"></svg>';
        await options.postRenderCallback?.('mermaid-1');
      },
    );
    await createRenderer(stock).render('light');
    expect(firstWhileSecondIsDrawn).toEqual(['mermaid']);
    expect(document.querySelectorAll('pre.mermaid > svg[data-palette="mermaid"]')).toHaveLength(2);
    // Only the drawing is marked, not an <svg> inside it.
    expect(document.querySelector('svg.icon')!.hasAttribute('data-palette')).toBe(false);
  });

  it('marks the new drawing after a change of mode', async () => {
    const renderer = createRenderer(stock);
    await renderer.render('light');
    await renderer.render('dark');
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith({ theme: 'dark' });
    expect(document.querySelector('pre.mermaid > svg')!.getAttribute('data-palette')).toBe(
      'mermaid',
    );
  });

  it("marks nothing with a palette of the kit's, and gives Mermaid no callback", async () => {
    await createRenderer(config).render('light');
    expect(document.querySelector('[data-palette]')).toBeNull();
    expect(mermaidApi.run).toHaveBeenLastCalledWith({
      querySelector: 'pre.mermaid',
      suppressErrors: true,
    });
  });
});

describe('icon packs', () => {
  const withPacks: ClientConfig = {
    ...config,
    iconPacks: [{ name: 'kit', icons: { icons: { box: { body: '<rect/>' } } } }],
  };

  it('does not register packs on a page without diagrams', async () => {
    document.body.replaceChildren();
    await createRenderer(withPacks).render('light');
    expect(mermaidApi.registerIconPacks).not.toHaveBeenCalled();
    expect(mermaidApi.registerPlugins).not.toHaveBeenCalled();
  });

  it("does not load Mermaid's icons extension on a site without packs", async () => {
    await createRenderer(config).render('light');
    expect(mermaidApi.registerPlugins).not.toHaveBeenCalled();
  });

  it('registers the icons extension, then the packs, before the first run, and once for every later render', async () => {
    const order: string[] = [];
    mermaidApi.registerPlugins.mockImplementation(async () => void order.push('extension'));
    mermaidApi.registerIconPacks.mockImplementation(() => order.push('register'));
    mermaidApi.initialize.mockImplementation(() => order.push('initialize'));
    const renderer = createRenderer(withPacks);
    await renderer.render('light');
    await renderer.render('dark');
    expect(order).toEqual(['extension', 'register', 'initialize', 'initialize']);
    expect(mermaidApi.registerPlugins).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'icons' }),
    ]);
    expect(mermaidApi.registerIconPacks).toHaveBeenCalledWith([
      { name: 'kit', icons: { prefix: 'kit', icons: { box: { body: '<rect/>' } } } },
    ]);
  });
});

describe('motion', () => {
  const withMotion: ClientConfig = { ...config, motion: true };

  it('registers nothing on a site without the option', async () => {
    await createRenderer(config).render('light');
    expect(mermaidApi.registerPlugins).not.toHaveBeenCalled();
  });

  it('does not register the extension on a page without diagrams', async () => {
    document.body.replaceChildren();
    await createRenderer(withMotion).render('light');
    expect(mermaidApi.registerPlugins).not.toHaveBeenCalled();
  });

  it('registers the motion extension before the first run, and once for every later render', async () => {
    const order: string[] = [];
    mermaidApi.registerPlugins.mockImplementation(async () => void order.push('extension'));
    mermaidApi.initialize.mockImplementation(() => order.push('initialize'));
    const renderer = createRenderer(withMotion);
    await renderer.render('light');
    await renderer.render('dark');
    expect(order).toEqual(['extension', 'initialize', 'initialize']);
    expect(mermaidApi.registerPlugins).toHaveBeenCalledWith([
      expect.objectContaining({ id: 'mermaid-kit-motion' }),
    ]);
  });
});

describe('nameDiagram', () => {
  const pre = (html: string, name?: string) => {
    document.body.innerHTML = `<pre class="mermaid"${name ? ` data-name="${name}"` : ''}>${html}</pre>`;
    return document.querySelector('pre')!;
  };

  it("gives a drawn diagram the figure's name", () => {
    const el = pre('<svg role="img"></svg>', 'Login flow, sequence diagram');
    nameDiagram(el);
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe(
      'Login flow, sequence diagram',
    );
  });

  it('falls back to "Diagram" without a name', () => {
    const el = pre('<svg role="img"></svg>');
    nameDiagram(el);
    expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe('Diagram');
  });

  it('leaves a diagram named by its accTitle alone', () => {
    for (const svg of [
      '<svg aria-labelledby="t"><title id="t">Mine</title></svg>',
      '<svg aria-label="Mine"></svg>',
      '<svg><title>Mine</title></svg>',
    ]) {
      const el = pre(svg, 'Flowchart');
      nameDiagram(el);
      expect(el.querySelector('svg')!.getAttribute('aria-label')).toBe(
        svg.includes('aria-label=') ? 'Mine' : null,
      );
    }
  });

  it('does nothing to a diagram that is not drawn', () => {
    const el = pre('graph TD', 'Flowchart');
    nameDiagram(el);
    expect(el.innerHTML).toBe('graph TD');
  });

  it('names every drawn diagram on each render, and not one that failed', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    document.body.innerHTML =
      '<pre class="mermaid" data-diagram="bad" data-name="Flowchart">bad</pre>' +
      '<pre class="mermaid" data-diagram="graph TD" data-name="Flowchart">graph TD</pre>';
    mermaidApi.run.mockImplementation(async () => {
      document.querySelectorAll('pre.mermaid')[1]!.innerHTML = '<svg role="img"></svg>';
    });
    const renderer = createRenderer(config);
    for (const mode of ['light', 'dark'] as const) {
      await renderer.render(mode);
      const [bad, good] = document.querySelectorAll('pre.mermaid');
      expect(bad!.textContent).toBe('bad');
      expect(good!.querySelector('svg')!.getAttribute('aria-label')).toBe('Flowchart');
    }
  });

  it('names the diagram before the lightbox enhances it', async () => {
    document.body.innerHTML =
      '<pre class="mermaid" data-diagram="graph TD" data-name="Flowchart">graph TD</pre>';
    let seen: string | null = null;
    await createRenderer(config, () => {
      seen = document.querySelector('svg')!.getAttribute('aria-label');
    }).render('light');
    expect(seen).toBe('Flowchart');
  });
});
