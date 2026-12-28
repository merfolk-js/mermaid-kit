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
const code = () => $('.mermaid-lightbox-source-panel code').textContent;
const copyButton = () => $('.mermaid-lightbox-source-copy');
const status = () => $('.mermaid-lightbox-source-status');

/** Stand in for the clipboard; `undefined` is a page without HTTPS. */
const stubClipboard = (writeText?: (text: string) => Promise<void>) =>
  Object.defineProperty(navigator, 'clipboard', {
    value: writeText && { writeText },
    configurable: true,
  });

/** Lay the dialog's panel out `width` pixels wide. 56rem is 896px. */
const setPanelWidth = (width: number) =>
  vi.spyOn($('.mermaid-lightbox-panel'), 'offsetWidth', 'get').mockImplementation(() => width);
const isBeside = () => handle.dialog.classList.contains('mermaid-lightbox-source-beside');

function expectClosed() {
  expect(section().hidden).toBe(true);
  expect(toggle().getAttribute('aria-expanded')).toBe('false');
  expect(toggle().getAttribute('aria-label')).toBe('Show source');
  expect(handle.dialog.className).toBe('mermaid-lightbox');
  expect(copyButton().textContent).toBe('Copy');
  expect(status().textContent).toBe('');
}

afterEach(() => {
  handle?.destroy();
  document.body.innerHTML = '';
  Reflect.deleteProperty(navigator, 'clipboard');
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
        `<div class="mermaid-lightbox-source-header"><span id="${id}-label">Mermaid source</span>` +
        '<span class="mermaid-lightbox-source-status" aria-live="polite"></span>' +
        '<button class="mermaid-lightbox-source-copy" type="button">Copy</button></div>' +
        '<pre tabindex="0"><code></code></pre></section>' +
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
    expect(press($('pre'))).toBe(true);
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
      for (const target of [toggle(), $('pre'), handle.dialog]) {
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
    click($('.mermaid-lightbox-source-panel code'));
    expect(handle.dialog.open).toBe(true);
    click(handle.dialog);
    expect(handle.dialog.open).toBe(false);
  });

  it('is taken away by destroy(), along with the timer', async () => {
    vi.useFakeTimers();
    stubClipboard(() => Promise.resolve());
    setup();
    open();
    toggle().click();
    const button = copyButton();
    const said = status();
    button.click();
    await vi.advanceTimersByTimeAsync(0);
    expect(button.textContent).toBe('Copied');

    const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');
    handle.destroy();
    expect(document.querySelector('[class*="mermaid-lightbox"]')).toBeNull();
    // The dialog's `close` event, which can come late, ends the rest.
    await vi.advanceTimersByTimeAsync(0);
    expect(disconnect).toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    const write = vi.spyOn(button, 'textContent', 'set');
    const say = vi.spyOn(said, 'textContent', 'set');
    await vi.advanceTimersByTimeAsync(5000);
    expect(write).not.toHaveBeenCalled();
    expect(say).not.toHaveBeenCalled();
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
});

describe('sourcePanel: copying', () => {
  /** Open the source, and press Copy. */
  function copy(options?: SourcePanelOptions) {
    setup(undefined, options);
    open();
    toggle().click();
    copyButton().click();
  }

  it('copies the source, and says so for a moment', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    copy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(SOURCE);
    await vi.advanceTimersByTimeAsync(0);
    expect(copyButton().textContent).toBe('Copied');
    expect(status().textContent).toBe('Copied');
    // Heard, not seen: the button already says it.
    expect(status().classList.contains('mermaid-lightbox-source-hint')).toBe(false);
    await vi.advanceTimersByTimeAsync(1499);
    expect(copyButton().textContent).toBe('Copied');
    await vi.advanceTimersByTimeAsync(1);
    expect(copyButton().textContent).toBe('Copy');
    expect(status().textContent).toBe('');
  });

  it.each([
    ['is missing', undefined],
    ['refuses', () => Promise.reject(new DOMException('No', 'NotAllowedError'))],
  ])('selects the source and says which keys to press when the clipboard %s', async (_, write) => {
    stubClipboard(write);
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    copy();
    await vi.waitFor(() => expect(status().textContent).toBe('Press Ctrl+C to copy'));
    expect(status().classList.contains('mermaid-lightbox-source-hint')).toBe(true);
    expect(getSelection()!.toString()).toBe(SOURCE);
    expect(copyButton().textContent).toBe('Copy');
  });

  it.each(['MacIntel', 'iPhone', 'iPad'])('names the ⌘ key on %s', async (platform) => {
    stubClipboard();
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform);
    copy();
    await vi.waitFor(() => expect(status().textContent).toBe('Press ⌘C to copy'));
  });

  it('says nothing about a copy that finishes after its opening', async () => {
    let finish = () => {};
    stubClipboard(() => new Promise((resolve) => (finish = resolve)));
    copy();
    handle.close();
    open();
    finish();
    await new Promise((resolve) => setTimeout(resolve));
    expectClosed();
  });

  it('forgets a copy on close', async () => {
    stubClipboard(() => Promise.resolve());
    copy();
    await vi.waitFor(() => expect(copyButton().textContent).toBe('Copied'));
    handle.close();
    await vi.waitFor(expectClosed);
  });
});

describe('sourcePanel: options', () => {
  it('takes some of the text and keeps the other defaults', async () => {
    stubClipboard();
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux');
    setup(undefined, {
      text: {
        show: 'Voir la source',
        label: 'Source Mermaid',
        copy: 'Copier',
        copyHint: (keys) => `${keys} pour copier`,
      },
    });
    open();
    expect(toggle().getAttribute('aria-label')).toBe('Voir la source');
    const label = document.getElementById(section().getAttribute('aria-labelledby')!)!;
    expect(section().contains(label)).toBe(true);
    expect(label.textContent).toBe('Source Mermaid');
    toggle().click();
    expect(toggle().getAttribute('aria-label')).toBe('Hide source');
    expect(copyButton().textContent).toBe('Copier');
    copyButton().click();
    await vi.waitFor(() => expect(status().textContent).toBe('Ctrl+C pour copier'));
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
    expect(imports).toEqual(["import type { LightboxPanel } from './lightbox';"]);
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
