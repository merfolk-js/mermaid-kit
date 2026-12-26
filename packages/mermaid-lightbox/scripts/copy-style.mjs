// Writes the stylesheets to dist/, or to the directory given. A stylesheet that
// `@import`s another ships as one file, with the imported rules after its own.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const out = process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url));

for (const file of ['style.css', 'zoom.css', 'source.css']) {
  const imported = [];
  const own = readFileSync(join(src, file), 'utf8').replace(
    /^@import '\.\/([\w-]+\.css)';\n+/gm,
    (_, name) => {
      imported.push(readFileSync(join(src, name), 'utf8'));
      return '';
    },
  );
  writeFileSync(join(out, file), [own, ...imported].join('\n'));
}
