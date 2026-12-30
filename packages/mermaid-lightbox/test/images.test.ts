import { afterEach, describe, expect, it, vi } from 'vitest';
import { type ImageLightboxHandle, type ImageOptions, enhanceImages } from '../src/index';

let handle: ImageLightboxHandle | undefined;

/** happy-dom loads no images, so give each one the size a browser would. */
function loaded(width = 1200, height = 800) {
  for (const img of document.querySelectorAll('img')) {
    Object.defineProperty(img, 'naturalWidth', { value: width, configurable: true });
    Object.defineProperty(img, 'naturalHeight', { value: height, configurable: true });
  }
}

function setup(html: string, options?: ImageOptions) {
  document.body.innerHTML = html;
  loaded();
  handle = enhanceImages(options);
  return handle;
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const dialog = () => $<HTMLDialogElement>('dialog.mermaid-lightbox');
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
};

afterEach(() => {
  handle?.destroy();
  handle = undefined;
  document.body.innerHTML = '';
});

describe('enhanceImages', () => {
  it('wraps an image with a button named after its alt text', () => {
    setup('<p>before</p><img src="/a.png" alt="A cat"><p>after</p>');
    const wrap = $('.mermaid-lightbox-image');
    expect(wrap.previousElementSibling!.textContent).toBe('before');
    expect(wrap.firstElementChild).toBe($('img'));
    const button = $<HTMLButtonElement>('.mermaid-enlarge');
    expect(button.parentElement).toBe(wrap);
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-label')).toBe('Enlarge image: A cat');
    expect(button.title).toBe('Enlarge image: A cat');
    expect($('.mermaid-lightbox-close').title).toBe('Close enlarged image');
  });

  it('gives the buttons no `title` with tooltips off, and keeps their names', () => {
    setup('<img src="/a.png" alt="A cat">', { tooltips: false });
    for (const [selector, name] of [
      ['.mermaid-enlarge', 'Enlarge image: A cat'],
      ['.mermaid-lightbox-close', 'Close enlarged image'],
    ] as const) {
      expect($(selector).hasAttribute('title')).toBe(false);
      expect($(selector).getAttribute('aria-label')).toBe(name);
    }
  });

  it("puts the page's icons in the buttons, and keeps the names", () => {
    const icons = { enlarge: '<svg id="larger"></svg>', close: '<svg id="shut"></svg>' };
    setup('<img src="/a.png" alt="A cat">', { icons });
    expect(
      $('.mermaid-enlarge > .mermaid-lightbox-icon[aria-hidden="true"] > #larger'),
    ).toBeTruthy();
    expect($('.mermaid-lightbox-close > .mermaid-lightbox-icon > #shut')).toBeTruthy();
    expect($('.mermaid-enlarge').getAttribute('aria-label')).toBe('Enlarge image: A cat');
    expect($('.mermaid-enlarge').title).toBe('Enlarge image: A cat');
  });

  it('names an image without alt text plainly', () => {
    setup('<img src="/a.png">');
    expect($('.mermaid-enlarge').getAttribute('aria-label')).toBe('Enlarge image');
  });

  it('only takes images that match the selector', () => {
    setup('<article><img src="/a.png"></article><img src="/b.png">', {
      selector: 'article img',
    });
    expect($$('.mermaid-lightbox-image')).toHaveLength(1);
    expect($('.mermaid-lightbox-image').closest('article')).not.toBeNull();
  });

  it('skips images inside links', () => {
    setup('<a href="/x"><img src="/a.png"></a>');
    expect($$('.mermaid-enlarge')).toHaveLength(0);
  });

  it('leaves images that belong to a diagram or a dialog to enhanceMermaid', () => {
    setup(
      '<div class="mermaid-figure"><pre class="mermaid"><svg><foreignObject><img src="/l.png"></foreignObject></svg></pre></div>' +
        '<pre class="mermaid-lightbox-host"><img src="/h.png"></pre>' +
        '<dialog class="mermaid-lightbox"><img src="/c.png"></dialog>',
    );
    expect($$('.mermaid-lightbox-image')).toHaveLength(0);
  });

  it('follows the nearest data-mermaid-lightbox attribute', () => {
    setup(`
      <div data-mermaid-lightbox="off">
        <img id="off" src="/a.png">
        <img id="on" data-mermaid-lightbox="on" src="/b.png">
      </div>
      <img id="default" src="/c.png">`);
    const enhanced = (id: string) =>
      !!document.getElementById(id)!.closest('.mermaid-lightbox-image');
    expect(enhanced('off')).toBe(false);
    expect(enhanced('on')).toBe(true);
    expect(enhanced('default')).toBe(true);
  });

  it('unwraps an image turned off later, on refresh', () => {
    setup('<img src="/a.png">');
    $('img').setAttribute('data-mermaid-lightbox', 'off');
    handle!.refresh();
    expect($$('.mermaid-lightbox-image')).toHaveLength(0);
    expect($$('.mermaid-enlarge')).toHaveLength(0);
    expect(document.body.firstElementChild!.tagName).toBe('IMG');
  });

  it('wraps a whole <picture>, not the image inside it', () => {
    setup('<picture><source srcset="/a.avif"><img src="/a.png"></picture>');
    expect($('.mermaid-lightbox-image').firstElementChild!.tagName).toBe('PICTURE');
    expect($('img').parentElement!.tagName).toBe('PICTURE');
  });

  it('opens a copy of the image in a named dialog and returns focus to the button', () => {
    setup('<img src="/a.png" alt="A cat">');
    const button = $<HTMLButtonElement>('.mermaid-enlarge');
    click(button);
    expect(dialog().open).toBe(true);
    expect(dialog().getAttribute('aria-label')).toBe('Enlarged image: A cat');
    expect($('.mermaid-lightbox-close').getAttribute('aria-label')).toBe('Close enlarged image');
    const copy = $<HTMLImageElement>('.mermaid-lightbox-inner > img');
    expect(copy).not.toBe($('img'));
    expect(copy.alt).toBe('A cat');
    expect(copy.getAttribute('src')).toContain('/a.png');
    dialog().close();
    dialog().dispatchEvent(new Event('close'));
    expect(document.activeElement).toBe(button);
    expect($$('.mermaid-lightbox-inner > img')).toHaveLength(0);
  });

  it('opens on a click on the image, unless turned off', () => {
    setup('<img src="/a.png">');
    click($('img'));
    expect(dialog().open).toBe(true);
    handle!.destroy();
    setup('<img src="/a.png">', { openOnImageClick: false });
    click($('img'));
    expect(dialog().open).toBe(false);
  });

  it('asks for the widest candidate in a srcset', () => {
    setup('<img src="/a-640.png" srcset="/a-640.png 640w, /a-2400.png 2400w" sizes="50vw">');
    loaded(640, 320);
    click($('.mermaid-enlarge'));
    const copy = $<HTMLImageElement>('.mermaid-lightbox-inner > img');
    expect(copy.getAttribute('srcset')).toBe('/a-640.png 640w, /a-2400.png 2400w');
    expect(copy.getAttribute('sizes')).toBe('2400px');
  });

  it('does not open an image that has not loaded', () => {
    setup('<img src="/a.png">');
    loaded(0, 0);
    click($('.mermaid-enlarge'));
    expect(dialog().open).toBe(false);
  });

  it('picks up images added later', async () => {
    setup('<main></main>');
    $('main').innerHTML = '<img src="/a.png">';
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('passes zoom on to the dialog', () => {
    const zoom = vi.fn(() => () => 2);
    const images = setup('<img src="/a.png" alt="A cat">', { zoom });
    click($('.mermaid-enlarge'));
    expect(zoom).toHaveBeenCalledExactlyOnceWith(images.dialog);
    expect(dialog().querySelector('img')!.style.width).toBe('2400px');
  });

  it('has no frame, and closes on a click anywhere but on the caption', () => {
    setup('<figure><img src="/a.png"><figcaption>A <b>cat</b></figcaption></figure>');
    expect(dialog().classList.contains('mermaid-lightbox-bare')).toBe(true);
    for (const selector of ['.mermaid-lightbox-inner > img', '.mermaid-lightbox-panel']) {
      click($('.mermaid-enlarge'));
      click($('.mermaid-lightbox-caption > b'));
      expect(dialog().open).toBe(true);
      click($(selector));
      expect(dialog().open, selector).toBe(false);
    }
  });

  it('has a frame that a click does not close when it is asked for', () => {
    setup('<img src="/a.png">', { frame: true });
    expect(dialog().classList.contains('mermaid-lightbox-bare')).toBe(false);
    click($('.mermaid-enlarge'));
    click($('.mermaid-lightbox-inner > img'));
    expect(dialog().open).toBe(true);
    click(dialog());
    expect(dialog().open).toBe(false);
  });

  it('with zoom has no frame either, and a click on the image or a button leaves it open', () => {
    setup('<img src="/a.png">', {
      zoom: (el) => {
        el.firstElementChild!.insertAdjacentHTML('beforeend', '<div><button>+</button></div>');
        return () => 1;
      },
    });
    expect(dialog().classList.contains('mermaid-lightbox-bare')).toBe(true);
    click($('.mermaid-enlarge'));
    click($('.mermaid-lightbox-inner > img'));
    click($('.mermaid-lightbox-panel > div > button'));
    expect(dialog().open).toBe(true);
    click($('.mermaid-lightbox-inner'));
    expect(dialog().open).toBe(false);
  });

  it("copies the figure's caption, with its links and with IDs of its own", () => {
    setup(`<figure><img src="/a.png">
      <figcaption id="c">By <a id="by" href="/ann">Ann</a></figcaption></figure>`);
    click($('.mermaid-enlarge'));
    expect($('.mermaid-lightbox-caption').textContent).toBe('By Ann');
    expect($('.mermaid-lightbox-caption > a').getAttribute('href')).toBe('/ann');
    expect($$('#by')).toHaveLength(1);
  });

  it('takes a caption from the page, for each image, and leaves none behind', () => {
    setup('<img src="/a.png" alt="A"><img src="/b.png" alt="B"><img src="/c.png">', {
      caption: (img) => (img.alt === 'B' ? $('p') : img.alt && `<i>${img.alt}</i>`),
    });
    document.body.insertAdjacentHTML('beforeend', '<p>Bee</p>');
    const said = $$('.mermaid-enlarge').map((button) => {
      click(button);
      const text = document.querySelector('.mermaid-lightbox-caption')?.textContent;
      dialog().close();
      return text;
    });
    expect(said).toEqual(['<i>A</i>', 'Bee', undefined]);
  });

  it('uses replacement text', () => {
    setup('<img src="/a.png" alt="Un chat">', {
      text: {
        enlarge: (alt) => `Agrandir : ${alt}`,
        enlarged: (alt) => `${alt}, agrandi`,
        close: 'Fermer',
      },
    });
    expect($('.mermaid-enlarge').getAttribute('aria-label')).toBe('Agrandir : Un chat');
    expect($('.mermaid-lightbox-close').getAttribute('aria-label')).toBe('Fermer');
    click($('.mermaid-enlarge'));
    expect(dialog().getAttribute('aria-label')).toBe('Un chat, agrandi');
  });

  it('removes everything it added on destroy', () => {
    setup('<p><img src="/a.png"></p>');
    handle!.destroy();
    handle = undefined;
    expect(document.body.innerHTML).toBe('<p><img src="/a.png"></p>');
  });
});
