// `@merfolk-js/mermaid-kit/setup`: for a site without Astro, what the integration works out
// and injects on an Astro site. Imports nothing from Astro or Node, so it runs in a build script or
// in the browser; setup.test.ts checks that.
import type { ClientConfig } from './client/index.js';
import { clientConfig, resolveOptions, stylesheetFor } from './options.js';
import type { MermaidKitOptions } from './options.js';
import { paletteCss } from './palettes/css.js';

export type { ClientConfig } from './client/index.js';

/** The `mermaidKit()` options the browser runtime and the palette read. */
export type SetupOptions = Pick<
  MermaidKitOptions,
  | 'palette'
  | 'darkSelector'
  | 'lightbox'
  | 'tooltips'
  | 'zoom'
  | 'sourcePanel'
  | 'mermaidConfig'
  | 'iconPacks'
>;

/** What `resolveAssets()` returns: the parts of the kit made from a site's options. */
export interface KitAssets {
  /** What `start()` from `./client` takes. */
  clientConfig: ClientConfig;
  /** The palette's custom properties, for a stylesheet or a `<style>` element. */
  paletteCss: string;
  /**
   * The stylesheet to load, a file this package exports: `styles.css`, or the one without the rules
   * of what the options turn off.
   */
  stylesheet: string;
}

/**
 * The browser runtime's config and the palette's CSS for the given options. Throws on a bad
 * palette, dark selector or icon pack, as the integration does.
 */
export function resolveAssets(options: SetupOptions = {}): KitAssets {
  const resolved = resolveOptions(options);
  const config = clientConfig(resolved);
  return {
    clientConfig: config,
    paletteCss: paletteCss(resolved.palette, resolved.darkSelector),
    stylesheet: stylesheetFor(config),
  };
}
