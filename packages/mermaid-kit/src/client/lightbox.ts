// The enlarged view of a diagram comes from the mermaid-lightbox library. The page's
// markup already has each diagram's figure and Enlarge button, so the library uses those
// and takes each diagram's name from its button. Each figure also holds a hidden,
// highlighted copy of the diagram's source (`.mermaid-source`), which the library's `</>`
// button shows and hides.
//
// Like Mermaid itself, the library is loaded only on a page that has a diagram, and only
// with a dynamic import.
import type { LightboxHandle } from '../lightbox.js';

export interface Lightbox {
  /** Enhance the page's diagrams, once per page. Loads the library the first time. */
  enhance(): Promise<void>;
  /** Close the open dialog, if any: its copy of the diagram keeps the old colours. */
  close(): void;
  /**
   * Close the open dialog if the diagram it shows has left the page. On a site that swaps its
   * content and keeps <body>, the dialog would stay open over the next page and block it.
   */
  closeIfGone(): void;
}

/**
 * Tells the library each diagram's exact source, for its source panel. By the time the library loads,
 * the drawing has replaced the text, and it would read the highlighted copy on the page. Expressive
 * Code's has each line in a `<div>` and no line breaks in the text, and with the source view off there
 * is no copy. `<MermaidDiagram sourcePanel={false}>` marks its diagram, which gets an empty source, and
 * so no button in the dialog.
 */
function nameSources(): void {
  for (const diagram of document.querySelectorAll('.mermaid-figure > pre.mermaid')) {
    const off = diagram.getAttribute('data-source-panel') === 'off';
    diagram.setAttribute(
      'data-mermaid-source-text',
      off ? '' : (diagram.getAttribute('data-diagram') ?? ''),
    );
    // The library makes a source view of its own from that text. The kit's is the only one wanted.
    if (!diagram.closest('[data-mermaid-source]')) {
      const onPage = diagram.parentElement!.querySelector(':scope > .mermaid-source');
      if (onPage) diagram.setAttribute('data-mermaid-source', 'on');
    }
  }
}

/**
 * `tooltips`: whether the buttons show their names in the browser's tooltips. `withZoom`: whether
 * the dialog zooms. `withSourcePanel`: whether it can show the diagram's source. The code of
 * either is not loaded without it.
 */
export function createLightbox(
  enabled: boolean,
  tooltips = true,
  withZoom = true,
  withSourcePanel = true,
): Lightbox {
  let handle: LightboxHandle | undefined;
  // Astro's view transitions swap in a new <body>, which takes the dialog with it. A
  // new body is how a new page is told apart from the one already enhanced.
  let enhancedBody: HTMLElement | undefined;
  let loading: Promise<void> | undefined;
  // The figure the dialog was last opened from. The library does not say which one that is, but
  // it opens the dialog only on a click in a figure. Not the clicked element: a redraw replaces
  // the SVG.
  let openedFrom: Element | undefined;
  if (enabled) {
    document.addEventListener('click', ({ target }) => {
      const figure = target instanceof Element && target.closest('.mermaid-figure');
      if (figure) openedFrom = figure;
    });
  }

  async function enhanceOnce() {
    // Every time: diagrams can be added to a page that is enhanced already.
    if (withSourcePanel) nameSources();
    if (enhancedBody === document.body) return;
    // One at a time and with the names in the pattern: through Promise.all, a bundler keeps every
    // export of the library, and pages download more.
    const { enhanceMermaid } = await import('../lightbox.js');
    const zoomed = withZoom ? (await import('../lightbox-zoom.js')).zoom({ tooltips }) : undefined;
    const panel = withSourcePanel
      ? (await import('../lightbox-source.js')).sourcePanel({ tooltips })
      : undefined;
    if (enhancedBody === document.body) return;
    handle?.destroy();
    // `<MermaidDiagram lightbox={false}>` marks its diagram, which gets no Enlarge button.
    handle = enhanceMermaid({
      selector: "pre.mermaid:not([data-lightbox='off'])",
      tooltips,
      ...(zoomed ? { zoom: zoomed } : {}),
      // `source: false`: a source button on the page only where `nameSources` marked the diagram.
      ...(panel ? { sourcePanel: panel, source: false } : {}),
    });
    enhancedBody = document.body;
  }

  return {
    enhance() {
      if (!enabled) return Promise.resolve();
      loading = (loading ?? Promise.resolve()).then(enhanceOnce, enhanceOnce);
      return loading;
    },
    close() {
      handle?.close();
    },
    closeIfGone() {
      if (openedFrom?.isConnected === false) {
        handle?.close();
        openedFrom = undefined;
      }
    },
  };
}
