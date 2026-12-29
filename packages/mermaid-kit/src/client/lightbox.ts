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
 * `tooltips`: whether the buttons show their names in the browser's tooltips. `withZoom`: whether
 * the dialog zooms. `withSourcePanel`: whether it can show the diagram's source. The code of
 * either is not loaded without it.
 */
export function createLightbox(
  enabled: boolean,
  tooltips = true,
  withZoom = true,
  withSourcePanel = false,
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
      ...(panel ? { sourcePanel: panel } : {}),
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
