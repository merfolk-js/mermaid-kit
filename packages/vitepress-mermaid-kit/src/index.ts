// `@merfolk-js/vitepress-mermaid-kit`: the config side, for `.vitepress/config.ts`. The browser side
// is src/theme.ts.
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/mermaid-kit/grammar';
import { markdownItMermaid } from '@merfolk-js/mermaid-kit/markdown-it';
import type { MarkdownItMermaidOptions } from '@merfolk-js/mermaid-kit/markdown-it';
import { resolveAssets } from '@merfolk-js/mermaid-kit/setup';
import type { SetupOptions } from '@merfolk-js/mermaid-kit/setup';
import type { MarkdownOptions, RawConfigExports, UserConfig } from 'vitepress';
import { assetsModule } from './assets-module.js';

/** Options for `withMermaidKit()`. */
export type VitePressKitOptions = SetupOptions &
  Pick<MarkdownItMermaidOptions, 'captions' | 'langs' | 'fences' | 'sourceView'> & {
    /** CSS selector `<html>` matches in dark mode. Default `'html.dark'`, VitePress's own. */
    darkSelector?: string;
    /** Extra class names for the figure and the caption. */
    figureClass?: string;
  };

type MarkdownSetup = MarkdownOptions['config'];

/**
 * Adds the kit to a VitePress config: ```mermaid fences become figures, and the theme entry
 * (`@merfolk-js/vitepress-mermaid-kit/theme`) gets the palette and the browser runtime's config.
 * Throws on a bad palette, dark selector or icon pack.
 */
export function withMermaidKit<T extends UserConfig>(
  config: T,
  options: VitePressKitOptions = {},
): T {
  const { captions, langs, fences, sourceView, figureClass, ...setup } = options;
  const assets = resolveAssets({ ...setup, darkSelector: setup.darkSelector ?? 'html.dark' });

  const figure: MarkdownItMermaidOptions = {
    ...(setup.lightbox === undefined ? {} : { lightbox: setup.lightbox }),
    ...(sourceView === undefined ? {} : { sourceView }),
    figureClasses: figureClass?.split(/\s+/).filter(Boolean) ?? [],
    // VitePress compiles the page as a Vue template, where `{{ }}`, Mermaid's hexagon node, is an
    // expression.
    attributes: { 'v-pre': '' },
    ...(captions === undefined ? {} : { captions }),
    ...(langs === undefined ? {} : { langs }),
    ...(fences === undefined ? {} : { fences }),
  };

  // VitePress merges an `extends` config under this one. In VitePress 1 the `markdown.config` set
  // below replaces the one in there. A site that sets its own expects that; one that does not would
  // lose it. VitePress 2 runs both, the one in there first.
  let inherited: MarkdownSetup;
  const { extends: base } = config;
  const own = config.markdown?.config;

  return {
    ...config,
    ...(base && {
      extends: async () => {
        const resolved = await resolve(base);
        inherited = await findMarkdownSetup(resolved);
        return resolved;
      },
    }),
    markdown: {
      ...config.markdown,
      // For the source view: Shiki's own Mermaid grammar has no colours outside a Markdown file. The
      // site's languages come last, so one of its own named `mermaid` wins.
      languages: [mermaidGrammar, mermaidInMarkdown, ...(config.markdown?.languages ?? [])],
      config(md) {
        // VitePress 2's renderer is asynchronous. VitePress 1's is not.
        const isVitePress2 = 'renderAsync' in md;
        const site: unknown = (own ?? (isVitePress2 ? undefined : inherited))?.(md);
        // Last: a fence rule the site adds may replace the one before it instead of wrapping it.
        const addKit = () => void md.use(markdownItMermaid, figure);
        // The site's may be asynchronous in VitePress 2, which waits for it. VitePress 1 would start
        // without the kit.
        return isVitePress2 && site instanceof Promise ? site.then(addKit) : addKit();
      },
    },
    vite: {
      ...config.vite,
      plugins: [...(config.vite?.plugins ?? []), assetsModule(assets)],
    },
  } satisfies UserConfig as T;
}

const resolve = async (config: RawConfigExports): Promise<UserConfig> =>
  typeof config === 'function' ? config() : config;

/** The `markdown.config` a site gets from `config`: its own, or else the one it inherits. */
async function findMarkdownSetup(config: UserConfig): Promise<MarkdownSetup> {
  if (config.markdown?.config || !config.extends) return config.markdown?.config;
  return findMarkdownSetup(await resolve(config.extends));
}
