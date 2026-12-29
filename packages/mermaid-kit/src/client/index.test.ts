// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClientConfig } from './index.js';

const mermaidApi = vi.hoisted(() => ({
  initialize: vi.fn(),
  run: vi.fn(),
  registerPlugins: vi.fn(async () => {}),
}));
const imports = vi.hoisted(() => ({ mermaid: 0, lightbox: 0 }));
// The factory may run once per file, so count at the point the code reads the module's
// exports, which a dynamic import does and nothing else does.
vi.mock('mermaid', () => ({
  get default() {
    imports.mermaid++;
    return mermaidApi;
  },
}));

const handle = vi.hoisted(() => ({
  dialog: undefined as unknown as HTMLDialogElement,
  refresh: vi.fn(),
  open: vi.fn(),
  close: vi.fn(),
  destroy: vi.fn(),
}));
const enhanceMermaid = vi.hoisted(() => vi.fn());
vi.mock('../lightbox.js', () => ({
  get enhanceMermaid() {
    imports.lightbox++;
    return enhanceMermaid;
  },
}));

const config: ClientConfig = {
  darkSelector: 'html.dark',
  lightbox: true,
  light: { marker: 'light' },
  dark: { marker: 'dark' },
};

const PRE = '<pre class="mermaid" data-diagram="graph TD">graph TD</pre>';

let observers: MutationObserver[];
let listeners: Array<[string, EventListener]>;

beforeEach(() => {
  vi.resetModules();
  imports.mermaid = 0;
  imports.lightbox = 0;
  mermaidApi.run.mockResolvedValue(undefined);
  handle.dialog = document.createElement('dialog');
  enhanceMermaid.mockReturnValue(handle);
  observers = [];
  listeners = [];
  vi.stubGlobal(
    'MutationObserver',
    class extends MutationObserver {
      constructor(callback: MutationCallback) {
        super(callback);
        observers.push(this);
      }
    },
  );
  const add = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation(((
    type: string,
    listener: EventListener,
    options?: unknown,
  ) => {
    listeners.push([type, listener]);
    add(type, listener, options as boolean);
  }) as typeof document.addEventListener);
});

afterEach(async () => {
  // A runtime still loading the lightbox would call the next test's mocks.
  await settle();
  for (const observer of observers) observer.disconnect();
  for (const [type, listener] of listeners) document.removeEventListener(type, listener);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.documentElement.className = '';
  document.body.replaceChildren();
  vi.clearAllMocks();
});

async function startWith(html: string, overrides: Partial<ClientConfig> = {}) {
  document.body.innerHTML = html;
  const { start } = await import('./index.js');
  start({ ...config, ...overrides });
  return start;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('start', () => {
  it('renders the diagrams on the page with the config for the current mode', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.light);
  });

  it('imports neither mermaid nor mermaid-lightbox on a page without a diagram', async () => {
    await startWith('<p>No diagrams</p>');
    await settle();
    expect(imports.mermaid).toBe(0);
    expect(imports.lightbox).toBe(0);
    expect(mermaidApi.initialize).not.toHaveBeenCalled();
    expect(enhanceMermaid).not.toHaveBeenCalled();
  });

  it('does import both modules on a page with a diagram', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
    expect(imports.mermaid).toBe(1);
    expect(imports.lightbox).toBe(1);
  });

  it('decides the mode from the dark selector: adding the class re-renders once with the dark config', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));

    document.documentElement.classList.add('dark');
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
    await settle();
    expect(mermaidApi.run).toHaveBeenCalledTimes(2);
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.dark);
  });

  it('starts in dark mode when the page already matches the dark selector', async () => {
    document.documentElement.classList.add('dark');
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.dark);
  });

  it('does not re-render for an attribute change that leaves the mode as it was', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    document.documentElement.setAttribute('lang', 'fr');
    document.documentElement.classList.add('other');
    await settle();
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
  });

  it('renders and enhances once a diagram is added and astro:page-load fires', async () => {
    await startWith('<p>No diagrams</p>');
    await settle();
    expect(mermaidApi.run).not.toHaveBeenCalled();

    document.body.innerHTML = PRE;
    document.dispatchEvent(new Event('astro:page-load'));
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
    await settle();
    expect(enhanceMermaid).toHaveBeenCalledTimes(1);
    expect(enhanceMermaid).toHaveBeenCalledWith(
      expect.objectContaining({ selector: "pre.mermaid:not([data-lightbox='off'])" }),
    );
  });

  it('does not render twice when astro:page-load fires during the first render', async () => {
    let release!: () => void;
    mermaidApi.run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    document.dispatchEvent(new Event('astro:page-load'));
    release();
    await settle();
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
  });

  it('renders again for a diagram swapped in during a render', async () => {
    let release!: () => void;
    mermaidApi.run.mockImplementationOnce(
      () => new Promise<void>((resolve) => (release = resolve)),
    );
    await startWith(PRE);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    document.body.innerHTML = PRE;
    document.dispatchEvent(new Event('astro:page-load'));
    release();
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
  });

  it('closes the lightbox when the mode changes', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
    expect(handle.close).not.toHaveBeenCalled();

    document.documentElement.classList.add('dark');
    await vi.waitFor(() => expect(handle.close).toHaveBeenCalledTimes(1));
  });

  it('does not pass closeOn to the lightbox: the kit closes it itself', async () => {
    await startWith(PRE);
    await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
    expect(enhanceMermaid.mock.calls[0]![0]).not.toHaveProperty('closeOn');
  });

  it('never imports mermaid-lightbox when lightbox is false', async () => {
    await startWith(PRE, { lightbox: false });
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    document.documentElement.classList.add('dark');
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
    expect(imports.lightbox).toBe(0);
    expect(enhanceMermaid).not.toHaveBeenCalled();
  });

  it('sets up one observer and one astro:page-load listener when called twice', async () => {
    const start = await startWith(PRE);
    start(config);
    expect(observers).toHaveLength(1);
    expect(listeners.filter(([type]) => type === 'astro:page-load')).toHaveLength(1);
    await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
    await settle();
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
  });

  describe('with the motion option', () => {
    /** A stand-in for `matchMedia('(prefers-reduced-motion: reduce)')` that a test can flip. */
    function stubReducedMotion() {
      const listeners: Array<() => void> = [];
      const query = {
        matches: false,
        addEventListener: (_type: string, listener: () => void) => void listeners.push(listener),
      };
      const matchMedia = vi.fn(() => query);
      vi.stubGlobal('matchMedia', matchMedia);
      return {
        matchMedia,
        listeners,
        set(matches: boolean) {
          query.matches = matches;
          for (const listener of listeners) listener();
        },
      };
    }

    it('draws the page again, in the same mode, when the reader changes their reduced-motion setting', async () => {
      const reducedMotion = stubReducedMotion();
      document.documentElement.classList.add('dark');
      await startWith(PRE, { motion: true });
      await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
      expect(reducedMotion.matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(mermaidApi.run).toHaveBeenCalledTimes(1);

      reducedMotion.set(true);
      await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(2));
      expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.dark);
      // The open dialog holds a copy of the diagram as it was drawn before.
      expect(handle.close).toHaveBeenCalledTimes(1);
    });

    it('does not watch the setting on a site without the option', async () => {
      const reducedMotion = stubReducedMotion();
      await startWith(PRE);
      await vi.waitFor(() => expect(mermaidApi.run).toHaveBeenCalledTimes(1));
      expect(reducedMotion.listeners).toHaveLength(0);
      expect(mermaidApi.registerPlugins).not.toHaveBeenCalled();
    });
  });

  it('returns a handle whose refresh draws a diagram added to the page', async () => {
    document.body.innerHTML = '<p>No diagrams</p>';
    const { start } = await import('./index.js');
    const runtime = start(config);
    await settle();
    expect(mermaidApi.run).not.toHaveBeenCalled();

    document.body.innerHTML = PRE;
    await runtime.refresh();
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.light);
  });

  it('refresh draws nothing when every diagram is drawn already', async () => {
    document.body.innerHTML = PRE;
    // What the real `mermaid.run()` leaves on a diagram it has drawn.
    mermaidApi.run.mockImplementationOnce(async () => {
      const pre = document.querySelector('pre.mermaid')!;
      pre.setAttribute('data-processed', 'true');
      pre.innerHTML = '<svg></svg>';
    });
    const { start } = await import('./index.js');
    const runtime = start(config);
    await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
    await settle();

    await runtime.refresh();
    expect(mermaidApi.run).toHaveBeenCalledTimes(1);
  });

  it('refresh draws in the mode the page is in by then', async () => {
    document.body.innerHTML = '<p>No diagrams</p>';
    const { start } = await import('./index.js');
    const runtime = start(config);
    document.documentElement.classList.add('dark');
    await settle();

    document.body.innerHTML = PRE;
    await runtime.refresh();
    expect(mermaidApi.initialize).toHaveBeenLastCalledWith(config.dark);
  });

  describe('refresh with the lightbox open', () => {
    const FIGURE = `<div class="mermaid-figure">${PRE}<button class="mermaid-enlarge"></button></div>`;

    async function opened() {
      document.body.innerHTML = `<main>${FIGURE}</main>`;
      const { start } = await import('./index.js');
      const runtime = start(config);
      await vi.waitFor(() => expect(enhanceMermaid).toHaveBeenCalledTimes(1));
      document.querySelector<HTMLElement>('.mermaid-enlarge')!.click();
      return runtime;
    }

    it.each([
      ['has a diagram', FIGURE],
      ['has no diagram', '<p>No diagrams</p>'],
    ])('closes it when the content was swapped and the new page %s', async (_, next) => {
      const runtime = await opened();
      document.querySelector('main')!.innerHTML = next;
      await runtime.refresh();
      expect(handle.close).toHaveBeenCalledTimes(1);
    });

    it('leaves it open when its diagram is still on the page', async () => {
      const runtime = await opened();
      document.querySelector('main')!.insertAdjacentHTML('beforeend', FIGURE);
      await runtime.refresh();
      expect(handle.close).not.toHaveBeenCalled();
    });
  });

  it('returns the same handle when called twice', async () => {
    const { start } = await import('./index.js');
    const runtime = start(config);
    expect(runtime.refresh).toBeTypeOf('function');
    expect(start({ ...config, lightbox: false })).toBe(runtime);
  });
});
