import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type ContentLightboxHandle,
  type ContentOptions,
  enhanceImages,
  enhanceLightbox,
} from '../src/index';

let handles: ContentLightboxHandle<never>[] = [];

/** happy-dom lays nothing out, so give each element a size. */
function sized(selector: string, width = 900, height = 300) {
  for (const el of document.querySelectorAll(selector)) {
    el.getBoundingClientRect = () => ({ width, height }) as DOMRect;
  }
}

function setup(html: string, options: ContentOptions) {
  document.body.innerHTML = html;
  sized(options.selector);
  const handle = enhanceLightbox(options);
  handles.push(handle);
  return handle;
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

afterEach(() => {
  for (const handle of handles) handle.destroy();
  handles = [];
  document.body.innerHTML = '';
});

describe('enhanceLightbox', () => {
  it('wraps each match with a button named from its aria-label or title', () => {
    setup('<table aria-label="Prices"></table><pre title="Config"></pre><figure></figure>', {
      selector: 'table, pre, figure',
    });
    const names = $$('.mermaid-lightbox-item > .mermaid-enlarge').map((b) =>
      b.getAttribute('aria-label'),
    );
    expect(names).toEqual(['Enlarge: Prices', 'Enlarge: Config', 'Enlarge']);
    expect($('.mermaid-lightbox-item').firstElementChild!.tagName).toBe('TABLE');
    expect($$('.mermaid-lightbox-image')).toHaveLength(0);
  });

  it.each([true, false])('names only the close button in a chip: tooltips %s', (tooltips) => {
    setup('<table aria-label="Prices"></table>', { selector: 'table', tooltips });
    for (const [selector, name, chip] of [
      ['.mermaid-enlarge', 'Enlarge: Prices', false],
      ['.mermaid-lightbox-close', 'Close enlarged view', tooltips],
    ] as const) {
      expect($(selector).getAttribute('aria-label')).toBe(name);
      expect($(selector).getAttribute('title')).toBe(chip ? null : name);
      expect($(selector).classList.contains('mermaid-lightbox-tip')).toBe(chip);
    }
  });

  it('opens a copy with unique IDs at its own size, and returns focus', () => {
    const handle = setup(
      '<table id="t" aria-label="Prices"><tr><th id="h">A</th><td headers="h">1</td></tr></table>',
      { selector: 'table' },
    );
    const button = $('.mermaid-enlarge');
    button.focus();
    click(button);
    expect(handle.dialog.open).toBe(true);
    expect(handle.dialog.getAttribute('aria-label')).toBe('Enlarged: Prices');
    const copy = handle.dialog.querySelector('table')!;
    expect(copy.id).toBe('t-lightbox');
    expect(copy.querySelector('td')!.getAttribute('headers')).toBe('h-lightbox');
    expect(document.getElementById('t')).not.toBe(copy);
    handle.close();
    expect(handle.dialog.open).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it('opens on a click on the element, but not on a link inside it', () => {
    const handle = setup('<div class="box">text <a href="#x">link</a></div>', {
      selector: '.box',
    });
    click($('.box a'));
    expect(handle.dialog.open).toBe(false);
    click($('.box'));
    expect(handle.dialog.open).toBe(true);
  });

  it('opens only from the button with openOnClick: false', () => {
    const handle = setup('<div class="box"></div>', { selector: '.box', openOnClick: false });
    click($('.box'));
    expect(handle.dialog.open).toBe(false);
    expect($('.mermaid-lightbox-item').classList).not.toContain('mermaid-lightbox-clickable');
  });

  it('uses the copy, size, label and text hooks', () => {
    const seen: Element[] = [];
    const handle = setup('<canvas data-name="Chart"></canvas>', {
      selector: 'canvas',
      copy: (el) => {
        seen.push(el);
        const img = document.createElement('img');
        img.alt = 'snapshot';
        return img;
      },
      size: () => ({ width: 400, height: 200 }),
      label: (el) => el.getAttribute('data-name')!,
      text: { enlarge: (label) => `Agrandir ${label}`, enlarged: (label) => `${label} agrandi` },
    });
    expect($('.mermaid-enlarge').getAttribute('aria-label')).toBe('Agrandir Chart');
    click($('.mermaid-enlarge'));
    expect(seen).toEqual([$('canvas')]);
    expect(handle.dialog.querySelector('img')!.alt).toBe('snapshot');
    expect(handle.dialog.getAttribute('aria-label')).toBe('Chart agrandi');
  });

  it('does not open while size returns null', () => {
    const handle = setup('<div class="box"></div>', { selector: '.box', size: () => null });
    click($('.mermaid-enlarge'));
    expect(handle.dialog.open).toBe(false);
  });

  it('skips diagrams and honours data-mermaid-lightbox', () => {
    setup(
      `<div class="mermaid"><div class="box"></div></div>
       <section data-mermaid-lightbox="off">
         <div class="box"></div>
         <div class="box" data-mermaid-lightbox="on"></div>
       </section>`,
      { selector: '.box' },
    );
    expect($$('.mermaid-lightbox-item')).toHaveLength(1);
    expect($('.mermaid-lightbox-item > .box').getAttribute('data-mermaid-lightbox')).toBe('on');
  });

  it('leaves an element another call already wrapped to that call', () => {
    document.body.innerHTML = '<img alt="A cat" src="/a.png">';
    for (const img of document.querySelectorAll('img')) {
      Object.defineProperty(img, 'naturalWidth', { value: 100 });
      Object.defineProperty(img, 'naturalHeight', { value: 100 });
    }
    const images = enhanceImages();
    const generic = enhanceLightbox({ selector: 'img' });
    handles.push(images, generic);
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    click($('.mermaid-enlarge'));
    expect(images.dialog.open).toBe(true);
    expect(generic.dialog.open).toBe(false);
  });

  it('gives zoom the dialog, and sizes the copy at the scale it returns', () => {
    const zoom = vi.fn(() => () => 2);
    const handle = setup('<div class="box"></div>', { selector: '.box', zoom });
    click($('.mermaid-enlarge'));
    expect(zoom).toHaveBeenCalledExactlyOnceWith(handle.dialog);
    const copy = handle.dialog.querySelector<HTMLElement>('.box')!;
    expect(copy.style.width).toBe('1800px');
    expect(copy.style.height).toBe('600px');
  });

  it('never takes an icon in a button for something to enlarge', () => {
    const icon = '<svg class="icon"></svg>';
    const html = '<svg class="chart"></svg>';
    const handle = setup(html, { selector: 'svg', icons: { enlarge: icon, close: icon } });
    handle.refresh();
    handle.refresh();
    expect($$('.mermaid-lightbox-item')).toHaveLength(1);
    expect($('.mermaid-enlarge').innerHTML).toBe(
      `<span class="mermaid-lightbox-icon" aria-hidden="true">${icon}</span>`,
    );
    handle.destroy();
    handles = [];
    expect(document.body.innerHTML).toBe(html);
  });

  it('unwraps everything on destroy', () => {
    const handle = setup('<p><span class="box">x</span></p>', { selector: '.box' });
    handle.destroy();
    handles = [];
    expect(document.body.innerHTML).toBe('<p><span class="box">x</span></p>');
    expect($$('dialog')).toHaveLength(0);
  });
});
