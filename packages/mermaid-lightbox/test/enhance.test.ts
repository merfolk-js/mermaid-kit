import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  type EnhanceOptions,
  type LightboxHandle,
  type LightboxPanel,
  type LightboxZoom,
  enhanceImages,
  enhanceMermaid,
} from '../src/index';

const RENDERED =
  '<svg id="mermaid-1" aria-roledescription="flowchart-v2" viewBox="0 0 100 50" style="max-width: 100px;"><a href="#x">link</a></svg>';

/** What Mermaid leaves in a diagram's element once it has drawn it. */
function render(pre: Element, svg = RENDERED) {
  pre.setAttribute('data-processed', 'true');
  pre.innerHTML = svg;
}

let handle: LightboxHandle | undefined;

/** Options may be a function, for ones that refer to elements in `html`. */
function setup(html: string, options?: EnhanceOptions | (() => EnhanceOptions)) {
  document.body.innerHTML = html;
  handle = enhanceMermaid(typeof options === 'function' ? options() : options);
  return handle;
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
const $$ = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const dialog = () => $<HTMLDialogElement>('dialog.mermaid-lightbox');
const inner = () => $('.mermaid-lightbox-inner');
const enlarge = () => $<HTMLButtonElement>('.mermaid-enlarge');
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
/** Wait for MutationObserver callbacks and the scan they schedule for the next frame. */
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
};

/** Count scans: each one starts by looking up every diagram under the root. */
function countScans(root: Document | Element = document, selector = '.mermaid') {
  const spy = vi.spyOn(root, 'querySelectorAll');
  return () => spy.mock.calls.filter(([query]) => query === selector).length;
}

afterEach(() => {
  vi.restoreAllMocks();
  handle?.destroy();
  handle = undefined;
  document.body.innerHTML = '';
});

describe('enhanceMermaid: creating the button', () => {
  it('wraps a rendered diagram in a figure with a labelled Enlarge button', () => {
    setup(`<p>before</p><pre class="mermaid">${RENDERED}</pre><p>after</p>`);
    const figure = $('.mermaid-figure');
    expect(figure.previousElementSibling!.textContent).toBe('before');
    expect(figure.nextElementSibling!.textContent).toBe('after');
    expect(figure.firstElementChild).toBe($('pre.mermaid'));
    const button = enlarge();
    expect(button.parentElement).toBe(figure);
    expect(button.type).toBe('button');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-label')).toBe('Enlarge flowchart');
    expect(button.title).toBe('Enlarge flowchart');
    expect(figure.hasAttribute('data-mermaid-lightbox-ready')).toBe(true);
  });

  it.each([true, false])('gives the buttons a `title` unless tooltips are off: %s', (tooltips) => {
    const html = '<pre class="mermaid">flowchart LR</pre>';
    setup(html, { tooltips });
    render($('pre.mermaid'));
    handle!.refresh();
    for (const [selector, name] of [
      ['.mermaid-enlarge', 'Enlarge flowchart'],
      ['.mermaid-source-toggle', 'Show flowchart source'],
      ['.mermaid-lightbox-close', 'Close enlarged diagram'],
    ] as const) {
      expect($(selector).getAttribute('title')).toBe(tooltips ? name : null);
      expect($(selector).getAttribute('aria-label')).toBe(name);
    }
    click(enlarge());
    expect($('.mermaid-lightbox-close').getAttribute('title')).toBe(
      tooltips ? 'Close enlarged diagram' : null,
    );
  });

  it("with tooltips off, takes the title off a button that came with the page, so a page's own tooltip is the only one", () => {
    setup(
      `<div class="mermaid-figure"><pre class="mermaid">${RENDERED}</pre><button class="mermaid-enlarge" title="Enlarge"></button></div>`,
      { tooltips: false },
    );
    expect(enlarge().hasAttribute('title')).toBe(false);
  });

  it('destroy() leaves a button that came with the page as it was', () => {
    const lightbox = setup(
      `<div class="mermaid-figure"><pre class="mermaid">${RENDERED}</pre><button class="mermaid-enlarge"></button></div>`,
    );
    click(enlarge());
    lightbox.close();
    lightbox.destroy();
    expect(enlarge().className).toBe('mermaid-enlarge');
  });

  it('adds nothing to a diagram Mermaid has not drawn yet, then picks it up when it has', async () => {
    setup('<pre class="mermaid">flowchart LR</pre>');
    expect($$('.mermaid-enlarge')).toHaveLength(0);
    expect($$('.mermaid-figure')).toHaveLength(0);
    render($('pre.mermaid'));
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('waits until Mermaid has finished drawing, not just started', async () => {
    setup('<pre class="mermaid">flowchart LR</pre>');
    const pre = $('pre.mermaid');
    // Mermaid draws into a temporary div inside the element first.
    pre.setAttribute('data-processed', 'true');
    pre.innerHTML = '<div id="dmermaid-1"><svg id="mermaid-1"><g></g></svg></div>';
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(0);
    click(pre.querySelector('svg')!);
    expect(dialog().open).toBe(false);
    render(pre);
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('finds a finished diagram that sits deeper inside its element', () => {
    setup(`<div class="mermaid"><div class="frame">${RENDERED}</div></div>`);
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('finds diagrams added to the page later', async () => {
    setup('<main></main>');
    $('main').innerHTML = `<div class="mermaid">${RENDERED}</div>`;
    await settle();
    expect($$('.mermaid-figure > .mermaid-enlarge')).toHaveLength(1);
  });

  it('puts back a button that a re-render removed', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`);
    enlarge().remove();
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('removes its wrapper when the diagram inside is replaced, and wraps the new one', async () => {
    setup(`<main><pre class="mermaid">${RENDERED}</pre></main>`);
    $('pre.mermaid').remove();
    $('main').insertAdjacentHTML('beforeend', `<pre class="mermaid">${RENDERED}</pre>`);
    await settle();
    expect($$('.mermaid-figure')).toHaveLength(1);
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    expect($('.mermaid-figure').contains($('pre.mermaid'))).toBe(true);
  });

  it('settles: a scan with nothing to do changes nothing', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`);
    await settle();
    const before = document.body.innerHTML;
    let mutations = 0;
    const observer = new MutationObserver((records) => (mutations += records.length));
    observer.observe(document.body, { childList: true, subtree: true, attributes: true });
    handle!.refresh();
    await settle();
    observer.disconnect();
    expect(mutations).toBe(0);
    expect(document.body.innerHTML).toBe(before);
  });

  it('does not scan again because of the changes its own scan made', async () => {
    setup('<pre class="mermaid">flowchart LR</pre>');
    await settle();
    const scans = countScans();
    render($('pre.mermaid'));
    await settle();
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    expect(scans()).toBe(1);
  });

  it('runs one scan for several changes before the next frame', async () => {
    setup('<pre class="mermaid">flowchart LR</pre><pre class="mermaid">flowchart LR</pre>');
    await settle();
    const scans = countScans();
    const [first, second] = $$('pre.mermaid');
    render(first!);
    await null; // Let the observer see the first change before the second.
    render(second!, RENDERED.replace('mermaid-1', 'mermaid-2'));
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(2);
    expect(scans()).toBe(1);
  });

  it('scans without an animation frame, as in a hidden tab', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(0);
    setup('<pre class="mermaid">flowchart LR</pre>');
    render($('pre.mermaid'));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('runs one scan when both the frame and the timer would', async () => {
    setup('<pre class="mermaid">flowchart LR</pre>');
    await settle();
    const scans = countScans();
    render($('pre.mermaid'));
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(scans()).toBe(1);
  });

  it('does not scan for changes outside any diagram', async () => {
    setup(`<main><pre class="mermaid">${RENDERED}</pre></main>`);
    await settle();
    const scans = countScans();
    const p = document.createElement('p');
    $('main').append(p);
    p.textContent = 'text';
    p.replaceWith();
    await settle();
    expect(scans()).toBe(0);
  });

  it('scans when a diagram arrives inside a larger added element', async () => {
    setup('<main></main>');
    await settle();
    const section = document.createElement('section');
    section.innerHTML = `<div><pre class="mermaid">${RENDERED}</pre></div>`;
    $('main').append(section);
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('scans when a framework takes the Enlarge button out', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`);
    await settle();
    enlarge().replaceWith();
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('cancels a scheduled scan on destroy()', async () => {
    const lightbox = setup('<pre class="mermaid">flowchart LR</pre>');
    await settle();
    render($('pre.mermaid'));
    await null;
    lightbox.destroy();
    handle = undefined;
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(0);
  });

  it('does not watch the page with observe: false, until refresh() is called', async () => {
    const lightbox = setup('<pre class="mermaid">flowchart LR</pre>', { observe: false });
    render($('pre.mermaid'));
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(0);
    lightbox.refresh();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('uses a custom selector and root', () => {
    setup(
      `<div id="a"><div class="diagram">${RENDERED}</div></div>
       <div id="b"><div class="diagram">${RENDERED.replace('mermaid-1', 'mermaid-2')}</div></div>`,
      () => ({ selector: '.diagram', root: document.getElementById('b')! }),
    );
    expect($$('#a .mermaid-enlarge')).toHaveLength(0);
    expect($$('#b .mermaid-enlarge')).toHaveLength(1);
    click($('#a .diagram'));
    expect(dialog().open).toBe(false);
    click($('#b .diagram'));
    expect(dialog().open).toBe(true);
  });

  it('labels each diagram from its type, with "diagram" as the fallback', () => {
    setup(
      `<pre class="mermaid">${RENDERED.replace('flowchart-v2', 'sequence')}</pre>
       <pre class="mermaid">${RENDERED.replace('flowchart-v2', 'mystery')}</pre>
       <pre class="mermaid">${RENDERED.replace('flowchart-v2', 'wardley')}</pre>`,
      { labels: { wardley: 'Wardley map' } },
    );
    expect($$('.mermaid-enlarge').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Enlarge sequence diagram',
      'Enlarge diagram',
      'Enlarge Wardley map',
    ]);
  });

  it('relabels the button when the diagram is redrawn as another type', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`);
    render($('pre.mermaid'), RENDERED.replace('flowchart-v2', 'pie'));
    await settle();
    expect(enlarge().getAttribute('aria-label')).toBe('Enlarge pie chart');
  });

  it('uses replacement text for accessible names', () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`, {
      text: {
        enlarge: (label) => `Agrandir : ${label}`,
        enlarged: (label) => `${label}, agrandi`,
        close: 'Fermer',
      },
    });
    expect(enlarge().getAttribute('aria-label')).toBe('Agrandir : flowchart');
    expect($('.mermaid-lightbox-close').getAttribute('aria-label')).toBe('Fermer');
    click(enlarge());
    expect(dialog().getAttribute('aria-label')).toBe('flowchart, agrandi');
  });
});

describe("enhanceMermaid: placement 'inside'", () => {
  const options: EnhanceOptions = { placement: 'inside' };

  it("adds the button to the diagram's own element and moves nothing", () => {
    setup(`<main><pre class="mermaid">${RENDERED}</pre></main>`, options);
    expect($$('.mermaid-figure')).toHaveLength(0);
    expect($('pre.mermaid').parentElement).toBe($('main'));
    expect(enlarge().parentElement).toBe($('pre.mermaid'));
    expect($('pre.mermaid').classList.contains('mermaid-lightbox-host')).toBe(true);
  });

  it('puts the button back after Mermaid redraws the diagram', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`, options);
    render($('pre.mermaid'));
    expect($$('.mermaid-enlarge')).toHaveLength(0);
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('puts its classes back after a framework replaces the class attribute', async () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`, options);
    // Let the observer see the setup's own changes first.
    await settle();
    $('pre.mermaid').className = 'mermaid framed';
    await settle();
    expect($('pre.mermaid').className).toBe(
      'mermaid framed mermaid-lightbox-host mermaid-lightbox-clickable',
    );
    expect($$('.mermaid-enlarge')).toHaveLength(1);
  });

  it('opens from the button and returns focus to it', () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`, options);
    click(enlarge());
    expect(dialog().open).toBe(true);
    expect(inner().querySelector('.mermaid-enlarge')).toBeNull();
    handle!.close();
    expect(document.activeElement).toBe(enlarge());
  });
});

describe('enhanceMermaid: markup that is already on the page', () => {
  const FIGURE = (content: string) => `
    <div class="mermaid-figure">
      <pre class="mermaid">${content}</pre>
      <button type="button" class="mermaid-enlarge" aria-haspopup="dialog" data-label="topology map" aria-label="Enlarge topology map"></button>
    </div>`;

  it('uses the existing figure and button, and keeps the label they give', () => {
    setup(FIGURE(RENDERED));
    expect($$('.mermaid-figure')).toHaveLength(1);
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    expect(enlarge().getAttribute('aria-label')).toBe('Enlarge topology map');
    click(enlarge());
    expect(dialog().getAttribute('aria-label')).toBe('Enlarged topology map');
  });

  it("puts its class back after a framework replaces the figure's class attribute", async () => {
    setup(FIGURE(RENDERED));
    // Let the observer see the setup's own changes first.
    await settle();
    $('.mermaid-figure').className = 'mermaid-figure wide';
    await settle();
    expect($('.mermaid-figure').className).toBe('mermaid-figure wide mermaid-lightbox-clickable');
  });

  it('marks the figure ready only once the diagram is drawn', async () => {
    setup(FIGURE('flowchart LR'));
    const figure = $('.mermaid-figure');
    expect(figure.hasAttribute('data-mermaid-lightbox-ready')).toBe(false);
    click(enlarge());
    expect(dialog().open).toBe(false);
    render($('pre.mermaid'));
    await settle();
    expect(figure.hasAttribute('data-mermaid-lightbox-ready')).toBe(true);
    $('pre.mermaid').innerHTML = 'flowchart LR';
    await settle();
    expect(figure.hasAttribute('data-mermaid-lightbox-ready')).toBe(false);
  });

  it('leaves the existing markup in place on destroy()', () => {
    setup(FIGURE(RENDERED)).destroy();
    handle = undefined;
    expect($$('.mermaid-figure > .mermaid-enlarge')).toHaveLength(1);
    expect($('.mermaid-figure').hasAttribute('data-mermaid-lightbox-ready')).toBe(false);
  });
});

describe('enhanceMermaid: the dialog', () => {
  const PAGE = `<pre class="mermaid">${RENDERED}</pre>`;

  it('opens from the Enlarge button with a renamed copy of the diagram', () => {
    setup(PAGE);
    click(enlarge());
    expect(dialog().open).toBe(true);
    const copy = inner().querySelector('svg')!;
    expect(copy.id).toBe('mermaid-1-lightbox');
    expect(copy.style.maxWidth).toBe('none');
    expect(document.querySelectorAll('#mermaid-1')).toHaveLength(1);
  });

  it("names the dialog after the diagram's type", () => {
    setup(PAGE);
    click(enlarge());
    expect(dialog().getAttribute('aria-label')).toBe('Enlarged flowchart');
  });

  it('opens when the diagram itself is clicked', () => {
    setup(PAGE);
    click($('pre.mermaid svg'));
    expect(dialog().open).toBe(true);
  });

  it('does not open when a link inside a diagram is clicked', () => {
    setup(PAGE);
    click($('pre.mermaid a'));
    expect(dialog().open).toBe(false);
  });

  it('opens only from the button with openOnDiagramClick: false', () => {
    setup(PAGE, { openOnDiagramClick: false });
    expect($('.mermaid-figure').classList.contains('mermaid-lightbox-clickable')).toBe(false);
    click($('pre.mermaid svg'));
    expect(dialog().open).toBe(false);
    click(enlarge());
    expect(dialog().open).toBe(true);
  });

  it('opens from the space around the diagram, but not from the source shown in it', () => {
    setup(PAGE);
    const figure = $('.mermaid-figure');
    const source = document.createElement('div');
    source.className = 'mermaid-source';
    figure.append(source);
    click(source);
    expect(dialog().open).toBe(false);
    click(figure);
    expect(dialog().open).toBe(true);
    expect(inner().querySelector('svg')).not.toBeNull();
  });

  it('does not open from the space around the diagram with openOnDiagramClick: false', () => {
    setup(PAGE, { openOnDiagramClick: false });
    click($('.mermaid-figure'));
    expect(dialog().open).toBe(false);
  });

  it('closes from the close button, empties the copy and returns focus to Enlarge', () => {
    setup(PAGE);
    enlarge().focus();
    click(enlarge());
    click($('.mermaid-lightbox-close'));
    expect(dialog().open).toBe(false);
    expect(inner().childElementCount).toBe(0);
    expect(document.activeElement).toBe(enlarge());
  });

  it('returns focus to Enlarge after opening from a click on the diagram', () => {
    setup(PAGE);
    click($('pre.mermaid'));
    dialog().close();
    expect(document.activeElement).toBe(enlarge());
  });

  it('keeps a reopened diagram when the previous close event arrives late', () => {
    // Browsers fire `close` asynchronously, so it can land after a reopen.
    setup(PAGE);
    click(enlarge());
    dialog().dispatchEvent(new Event('close'));
    expect(dialog().open).toBe(true);
    expect(inner().querySelector('svg')).not.toBeNull();
  });

  it('closes when the backdrop is clicked, but not the panel', () => {
    setup(PAGE);
    click(enlarge());
    click($('.mermaid-lightbox-panel'));
    expect(dialog().open).toBe(true);
    click(dialog());
    expect(dialog().open).toBe(false);
  });

  it('closes on the events named in closeOn', () => {
    setup(PAGE, { closeOn: ['theme-change'] });
    click(enlarge());
    document.dispatchEvent(new CustomEvent('theme-change'));
    expect(dialog().open).toBe(false);
  });

  it('does not treat the copy in the dialog as a diagram to enhance', async () => {
    // `svg` matches the copy as well as the original.
    setup(`<div class="chart">${RENDERED}</div>`, { selector: '.chart, .mermaid-lightbox-inner' });
    click(enlarge());
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    click(inner().querySelector('svg')!);
    expect(inner().querySelectorAll('svg')).toHaveLength(1);
  });

  it('opens and closes through the returned handle', () => {
    const lightbox = setup(PAGE);
    expect(lightbox.dialog).toBe(dialog());
    lightbox.open($('pre.mermaid'));
    expect(dialog().open).toBe(true);
    lightbox.close();
    expect(dialog().open).toBe(false);
  });
});

describe('enhanceMermaid: the source button', () => {
  // Escaped as it would be in a page's HTML.
  const SOURCE = '\n      flowchart LR\n        A --&gt; B\n    ';
  const CODE = 'flowchart LR\n  A --> B';
  const NONE = '.mermaid-source-toggle, .mermaid-source';
  const toggle = () => $<HTMLButtonElement>('.mermaid-source-toggle');
  const panel = () => $('pre.mermaid-source');

  /** A page whose diagram the library saw before Mermaid drew it. */
  function setupDrawn(options?: EnhanceOptions) {
    const lightbox = setup(`<pre class="mermaid">${SOURCE}</pre>`, options);
    render($('pre.mermaid'));
    lightbox.refresh();
    return lightbox;
  }

  it('adds a labelled button and a hidden panel with the source Mermaid drew over', () => {
    setupDrawn();
    expect(toggle().parentElement).toBe($('.mermaid-figure'));
    expect(toggle().type).toBe('button');
    expect(toggle().getAttribute('aria-label')).toBe('Show flowchart source');
    expect(toggle().title).toBe('Show flowchart source');
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
    expect(toggle().hasAttribute('aria-haspopup')).toBe(false);
    expect(panel().previousElementSibling).toBe($('.mermaid-figure'));
    expect(panel().hidden).toBe(true);
    expect(panel().querySelector('code')!.textContent).toBe(CODE);
  });

  it('shows and hides the source, without opening the dialog', () => {
    setupDrawn();
    click(toggle());
    expect(panel().hidden).toBe(false);
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
    expect(dialog().open).toBe(false);
    click(toggle());
    expect(panel().hidden).toBe(true);
    expect(toggle().getAttribute('aria-expanded')).toBe('false');
  });

  it('scrolls the source into view when it opens, only as far as needed', () => {
    setupDrawn();
    const scroll = vi.fn();
    panel().scrollIntoView = scroll;
    click(toggle());
    expect(scroll).toHaveBeenCalledOnce();
    expect(scroll.mock.calls[0]![0]).toMatchObject({ block: 'nearest' });
    click(toggle());
    expect(scroll).toHaveBeenCalledOnce();
  });

  it('scrolls without animation for someone who prefers reduced motion', () => {
    setupDrawn();
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
    const scroll = vi.fn();
    panel().scrollIntoView = scroll;
    click(toggle());
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest', behavior: 'auto' });
  });

  it('adds no button to a diagram whose source it never saw', () => {
    setup(`<pre class="mermaid">${RENDERED}</pre>`);
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    expect($$(NONE)).toHaveLength(0);
  });

  it('takes the source from data-mermaid-source-text', () => {
    setup(
      `<pre class="mermaid" data-mermaid-source-text="pie&#10;  &quot;A&quot; : 1">${RENDERED}</pre>`,
    );
    expect(panel().textContent).toBe('pie\n  "A" : 1');
  });

  /** The source block's text for a source given in `data-mermaid-source-text`. */
  function shown(source: string) {
    document.body.innerHTML = `<pre class="mermaid">${RENDERED}</pre>`;
    $('.mermaid').setAttribute('data-mermaid-source-text', source);
    handle = enhanceMermaid();
    return panel().textContent;
  }

  it.each([
    ['blank lines before the source', '\n \t\n\n  pie\n    "A" : 1', 'pie\n  "A" : 1'],
    ['whitespace after the source', 'pie\n  "A" : 1 \t\n\n  ', 'pie\n  "A" : 1'],
    [
      'the indentation of a source with no line break before it',
      '  pie\n    "A" : 1',
      'pie\n  "A" : 1',
    ],
    ['CRLF blank lines around the source', '\r\n\r\n  pie\r\n    "A" : 1\r\n', 'pie\r\n  "A" : 1'],
  ])('leaves out %s', (_, source, expected) => {
    expect(shown(source)).toBe(expected);
  });

  it('keeps whitespace-only lines inside the source, less the shared indentation', () => {
    expect(shown('\n  pie\n\n    \n    "A" : 1\n')).toBe('pie\n\n  \n  "A" : 1');
  });

  it('reads a source with a long run of spaces inside it in linear time', () => {
    const source = `pie${' '.repeat(200_000)}title`;
    const start = performance.now();
    const text = shown(source);
    // A few milliseconds in linear time; many seconds if each space starts a new search.
    expect(performance.now() - start).toBeLessThan(1000);
    expect(text === source).toBe(true);
  });

  it('reads the source of a diagram added later, even if it is drawn before the scan', async () => {
    setup('<main></main>');
    $('main').innerHTML = `<pre class="mermaid">${SOURCE}</pre>`;
    // Let the observer see the source, then draw before the frame's scan.
    await new Promise((resolve) => setTimeout(resolve));
    render($('pre.mermaid'));
    await settle();
    expect(panel().textContent).toBe(CODE);
  });

  it('reads the source of a diagram added and drawn at once, from the text Mermaid took out', async () => {
    setup('<main></main>');
    $('main').innerHTML = `<pre class="mermaid">${SOURCE}</pre>`;
    // Mermaid empties the element before the observer hears of it.
    $('pre.mermaid').replaceChildren();
    render($('pre.mermaid'));
    await settle();
    expect(panel().textContent).toBe(CODE);
  });

  it.each(['wrap', 'inside'] as const)(
    "leaves a comment beside the source out of it, with placement '%s'",
    (placement) => {
      setup('<pre class="mermaid"><!-- prettier-ignore -->flowchart LR\n  A<!----></pre>', {
        placement,
      });
      render($('pre.mermaid'));
      handle!.refresh();
      expect($('.mermaid-source').textContent).toBe('flowchart LR\n  A');
    },
  );

  it.each(['wrap', 'inside'] as const)(
    "keeps the source when only a comment is left in the diagram, with placement '%s'",
    (placement) => {
      setup('<pre class="mermaid">flowchart LR\n  A</pre>', { placement, observe: false });
      const pre = $('pre.mermaid');
      render(pre);
      handle!.refresh();
      // What a framework leaves in place of an element it has taken out.
      pre.querySelector(':scope > svg')!.replaceWith(document.createComment('v-if'));
      handle!.refresh();
      render(pre);
      handle!.refresh();
      expect($('.mermaid-source').textContent).toBe('flowchart LR\n  A');
    },
  );

  it('adds none with source: false', () => {
    setupDrawn({ source: false });
    expect($$('.mermaid-enlarge')).toHaveLength(1);
    expect($$(NONE)).toHaveLength(0);
  });

  it('lets data-mermaid-source turn it on or off for a page, a section or a diagram', () => {
    const pre = (attrs: string) => `<pre class="mermaid" ${attrs}>${SOURCE}</pre>`;
    const page =
      `<section data-mermaid-source="off">${pre('id="off"')}` +
      `${pre('id="on" data-mermaid-source="on"')}</section>${pre('id="default"')}`;
    const withSource = (options: EnhanceOptions) => {
      handle?.destroy();
      const lightbox = setup(page, options);
      for (const diagram of $$('pre.mermaid')) render(diagram);
      lightbox.refresh();
      return $$('.mermaid-source-toggle').map(
        (button) => button.parentElement!.querySelector('pre.mermaid')!.id,
      );
    };
    expect(withSource({})).toEqual(['on', 'default']);
    expect(withSource({ source: false })).toEqual(['on']);
  });

  it('takes the button and panel away when the attribute turns it off', () => {
    const lightbox = setupDrawn();
    $('.mermaid-figure').setAttribute('data-mermaid-source', 'off');
    lightbox.refresh();
    expect($$(NONE)).toHaveLength(0);
  });

  it('uses replacement text for its accessible name', () => {
    setupDrawn({ text: { source: (label) => `Quelltext: ${label}` } });
    expect(toggle().getAttribute('aria-label')).toBe('Quelltext: flowchart');
  });

  it("goes inside the diagram's element with placement 'inside', the panel after it", () => {
    setupDrawn({ placement: 'inside' });
    expect(toggle().parentElement).toBe($('pre.mermaid'));
    expect(panel().previousElementSibling).toBe($('pre.mermaid'));
  });

  it('keeps the panel open, with the new source, when a framework redraws the diagram', async () => {
    setupDrawn({ placement: 'inside' });
    click(toggle());
    const pre = $('pre.mermaid');
    pre.textContent = 'pie\n  "A" : 1';
    await settle();
    expect($$('.mermaid-source')).toHaveLength(1);
    render(pre);
    await settle();
    expect(panel().hidden).toBe(false);
    expect(panel().textContent).toBe('pie\n  "A" : 1');
    expect(toggle().getAttribute('aria-expanded')).toBe('true');
  });

  it('takes away the panel of a diagram that has gone', async () => {
    setupDrawn({ placement: 'inside' });
    $('pre.mermaid').replaceWith(document.createElement('p'));
    await settle();
    expect($$('.mermaid-source')).toHaveLength(0);
  });

  it('settles: a scan with nothing to do changes nothing', async () => {
    const lightbox = setupDrawn();
    await settle();
    const scans = countScans();
    lightbox.refresh();
    await settle();
    expect(scans()).toBe(1);
  });

  describe('with a source block that came with the page', () => {
    // `hidden=""` is how the page reads back, which the destroy() test compares.
    const BLOCK =
      '<div class="mermaid-source" hidden=""><pre class="themed"><b>pie</b></pre></div>';
    const given = () => $('div.mermaid-source');

    it("shows the page's block in a figure, and builds none of its own", () => {
      setup(
        `<div class="mermaid-figure"><pre class="mermaid">${RENDERED}</pre>${BLOCK}</div><p>after</p>`,
      );
      expect($$('.mermaid-source')).toHaveLength(1);
      expect(toggle().getAttribute('aria-expanded')).toBe('false');
      click(toggle());
      expect(given().hidden).toBe(false);
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      expect(given().innerHTML).toBe('<pre class="themed"><b>pie</b></pre>');
    });

    it('finds the block right after the diagram, for either placement', () => {
      for (const placement of ['wrap', 'inside'] as const) {
        handle?.destroy();
        setup(`<pre class="mermaid">${RENDERED}</pre>${BLOCK}`, { placement });
        expect($$('.mermaid-source')).toHaveLength(1);
        click(toggle());
        expect(given().hidden).toBe(false);
      }
    });

    it('prefers it to the source it read', () => {
      const lightbox = setup(`<pre class="mermaid">${SOURCE}</pre>${BLOCK}`);
      render($('pre.mermaid'));
      lightbox.refresh();
      expect($$('.mermaid-source')).toEqual([given()]);
    });

    it('hides the block and adds no button where the source button is off', () => {
      setup(`<pre class="mermaid">${RENDERED}</pre>${BLOCK.replace(' hidden=""', '')}`, {
        source: false,
      });
      expect($$('.mermaid-source-toggle')).toHaveLength(0);
      expect(given().hidden).toBe(true);
    });

    it('leaves the block on the page after destroy()', () => {
      setup(`<pre class="mermaid">${RENDERED}</pre>${BLOCK}`).destroy();
      handle = undefined;
      expect(document.body.innerHTML).toBe(`<pre class="mermaid">${RENDERED}</pre>${BLOCK}`);
    });
  });

  it('is taken away by destroy()', () => {
    const lightbox = setupDrawn();
    lightbox.destroy();
    handle = undefined;
    expect(document.body.innerHTML).toBe(
      `<pre class="mermaid" data-processed="true">${RENDERED}</pre>`,
    );
  });
});

describe('enhanceMermaid: icons', () => {
  const svg = (name: string) => `<svg viewBox="0 0 24 24" data-icon="${name}"></svg>`;
  const icons = { enlarge: svg('enlarge'), source: svg('source'), close: svg('close') };
  const DRAWN = `<pre class="mermaid" data-mermaid-source-text="flowchart LR">${RENDERED}</pre>`;
  const BUTTONS = [
    ['enlarge', '.mermaid-enlarge', 'Enlarge flowchart'],
    ['source', '.mermaid-source-toggle', 'Show flowchart source'],
    ['close', '.mermaid-lightbox-close', 'Close enlarged diagram'],
  ] as const;

  it("puts the page's markup in each button, hidden, and keeps the names", () => {
    setup(DRAWN, { icons });
    for (const [icon, selector, name] of BUTTONS) {
      const button = $(selector);
      expect(button.innerHTML).toBe(
        `<span class="mermaid-lightbox-icon" aria-hidden="true">${icons[icon]}</span>`,
      );
      expect(button.classList.contains('mermaid-lightbox-has-icon')).toBe(true);
      expect(button.title).toBe(name);
      expect(button.getAttribute('aria-label')).toBe(name);
    }
    const toggle = $('.mermaid-source-toggle');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    click(toggle.querySelector('svg')!);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    click(enlarge().querySelector('svg')!);
    expect(dialog().open).toBe(true);
  });

  it('keeps the default for an icon that is empty or missing', () => {
    setup(DRAWN, { icons: { enlarge: '', source: icons.source } });
    for (const selector of ['.mermaid-enlarge', '.mermaid-lightbox-close']) {
      expect($(selector).childNodes).toHaveLength(0);
      expect($(selector).classList.contains('mermaid-lightbox-has-icon')).toBe(false);
    }
    expect($('.mermaid-source-toggle [data-icon="source"]')).not.toBeNull();
  });

  it('leaves a button that came with the page as it is', () => {
    setup(
      `<div class="mermaid-figure">${DRAWN}<button class="mermaid-enlarge"><b>Mine</b></button></div>`,
      { icons },
    );
    expect(enlarge().innerHTML).toBe('<b>Mine</b>');
    expect(enlarge().classList.contains('mermaid-lightbox-has-icon')).toBe(false);
  });

  it('does not take an icon inside the diagram element for the drawing', () => {
    setup(DRAWN, { icons, placement: 'inside' });
    $('pre.mermaid > svg').remove();
    handle!.open($('pre.mermaid'));
    expect(dialog().open).toBe(false);
  });

  it('reads a new source from beside the buttons, without the text in their icons', () => {
    const titled = '<svg><title>Icon</title></svg>';
    setup('<pre class="mermaid">flowchart LR\n  A</pre>', {
      icons: { enlarge: titled, source: titled },
      placement: 'inside',
      observe: false,
    });
    const pre = $('pre.mermaid');
    render(pre);
    handle!.refresh();
    expect($('.mermaid-source').textContent).toBe('flowchart LR\n  A');
    pre.querySelector(':scope > svg')!.replaceWith('flowchart LR\n  B');
    handle!.refresh();
    expect($$('pre.mermaid > button')).toHaveLength(2);
    // The panel catches up once the new source is drawn.
    pre.firstChild!.remove();
    pre.insertAdjacentHTML('afterbegin', RENDERED);
    handle!.refresh();
    expect($('.mermaid-source').textContent).toBe('flowchart LR\n  B');
  });

  it('settles, and destroy() leaves nothing behind', async () => {
    setup(DRAWN, { icons });
    await settle();
    const before = document.body.innerHTML;
    handle!.refresh();
    expect(document.body.innerHTML).toBe(before);
    handle!.destroy();
    handle = undefined;
    expect(document.body.innerHTML).toBe(DRAWN);
  });

  it.each([
    ['source', '.mermaid-source-toggle', 'm18 16 4-4-4-4M6 8l-4 4 4 4m8.5-12-5 16'],
    ['enlarge', '.mermaid-enlarge', 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7'],
    ['close', '.mermaid-lightbox-close', 'M18 6 6 18M6 6l12 12'],
  ])('the stylesheet draws the %s icon unless a page sets its own', (name, selector, path) => {
    const css = readFileSync('src/style.css', 'utf8');
    const [, icon] = css.match(
      new RegExp(
        `\\${selector}::before \\{\\s*mask: var\\(\\s*--mermaid-lightbox-icon-${name},\\s*url\\("data:image/svg\\+xml,([^"]+)`,
      ),
    )!;
    expect(decodeURIComponent(icon!)).toContain(`<path d='${path}'/>`);
  });
});

describe('enhanceMermaid: zoom', () => {
  const PAGE = `<pre class="mermaid">${RENDERED}</pre>`;
  const ZOOM_INPUT =
    /^(wheel|scroll|pointer(down|move|up|cancel)|touch(start|move|end|cancel)|gesture(start|change|end)|keydown|dblclick|dragstart)$/;

  it('calls zoom once with the dialog', () => {
    const zoom = vi.fn(() => () => 1);
    const lightbox = setup(PAGE, { zoom });
    click(enlarge());
    lightbox.close();
    click(enlarge());
    expect(zoom).toHaveBeenCalledExactlyOnceWith(lightbox.dialog);
  });

  it('sizes the diagram at the scale zoom returns', () => {
    setup(PAGE, { zoom: () => () => 3 });
    click(enlarge());
    const copy = inner().querySelector('svg')!;
    expect(copy.style.width).toBe('300px');
    expect(copy.style.height).toBe('150px');
  });

  it('tells zoom what it is showing', () => {
    const scaleFor = vi.fn<ReturnType<LightboxZoom>>(() => 1);
    setup(PAGE, { zoom: () => scaleFor });
    click(enlarge());
    window.dispatchEvent(new Event('resize'));
    const [[shown, available, scale], [resized]] = scaleFor.mock.calls as [
      Parameters<ReturnType<LightboxZoom>>,
      Parameters<ReturnType<LightboxZoom>>,
    ];
    expect(shown.natural).toEqual({ width: 100, height: 50 });
    expect(shown.limits).toEqual({ min: 0.75, max: 2, open: 1.25 });
    expect(shown.node).toBe(inner().querySelector('svg'));
    expect(available).toEqual({ width: expect.any(Number), height: expect.any(Number) });
    // The smallest, as there is no layout here to give it space.
    expect(scale).toBe(0.75);
    // The same object until the next opening, so an add-on can tell them apart.
    expect(resized).toBe(shown);
  });

  it('without an add-on the dialog is as it was', () => {
    setup(PAGE);
    expect(dialog().innerHTML).toBe(
      '<div class="mermaid-lightbox-panel"><button type="button" class="mermaid-lightbox-close" aria-label="Close enlarged diagram" title="Close enlarged diagram"></button><div class="mermaid-lightbox-inner"></div></div>',
    );
  });

  it('without an add-on nothing listens for its input', () => {
    // Spy on whichever prototype defines it: happy-dom's elements don't inherit
    // from the global EventTarget.
    let proto: EventTarget = document.createElement('dialog');
    while (!Object.hasOwn(proto, 'addEventListener')) proto = Object.getPrototypeOf(proto);
    const listen = vi.spyOn(proto, 'addEventListener');
    const listenOnWindow = vi.spyOn(window, 'addEventListener');
    setup(PAGE, { closeOn: ['theme-change'] });
    click(enlarge());
    const onDialog = listen.mock.calls
      .filter((_, i) => {
        const target = listen.mock.contexts[i];
        return target instanceof Node && dialog().contains(target);
      })
      .map(([type]) => type);
    // The spy does see the dialog's own listeners.
    expect(onDialog).toContain('close');
    // The core's own `keydown` only notes that Tab was pressed.
    expect(onDialog.filter((type) => ZOOM_INPUT.test(type))).toEqual(['keydown']);
    // The close button's click, and the backdrop's.
    expect(onDialog.sort()).toEqual(['click', 'click', 'close', 'keydown']);
    // The core sizes the diagram again on a resize, opens it on a click of the
    // page, and closes it on `closeOn`. Nothing else.
    expect(listenOnWindow.mock.calls.map(([type]) => type)).toEqual(['resize']);
    const onDocument = listen.mock.calls
      .filter((_, i) => listen.mock.contexts[i] === document)
      .map(([type]) => type);
    expect(onDocument.sort()).toEqual(['click', 'theme-change']);
  });
});

describe('enhanceMermaid: sourcePanel', () => {
  // Not `-->`, which happy-dom's parser gets wrong.
  const SOURCE = 'flowchart LR\n  A --- B';
  type Show = ReturnType<LightboxPanel>;

  /** The source the add-on is told of for one diagram, `html`, drawn after the library ran. */
  function sourceShown(html: string, options: EnhanceOptions = {}) {
    const show = vi.fn<Show>();
    setup(html, { ...options, sourcePanel: () => show });
    render($('pre.mermaid'));
    handle!.refresh();
    click(enlarge());
    expect(show).toHaveBeenCalledOnce();
    return show.mock.calls[0]![0].source;
  }

  it('calls it once with the dialog, and what it returns once for each opening', () => {
    const show = vi.fn<Show>();
    const sourcePanel = vi.fn<LightboxPanel>(() => show);
    const lightbox = setup(`<pre class="mermaid">${RENDERED}</pre>`, { sourcePanel });
    expect(show).not.toHaveBeenCalled();
    click(enlarge());
    window.dispatchEvent(new Event('resize'));
    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0]![0].node).toBe(inner().querySelector('svg'));
    lightbox.close();
    click(enlarge());
    expect(show).toHaveBeenCalledTimes(2);
    expect(sourcePanel).toHaveBeenCalledExactlyOnceWith(lightbox.dialog, expect.any(Function));
  });

  it('gives it a way to fit the content again', () => {
    const scaleFor = vi.fn<ReturnType<LightboxZoom>>(() => 1);
    let refit = () => {};
    setup(`<pre class="mermaid">${RENDERED}</pre>`, {
      zoom: () => scaleFor,
      sourcePanel: (_, given) => {
        refit = given;
        return () => {};
      },
    });
    refit();
    expect(scaleFor).not.toHaveBeenCalled();
    click(enlarge());
    refit();
    expect(scaleFor).toHaveBeenCalledTimes(2);
  });

  it('tells it the source that the page shows', () => {
    expect(sourceShown(`<pre class="mermaid">\n  ${SOURCE}\n</pre>`)).toBe(
      $('.mermaid-source').textContent,
    );
    handle!.destroy();
    expect(sourceShown(`<pre class="mermaid" data-mermaid-source-text="pie">x</pre>`)).toBe('pie');
  });

  it("falls back to the page's own block, without what is beside the code", () => {
    const after = `<pre class="mermaid">${RENDERED}</pre>`;
    const code = '<pre>\n  <b>flowchart</b> LR\n    A\n</pre>';
    const blocks = [
      `<div class="mermaid-source" hidden><button>Copy</button><i>mermaid</i>${code}</div>`,
      code.replace('<pre>', '<pre class="mermaid-source" hidden>'),
    ];
    for (const block of blocks) {
      for (const html of [after + block, `<div class="mermaid-figure">${after}${block}</div>`]) {
        for (const placement of ['wrap', 'inside'] as const) {
          expect(sourceShown(html, { placement }), html).toBe('flowchart LR\n  A');
          handle!.destroy();
        }
      }
    }
  });

  it("prefers the source it read, and the one the page names, to the page's block", () => {
    const block = '<pre class="mermaid-source" hidden>themed</pre>';
    expect(sourceShown(`<pre class="mermaid">${SOURCE}</pre>${block}`)).toBe(SOURCE);
    handle!.destroy();
    expect(
      sourceShown(`<pre class="mermaid" data-mermaid-source-text="pie">${RENDERED}</pre>${block}`),
    ).toBe('pie');
  });

  it('tells it no source when it knows none', () => {
    expect(sourceShown(`<pre class="mermaid">${RENDERED}</pre>`)).toBeUndefined();
  });

  it('hides the source where the attribute is off, but not with source: false', () => {
    const pre = `<pre class="mermaid">${SOURCE}</pre>`;
    expect(sourceShown(pre, { source: false })).toBe(SOURCE);
    expect($('.mermaid-source-toggle')).toBeNull();
    handle!.destroy();
    expect(sourceShown(`<div data-mermaid-source="off">${pre}</div>`)).toBeUndefined();
    handle!.destroy();
    expect(
      sourceShown(
        `<div data-mermaid-source="off"><pre class="mermaid" data-mermaid-source="on">${SOURCE}</pre></div>`,
      ),
    ).toBe(SOURCE);
  });
});

describe('enhanceMermaid: destroy()', () => {
  it('restores the page and stops responding', async () => {
    const html = `<main><p>before</p><pre class="mermaid">${RENDERED}</pre><p>after</p></main>`;
    const lightbox = setup(html, { closeOn: ['theme-change'] });
    click(enlarge());
    lightbox.destroy();
    handle = undefined;
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.body.innerHTML).toBe(html);
    $('main').insertAdjacentHTML('beforeend', `<pre class="mermaid">${RENDERED}</pre>`);
    await settle();
    expect($$('.mermaid-enlarge')).toHaveLength(0);
  });

  it("restores the page with placement 'inside'", () => {
    const html = `<pre class="mermaid">${RENDERED}</pre>`;
    setup(html, { placement: 'inside' }).destroy();
    handle = undefined;
    expect($('pre.mermaid').className).toBe('mermaid');
    expect($$('.mermaid-enlarge')).toHaveLength(0);
  });
});

describe('enhanceMermaid: two calls that find the same diagram', () => {
  const SOURCE = 'flowchart LR\n  A --- B';
  const ALL = '.mermaid-figure, .mermaid-enlarge, .mermaid-source-toggle, pre.mermaid-source';
  const others: LightboxHandle[] = [];
  const toggle = () => $<HTMLButtonElement>('.mermaid-source-toggle');

  /** Two calls on a page whose diagram both saw before Mermaid drew it. */
  function setupTwo(second?: EnhanceOptions, html = `<pre class="mermaid">${SOURCE}</pre>`) {
    const first = setup(html);
    const other = enhanceMermaid(second);
    others.push(other);
    for (const pre of $$('pre.mermaid')) render(pre);
    first.refresh();
    other.refresh();
    return [first, other] as const;
  }

  afterEach(() => {
    for (const other of others.splice(0)) other.destroy();
  });

  it('leaves the diagram to the first call, so one click opens one dialog', () => {
    const [first, second] = setupTwo();
    expect($$(ALL)).toHaveLength(4);
    click(enlarge());
    expect([first.dialog.open, second.dialog.open]).toEqual([true, false]);
    first.close();
    click($('pre.mermaid svg'));
    expect([first.dialog.open, second.dialog.open]).toEqual([true, false]);
  });

  it.each(['wrap', 'inside'] as const)(
    "leaves it alone when the second call has placement '%s'",
    (placement) => {
      setupTwo({ placement });
      expect($$('.mermaid-enlarge')).toHaveLength(1);
      expect($('.mermaid').classList.contains('mermaid-lightbox-host')).toBe(false);
    },
  );

  it('keeps one source panel, which the button still opens after either call looks again', () => {
    const [first, second] = setupTwo();
    for (const call of [second, first, second]) {
      call.refresh();
      const panels = $$('pre.mermaid-source');
      expect(panels).toHaveLength(1);
      click(toggle());
      expect(panels[0]!.hidden).toBe(false);
      expect(toggle().getAttribute('aria-expanded')).toBe('true');
      click(toggle());
      expect(panels[0]!.hidden).toBe(true);
    }
  });

  it("keeps the first call's source button when the second has source: false", () => {
    const [, second] = setupTwo({ source: false });
    second.refresh();
    expect($$(ALL)).toHaveLength(4);
  });

  it('still opens the dialog of the call it is asked for', () => {
    const [first, second] = setupTwo();
    second.open($('pre.mermaid'));
    expect([first.dialog.open, second.dialog.open]).toEqual([false, true]);
  });

  it("destroy() leaves the other call's diagram as it was", () => {
    const [, second] = setupTwo();
    second.destroy();
    expect($$(ALL)).toHaveLength(4);
    expect($('.mermaid-figure').hasAttribute('data-mermaid-lightbox-ready')).toBe(true);
  });

  it('hands the diagram to the second call when the first is destroyed', async () => {
    const [first, second] = setupTwo();
    first.destroy();
    await settle();
    expect($$(ALL)).toHaveLength(4);
    click(enlarge());
    expect(second.dialog.open).toBe(true);
  });

  it('hands over a figure that came with the page, too', () => {
    const html = `<div class="mermaid-figure"><pre class="mermaid">${SOURCE}</pre></div>`;
    const [first, second] = setupTwo(undefined, html);
    first.destroy();
    second.refresh();
    click(enlarge());
    expect(second.dialog.open).toBe(true);
  });

  it("destroy() leaves an image's button and the image alone", () => {
    document.body.innerHTML = '<img alt="A cat" src="/a.png">';
    Object.defineProperty($('img'), 'naturalWidth', { value: 100 });
    Object.defineProperty($('img'), 'naturalHeight', { value: 100 });
    others.push(enhanceImages());
    enhanceMermaid().destroy();
    expect($$('.mermaid-lightbox-item > :is(img, .mermaid-enlarge)')).toHaveLength(2);
  });
});
