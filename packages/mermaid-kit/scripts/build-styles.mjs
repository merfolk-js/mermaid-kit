// Builds the stylesheets the package exports. Three are from src/styles.css:
//
// - dist/styles.css, with mermaid-lightbox's stylesheets, its own and zoom's, inlined in place of its `@import`. A site
//   that imports the kit's stylesheet through its own CSS pipeline (Tailwind, say) resolves a bare
//   `@import` from its own folders, where mermaid-lightbox, a package of this repository that is not
//   on npm, is missing. The built file has no `@import`, so what the kit ships is what the site gets.
// - dist/styles-no-zoom.css, the same without zoom's, for a site with `zoom: false`.
// - dist/styles-no-lightbox.css, the same without what only the lightbox uses, for a site with
//   `lightbox: false`.
//
// The fourth, dist/source-panel.css, is mermaid-lightbox's for its source panel. It goes after
// styles.css or styles-no-zoom.css, on a site with `sourcePanel: true`.
//
// Run by `pnpm build`.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIGHTBOX_IMPORT = "@import '@merfolk-js/mermaid-lightbox/style.css';";
/** The import and the source's note on it, which the built file replaces. */
const LIGHTBOX_IMPORT_WITH_NOTE =
  /(?:\/\*[^]*?in place of this import\. \*\/\n)?@import '@merfolk-js\/mermaid-lightbox\/style\.css';/;

/** The text of a stylesheet of mermaid-lightbox's. */
function lightboxStyles(name) {
  const file = createRequire(join(ROOT, 'package.json')).resolve(
    `@merfolk-js/mermaid-lightbox/${name}`,
  );
  const css = readFileSync(file, 'utf8').trim();
  if (/@import\b/.test(css)) {
    throw new Error(`build-styles: mermaid-lightbox/${name} has an @import to inline too`);
  }
  return `/* mermaid-lightbox, ${name} */\n${css}\n`;
}

/** The text of dist/styles.css, or with `zoom: false`, of dist/styles-no-zoom.css. */
export function buildStyles({ zoom = true } = {}) {
  const source = readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8');
  if (source.split(LIGHTBOX_IMPORT).length !== 2) {
    throw new Error(`build-styles: src/styles.css must hold ${LIGHTBOX_IMPORT} exactly once`);
  }
  const lightbox = lightboxStyles('style.css') + (zoom ? lightboxStyles('zoom.css') : '');
  return (
    `/* @merfolk-js/mermaid-kit's stylesheet, built from its src/styles.css. It inlines mermaid-lightbox's\n` +
    `   styles first, where the source imports them, so it loads nothing else. */\n` +
    source.replace(LIGHTBOX_IMPORT_WITH_NOTE, `${lightbox}/* end of mermaid-lightbox */`)
  );
}

/**
 * The classes that are on a page only with the lightbox: its own, its buttons' and the source
 * view's, which only its button shows.
 */
const LIGHTBOX_CLASS = /\.mermaid-(?:lightbox|enlarge|source)\b/;

/**
 * The text of dist/styles-no-lightbox.css: dist/styles.css without the selectors that need one of
 * those classes, the lightbox's colours and the comments. What is left of mermaid-lightbox's own
 * rules is the space around a figure, so a page looks the same with either file.
 */
export function buildStylesNoLightbox() {
  const root = postcss.parse(buildStyles({ zoom: false }));
  root.walkComments((comment) => void comment.remove());
  root.walkDecls(/^--mermaid-lightbox-/, (decl) => void decl.remove());
  root.walkRules((rule) => {
    const kept = rule.selectors
      // The rules for the inside of a drawing name its enlarged copy in an `:is()`, last.
      .map((selector) => selector.replace(/,\s*\.mermaid-lightbox-inner\)/, ')'))
      .filter((selector) => !LIGHTBOX_CLASS.test(selector));
    if (kept.length === 0 || rule.nodes.length === 0) rule.remove();
    else rule.selectors = kept;
  });
  root.walkAtRules((atRule) => {
    if (atRule.nodes?.length === 0) atRule.remove();
  });
  for (const node of root.nodes) node.raws.before = '\n';
  return (
    `/* @merfolk-js/mermaid-kit's stylesheet for a site with \`lightbox: false\`: styles.css without the\n` +
    `   rules of the lightbox and the source view. The comments on the rules are in styles.css. */` +
    `${root.toString().trimEnd()}\n`
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(join(ROOT, 'dist'), { recursive: true });
  writeFileSync(join(ROOT, 'dist', 'styles.css'), buildStyles());
  writeFileSync(join(ROOT, 'dist', 'styles-no-zoom.css'), buildStyles({ zoom: false }));
  writeFileSync(join(ROOT, 'dist', 'styles-no-lightbox.css'), buildStylesNoLightbox());
  writeFileSync(join(ROOT, 'dist', 'source-panel.css'), lightboxStyles('source.css'));
  console.log(
    'build-styles: wrote dist/styles.css with mermaid-lightbox inlined, dist/styles-no-zoom.css, dist/styles-no-lightbox.css and dist/source-panel.css',
  );
}
