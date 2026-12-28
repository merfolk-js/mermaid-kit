// Copies the stylesheets to dist/, or to the directory given.
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = fileURLToPath(new URL('../src/', import.meta.url));
const out = process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url));

for (const file of ['style.css', 'zoom.css', 'source.css']) {
  copyFileSync(join(src, file), join(out, file));
}
