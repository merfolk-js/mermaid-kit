import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { KitAssets } from '@merfolk-js/mermaid-kit/setup';
import type { Plugin } from 'vitepress';

const THIS = '@merfolk-js/vitepress-mermaid-kit';
const KIT = '@merfolk-js/mermaid-kit';

/**
 * VitePress sets a code block's background on the frame around it, which the source view does not
 * have.
 */
const SOURCE_VIEW_CSS =
  '.mermaid-figure > .mermaid-source > pre.shiki{background-color:var(--vp-code-block-bg)}';

/**
 * The Vite plugin that hands the theme entry (src/theme.ts) what the config worked out: the
 * runtime's config, and the CSS, which is the kit's stylesheet and the palette, as two virtual
 * modules.
 */
export function assetsModule({ clientConfig, paletteCss }: KitAssets): Plugin {
  const stylesheet = [
    !clientConfig.lightbox
      ? import.meta.resolve('@merfolk-js/mermaid-kit/styles-no-lightbox.css')
      : clientConfig.zoom === false
        ? import.meta.resolve('@merfolk-js/mermaid-kit/styles-no-zoom.css')
        : import.meta.resolve('@merfolk-js/mermaid-kit/styles.css'),
    ...(clientConfig.sourcePanel
      ? [import.meta.resolve('@merfolk-js/mermaid-kit/source-panel.css')]
      : []),
  ]
    .map((url) => readFileSync(fileURLToPath(url), 'utf8'))
    .join('\n');
  const modules: Record<string, string> = {
    'virtual:vitepress-mermaid-kit': `export const clientConfig = ${JSON.stringify(clientConfig)};`,
    'virtual:vitepress-mermaid-kit/styles.css': `${stylesheet}\n${paletteCss}\n${clientConfig.lightbox ? `${SOURCE_VIEW_CSS}\n` : ''}`,
  };
  return {
    name: 'vitepress-mermaid-kit',
    // The `\0` keeps other plugins from looking for a file.
    resolveId: (id) => (Object.hasOwn(modules, id) ? `\0${id}` : undefined),
    load: (id) => (id.startsWith('\0') ? modules[id.slice(1)] : undefined),
    // Mermaid has a comment Rollup reads as a misplaced annotation. It is harmless, and the site
    // cannot do anything about it, so VitePress does not have to print it on every build.
    onLog: (_level, log) =>
      log.code === 'INVALID_ANNOTATION' && log.id?.includes('/@mermaid-js/') ? false : undefined,
    config: () => ({
      // vitepress dev: the theme entry imports virtual modules, which Vite's dependency optimiser
      // cannot bundle, so this package is left out. Then nothing names what it loads, and the
      // CommonJS code Mermaid's ELK package loads (elkjs) reaches the browser unbundled and fails.
      // Named here, so they are bundled at startup:
      // - the browser runtime;
      // - the kit's dev-deps module, which imports Mermaid and its icons and ELK packages: see the
      //   comment in that module for why they are not named themselves.
      // Each is named through the package that depends on it: under pnpm the site cannot resolve
      // them.
      optimizeDeps: {
        include: [`${THIS} > ${KIT}/client`, `${THIS} > ${KIT}/client/dev-deps`],
        exclude: [THIS],
      },
      // vitepress build: Vite leaves dependencies to Node in the server build, and Node cannot
      // import the virtual modules, or find the kit from the site under pnpm.
      ssr: { noExternal: [THIS, KIT] },
    }),
  };
}
