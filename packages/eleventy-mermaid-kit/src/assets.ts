import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ClientConfig } from '@merfolk-js/mermaid-kit/setup';
import { build } from 'esbuild';
import { SCRIPT, STYLESHEET } from './tags.js';

/** Under `assetsPath`, where a site may have files of its own, so the name is the kit's. */
const CHUNKS = 'mermaid-kit-chunks';

/**
 * Writes what the pages load into the folder `dir`: the kit's stylesheet followed by the palette, and
 * the browser runtime, started with `config`. Eleventy has no bundler, so esbuild bundles the runtime
 * here. Split into chunks, so a page loads Mermaid only when it has a diagram, and then only the
 * code for the types of diagram on it.
 *
 * Then deletes the chunks an earlier version left there: Eleventy does not empty the output folder.
 * After writing and not before, so a second build into the same folder does not lose a chunk that
 * both need.
 */
export async function writeAssets(
  dir: string,
  config: ClientConfig,
  paletteCss: string,
): Promise<void> {
  await mkdir(dir, { recursive: true });
  const styles = [
    !config.lightbox
      ? import.meta.resolve('@merfolk-js/mermaid-kit/styles-no-lightbox.css')
      : config.zoom === false
        ? import.meta.resolve('@merfolk-js/mermaid-kit/styles-no-zoom.css')
        : import.meta.resolve('@merfolk-js/mermaid-kit/styles.css'),
    ...(config.sourcePanel
      ? [import.meta.resolve('@merfolk-js/mermaid-kit/source-panel.css')]
      : []),
  ];
  const css = await Promise.all(styles.map((url) => readFile(fileURLToPath(url), 'utf8')));
  const [, { metafile }] = await Promise.all([
    writeFile(join(dir, STYLESHEET), `${css.join('\n')}\n${paletteCss}\n`),
    build({
      stdin: {
        contents:
          `import { start } from '@merfolk-js/mermaid-kit/client';\n` +
          `start(${JSON.stringify(config)});`,
        // From here, not from the site: under pnpm a site cannot resolve the core by name.
        resolveDir: import.meta.dirname,
      },
      outdir: dir,
      entryNames: SCRIPT.replace(/\.js$/, ''),
      chunkNames: `${CHUNKS}/[name]-[hash]`,
      bundle: true,
      splitting: true,
      format: 'esm',
      minify: true,
      metafile: true,
      // An error is thrown, and Eleventy reports it.
      logLevel: 'silent',
    }),
  ]);
  const current = new Set(Object.keys(metafile.outputs).map((path) => basename(path)));
  await deleteFiles(join(dir, CHUNKS), (name) => !current.has(name));
}

/**
 * Deletes the feed images in the folder `output`. The core keeps an image that is already there, and
 * its file name says nothing of the version of Mermaid that drew it. An Astro build starts with an
 * empty folder; an Eleventy build does not.
 */
export const deleteFeedImages = (output: string): Promise<void> =>
  // Only names the core gives an image, in case the site has a `_mermaid` folder of its own.
  deleteFiles(join(output, '_mermaid'), (name) => /^[0-9a-f]{16}\.(?:png|svg)$/.test(name));

async function deleteFiles(dir: string, matches: (name: string) => boolean): Promise<void> {
  if (!existsSync(dir)) return;
  const names = (await readdir(dir)).filter(matches);
  await Promise.all(names.map((name) => rm(join(dir, name), { force: true })));
}
