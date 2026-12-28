import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { figureHtml, page, pageScripts, parse, PLAIN_SITES } from './fixtures.js';

interface Manifest {
  dependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
}

const manifestOf = (dir: string): Manifest =>
  JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as Manifest;

/** The folder `name` resolves to for code in `from`, as Node looks it up. */
function resolvePackage(name: string, from: string): string | undefined {
  for (let dir = realpathSync(from); ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(candidate)) return realpathSync(candidate);
    if (dir === dirname(dir)) return undefined;
  }
}

/**
 * The names of every package a site in `dir` installs: its dependencies, theirs, and the peers they
 * require. Read from the manifests, because the kit is a workspace link here, and its folder also
 * holds its dev dependencies, other Markdown processors among them, which no site gets.
 */
function installedTree(dir: string, names = new Set<string>(), seen = new Set<string>()) {
  if (seen.has(dir)) return names;
  seen.add(dir);
  const manifest = manifestOf(dir);
  const peers = Object.keys(manifest.peerDependencies ?? {}).filter(
    (name) => !manifest.peerDependenciesMeta?.[name]?.optional,
  );
  for (const name of [
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {}),
    ...peers,
  ]) {
    names.add(name);
    // Missing: an optional dependency for another platform.
    const target = resolvePackage(name, dir);
    if (target) installedTree(target, names, seen);
  }
  return names;
}

describe.each(PLAIN_SITES)('$name, a site without Astro', (site) => {
  it('installs no Astro package, and no other Markdown processor', () => {
    const names = [...installedTree(site.dir)];
    // Guards the walk: it reached the kit's own dependencies.
    expect(names).toEqual(expect.arrayContaining([site.processor, '@mermaid-js/layout-elk']));
    expect(
      names.filter((name) => /^(astro$|astro-|@astrojs\/|@merfolk-js\/astro-)/.test(name)),
    ).toEqual([]);
    const processors = PLAIN_SITES.map(({ processor }) => processor as string);
    expect(names.filter((name) => processors.includes(name))).toEqual([site.processor]);
  });

  it('has the full figure markup', () => {
    const doc = parse(page(site, 'flowchart'));
    const source = 'flowchart LR\n  A[Start] --> B{Ready?}\n  B -->|Yes| C[Ship]\n  B -->|No| A';
    const pre = doc.querySelector('div.mermaid-figure > pre.mermaid')!;
    expect(pre.getAttribute('data-diagram')).toBe(source);
    expect(pre.getAttribute('data-name')).toBe('Flowchart');
    expect(pre.textContent).toBe(source);

    const figure = pre.parentElement!;
    expect(figure.querySelector(':scope > button.mermaid-enlarge')).not.toBeNull();
    const view = figure.querySelector(':scope > div.mermaid-source')!;
    expect(view.hasAttribute('hidden')).toBe(true);
    expect(view.textContent).toBe(source);
    expect(figure.nextElementSibling!.matches('p.mermaid-caption')).toBe(true);
    expect(figure.nextElementSibling!.textContent).toBe('A Mermaid flowchart');
  });

  it('has a caption written on the fence', () => {
    const doc = parse(page(site, 'written-caption'));
    expect(figureHtml(doc.body)).toContain('mermaid-caption-text');
    expect(doc.querySelector('p.mermaid-caption')!.textContent).toBe(
      'A Mermaid flowchart: Login flow',
    );
  });

  it('leaves a fence with code a code block, and draws a fence with diagram', () => {
    const doc = parse(page(site, 'fence-flags'));
    const drawn = [...doc.querySelectorAll('div.mermaid-figure > pre.mermaid')];
    expect(drawn.map((pre) => pre.textContent)).toEqual(['flowchart LR\n  Marked --> Drawn']);
    expect(doc.querySelector('p.mermaid-caption')!.textContent).toBe(
      'A Mermaid flowchart: Marked fence',
    );
    const blocks = [...doc.querySelectorAll('main > pre')];
    expect(blocks.map((pre) => pre.innerHTML)).toEqual([
      '<code class="language-mermaid">flowchart LR\n  Shown --&gt; AsCode\n</code>',
    ]);
  });

  it('links the stylesheet, the palette and a script that loads Mermaid on demand', () => {
    const doc = parse(page(site, 'flowchart'));
    expect(doc.querySelector('style')!.textContent).toMatch(
      /^:root\{--mermaid-page:.*\}html\.dark\{--mermaid-page:/,
    );
    const href = doc.querySelector('link[rel="stylesheet"]')!.getAttribute('href')!;
    const css = readFileSync(join(site.dir, 'dist', href), 'utf8');
    expect(css).toContain('.mermaid-figure');

    const scripts = pageScripts(join(site.dir, 'dist'), doc).join('\n');
    expect(scripts).toContain('html.dark');
    // Mermaid is over 400 kB; what loads with the page is the kit's runtime alone.
    expect(scripts.length).toBeLessThan(50_000);
  });
});
