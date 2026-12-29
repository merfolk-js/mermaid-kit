// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

afterEach(() => {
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

  it.each([true, false])(
    'has a source panel only when asked, with tooltips: %s',
    async (tooltips) => {
      // happy-dom has none. The panel watches its own width with it.
      vi.stubGlobal(
        'ResizeObserver',
        class {
          observe() {}
          disconnect() {}
        },
      );
      document.body.innerHTML = FIGURE;
      await createLightbox(true, tooltips).enhance();
      click(document.querySelector('.mermaid-enlarge')!);
      expect(dialog()!.querySelector('.mermaid-lightbox-source-toggle')).toBeNull();

      document.body.innerHTML = FIGURE;
      await createLightbox(true, tooltips, true, true).enhance();
      const button = document.querySelector('.mermaid-lightbox-source-toggle')!;
      expect(button.getAttribute('aria-label')).toBe('Show source');
      expect(button.getAttribute('title')).toBe(tooltips ? 'Show source' : null);
      vi.unstubAllGlobals();
    },
  );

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
