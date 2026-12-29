// Builds a site without Astro into its dist/: Vite bundles the browser entry, and the site's own
// Markdown processor compiles each file in content/ into a page that links the bundle.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'vite';
import { kit } from './kit.js';

const content = join(import.meta.dirname, 'content');

/**
 * Builds the site in the folder `root`. `compile` turns a Markdown file's text into HTML.
 *
 * @param {string} root
 * @param {(markdown: string) => string | Promise<string>} compile
 */
export async function buildSite(root, compile) {
  const dist = join(root, 'dist');

  await build({
    root,
    build: {
      // Mermaid's diagram chunks are over Vite's 500 kB warning.
      chunkSizeWarningLimit: 5000,
      rolldownOptions: {
        input: join(import.meta.dirname, 'main.js'),
        // Fixed names, for the pages below to link.
        output: { entryFileNames: 'assets/main.js', assetFileNames: 'assets/[name][extname]' },
      },
    },
  });

  for (const file of readdirSync(content)) {
    const route = file.replace(/\.md$/, '');
    const html = await compile(readFileSync(join(content, file), 'utf8'));
    mkdirSync(join(dist, route), { recursive: true });
    writeFileSync(join(dist, route, 'index.html'), page(route, html));
  }
}

/**
 * A page with the HTML `body`, linked to the bundle.
 *
 * @param {string} title
 * @param {string} body
 */
function page(title, body) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <link rel="icon" href="data:," />
    <style>${kit.paletteCss}</style>
    <link rel="stylesheet" href="/assets/main.css" />
    <script type="module" src="/assets/main.js"></script>
  </head>
  <body>
    <button id="toggle" type="button">Toggle dark mode</button>
    <button id="swap" type="button">Swap in the sequence diagram</button>
    <main>
${body}
    </main>
  </body>
</html>
`;
}
