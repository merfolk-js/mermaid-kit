// Puts the lightbox library and its two add-ons, zoom and the source panel, in dist/lightbox/, and
// points dist/lightbox.js, dist/lightbox-zoom.js, dist/lightbox-source.js and their types there. The
// library is a package of this repository that is not on npm, so the kit cannot depend on it. Run
// by `pnpm build`, after TypeScript has written dist/ and once the library itself is built.
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'lightbox');
const LIBRARY = "'@merfolk-js/mermaid-lightbox'";
const ZOOM = "'@merfolk-js/mermaid-lightbox/zoom'";
const SOURCE = "'@merfolk-js/mermaid-lightbox/source'";

const libraryDist = dirname(
  createRequire(join(ROOT, 'package.json')).resolve('@merfolk-js/mermaid-lightbox/style.css'),
);

/**
 * Rewrites `file` in dist/, with its import of `library`, which it must have, pointed at `target`.
 *
 * @param {string} file
 * @param {string} library
 * @param {string} target
 */
function pointAt(file, library, target) {
  const path = join(DIST, file);
  const code = readFileSync(path, 'utf8');
  if (!code.includes(`from ${library}`)) {
    throw new Error(`build-lightbox: dist/${file} does not import ${library}`);
  }
  writeFileSync(path, code.replaceAll(`from ${library}`, `from '${target}'`));
}

/**
 * Copies a types file and those it names. The library's build leaves out the extensions.
 *
 * @param {string} name
 * @param {Set<string>} [done] The files copied already.
 */
function copyTypes(name, done = new Set()) {
  if (done.has(name)) return;
  done.add(name);
  const code = readFileSync(join(libraryDist, `${name}.d.ts`), 'utf8');
  writeFileSync(
    join(OUT, `${name}.d.ts`),
    code.replace(/(\bfrom\s*|\bimport\(\s*)(['"])\.\/([\w-]+)\2/g, (_, before, quote, file) => {
      copyTypes(file, done);
      return `${before}${quote}./${file}.js${quote}`;
    }),
  );
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
copyFileSync(join(libraryDist, 'mermaid-lightbox.js'), join(OUT, 'index.js'));
copyFileSync(join(libraryDist, 'zoom.js'), join(OUT, 'zoom.js'));
copyFileSync(join(libraryDist, 'source.js'), join(OUT, 'source.js'));
copyTypes('index');
copyTypes('zoom');
copyTypes('source');
for (const extension of ['js', 'd.ts']) {
  pointAt(`lightbox.${extension}`, LIBRARY, './lightbox/index.js');
  pointAt(`lightbox-zoom.${extension}`, ZOOM, './lightbox/zoom.js');
  pointAt(`lightbox-source.${extension}`, SOURCE, './lightbox/source.js');
}
