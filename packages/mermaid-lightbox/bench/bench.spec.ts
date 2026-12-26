import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { test } from '@playwright/test';
import type { CloneResult } from './harness';

const chain = (count: number) =>
  `flowchart TD\n${Array.from({ length: count - 1 }, (_, i) => `  N${i}[Node ${i}] -->|edge ${i}| N${i + 1}[Node ${i + 1}]`).join('\n')}`;

const SMALL = chain(5);
const LARGE = chain(150);
const SEQUENCE = `sequenceDiagram\n${Array.from({ length: 30 }, (_, i) => `  P${i % 5}->>P${(i + 1) % 5}: Message ${i}`).join('\n')}`;

const ms = (value: number) => (value < 1 ? value.toFixed(3) : value.toFixed(2));
const bytes = (value: number) => `${value.toLocaleString('en-US')} B`;

test('benchmarks', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.goto('/bench/harness.html');
  await page.waitForFunction(() => 'bench' in window);

  const clones: [string, CloneResult][] = [];
  for (const [name, source, unprefixed] of [
    ['Flowchart, 5 nodes', SMALL, false],
    ['Sequence diagram, 30 messages', SEQUENCE, false],
    ['Flowchart, 150 nodes', LARGE, false],
    ['Flowchart, 150 nodes, IDs without the SVG ID', LARGE, true],
  ] as const) {
    clones.push([
      name,
      await page.evaluate(([source, unprefixed]) => window.bench.clone(source, unprefixed), [
        source,
        unprefixed,
      ] as const),
    ]);
  }
  const enhance = await page.evaluate(
    ([source, large]) => window.bench.enhance(100, source, large),
    [SMALL, LARGE] as const,
  );

  const observer = await page.evaluate(([source]) => window.bench.observer(source, 20, 100), [
    SMALL,
  ] as const);

  const sizes = ['mermaid-lightbox.js', 'mermaid-lightbox.iife.js', 'style.css'].map((file) => {
    const source = readFileSync(new URL(`../dist/${file}`, import.meta.url));
    return [
      file,
      source.length,
      gzipSync(source).length,
      brotliCompressSync(source).length,
    ] as const;
  });

  const report = [
    '## mermaid-lightbox benchmarks',
    '',
    `${browser.browserType().name()} ${browser.version()}, ${process.platform} ${process.arch}, Node ${process.version}. Times are medians.`,
    '',
    '### Copying a diagram for the dialog (`cloneForLightbox`)',
    '',
    '| Diagram | Elements | IDs | `cloneNode` alone | Library | Earlier helper | Earlier ÷ library |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...clones.map(
      ([name, r]) =>
        `| ${name} | ${r.elements} | ${r.ids} | ${ms(r.plainClone)} ms | ${ms(r.library)} ms | ${ms(r.site)} ms | ${(r.site / r.library).toFixed(1)}× |`,
    ),
    '',
    '### Adding buttons and opening the dialog',
    '',
    '| Step | Time |',
    '| --- | ---: |',
    `| \`enhanceMermaid()\` on a page with ${enhance.buttons} drawn diagrams | ${ms(enhance.first)} ms |`,
    `| A later scan that finds nothing to do | ${ms(enhance.rescan)} ms |`,
    `| Opening the 150-node flowchart: copy, show and size | ${ms(enhance.open)} ms |`,
    `| Opening it again | ${ms(enhance.reopen)} ms |`,
    '',
    '### Watching the page (`observe: true`)',
    '',
    '| Situation | Scans |',
    '| --- | ---: |',
    `| Mermaid draws ${observer.drawn} diagrams | ${observer.whileDrawing} |`,
    `| ${observer.changes} page changes outside any diagram, each in its own task | ${observer.unrelated} |`,
    '',
    '### Size',
    '',
    '| File | Raw | Gzip | Brotli |',
    '| --- | ---: | ---: | ---: |',
    ...sizes.map(
      ([file, raw, gzip, brotli]) =>
        `| \`${file}\` | ${bytes(raw)} | ${bytes(gzip)} | ${bytes(brotli)} |`,
    ),
    '',
  ].join('\n');

  console.log(report);
  writeFileSync(new URL('results.md', import.meta.url), report);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report);
});
