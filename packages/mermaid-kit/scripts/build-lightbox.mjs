// Puts the lightbox library in dist/lightbox/ and points dist/lightbox.js and its types there. The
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

const libraryDist = dirname(
  createRequire(join(ROOT, 'package.json')).resolve('@merfolk-js/mermaid-lightbox/style.css'),
);

/** `file` in dist/, with its import of the library, which it must have, pointed at `target`. */
function pointAt(file, target) {
  const path = join(DIST, file);
  const code = readFileSync(path, 'utf8');
  if (!code.includes(`from ${LIBRARY}`)) {
    throw new Error(`build-lightbox: dist/${file} does not import ${LIBRARY}`);
  }
  writeFileSync(path, code.replaceAll(`from ${LIBRARY}`, `from '${target}'`));
}

/** Copies a types file and those it names. The library's build leaves out the extensions. */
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
copyTypes('index');
pointAt('lightbox.js', './lightbox/index.js');
pointAt('lightbox.d.ts', './lightbox/index.js');
