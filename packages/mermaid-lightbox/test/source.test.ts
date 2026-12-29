import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type EnhanceOptions, type LightboxHandle, enhanceMermaid } from '../src/index';
import { type SourcePanelOptions, sourcePanel } from '../src/source';
import { zoom } from '../src/zoom';

// Not `-->`, which happy-dom's parser gets wrong.
const SOURCE = 'flowchart LR\n  A --- B';
const DRAWN =
  '<svg aria-roledescription="flowchart-v2" viewBox="0 0 100 50"><text>drawn</text></svg>';

let handle: LightboxHandle;

/** Put `html` on the page with the add-on on, then draw its diagrams, as Mermaid would. */
function setup(
  html = `<pre class="mermaid">${SOURCE}</pre>`,
  options: SourcePanelOptions = {},
  enhanceOptions: EnhanceOptions = {},
) {
  document.body.innerHTML = html;
  handle = enhanceMermaid({ ...enhanceOptions, sourcePanel: sourcePanel(options) });
  for (const pre of document.querySelectorAll('pre.mermaid')) pre.innerHTML = DRAWN;
  handle.refresh();
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  handle.dialog.querySelector<T>(selector)!;
const open = (id = '.mermaid') => handle.open(document.querySelector(id)!);
const toggle = () => $('.mermaid-lightbox-source-toggle');
const section = () => $('.mermaid-lightbox-source-panel');
const body = () => $('.mermaid-lightbox-source-body');
const code = () => body().textContent;

/** Lay the dialog's panel out `width` pixels wide. 56rem is 896px. */
const setPanelWidth = (width: number) =>
  vi.spyOn($('.mermaid-lightbox-panel'), 'offsetWidth', 'get').mockImplementation(() => width);
const isBeside = () => handle.dialog.classList.contains('mermaid-lightbox-source-beside');

function expectClosed() {
  expect(section().hidden).toBe(true);
  expect(toggle().getAttribute('aria-expanded')).toBe('false');
  expect(toggle().getAttribute('aria-label')).toBe('Show source');
  expect(handle.dialog.className).toBe('mermaid-lightbox');
}

afterEach(() => {
  handle?.destroy();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('sourcePanel: the button and panel', () => {
  it('goes around the close button, so that Tab reaches the panel after the buttons', () => {
    setup();
    const { id } = section();
    expect(id).toMatch(/^mermaid-lightbox-source-panel-\d+$/);
    expect($('.mermaid-lightbox-panel').innerHTML).toBe(
      `<button class="mermaid-lightbox-source-toggle" type="button" aria-controls="${id}" aria-expanded="false" aria-label="Show source" title="Show source" hidden=""></button>` +
        '<button type="button" class="mermaid-lightbox-close" aria-label="Close enlarged diagram" title="Close enlarged diagram" autofocus=""></button>' +
        `<section class="mermaid-lightbox-source-panel" id="${id}" aria-labelledby="${id}-label" hidden="">` +
        `<div class="mermaid-lightbox-source-header"><span id="${id}-label">Mermaid source</span></div>` +
        '<div class="mermaid-lightbox-source-body" tabindex="0"><pre><code></code></pre></div></section>' +
        '<div class="mermaid-lightbox-inner"></div>',
    );
  });

  it('gives the panel of each dialog an ID of its own', () => {
    setup();
    const { id } = section();
    const other = enhanceMermaid({ sourcePanel: sourcePanel() });
    expect(other.dialog.querySelector('section')!.id).not.toBe(id);
    other.destroy();
  });

  it('shows and hides the source of what is open', () => {
    setup();
    open();
    expect(toggle().hidden).toBe(false);
    expectClosed();
    toggle().click();
    expect(section().hidden).toBe(false);
    expect(code()).toBe(SOURCE);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(toggle().getAttribute('aria-label')).toBe('Hide source');
    toggle().click();
    expectClosed();
  });

  it('shows the source as text, whatever is in it', () => {
    const source = 'flowchart LR\n  A["<img src=x onerror=alert(1)>"]';
    setup(`<pre class="mermaid">${source.replaceAll('<', '&lt;')}</pre>`);
    open();
    toggle().click();
    expect(code()).toBe(source);
    expect(section().querySelector('img')).toBeNull();
  });

  it('never shows a comment that was beside the source', () => {
    setup(`<pre class="mermaid"><!-- prettier-ignore -->${SOURCE}<!--v-if--></pre>`);
    open();
    toggle().click();
    expect(code()).toBe(SOURCE);
  });

  it('has no button for a diagram without a source, and leaves nothing from the last one', () => {
    setup(
      `<pre class="mermaid" id="a">${SOURCE}</pre>
       <pre class="mermaid" id="b" data-mermaid-source="off">${SOURCE}</pre>`,
    );
    open('#a');
    toggle().click();
    handle.close();
    open('#b');
    expect(toggle().hidden).toBe(true);
    expect(code()).toBe('');
    expectClosed();
  });

  it('shows the source with source: false, which only takes the button off the page', () => {
    setup(undefined, {}, { source: false });
    expect(document.querySelector('.mermaid-source-toggle')).toBeNull();
    open();
    expect(toggle().hidden).toBe(false);
    toggle().click();
    expect(code()).toBe(SOURCE);
  });

  it('starts closed every time, even when the last close event arrives late', async () => {
    setup();
    open();
    toggle().click();
    handle.close();
    await vi.waitFor(expectClosed);
    open();
    toggle().click();
    handle.close();
    open();
    expectClosed();
    toggle().click();
    // The event of the close before.
    handle.dialog.dispatchEvent(new Event('close'));
    expect(section().hidden).toBe(false);
  });

  it('beside the content, keeps only the keys pressed in it from the add-ons', () => {
    setup(undefined, {}, { zoom: zoom() });
    open();
    setPanelWidth(896);
    toggle().click();
    const width = () => $<SVGSVGElement>('.mermaid-lightbox-inner svg').style.width;
    const before = width();
    const press = (target: Element) =>
      target.dispatchEvent(
        new KeyboardEvent('keydown', { key: '+', bubbles: true, cancelable: true }),
      );
    // True: nothing prevented it.
    expect(press(body())).toBe(true);
    expect(width()).toBe(before);
    expect(press(toggle())).toBe(false);
  });

  it('over the content, keeps every key and zoom gesture from the add-ons', () => {
    setup();
    open();
    const heard = vi.fn();
    const types = ['keydown', 'wheel', 'gesturestart', 'gesturechange', 'gestureend'];
    for (const type of types) handle.dialog.addEventListener(type, heard);
    const send = (type: string, init: object = {}) => {
      heard.mockClear();
      let prevented = false;
      // The dialog itself is the backdrop.
      for (const target of [toggle(), body(), handle.dialog]) {
        const event = new Event(type, { bubbles: true, cancelable: true });
        target.dispatchEvent(Object.assign(event, init));
        prevented ||= event.defaultPrevented;
      }
      expect(prevented, type).toBe(false);
      return heard.mock.calls.length;
    };
    const zooming = types.map((type) => [type, { ctrlKey: true }] as const);
    for (const [type, init] of zooming) expect(send(type, init), type).toBe(3);

    toggle().click();
    expect(isBeside()).toBe(false);
    for (const [type, init] of zooming) expect(send(type, init), type).toBe(0);
    expect(send('wheel', { metaKey: true })).toBe(0);
    expect(send('wheel')).toBe(3);

    toggle().click();
    for (const [type, init] of zooming) expect(send(type, init), type).toBe(3);
  });

  it('closes on a click of the backdrop, but not one that ends a selection of the source', () => {
    setup();
    open();
    toggle().click();
    const click = (from: Element) => {
      from.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
      handle.dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    };
    click(body().firstElementChild!);
    expect(handle.dialog.open).toBe(true);
    click(handle.dialog);
    expect(handle.dialog.open).toBe(false);
  });

  it('is taken away by destroy()', async () => {
    setup();
    open();
    toggle().click();
    const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');
    handle.destroy();
    expect(document.querySelector('[class*="mermaid-lightbox"]')).toBeNull();
    // The dialog's `close` event, which can come late, ends the rest.
    await vi.waitFor(() => expect(disconnect).toHaveBeenCalled());
  });
});

describe("sourcePanel: the page's own highlighting", () => {
  const page = (block: string) =>
    `<div class="mermaid-figure"><pre class="mermaid">${SOURCE}</pre>` +
    `<div class="mermaid-source" hidden>${block}</div></div>`;

  it('shows a copy of the highlighted code, in what its styles depend on', () => {
    setup(
      page(
        '<div class="expressive-code"><script></script><figure class="frame" id="f"><figcaption>mermaid</figcaption>' +
          '<pre data-language="mermaid" tabindex="0" id="p"><code><span style="--0:red">flowchart LR</span></code></pre>' +
          '<div class="copy"><button>Copy</button></div></figure></div>',
      ),
    );
    open();
    toggle().click();
    expect(body().innerHTML).toBe(
      '<div class="expressive-code"><figure class="frame">' +
        '<pre data-language="mermaid"><code><span style="--0:red">flowchart LR</span></code></pre>' +
        '</figure></div>',
    );
    expect(document.querySelectorAll('#p')).toHaveLength(1);
  });

  it('shows the plain source for a block without a <pre>', () => {
    setup(page('<p>flowchart</p>'));
    open();
    expect(body().innerHTML).toBe(`<pre><code>${SOURCE}</code></pre>`);
  });

  it('leaves nothing of it for a diagram that has no block', () => {
    setup(
      page('<pre class="shiki"><code>flowchart LR</code></pre>') +
        `<pre class="mermaid" id="b">${SOURCE}</pre>`,
    );
    open();
    expect(body().querySelector('.shiki')).not.toBeNull();
    handle.close();
    open('#b');
    expect(body().innerHTML).toBe(`<pre><code>${SOURCE}</code></pre>`);
  });
});

describe('sourcePanel: the layout', () => {
  it('goes beside the content from 56rem, and over it below that', () => {
    setup();
    open();
    setPanelWidth(896);
    toggle().click();
    expect(isBeside()).toBe(true);
    toggle().click();
    expect(isBeside()).toBe(false);
    setPanelWidth(895);
    toggle().click();
    expect(isBeside()).toBe(false);
    expect(handle.dialog.classList.contains('mermaid-lightbox-source-open')).toBe(true);
  });

  it('fits the content again only when the space for it changes', () => {
    document.body.innerHTML = `<pre class="mermaid">${SOURCE}</pre>`;
    const dialog = document.createElement('dialog');
    dialog.innerHTML =
      '<div class="mermaid-lightbox-panel"><button class="mermaid-lightbox-close"></button></div>';
    handle = { dialog, destroy: () => {} } as unknown as LightboxHandle;
    const refit = vi.fn();
    const show = sourcePanel()(dialog, refit);
    show({
      node: document.createElement('p'),
      natural: { width: 1, height: 1 },
      limits: { min: 1, max: 1 },
      source: SOURCE,
    });
    setPanelWidth(500);
    toggle().click();
    toggle().click();
    expect(refit).not.toHaveBeenCalled();
    setPanelWidth(1200);
    toggle().click();
    expect(refit).toHaveBeenCalledTimes(1);
    toggle().click();
    expect(refit).toHaveBeenCalledTimes(2);
  });

  it('lets a wide diagram go below its smallest scale beside the source, to half of it', () => {
    document.body.innerHTML = '';
    const dialog = document.createElement('dialog');
    dialog.innerHTML =
      '<div class="mermaid-lightbox-panel"><button class="mermaid-lightbox-close"></button></div>';
    document.body.append(dialog);
    handle = { dialog, destroy: () => {} } as unknown as LightboxHandle;
    setPanelWidth(1200);
    vi.spyOn($('.mermaid-lightbox-panel'), 'clientWidth', 'get').mockReturnValue(800);
    $('.mermaid-lightbox-panel').style.padding = '0px';
    const show = sourcePanel()(dialog, () => {});
    const limits = { min: 0.75, max: 2 };
    // Narrow enough, a little too wide, and far too wide. The height doesn't matter.
    for (const [width, min] of [
      [500, 0.75],
      [1600, 0.5],
      [9000, 0.375],
    ] as const) {
      const shown = {
        node: document.createElement('p'),
        natural: { width, height: 9000 },
        limits,
        source: SOURCE,
      };
      show(shown);
      toggle().click();
      expect(shown.limits).toEqual({ min, max: 2 });
      toggle().click();
      expect(shown.limits).toBe(limits);
    }
  });
});

describe('sourcePanel: options', () => {
  it('takes some of the text and keeps the other defaults', () => {
    setup(undefined, { text: { show: 'Voir la source', label: 'Source Mermaid' } });
    open();
    expect(toggle().getAttribute('aria-label')).toBe('Voir la source');
    const label = document.getElementById(section().getAttribute('aria-labelledby')!)!;
    expect(section().contains(label)).toBe(true);
    expect(label.textContent).toBe('Source Mermaid');
    toggle().click();
    expect(toggle().getAttribute('aria-label')).toBe('Hide source');
  });

  it.each([true, false])('gives the button a `title` unless tooltips are off: %s', (tooltips) => {
    setup(undefined, { tooltips });
    open();
    expect(toggle().getAttribute('title')).toBe(tooltips ? 'Show source' : null);
    toggle().click();
    expect(toggle().getAttribute('title')).toBe(tooltips ? 'Hide source' : null);
    expect(toggle().getAttribute('aria-label')).toBe('Hide source');
  });

  it('takes an icon as markup, and keeps its own for an empty one', () => {
    const svg = '<svg viewBox="0 0 24 24" data-icon="source"></svg>';
    setup(undefined, { icons: { source: svg } });
    expect(toggle().innerHTML).toBe(
      `<span class="mermaid-lightbox-icon" aria-hidden="true">${svg}</span>`,
    );
    expect(toggle().classList.contains('mermaid-lightbox-has-icon')).toBe(true);
    handle.destroy();
    setup(undefined, { icons: { source: '' } });
    expect(toggle().childNodes).toHaveLength(0);
    expect(toggle().classList.contains('mermaid-lightbox-has-icon')).toBe(false);
  });
});

describe('sourcePanel: the files', () => {
  const read = (file: string) => readFileSync(`src/${file}`, 'utf8');
  /** Whether `text` names the module `name`, or its stylesheet, however it imports it. */
  const names = (text: string, name: string) =>
    new RegExp(`(['"\`])\\./${name}(\\.\\w+)?\\1`).test(text);

  it.each(["import './source';", "await import('./source');", 'export * from "./source.js";'])(
    'sees the import in: %s',
    (text) => expect(names(text, 'source')).toBe(true),
  );

  it('is imported by nothing else in src, and imports only types from the core', () => {
    const files = readdirSync('src');
    expect(files).toContain('source.ts');
    for (const file of files) {
      if (file !== 'source.ts') expect(names(read(file), 'source'), file).toBe(false);
    }
    const imports = [...read('source.ts').matchAll(/^import\b.*$/gm)].map(([line]) => line);
    expect(imports).toEqual(["import type { LightboxPanel, LightboxShown } from './lightbox';"]);
    expect(read('source.ts')).not.toMatch(/import\(/);
  });

  it('draws the same icon as the source buttons on the page', () => {
    const icon = (css: string) =>
      css.match(/--mermaid-lightbox-icon-source,\s*(url\("[^"]+"\))/)![1];
    expect(icon(read('source.css'))).toBe(icon(read('style.css')));
  });

  it('animates nothing', () => {
    expect(read('source.css')).not.toMatch(/animation|transition/);
  });
});
