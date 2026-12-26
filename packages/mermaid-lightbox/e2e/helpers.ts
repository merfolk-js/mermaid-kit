import { type Page, test as base, expect } from '@playwright/test';

/** The Mermaid majors the library supports. Each has a `mermaid-<major>` dev dependency. */
export const MERMAID_MAJORS = [11, 12, 13] as const;
export type MermaidMajor = (typeof MERMAID_MAJORS)[number];

/** `test` with the Mermaid major to load, which each project in playwright.config.ts sets. */
export const test = base.extend<{ mermaidMajor: MermaidMajor }>({
  mermaidMajor: [12, { option: true }],
});
export { expect };

/** What the test page's classic scripts define. */
interface PageGlobals {
  mermaid: { run(options?: { nodes?: Element[] }): Promise<void> };
  MermaidLightbox: {
    enhanceMermaid(options?: Record<string, unknown>): { destroy(): void };
  };
  MermaidLightboxZoom: { zoom(options?: Record<string, unknown>): unknown };
  MermaidLightboxSource: { sourcePanel(options?: Record<string, unknown>): unknown };
  lightbox?: { destroy(): void };
}

export const FLOWCHART = `flowchart LR
  A[Browser] --> B{Cache?}
  B -- hit --> C[Serve]
  B -- miss --> D[Origin]
  D --> C`;

export const WIDE_FLOWCHART = `flowchart LR
  ${Array.from({ length: 14 }, (_, i) => `N${i}[Step number ${i}]`).join(' --> ')}`;

export async function openHarness(page: Page, mermaidMajor: MermaidMajor) {
  await page.goto(`/e2e/pages/harness.html?mermaid=${mermaidMajor}`);
}

/** Add diagrams to the page and have Mermaid draw them. */
export async function addDiagrams(page: Page, sources: string[], html?: string) {
  await page.evaluate(
    async ({ sources, html }) => {
      const { mermaid } = window as unknown as PageGlobals;
      const nodes = sources.map((source) => {
        const holder = document.createElement('div');
        holder.innerHTML = html ?? '<pre class="mermaid"></pre>';
        const pre = holder.querySelector('pre')!;
        pre.textContent = source;
        document.getElementById('main')!.append(...holder.children);
        return pre;
      });
      await mermaid.run({ nodes });
    },
    { sources, html },
  );
}

/** Call `enhanceMermaid()` and keep the handle on `window.lightbox`. */
export async function enhance(page: Page, options: Record<string, unknown> = {}) {
  await page.evaluate((options) => {
    const globals = window as unknown as PageGlobals;
    globals.lightbox = globals.MermaidLightbox.enhanceMermaid(options);
  }, options);
}

/** `enhance()` with the zoom add-on. */
export async function enhanceWithZoom(
  page: Page,
  zoomOptions: Record<string, unknown> = {},
  options: Record<string, unknown> = {},
) {
  await page.evaluate(
    ({ zoomOptions, options }) => {
      const globals = window as unknown as PageGlobals;
      globals.lightbox = globals.MermaidLightbox.enhanceMermaid({
        ...options,
        zoom: globals.MermaidLightboxZoom.zoom(zoomOptions),
      });
    },
    { zoomOptions, options },
  );
}

/** `enhance()` with the source add-on, and zoom too if asked for. */
export async function enhanceWithSource(
  page: Page,
  { zoom = false, ...options }: Record<string, unknown> = {},
  sourceOptions: Record<string, unknown> = {},
) {
  await page.evaluate(
    ({ zoom, options, sourceOptions }) => {
      const globals = window as unknown as PageGlobals;
      globals.lightbox = globals.MermaidLightbox.enhanceMermaid({
        ...options,
        ...(zoom ? { zoom: globals.MermaidLightboxZoom.zoom() } : {}),
        sourcePanel: globals.MermaidLightboxSource.sourcePanel(sourceOptions),
      });
    },
    { zoom, options, sourceOptions },
  );
}

/** The diagram dialog: the first one, as `enhanceImages()` adds its own after it. */
export const dialog = (page: Page) => page.locator('dialog.mermaid-lightbox').first();

/**
 * IDs in the enlarged copy that something outside it also has. (Mermaid repeats
 * an ID inside some diagrams itself, which the copy can't fix, so this looks
 * only for clashes the copy would add.)
 */
function clashingIds(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const copy = document.querySelector('.mermaid-lightbox-inner svg')!;
    const inCopy = new Set([copy, ...copy.querySelectorAll('[id]')].map((el) => el.id));
    return [...document.querySelectorAll('[id]')]
      .filter((el) => !copy.contains(el) && inCopy.has(el.id))
      .map((el) => el.id);
  });
}

/** `url(#…)`, `href="#…"` and ARIA references in the enlarged copy that point at nothing in it. */
function brokenReferences(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const copy = document.querySelector('.mermaid-lightbox-inner svg')!;
    const broken: string[] = [];
    const check = (id: string) => {
      if (!copy.querySelector(`[id="${CSS.escape(id)}"]`) && copy.id !== id) broken.push(id);
    };
    for (const el of [copy, ...copy.querySelectorAll('*')]) {
      for (const attr of el.attributes) {
        for (const [, id] of attr.value.matchAll(/url\(["']?#([^)"']+)["']?\)/g)) check(id!);
        if (attr.localName === 'href' && attr.value.startsWith('#')) check(attr.value.slice(1));
        if (attr.name === 'aria-labelledby' || attr.name === 'aria-describedby') {
          attr.value.split(/\s+/).filter(Boolean).forEach(check);
        }
      }
    }
    return broken;
  });
}

export async function expectCleanCopy(page: Page) {
  expect(await clashingIds(page)).toEqual([]);
  expect(await brokenReferences(page)).toEqual([]);
}
