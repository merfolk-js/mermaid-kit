import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mermaid from 'mermaid';
import postcss, { type Rule } from 'postcss';
import { describe, expect, it } from 'vitest';
import { BROWSER_TARGETS, buildStyles } from '../scripts/build-styles.mjs';
import { resolveMermaidConfig } from './options.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// The stylesheet the package exports is built (`pnpm build`) with mermaid-lightbox's inlined, so
// a site's own CSS pipeline never resolves a bare `@import` from the site's folders.
describe('the built stylesheet', () => {
  const { css, version } = buildStyles();

  it('has no @import', () => {
    expect(css).not.toMatch(/@import\b/);
  });

  it("holds mermaid-lightbox's rules first, then the kit's", () => {
    const lightbox = css.indexOf('.mermaid-lightbox-image');
    const kit = css.indexOf('pre.mermaid {');
    expect(lightbox).toBeGreaterThan(-1);
    expect(kit).toBeGreaterThan(lightbox);
    expect(css).toContain(':where(.mermaid-caption code)');
  });

  it('names the inlined mermaid-lightbox version, the one the kit depends on', () => {
    expect(version).toMatch(/^0\.10\.\d+$/);
    expect(css.split('\n')[0]).toContain(`mermaid-lightbox ${version}`);
  });

  it('is what dist/styles.css holds, and what the package exports', () => {
    expect(readFileSync(join(ROOT, 'dist', 'styles.css'), 'utf8')).toBe(css);
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(manifest.exports['./styles.css']).toBe('./dist/styles.css');
  });
});

// A site that lets the kit inject the stylesheet does not prefix it, so the built file does.
describe("the built stylesheet's vendor prefixes", () => {
  const root = postcss.parse(buildStyles().css);

  it('gives every mask a -webkit-mask with the same value, just before it', () => {
    const masks: string[] = [];
    root.walkDecls('mask', (decl) => {
      const before = decl.prev();
      expect(before?.type === 'decl' && before.prop, decl.parent?.toString()).toBe('-webkit-mask');
      expect(before?.type === 'decl' && before.value).toBe(decl.value);
      masks.push(decl.value);
    });
    // The source toggle, Enlarge and the dialog's close button.
    expect(masks).toHaveLength(3);
  });

  it('adds only prefixed declarations, to the whole stylesheet', () => {
    const declarations = (css: string) => {
      const found: string[] = [];
      postcss.parse(css).walkDecls((decl) => {
        if (!decl.prop.startsWith('-')) found.push(`${decl.prop}: ${decl.value}`);
      });
      return found;
    };
    const { css, unprefixed } = buildStyles();
    expect(unprefixed).not.toContain('-webkit-');
    expect(declarations(css)).toEqual(declarations(unprefixed));
  });

  it('leaves the :has() fallback at-rule as written', () => {
    expect(buildStyles().css).toContain('@supports not selector(:has(*)) {');
  });

  it('targets the browsers the README states', () => {
    expect(BROWSER_TARGETS).toEqual([
      'chrome >= 107',
      'edge >= 107',
      'firefox >= 104',
      'safari >= 15.4',
      'ios_saf >= 15.4',
    ]);
    const readme = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/\s+/g, ' ');
    expect(readme).toContain('Chrome and Edge 107, Firefox 104 and Safari 15.4');
  });
});

// Firefox before 121 has no :has() and drops any rule that uses it. Each such rule needs its
// declarations again in the `@supports not selector(:has(*))` block, on the same selector without
// the :has(), so those browsers keep the look sites had before :has().
describe(':has() in src/styles.css', () => {
  const root = postcss.parse(readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8'));
  /** A rule's declarations as property, value and importance, whatever its formatting. */
  const body = (rule: Rule) => {
    const declarations: [string, string, boolean][] = [];
    rule.walkDecls((decl) => void declarations.push([decl.prop, decl.value, !!decl.important]));
    return declarations;
  };
  const flat = (selector: string) => selector.replace(/\s+/g, ' ').trim();

  const fallbacks = new Map<string, ReturnType<typeof body>>();
  root.walkAtRules('supports', (atRule) => {
    if (atRule.params !== 'not selector(:has(*))') return;
    atRule.walkRules((rule) => void fallbacks.set(flat(rule.selector), body(rule)));
  });
  const hasRules: Rule[] = [];
  root.walkRules((rule) => {
    if (rule.selector.includes(':has(')) hasRules.push(rule);
  });

  it('is only used in rules that have a fallback without it', () => {
    expect(hasRules.length).toBeGreaterThan(0);
    for (const rule of hasRules) {
      // No :has() selector here nests brackets, so the first `)` closes it.
      const selector = flat(rule.selector.replace(/:has\([^)]*\)/g, ''));
      expect(selector, `${rule.selector} is not a plain :has() rule`).not.toMatch(/:has|,/);
      expect(fallbacks.get(selector), `no fallback for ${rule.selector}`).toEqual(body(rule));
    }
  });

  it('has no fallback left over from a rule that is gone', () => {
    expect(fallbacks.size).toBe(hasRules.length);
    for (const selector of fallbacks.keys()) expect(selector).not.toContain(':has(');
  });
});

// With `flowchart.stepNumbers` on, Mermaid draws each step's number in a badge on its edge, in
// its `background` colour. The kit sets that to transparent, so the stylesheet gives the badge
// the surface behind the diagram instead. Mermaid reads the colour through a custom property of
// its own, so these tests draw the badges to learn its name.
describe('step badge numbers in src/styles.css', () => {
  // Step 1's edge has the line colour. Step 2's has a stroke of its own, so Mermaid picks an ink
  // for its number to suit that stroke.
  const STEPS = `flowchart LR
  A e1@--> B
  B e2@--> C
  e1@{ step: 1 }
  e2@{ step: 2 }
  linkStyle 1 stroke:#ffd43b`;

  /** The drawing's root style, and the `fill` of each badge's number in step order. */
  async function draw(mode: 'light' | 'dark') {
    mermaid.initialize(
      resolveMermaidConfig({ mermaidConfig: { flowchart: { stepNumbers: true } } }, mode),
    );
    const { svg } = await mermaid.render(`steps-${mode}`, STEPS);
    const numbers = svg.matchAll(/<g class="edge-step-badge"[^>]*>.*?<text[^>]*\sfill="([^"]*)"/g);
    return {
      rootStyle: /<svg[^>]*\sstyle="([^"]*)"/.exec(svg)?.[1] ?? '',
      fills: [...numbers].map((match) => match[1]!),
    };
  }

  const rules: Rule[] = [];
  postcss.parse(readFileSync(join(ROOT, 'src', 'styles.css'), 'utf8')).walkRules((rule) => {
    if (rule.selector.includes('.edge-step-badge')) rules.push(rule);
  });
  const declarations = () => rules.flatMap((rule) => rule.nodes).map((node) => node.toString());

  it.each(['light', 'dark'] as const)(
    'sets the variable Mermaid paints a %s number with, which the kit leaves transparent',
    async (mode) => {
      const { rootStyle, fills } = await draw(mode);
      const [, property] = /^var\((--[\w-]+)\)$/.exec(fills[0]!) ?? [];
      expect(property, `step 1's number is filled with ${fills[0]}`).toBeDefined();
      expect(rootStyle).toContain(`${property}:var(--mermaid-background,transparent)`);
      expect(declarations()).toEqual([`${property}: var(--diagram-surface)`]);
    },
  );

  it.each(['light', 'dark'] as const)(
    "leaves a %s number on an edge with its own stroke in Mermaid's ink",
    async (mode) => {
      const { fills } = await draw(mode);
      expect(fills).toHaveLength(2);
      expect(fills[1]).not.toBe(fills[0]);
      // No `fill` of the stylesheet's own, which would repaint this number too.
      expect(declarations().join()).not.toMatch(/\bfill\b/);
    },
  );

  it('covers the diagram on the page and its copy in the lightbox', () => {
    expect(rules.map((rule) => rule.selector.replace(/\s+/g, ' '))).toEqual([
      ":is(pre.mermaid:where(:not([data-palette='mermaid'])), .mermaid-lightbox-inner) " +
        ":where(svg:not([data-palette='mermaid'], [data-palette='mermaid'] *)) .edge-step-badge",
    ]);
  });
});
