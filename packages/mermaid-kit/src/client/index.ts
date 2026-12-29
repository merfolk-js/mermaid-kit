// The browser runtime: renders the page's Mermaid diagrams, re-renders them when the
// colour mode changes, and adds the lightbox. It receives a ready config and runs in the
// browser only, so it imports no Node module and none of the kit's palette code.
import type { ResolvedIconPack } from '../icon-packs.js';
import { holdHashPosition } from './hash-position.js';
import { createLightbox } from './lightbox.js';
import { onReducedMotionChange } from './motion.js';
import { createRenderer, currentMode } from './render.js';

/** What `start()` takes. `resolveAssets()` from `./setup` makes it from the kit's options. */
export interface ClientConfig {
  /** The CSS selector the root element matches in dark mode. */
  darkSelector: string;
  /** Whether diagrams have the lightbox. */
  lightbox: boolean;
  /** The `tooltips` option. Absent when they are on. */
  tooltips?: false;
  /** The `zoom` option. Absent when it is on. */
  zoom?: false;
  /** The `sourcePanel` option. Absent when it is off. */
  sourcePanel?: true;
  /** `mermaidInitConfig(o, 'light')` */
  light: Record<string, unknown>;
  /** `mermaidInitConfig(o, 'dark')` */
  dark: Record<string, unknown>;
  /**
   * Set with `palette: 'mermaid'`, Mermaid's own look. The runtime then marks each diagram
   * `data-palette="mermaid"`, and the stylesheet's rules for the inside of a drawing leave it
   * alone. Absent with a palette of the kit's.
   */
  palette?: 'mermaid';
  /** Registered with Mermaid before the first render. Absent when the site has none. */
  iconPacks?: ResolvedIconPack[];
  /** The `motion` option. Absent when it is off. */
  motion?: true;
}

/** What `start()` returns, for a site that swaps page content without a reload. */
export interface KitRuntime {
  /**
   * Draws diagrams added since the last render, e.g. after client-side navigation. Resolves when
   * they are drawn; if a render is already running, it resolves at once and they are drawn next.
   * Also closes the lightbox if the diagram it shows is no longer on the page.
   */
  refresh(): Promise<void>;
}

let runtime: KitRuntime | undefined;

/** Starts the runtime once per page. A second call returns the same handle and changes nothing. */
export function start(config: ClientConfig): KitRuntime {
  return (runtime ??= createRuntime(config));
}

function createRuntime(config: ClientConfig): KitRuntime {
  const lightbox = createLightbox(
    config.lightbox,
    config.tooltips,
    config.zoom,
    config.sourcePanel,
  );
  const restoreHashPosition = holdHashPosition();
  const renderer = createRenderer(config, () => {
    restoreHashPosition();
    return lightbox.enhance();
  });

  let requestedMode = currentMode(config.darkSelector);
  void renderer.render(requestedMode);

  // Re-render whenever the page's mode changes, whatever changed it: the toggle, an OS
  // theme change or a bfcache restore. The dark selector may match on an attribute or a
  // class, so every attribute of <html> is watched, and the selector decides whether the
  // mode changed. That gives one render per change, and none when the mode is unchanged.
  new MutationObserver(() => {
    const mode = currentMode(config.darkSelector);
    if (mode === requestedMode) return;
    requestedMode = mode;
    // The open dialog holds a copy of the diagram in the old mode's colours.
    lightbox.close();
    void renderer.render(mode);
  }).observe(document.documentElement, { attributes: true });

  // With motion on, what a diagram shows depends on the reader's reduced-motion setting, so a
  // change to it draws the page again, in the same mode.
  if (config.motion) {
    onReducedMotionChange(() => {
      lightbox.close();
      void renderer.redraw(requestedMode);
    });
  }

  const refresh = (): Promise<void> => {
    // Here and not after a render: a page without a diagram renders nothing.
    lightbox.closeIfGone();
    requestedMode = currentMode(config.darkSelector);
    return renderer.refresh(requestedMode);
  };

  // Astro's view transitions swap the page without reloading it.
  document.addEventListener('astro:page-load', () => void refresh());

  return { refresh };
}
