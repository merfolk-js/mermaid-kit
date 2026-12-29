// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLightbox } from './lightbox.js';

// Ported from the starter's interactions.test.ts. The real mermaid-lightbox runs here.

/** The markup the Markdown adapters and the MermaidDiagram component produce. */
const FIGURE = `
  <div class="mermaid-figure">
    <pre class="mermaid" data-processed="true"><svg id="mermaid-1" aria-roledescription="flowchart-v2" viewBox="0 0 100 50"></svg></pre>
    <button type="button" class="mermaid-enlarge" aria-haspopup="dialog" data-label="Gantt chart" aria-label="Enlarge Gantt chart"></button>
  </div>`;

const dialog = () => document.querySelector<HTMLDialogElement>('dialog.mermaid-lightbox');
const click = (el: Element) => el.dispatchEvent(new MouseEvent('click', { bubbles: true }));

// happy-dom has none. The source panel watches its own width with it.
beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  vi.resetModules();
});

describe('createLightbox', () => {
  it('leaves a diagram marked data-lightbox="off" alone and enhances the others', async () => {
    document.body.innerHTML = `${FIGURE}
      <div class="mermaid-figure" id="off">
        <pre class="mermaid" data-lightbox="off" data-processed="true"><svg id="mermaid-2" viewBox="0 0 100 50"></svg></pre>
      </div>`;
    await createLightbox(true).enhance();
    const off = document.getElementById('off')!;
    expect(off.querySelector('.mermaid-enlarge')).toBeNull();
    expect(off.querySelector('.mermaid-figure')).toBeNull();
    expect(off.hasAttribute('data-mermaid-lightbox-ready')).toBe(false);
    click(off.querySelector('svg')!);
    expect(dialog()?.open ?? false).toBe(false);
    expect(document.querySelectorAll('.mermaid-enlarge')).toHaveLength(1);
  });

  it.each([true, false])("names the buttons in the browser's tooltips: %s", async (tooltips) => {
    document.body.innerHTML = FIGURE;
    await createLightbox(true, tooltips).enhance();
    const button = document.querySelector('.mermaid-enlarge')!;
    expect(button.getAttribute('title')).toBe(tooltips ? 'Enlarge Gantt chart' : null);
    expect(button.getAttribute('aria-label')).toBe('Enlarge Gantt chart');
  });

  it('has no zoom buttons with zoom off', async () => {
    document.body.innerHTML = FIGURE;
    await createLightbox(true, true, false).enhance();
    click(document.querySelector('.mermaid-enlarge')!);
    expect(dialog()!.querySelector('.mermaid-lightbox-zoom')).toBeNull();
  });

  it.each([true, false])('adds the zoom buttons, with tooltips: %s', async (tooltips) => {
    document.body.innerHTML = FIGURE;
    await createLightbox(true, tooltips).enhance();
    click(document.querySelector('.mermaid-enlarge')!);
    const buttons = [...dialog()!.querySelectorAll('.mermaid-lightbox-zoom > button')];
    const names = ['Zoom out', 'Fit to view', 'Zoom in'];
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(names);
    expect(buttons.map((button) => button.getAttribute('title'))).toEqual(
      names.map((name) => (tooltips ? name : null)),
    );
  });

  describe('the source panel', () => {
    /** As Expressive Code writes it: a `<div>` for each line, and no line breaks in the text. */
    const SOURCE = `<div class="mermaid-source" hidden><pre><code><div class="ec-line">flowchart LR</div><div class="ec-line">  A --&gt; B</div></code></pre></div>`;
    const figure = (source = SOURCE, attributes = '') =>
      FIGURE.replace('<pre ', `<pre data-diagram="flowchart LR\n  A --> B" ${attributes} `).replace(
        '</button>',
        `</button>${source}`,
      );
    async function open(html: string, { tooltips = true, withSourcePanel = true } = {}) {
      document.body.innerHTML = html;
      await createLightbox(true, tooltips, true, withSourcePanel).enhance();
      click(document.querySelector('.mermaid-enlarge')!);
      return dialog()!.querySelector<HTMLElement>('.mermaid-lightbox-source-toggle');
    }
    const onPage = () => document.querySelectorAll('.mermaid-source-toggle').length;

    it.each([true, false])('has a button in the dialog, with tooltips: %s', async (tooltips) => {
      const toggle = (await open(figure(), { tooltips }))!;
      expect(toggle.hidden).toBe(false);
      expect(toggle.getAttribute('aria-label')).toBe('Show source');
      expect(toggle.getAttribute('title')).toBe(tooltips ? 'Show source' : null);
      expect(onPage()).toBe(1);
    });

    const code = () => dialog()!.querySelector('.mermaid-lightbox-source-panel code')!;

    it('shows the highlighted copy from the page, a line for each of its lines', async () => {
      await open(figure());
      const lines = [...code().querySelectorAll('.ec-line')].map((line) => line.textContent);
      expect(lines).toEqual(['flowchart LR', '  A --> B']);
    });

    it('has the line breaks of the source where the page has no copy', async () => {
      await open(figure(''));
      expect(code().textContent).toBe('flowchart LR\n  A --> B');
    });

    it('is there with the source view off, and adds no source button to the page', async () => {
      expect((await open(figure('')))!.hidden).toBe(false);
      expect(onPage()).toBe(0);
    });

    it('can be off for the site', async () => {
      // own-look.spec.ts checks the source on the page. Here, lightboxes of earlier tests, which have
      // the panel, still watch the document and take away a button they did not ask for.
      expect(await open(figure(), { withSourcePanel: false })).toBeNull();
    });

    it('can be off for one diagram, with its source view on', async () => {
      expect((await open(figure(SOURCE, 'data-source-panel="off"')))!.hidden).toBe(true);
      expect(onPage()).toBe(1);
    });
  });

  describe('on a page with a diagram', () => {
    async function enhanced() {
      document.body.innerHTML = FIGURE;
      const lightbox = createLightbox(true);
      await lightbox.enhance();
      return lightbox;
    }

    it("uses the page's own figure and Enlarge button", async () => {
      await enhanced();
      expect(document.querySelectorAll('.mermaid-figure')).toHaveLength(1);
      expect(document.querySelectorAll('.mermaid-enlarge')).toHaveLength(1);
      expect(
        document.querySelector('.mermaid-figure')!.hasAttribute('data-mermaid-lightbox-ready'),
      ).toBe(true);
    });

    it("names the dialog from the button's build-time label, not the SVG", async () => {
      await enhanced();
      click(document.querySelector('.mermaid-enlarge')!);
      expect(dialog()!.open).toBe(true);
      expect(dialog()!.getAttribute('aria-label')).toBe('Enlarged Gantt chart');
      expect(dialog()!.querySelector('svg')!.id).toBe('mermaid-1-lightbox');
    });

    it('opens when the diagram itself is clicked', async () => {
      await enhanced();
      click(document.querySelector('pre.mermaid svg')!);
      expect(dialog()!.open).toBe(true);
    });

    it('closes the open dialog when told to, because the copy would keep the old colours', async () => {
      const lightbox = await enhanced();
      click(document.querySelector('.mermaid-enlarge')!);
      expect(dialog()!.open).toBe(true);
      lightbox.close();
      expect(dialog()!.open).toBe(false);
    });

    it.each(['.mermaid-enlarge', 'pre.mermaid svg'])(
      'closeIfGone closes a dialog opened from %s once its figure has left the page',
      async (opener) => {
        const lightbox = await enhanced();
        click(document.querySelector(opener)!);
        lightbox.closeIfGone();
        expect(dialog()!.open).toBe(true);

        // The dialog stays in <body>, as on a site that swaps only its content.
        document.querySelector('.mermaid-figure')!.remove();
        lightbox.closeIfGone();
        expect(dialog()!.open).toBe(false);
      },
    );

    it('closeIfGone leaves the dialog open when its diagram was redrawn in place', async () => {
      const lightbox = await enhanced();
      const svg = document.querySelector('pre.mermaid svg')!;
      click(svg);
      svg.replaceWith(svg.cloneNode(true));
      lightbox.closeIfGone();
      expect(dialog()!.open).toBe(true);
    });

    it('does not enhance twice on the same page', async () => {
      const lightbox = await enhanced();
      await lightbox.enhance();
      await Promise.all([lightbox.enhance(), lightbox.enhance()]);
      expect(document.querySelectorAll('dialog.mermaid-lightbox')).toHaveLength(1);
    });
  });

  it('close does nothing before the first enhance', () => {
    expect(() => createLightbox(true).close()).not.toThrow();
    expect(() => createLightbox(true).closeIfGone()).not.toThrow();
  });

  it('adds nothing when disabled', async () => {
    document.body.innerHTML = FIGURE;
    await createLightbox(false).enhance();
    expect(dialog()).toBeNull();
  });
});
