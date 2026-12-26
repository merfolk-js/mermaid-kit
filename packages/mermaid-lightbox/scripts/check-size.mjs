// Fails if the built library outgrows its size budget. Run after `pnpm build`.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

/** Gzipped bytes. The ES build is left unminified for the bundler that imports it. */
const BUDGETS = {
  'mermaid-lightbox.js': 6450,
  'mermaid-lightbox.iife.js': 5850,
  'style.css': 4650,
  'zoom.js': 4400,
  'zoom.iife.js': 3950,
  'zoom.css': 2450,
  'source.js': 1750,
  'source.iife.js': 1600,
  'source.css': 2100,
};

/** The add-ons are opt-in, so a page that doesn't ask for one must not download any of it. */
const CORE_FILES = ['mermaid-lightbox.js', 'mermaid-lightbox.iife.js', 'style.css'];
const ADD_ON_CLASSES = ['mermaid-lightbox-zoom', 'mermaid-lightbox-source-panel'];

let failed = false;
for (const [file, budget] of Object.entries(BUDGETS)) {
  const source = readFileSync(new URL(`../dist/${file}`, import.meta.url));
  const gzipped = gzipSync(source).length;
  const ok = gzipped <= budget;
  failed ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${file}: ${source.length} B, ${gzipped} B gzipped (budget ${budget} B)`,
  );
  if (!CORE_FILES.includes(file)) continue;
  for (const name of ADD_ON_CLASSES) {
    if (!source.includes(name)) continue;
    failed = true;
    console.log(`FAIL ${file}: contains ${name}`);
  }
}
if (failed) process.exit(1);
