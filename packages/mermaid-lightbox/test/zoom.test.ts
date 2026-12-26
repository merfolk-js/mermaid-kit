import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type LightboxHandle, enhanceLightbox, enhanceMermaid } from '../src/index';
import { type ZoomOptions, zoom } from '../src/zoom';

const diagram = (id: string) =>
  `<pre class="mermaid" id="${id}"><svg id="svg-${id}" aria-roledescription="flowchart-v2" viewBox="0 0 100 50"></svg></pre>`;

let handle: LightboxHandle;

/** With no layout there is no space to fit into, so the diagram opens at 0.75: 75px wide. */
function setup(options?: ZoomOptions) {
  document.body.innerHTML = diagram('first') + diagram('second');
  handle = enhanceMermaid({ zoom: zoom(options) });
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  handle.dialog.querySelector<T>(selector)!;
const open = (id = 'first') => handle.open(document.getElementById(id)!);
const width = () => parseFloat($<SVGSVGElement>('.mermaid-lightbox-inner svg').style.width);
const group = () => $('.mermaid-lightbox-zoom');
const button = (name: 'in' | 'out' | 'fit') => $(`.mermaid-lightbox-zoom-${name}`);
const level = () => $('.mermaid-lightbox-zoom-level').textContent;
const press = (key: string, modifiers: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent('keydown', {
    key,
    bubbles: true,
    cancelable: true,
    ...modifiers,
  });
  handle.dialog.dispatchEvent(event);
  return event;
};
const reduceMotion = (matches: boolean) =>
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches } as MediaQueryList);

/**
 * happy-dom lacks `currentCSSZoom`, which zoom() takes to mean that a browser can
 * zoom HTML, so the tests that zoom HTML give every element one.
 */
const giveCssZoom = () =>
  Object.defineProperty(HTMLElement.prototype, 'currentCSSZoom', {
    value: 1,
    configurable: true,
  });
const takeCssZoom = () => Reflect.deleteProperty(HTMLElement.prototype, 'currentCSSZoom');

beforeEach(() => {
  // Without a glide, a zoom is done as soon as it is asked for.
  reduceMotion(true);
});

afterEach(() => {
  handle?.destroy();
  takeCssZoom();
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('zoom: the buttons', () => {
  it('adds a named group of buttons after the content', () => {
    setup();
    expect($('.mermaid-lightbox-inner').nextElementSibling).toBe(group());
    expect(group().outerHTML).toBe(
      '<div class="mermaid-lightbox-zoom" role="group" aria-label="Zoom" hidden="">' +
        '<button type="button" class="mermaid-lightbox-zoom-out mermaid-lightbox-tip" aria-label="Zoom out"></button>' +
        '<button type="button" class="mermaid-lightbox-zoom-fit mermaid-lightbox-tip" aria-label="Fit to view"></button>' +
        '<button type="button" class="mermaid-lightbox-zoom-in mermaid-lightbox-tip" aria-label="Zoom in"></button>' +
        '<span class="mermaid-lightbox-zoom-level" aria-live="polite"></span></div>',
    );
  });

  it('takes some of the names and keeps the other defaults', () => {
    setup({ text: { zoomIn: 'Agrandir', group: 'Zoom FR' } });
    expect(group().getAttribute('aria-label')).toBe('Zoom FR');
    expect(button('in').getAttribute('aria-label')).toBe('Agrandir');
    expect(button('out').getAttribute('aria-label')).toBe('Zoom out');
    expect(button('fit').getAttribute('aria-label')).toBe('Fit to view');
  });

  it('names them with `title` instead of the tooltips when asked to', () => {
    setup({ tooltips: false, text: { zoomIn: 'Agrandir' } });
    expect(group().querySelector('.mermaid-lightbox-tip')).toBeNull();
    for (const [name, title] of [
      ['out', 'Zoom out'],
      ['fit', 'Fit to view'],
      ['in', 'Agrandir'],
    ] as const) {
      expect(button(name).title).toBe(title);
      expect(button(name).getAttribute('aria-label')).toBe(title);
    }
  });

  it('takes some of the icons as markup, and keeps the names and the other icons', () => {
    const svg = (name: string) => `<svg viewBox="0 0 24 24" data-icon="${name}"></svg>`;
    setup({ icons: { zoomIn: svg('in'), zoomOut: svg('out'), fit: svg('fit') } });
    for (const [part, name] of [
      ['in', 'Zoom in'],
      ['out', 'Zoom out'],
      ['fit', 'Fit to view'],
    ] as const) {
      expect(button(part).outerHTML).toBe(
        `<button type="button" class="mermaid-lightbox-zoom-${part} mermaid-lightbox-tip mermaid-lightbox-has-icon" aria-label="${name}">` +
          `<span class="mermaid-lightbox-icon" aria-hidden="true">${svg(part)}</span></button>`,
      );
    }
    handle.destroy();
    expect(document.querySelector('.mermaid-lightbox-icon')).toBeNull();
    setup({ icons: { zoomIn: '', fit: svg('fit') } });
    for (const part of ['in', 'out'] as const) {
      expect(button(part).childNodes).toHaveLength(0);
      expect(button(part).className).toBe(`mermaid-lightbox-zoom-${part} mermaid-lightbox-tip`);
    }
    expect(button('fit').querySelector('[data-icon="fit"]')).not.toBeNull();
  });

  it('shows them while something that can be zoomed is open', async () => {
    setup();
    open();
    expect(handle.dialog.classList.contains('mermaid-lightbox-zoomable')).toBe(true);
    expect(group().hidden).toBe(false);
    handle.close();
    await vi.waitFor(() => expect(group().hidden).toBe(true));
    expect(handle.dialog.classList.contains('mermaid-lightbox-zoomable')).toBe(false);
  });

  it('zooms in a step, out a step and back to fit', () => {
    setup();
    open();
    expect(width()).toBe(75);
    button('in').click();
    expect(width()).toBeCloseTo(93.75);
    button('in').click();
    expect(width()).toBeCloseTo(117.1875);
    button('out').click();
    expect(width()).toBeCloseTo(93.75);
    expect(parseFloat($<SVGSVGElement>('.mermaid-lightbox-inner svg').style.height)).toBeCloseTo(
      46.875,
    );
    button('fit').click();
    expect(width()).toBe(75);
  });

  it('dims a button with nothing to do, and never disables it', () => {
    setup({ max: 1.5 });
    open();
    const dimmed = () =>
      (['out', 'fit', 'in'] as const).filter(
        (name) => button(name).getAttribute('aria-disabled') === 'true',
      );
    expect(dimmed()).toEqual(['out', 'fit']);
    button('in').click();
    expect(dimmed()).toEqual([]);
    for (let i = 0; i < 5; i++) button('in').click();
    expect(width()).toBe(150);
    expect(dimmed()).toEqual(['in']);
    button('in').click();
    expect(width()).toBe(150);
    expect(handle.dialog.querySelector('[disabled]')).toBeNull();
  });
});

describe('zoom: the keys', () => {
  it('zooms with +, =, - and 0', () => {
    setup();
    open();
    expect(press('+').defaultPrevented).toBe(true);
    expect(width()).toBeCloseTo(93.75);
    expect(press('=').defaultPrevented).toBe(true);
    expect(width()).toBeCloseTo(117.1875);
    expect(press('-').defaultPrevented).toBe(true);
    expect(width()).toBeCloseTo(93.75);
    expect(press('0').defaultPrevented).toBe(true);
    expect(width()).toBe(75);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])('leaves keys with %s to the browser', (modifier) => {
    setup();
    open();
    for (const key of ['+', '=', '-', '0']) {
      expect(press(key, { [modifier]: true }).defaultPrevented).toBe(false);
    }
    expect(width()).toBe(75);
  });

  it('leaves other keys alone', () => {
    setup();
    open();
    expect(press('a').defaultPrevented).toBe(false);
    expect(width()).toBe(75);
  });
});

describe('zoom: typing in the enlarged content', () => {
  beforeEach(giveCssZoom);

  /** Open content that has form controls and editable text, zoomed in a step. */
  function openForm() {
    document.body.innerHTML = `<div class="form">
      <input><textarea></textarea><select><option>1</option></select>
      <p contenteditable="true"><b>text</b></p><i>plain</i>
    </div>`;
    const form = document.querySelector<HTMLElement>('.form')!;
    form.getBoundingClientRect = () => ({ width: 100, height: 50 }) as DOMRect;
    const lightbox = enhanceLightbox({ selector: '.form', minScale: 0.75, zoom: zoom() });
    lightbox.open(form);
    const copy = lightbox.dialog.querySelector<HTMLElement>('.form')!;
    const zoomIn = lightbox.dialog.querySelector<HTMLElement>('.mermaid-lightbox-zoom-in')!;
    zoomIn.click();
    // HTML zooms by the CSS property, which leaves its own width as it was.
    const width = () =>
      parseFloat(copy.style.width) * (parseFloat(copy.style.getPropertyValue('zoom')) || 1);
    return { lightbox, copy, zoomIn, width };
  }
  const pressOn = (target: Element, key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event;
  };

  it.each(['input', 'textarea', 'select', '[contenteditable]', '[contenteditable] b'])(
    'leaves the keys to %s',
    (selector) => {
      const { lightbox, copy, width } = openForm();
      const field = copy.querySelector(selector)!;
      for (const key of ['0', '+', '=', '-']) {
        expect(pressOn(field, key).defaultPrevented, key).toBe(false);
        expect(width(), key).toBeCloseTo(93.75);
      }
      lightbox.destroy();
    },
  );

  it('still zooms from the dialog, a zoom button and the rest of the content', () => {
    const { lightbox, copy, zoomIn, width } = openForm();
    for (const target of [lightbox.dialog, zoomIn, copy.querySelector('i')!]) {
      expect(pressOn(target, '0').defaultPrevented).toBe(true);
      expect(width()).toBe(75);
      expect(pressOn(target, '+').defaultPrevented).toBe(true);
      expect(width()).toBeCloseTo(93.75);
    }
    lightbox.destroy();
  });
});

describe('zoom: HTML', () => {
  /** Open `el`, which is 100 by 50 at full size, at its opening scale of 0.75. */
  const openContent = (html: string, copy?: (el: HTMLElement) => HTMLElement) => {
    document.body.innerHTML = `<div class="wrap">${html}</div>`;
    const el = document.querySelector<HTMLElement>('.wrap > *')!;
    handle = enhanceLightbox({
      selector: '.wrap > *',
      minScale: 0.75,
      size: () => ({ width: 100, height: 50 }),
      ...(copy ? { copy } : {}),
      zoom: zoom(),
    });
    handle.open(el);
    return $('.mermaid-lightbox-inner > *');
  };
  const zoomOf = (el: HTMLElement) => el.style.getPropertyValue('zoom');

  beforeEach(giveCssZoom);

  it('leaves HTML alone in a browser without standardised CSS zoom', () => {
    takeCssZoom();
    const table = openContent('<table></table>');
    expect(group().hidden).toBe(true);
    expect(handle.dialog.classList.contains('mermaid-lightbox-zoomable')).toBe(false);
    expect(press('+').defaultPrevented).toBe(false);
    expect(table.style.width).toBe('75px');
    expect(zoomOf(table)).toBe('');
  });

  it('stops correcting when a try does not change the measured size', () => {
    const table = openContent('<table></table>');
    for (const side of ['clientWidth', 'clientHeight']) {
      Object.defineProperty(handle.dialog, side, { get: () => 40 });
    }
    // As a browser would that leaves `zoom` out of what it measures.
    vi.spyOn(table, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 75, 37.5));
    window.dispatchEvent(new Event('resize'));
    button('fit').click();
    // Fit is 0.4 of full size. One correction from 0.4 / 0.75, and no more.
    expect(parseFloat(zoomOf(table))).toBeCloseTo((0.4 / 0.75) ** 2);
  });

  it('zooms with the CSS property, from the size the core gives it', () => {
    const table = openContent('<table></table>');
    expect(zoomOf(table)).toBe('');
    button('in').click();
    expect(table.style.width).toBe('75px');
    expect(parseFloat(zoomOf(table))).toBeCloseTo(1.25);
    window.dispatchEvent(new Event('resize'));
    expect(table.style.width).toBe('75px');
    expect(parseFloat(zoomOf(table))).toBeCloseTo(1.25);
    button('fit').click();
    expect(zoomOf(table)).toBe('');
  });

  it('takes the property off on close, as a page can show the same node again', async () => {
    const node = document.createElement('table');
    openContent('<table></table>', () => node);
    button('in').click();
    expect(zoomOf(node)).not.toBe('');
    handle.close();
    await vi.waitFor(() => expect(zoomOf(node)).toBe(''));
  });

  it.each(['svg', 'img', 'canvas', 'video'])('sizes a copy that is a %s', (tag) => {
    const el = openContent('<table></table>', () => document.createElement(tag));
    button('in').click();
    expect(parseFloat(el.style.width)).toBeCloseTo(93.75);
    expect(zoomOf(el)).toBe('');
  });
});

describe('zoom: gestures', () => {
  /** Dispatch an event on `target`, with `props` that its constructor may not take. */
  const send = (
    type: string,
    props: object = {},
    target: Element = $('.mermaid-lightbox-inner'),
  ) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    for (const [name, value] of Object.entries(props)) {
      Object.defineProperty(event, name, { value });
    }
    target.dispatchEvent(event);
    return event;
  };
  const fingers = (...xs: number[]) => ({ touches: xs.map((x) => ({ clientX: x, clientY: 0 })) });

  it.each(['ctrlKey', 'metaKey'])('zooms on a wheel with %s', (modifier) => {
    setup();
    open();
    expect(send('wheel', { deltaX: 0, deltaY: -10, [modifier]: true }).defaultPrevented).toBe(true);
    expect(width()).toBeCloseTo(75 * Math.exp(0.1));
  });

  it('leaves a plain wheel to scroll', () => {
    setup();
    open();
    expect(send('wheel', { deltaX: 0, deltaY: -10 }).defaultPrevented).toBe(false);
    expect(width()).toBe(75);
  });

  it("stops the browser's own drag of an image or a link", () => {
    setup();
    open();
    expect(send('dragstart').defaultPrevented).toBe(true);
  });

  it('does nothing to content that cannot be zoomed', () => {
    setup({ max: 0.5 });
    open();
    for (const event of [
      send('wheel', { deltaX: 0, deltaY: -10, ctrlKey: true }),
      send('wheel', { deltaX: 0, deltaY: -10 }),
      send('dragstart'),
      send('dblclick'),
      send('touchstart', fingers(0, 80)),
      send('touchmove', fingers(0, 160)),
      send('gesturestart', { scale: 1 }),
      send('gesturechange', { scale: 2 }),
      send('gestureend', { scale: 2 }),
    ]) {
      expect(event.defaultPrevented, event.type).toBe(false);
    }
    expect(width()).toBe(75);
    expect(group().className).toBe('mermaid-lightbox-zoom');
    expect($('.mermaid-lightbox-inner').className).toBe('mermaid-lightbox-inner');
  });

  it('pinches from where the fingers are, and afresh when a third one goes', () => {
    setup();
    open();
    send('touchstart', fingers(0, 80));
    expect(send('touchmove', fingers(0, 120)).defaultPrevented).toBe(true);
    expect(width()).toBeCloseTo(112.5);
    send('touchstart', fingers(0, 120, 300));
    send('touchmove', fingers(0, 240, 300));
    expect(width()).toBeCloseTo(112.5);
    send('touchend', fingers(0, 200));
    send('touchmove', fingers(0, 240));
    expect(width()).toBeCloseTo(135);
  });

  it('ignores a pinch with no scale to go to', () => {
    setup();
    open();
    send('touchstart', fingers(50, 50));
    send('touchmove', fingers(50, 50));
    send('touchmove', fingers(0, 80));
    send('touchend', fingers());
    send('gesturestart');
    send('gesturechange');
    expect(width()).toBe(75);
  });

  it('leaves gestures to the pinch that is under way', () => {
    setup();
    open();
    send('touchstart', fingers(0, 80));
    send('gesturestart', { scale: 1 });
    expect(send('gesturechange', { scale: 3 }).defaultPrevented).toBe(true);
    expect(width()).toBe(75);
  });

  /** Press the mouse on `target` and move it. Returns whether that is a drag of the content. */
  const drag = (target: Element, x = 0, y = 0, goesOn = true) => {
    const inner = $('.mermaid-lightbox-inner');
    inner.setPointerCapture = () => {};
    // The space inside the scrollbars, which there is no layout to give.
    Object.defineProperty(inner, 'clientWidth', { value: 200, configurable: true });
    Object.defineProperty(inner, 'clientHeight', { value: 100, configurable: true });
    // Only content that goes on can be dragged.
    Object.defineProperty(inner, 'scrollWidth', { value: goesOn ? 300 : 200, configurable: true });
    const mouse = { pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientY: y };
    send('pointerdown', { ...mouse, clientX: x }, target);
    send('pointermove', { ...mouse, clientX: x - 50 }, target);
    return inner.classList.contains('mermaid-lightbox-panning');
  };

  it('stops the click that ends a drag, wherever it lands, and no other', () => {
    setup();
    open();
    const inner = $('.mermaid-lightbox-inner');
    // On the dialog itself, which is a click on the backdrop.
    expect(drag(inner)).toBe(true);
    send('pointerup', { pointerId: 1, pointerType: 'mouse' }, inner);
    expect(send('click', {}, handle.dialog).defaultPrevented).toBe(true);
    expect(handle.dialog.open).toBe(true);
    // This time the browser sends no click, and the next press is a new one.
    drag(inner);
    send('pointerup', { pointerId: 1, pointerType: 'mouse' }, inner);
    send('pointerdown', {}, handle.dialog);
    expect(send('click', {}, handle.dialog).defaultPrevented).toBe(false);
    expect(handle.dialog.open).toBe(false);
  });

  it('leaves the click to a press that moved with nowhere to go', () => {
    setup();
    open();
    const inner = $('.mermaid-lightbox-inner');
    expect(drag(inner, 0, 0, false)).toBe(false);
    send('pointerup', { pointerId: 1, pointerType: 'mouse' }, inner);
    expect(send('click').defaultPrevented).toBe(false);
  });

  it.each([
    ['beside', 205, 50, false],
    ['below', 100, 105, false],
    ['inside', 199, 99, true],
  ])('a press %s the scrollbars: %i, %i', (_, x, y, drags) => {
    setup();
    open();
    expect(drag($('.mermaid-lightbox-inner'), x, y)).toBe(drags);
  });

  it('forgets a pinch when a resize leaves nothing to zoom', () => {
    document.body.innerHTML = diagram('first');
    handle = enhanceMermaid({ minScale: 0, maxScale: 1, zoom: zoom({ max: 1 }) });
    let space = 50;
    for (const side of ['clientWidth', 'clientHeight']) {
      Object.defineProperty(handle.dialog, side, { get: () => space });
    }
    const resize = (to: number) => {
      space = to;
      window.dispatchEvent(new Event('resize'));
    };
    open();
    expect(width()).toBe(50);
    send('touchstart', fingers(0, 80));
    resize(500);
    expect(group().hidden).toBe(true);
    send('touchend', fingers());
    resize(50);
    expect(group().hidden).toBe(false);
    send('gesturestart', { scale: 1 });
    send('gesturechange', { scale: 1.5 });
    expect(width()).toBe(75);
  });

  it('leaves dragging and double-clicking in a field to the field', () => {
    setup();
    open();
    const inner = $('.mermaid-lightbox-inner');
    const field = document.createElement('input');
    inner.append(field);
    expect(drag(field)).toBe(false);
    send('dblclick', {}, field);
    expect(width()).toBe(75);
    expect(drag(inner)).toBe(true);
  });
});

describe('zoom: sessions', () => {
  it('opens the next diagram at its own opening size', () => {
    setup();
    open();
    button('in').click();
    // Reopened before the browser fires `close`, which then belongs to the opening before.
    handle.close();
    open('second');
    expect(width()).toBe(75);
  });

  it("keeps the reader's scale when the window is resized", () => {
    setup();
    open();
    button('in').click();
    window.dispatchEvent(new Event('resize'));
    expect(width()).toBeCloseTo(93.75);
  });

  it('stays fitted through a resize, once the reader has chosen fit', () => {
    document.body.innerHTML = diagram('first');
    handle = enhanceMermaid({ minScale: 0.75, maxScale: 2, zoom: zoom() });
    let space = 50;
    for (const side of ['clientWidth', 'clientHeight']) {
      Object.defineProperty(handle.dialog, side, { get: () => space });
    }
    const resize = (to: number) => {
      space = to;
      window.dispatchEvent(new Event('resize'));
    };
    open();
    expect(width()).toBe(75);
    button('fit').click();
    expect(width()).toBe(50);
    // Between the old fit and the smallest scale the core would use, and above both.
    for (const to of [60, 120, 40]) {
      resize(to);
      expect(width()).toBe(to);
      expect(button('fit').getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('says the level once a zoom has settled, and forgets it on close', async () => {
    vi.useFakeTimers();
    setup();
    open();
    button('in').click();
    vi.advanceTimersByTime(399);
    expect(level()).toBe('');
    vi.advanceTimersByTime(1);
    expect(level()).toBe('94%');
    handle.close();
    await vi.runAllTimersAsync();
    expect(level()).toBe('');
  });

  it('says nothing about a zoom that closing cut short', async () => {
    vi.useFakeTimers();
    setup();
    open();
    button('in').click();
    handle.close();
    open('second');
    await vi.advanceTimersByTimeAsync(1000);
    expect(level()).toBe('');
  });

  it('says the level in the words it is given', () => {
    vi.useFakeTimers();
    setup({ text: { level: (percent) => `Zoom : ${percent} %` } });
    open();
    button('in').click();
    vi.advanceTimersByTime(400);
    expect(level()).toBe('Zoom : 94 %');
  });
});

describe('zoom: the glide', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    reduceMotion(false);
  });

  it('eases to the new scale', () => {
    setup();
    open();
    button('in').click();
    expect(width()).toBe(75);
    vi.advanceTimersByTime(90);
    expect(width()).toBeGreaterThan(75);
    expect(width()).toBeLessThan(93.75);
    vi.advanceTimersByTime(200);
    expect(width()).toBeCloseTo(93.75);
  });

  it("runs on the frames' own clock, which can differ from the page's", () => {
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
    setup();
    open();
    // The one the opening asked for.
    frames.length = 0;
    button('in').click();
    const start = performance.now() - 100_000;
    for (const [after, low, high] of [
      [0, 75, 75],
      [90, 80, 93.7],
      [180, 93.75, 93.75],
    ] as const) {
      frames.pop()!(start + after);
      expect(width(), `${after} ms`).toBeGreaterThanOrEqual(low);
      expect(width(), `${after} ms`).toBeLessThanOrEqual(high);
    }
    expect(frames).toEqual([]);
  });

  it('makes two steps of two quick presses', () => {
    setup();
    open();
    button('in').click();
    vi.advanceTimersByTime(50);
    press('+');
    vi.advanceTimersByTime(300);
    expect(width()).toBeCloseTo(117.1875);
  });

  it('stops when the dialog shows something else', () => {
    setup();
    open();
    button('in').click();
    vi.advanceTimersByTime(50);
    handle.close();
    open('second');
    vi.advanceTimersByTime(300);
    expect(width()).toBe(75);
  });

  it('goes straight to its end when the window is resized', () => {
    setup();
    open();
    button('in').click();
    vi.advanceTimersByTime(50);
    window.dispatchEvent(new Event('resize'));
    expect(width()).toBeCloseTo(93.75);
    vi.advanceTimersByTime(300);
    expect(width()).toBeCloseTo(93.75);
  });
});

describe('zoom: the files', () => {
  const src = 'src/';

  it.each([
    ['out', 'zoom-out', 'M5 12h14'],
    [
      'fit',
      'fit',
      'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M9 8h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z',
    ],
    ['in', 'zoom-in', 'M12 5v14M5 12h14'],
  ])('draws the %s icon as it was designed, unless a page sets its own', (part, property, path) => {
    const css = readFileSync(`${src}zoom.css`, 'utf8');
    const [, icon] = css.match(
      new RegExp(
        `-zoom-${part}::before \\{\\s*mask: var\\(\\s*--mermaid-lightbox-icon-${property},\\s*url\\("data:image/svg\\+xml,([^"]+)`,
      ),
    )!;
    expect(decodeURIComponent(icon!)).toContain(`<path d='${path}'/>`);
  });

  it('keeps two quick taps on a button from zooming the page', () => {
    const css = readFileSync(`${src}zoom.css`, 'utf8');
    const [, rule] = css.match(/\n\.mermaid-lightbox-zoom > button \{([^}]*)\}/)!;
    expect(rule).toContain('touch-action: manipulation;');
  });

  it('ships the tooltip once, in style.css, as a unit that knows nothing of zoom', () => {
    const tooltip = readFileSync(`${src}tooltip.css`, 'utf8');
    expect(tooltip).not.toMatch(/zoom/i);
    const out = mkdtempSync(join(tmpdir(), 'mermaid-lightbox-'));
    try {
      execFileSync('node', ['scripts/copy-style.mjs', out]);
      const shipped = readFileSync(join(out, 'style.css'), 'utf8');
      expect(shipped.split(tooltip)).toHaveLength(2);
      expect(shipped).toContain('.mermaid-enlarge {');
      expect(shipped).not.toContain('@import');
      expect(shipped).not.toContain('mermaid-lightbox-zoom');
      expect(shipped).not.toContain('mermaid-lightbox-source-panel');
      const zoomCss = readFileSync(join(out, 'zoom.css'), 'utf8');
      expect(zoomCss).toBe(readFileSync(`${src}zoom.css`, 'utf8'));
      expect(zoomCss).not.toContain('@import');
      expect(zoomCss).not.toContain('mermaid-lightbox-tip::after');
    } finally {
      rmSync(out, { recursive: true });
    }
  });

  /** The zoom files that `source` names in quotes, however it imports them. */
  const zoomFilesIn = (source: string) =>
    [...source.matchAll(/(['"`])(\.\/zoom[\w./-]*)\1/g)].map(([, , file]) => file);

  it.each([
    ["import './zoom';", './zoom'],
    ["const { zoom } = await import('./zoom');", './zoom'],
    ["import { canZoom } from './zoom-scale';", './zoom-scale'],
    ["import './zoom.css';", './zoom.css'],
    ['export * from "./zoom.js";', './zoom.js'],
  ])('sees the zoom file in: %s', (source, file) => {
    expect(zoomFilesIn(source)).toEqual([file]);
  });

  const imports = (file: string) =>
    [
      ...readFileSync(src + file, 'utf8').matchAll(/^(?:import|export)\s[^;]*?from\s+'([^']+)'/gm),
    ].map(([statement, from]) => ({ from, typeOnly: /^(import|export) type\b/.test(statement) }));

  it('keeps zoom out of the core, and the core out of zoom', () => {
    const files = readdirSync(src).filter((file) => file.endsWith('.ts'));
    expect(files).toContain('zoom.ts');
    for (const file of files) {
      if (file.startsWith('zoom')) continue;
      expect(zoomFilesIn(readFileSync(src + file, 'utf8')), file).toEqual([]);
    }
    for (const file of ['zoom.ts', 'zoom-scale.ts']) {
      const values = imports(file).filter(({ typeOnly }) => !typeOnly);
      expect(
        values.map(({ from }) => from),
        file,
      ).toEqual(file === 'zoom.ts' ? ['./zoom-scale'] : []);
    }
  });
});
