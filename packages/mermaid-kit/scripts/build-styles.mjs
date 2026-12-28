// Builds dist/styles.css, the stylesheet the package exports, from src/styles.css with
// mermaid-lightbox's stylesheet inlined in place of its `@import`. A site that imports the
// kit's stylesheet through its own CSS pipeline (Tailwind, say) resolves a bare `@import` from
// its own folders, where mermaid-lightbox, a package of this repository that is not on npm, is
// missing. The built file has no `@import`, so what the kit ships is what the
// site gets. Run by `pnpm build`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIGHTBOX_IMPORT = "@import '@merfolk-js/mermaid-lightbox/style.css';";
/** The import and the source's note on it, which the built file replaces. */
const LIGHTBOX_IMPORT_WITH_NOTE =
  /(?:\/\*[^]*?in place of this import\. \*\/\n)?@import '@merfolk-js\/mermaid-lightbox\/style\.css';/;

/** The built stylesheet's text. */
export function buildStyles() {
  const source = readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8');
  if (source.split(LIGHTBOX_IMPORT).length !== 2) {
    throw new Error(`build-styles: src/styles.css must hold ${LIGHTBOX_IMPORT} exactly once`);
  }
  const lightboxFile = createRequire(join(ROOT, 'package.json')).resolve(
    '@merfolk-js/mermaid-lightbox/style.css',
  );
  const lightbox = readFileSync(lightboxFile, 'utf8').trim();
  if (/@import\b/.test(lightbox)) {
    throw new Error('build-styles: mermaid-lightbox/style.css has an @import to inline too');
  }
  return (
    `/* @merfolk-js/mermaid-kit's stylesheet, built from its src/styles.css. It inlines mermaid-lightbox's\n` +
    `   style.css first, where the source imports it, so it loads nothing else. */\n` +
    source.replace(
      LIGHTBOX_IMPORT_WITH_NOTE,
      `/* mermaid-lightbox, style.css */\n${lightbox}\n/* end of mermaid-lightbox */`,
    )
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const css = buildStyles();
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'dist', 'styles.css'), css);
  console.log('build-styles: wrote dist/styles.css with mermaid-lightbox inlined');
}
