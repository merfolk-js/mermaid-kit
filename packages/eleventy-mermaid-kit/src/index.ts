// `@merfolk-js/eleventy-mermaid-kit`: the Eleventy plugin.
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { feedHtml } from '@merfolk-js/mermaid-kit/feed';
import { clientConfig, paletteCss } from '@merfolk-js/mermaid-kit/internal';
import {
  initState,
  renderFeedImages,
  resetManifest,
  resolveOptions,
} from '@merfolk-js/mermaid-kit/internal/build';
import type { MermaidKitOptions } from '@merfolk-js/mermaid-kit/internal/build';
import { markdownItMermaid } from '@merfolk-js/mermaid-kit/markdown-it';
import type {
  MarkdownItInstance,
  MarkdownItMermaidOptions,
} from '@merfolk-js/mermaid-kit/markdown-it';
import { deleteFeedImages, writeAssets } from './assets.js';
import { stateDir } from './state-dir.js';
import { SCRIPT, assetTags, injectTags, normaliseAssetsPath, removeTags } from './tags.js';

/** Options for the plugin: `eleventyConfig.addPlugin(mermaidKit, options)`. */
export type EleventyKitOptions = Pick<
  MermaidKitOptions,
  | 'palette'
  | 'darkSelector'
  | 'captions'
  | 'lightbox'
  | 'tooltips'
  | 'zoom'
  | 'sourcePanel'
  | 'figureClass'
  | 'langs'
  | 'fences'
  | 'mermaidConfig'
  | 'iconPacks'
  | 'feed'
> &
  Pick<MarkdownItMermaidOptions, 'sourceView'> & {
    /**
     * Whether each HTML page with a diagram gets the stylesheet and the script. Default `true`.
     * With `false`, put them where you want with the `mermaidKitAssets` shortcode.
     */
    inject?: boolean;
    /**
     * Where the stylesheet and the script are, from the site's root. Default `'/_mermaid-kit/'`.
     */
    assetsPath?: string;
  };

/** What Eleventy's build events pass, as far as the plugin reads it. */
interface BuildEvent {
  directories: { output: string };
  runMode: 'build' | 'serve' | 'watch';
  /** `'fs'`, or `'json'` or `'ndjson'` for a build that writes no files. */
  outputMode: string;
  /** Whether `--incremental` is on, with which a build may leave out pages that did not change. */
  incremental: boolean;
}

/** What `eleventy.after` also passes. */
interface AfterBuildEvent extends BuildEvent {
  /** The pages written. */
  results: unknown[];
}

/**
 * The parts of Eleventy's config the plugin uses, written out because Eleventy 3 has no published
 * types.
 */
export interface EleventyConfig {
  /** Set by the time a plugin runs, `--pathprefix` included. */
  pathPrefix: string;
  /** Eleventy's logger, for the plugin's warnings and progress. */
  logger: { log(message: string): void; warn(message: string): void };
  /** Changes the site's Markdown library. */
  amendLibrary(name: 'md', callback: (md: MarkdownItInstance) => void): void;
  /** Adds a step that changes each page's HTML before it is written. */
  addTransform(
    name: string,
    callback: (this: { page: { outputPath: string | false } }, content: string) => string,
  ): void;
  /** Adds a shortcode for templates. */
  addShortcode(name: string, callback: () => string): void;
  /** Adds an async filter for templates. */
  addAsyncFilter(name: string, callback: (html: string, url: string) => Promise<string>): void;
  /** A filter by name, such as Eleventy's own `url`. */
  getFilter(name: string): ((url: string) => string) | undefined;
  /** Runs before each build. */
  on(event: 'eleventy.before', callback: (event: BuildEvent) => void): void;
  /** Runs after each build, which waits for it. */
  on(event: 'eleventy.after', callback: (event: AfterBuildEvent) => Promise<void>): void;
}

/**
 * The Eleventy plugin. ```mermaid fences become figures, pages with one load the stylesheet and the
 * browser runtime, and the `mermaidFeed` filter gives a feed an image of each diagram. Throws on a
 * bad option.
 */
function mermaidKit(eleventyConfig: EleventyConfig, options: EleventyKitOptions = {}): void {
  const {
    sourceView = 'highlight',
    inject = true,
    assetsPath = '/_mermaid-kit/',
    ...shared
  } = options;
  if (typeof inject !== 'boolean') {
    throw new Error('eleventy-mermaid-kit: inject must be a boolean');
  }
  // Not in the type, but a config in plain JavaScript can have it.
  if ('validate' in shared && shared.validate !== undefined) {
    throw new Error(
      'eleventy-mermaid-kit: the plugin does not support validate: markdown-it rendering is ' +
        'synchronous, and checking a diagram is not',
    );
  }
  const assets = normaliseAssetsPath(assetsPath);
  const resolved = resolveOptions(shared);

  eleventyConfig.amendLibrary('md', (md) =>
    markdownItMermaid(md, {
      lightbox: resolved.lightbox,
      sourceView,
      figureClasses: resolved.figureClasses,
      langs: resolved.langs,
      fences: resolved.fences,
      ...(shared.captions === undefined ? {} : { captions: shared.captions }),
    }),
  );

  const url = (path: string) => eleventyConfig.getFilter('url')!(path);

  if (inject) {
    eleventyConfig.addTransform('mermaid-kit', function (content) {
      return String(this.page.outputPath).endsWith('.html')
        ? injectTags(content, url(assets))
        : content;
    });
  }
  eleventyConfig.addShortcode('mermaidKitAssets', () =>
    // Eleventy's HTML base plugin, which adds this filter, puts the pathPrefix on every URL in the
    // page after the layout is rendered. It has run by the time of the transform above.
    assetTags(eleventyConfig.getFilter('htmlBaseUrl') ? assets : url(assets)),
  );

  eleventyConfig.addAsyncFilter('mermaidFeed', async (html, pageUrl) => {
    if (typeof html !== 'string') {
      throw new Error(
        `eleventy-mermaid-kit: the mermaidFeed filter needs a page's HTML, such as ` +
          `post.content (got ${html === null ? 'null' : typeof html})`,
      );
    }
    // The content has the tags when the site put it through its own transforms for the feed.
    return feedHtml(removeTags(html, url(assets)), { url: pageUrl });
  });

  eleventyConfig.on('eleventy.before', ({ runMode }) => {
    initState(stateDir(), resolved, {
      base: eleventyConfig.pathPrefix,
      command: runMode === 'build' ? 'build' : 'dev',
    });
    resetManifest();
  });

  // After the build and not before it, when a site may empty its output folder.
  let written = false;
  eleventyConfig.on('eleventy.after', async (event) => {
    const { directories, runMode, outputMode, incremental, results } = event;
    // Eleventy does not say that this is a `--dryrun`, but then it has written no pages. A build
    // that wrote none for another reason has none that needs the assets.
    if (outputMode !== 'fs' || results.length === 0) return;
    const output = resolve(directories.output);
    const dir = join(output, assets);
    // The same on each rebuild of `--serve` and `--watch`: a changed config adds the plugin again.
    if (!written || !existsSync(join(dir, SCRIPT))) {
      await writeAssets(
        dir,
        clientConfig(resolved),
        paletteCss(resolved.palette, resolved.darkSelector),
      );
      written = true;
    }
    // As with `astro dev`, not while the site is being written: an unfinished diagram cannot be
    // drawn, and no feed reader reads the feed.
    if (runMode !== 'build') return;
    // An incremental build keeps them: a feed it did not write again still links to them.
    if (!incremental) await deleteFeedImages(output);
    await renderFeedImages({
      dir: pathToFileURL(output + sep),
      logger: {
        info: (message) => eleventyConfig.logger.log(message),
        warn: (message) => eleventyConfig.logger.warn(message),
      },
    });
  });
}

export default mermaidKit;
// What `require()` returns, so that `addPlugin(require('@merfolk-js/eleventy-mermaid-kit'))` works.
export { mermaidKit as 'module.exports' };
