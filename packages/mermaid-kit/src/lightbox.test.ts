// The lightbox library is in this repository but not on npm any more, so the package has to ship
// all of it. These read what `pnpm build` wrote.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const LIBRARY = '@merfolk-js/mermaid-lightbox';

const built = readdirSync(DIST, { recursive: true, encoding: 'utf8' }).filter((file) =>
  /\.(js|d\.ts)$/.test(file),
);
const read = (file: string) => readFileSync(join(DIST, file), 'utf8');
const specifiersIn = (code: string) =>
  [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"\n]+)['"]/g)].map(([, name]) => name!);

describe('the bundled lightbox', () => {
  it('is no dependency of the package', () => {
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(Object.keys(manifest.dependencies)).not.toContain(LIBRARY);
    expect(Object.keys(manifest.peerDependencies)).not.toContain(LIBRARY);
  });

  it('is imported by name in no built file', () => {
    expect(built).toContain('lightbox.js');
    for (const file of built) expect(specifiersIn(read(file)), file).not.toContain(LIBRARY);
    for (const file of built) {
      expect(specifiersIn(read(file)), file).not.toContain(`${LIBRARY}/zoom`);
      expect(specifiersIn(read(file)), file).not.toContain(`${LIBRARY}/source`);
    }
  });

  // Node and TypeScript's `nodenext` resolution both need the extension.
  it('has files that name each other with an extension that is there', () => {
    const files = built.filter((file) => file.startsWith('lightbox'));
    expect(files.length).toBeGreaterThan(2);
    for (const file of files) {
      for (const name of specifiersIn(read(file))) {
        expect(name, file).toMatch(/^\..*\.js$/);
        const target = join(DIST, dirname(file), name);
        expect(
          existsSync(file.endsWith('.d.ts') ? target.replace(/\.js$/, '.d.ts') : target),
          `${file}: ${name}`,
        ).toBe(true);
      }
    }
  });

  it('exports the functions that enlarge things, for a page to call itself', async () => {
    const lightbox = await import(/* @vite-ignore */ join(DIST, 'lightbox.js'));
    expect(Object.keys(lightbox).sort()).toEqual([
      'enhanceImages',
      'enhanceLightbox',
      'enhanceMermaid',
    ]);
  });

  it('exports the source panel on its own, so a page with sourcePanel: false does not load its code', async () => {
    const module = await import(/* @vite-ignore */ join(DIST, 'lightbox-source.js'));
    expect(Object.keys(module)).toEqual(['sourcePanel']);
    expect(read('lightbox/index.js')).not.toContain('mermaid-lightbox-source-panel');
  });

  it.each([
    ['styles.css', true, true],
    ['styles-no-zoom.css', false, true],
    ['styles-no-source-panel.css', true, false],
    ['styles-no-zoom-no-source-panel.css', false, false],
  ])('%s has the rules of zoom: %s, and of the source panel: %s', (file, zoom, sourcePanel) => {
    const css = read(file);
    expect(css).toContain('.mermaid-lightbox-panel {');
    // Not the group: the source panel's rules name it, to make room for it.
    expect(css.includes('.mermaid-lightbox-zoom > button')).toBe(zoom);
    expect(css.includes('.mermaid-lightbox-source-')).toBe(sourcePanel);
  });

  it('exports zoom on its own, so a page with zoom: false does not load its code', async () => {
    const module = await import(/* @vite-ignore */ join(DIST, 'lightbox-zoom.js'));
    expect(Object.keys(module)).toEqual(['zoom']);
    expect(read('lightbox/index.js')).not.toContain('mermaid-lightbox-zoom');
  });
});
