// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import postcss from 'postcss';
import { describe, expect, it } from 'vitest';
import { buildStyles, buildStylesNoLightbox } from '../scripts/build-styles.mjs';
import { markdownItMermaid } from './adapters/markdown-it.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Each selector of each rule, with what the rule sets. */
function rulesOf(css: string): { selector: string; sets: string[] }[] {
  const found: { selector: string; sets: string[] }[] = [];
  postcss.parse(css).walkRules((rule) => {
    // Not a step of an animation, such as `35%`.
    if (rule.parent?.type === 'atrule' && 'name' in rule.parent && rule.parent.name === 'keyframes')
      return;
    const sets = rule.nodes.filter((node) => node.type === 'decl').map(String);
    for (const selector of rule.selectors) {
      found.push({ selector: selector.replace(/\s+/g, ' '), sets });
    }
  });
  return found;
}

/** Figures as a page has them once they are drawn: each caption, side and width a fence can set. */
function page(): Document {
  const fences = [
    '',
    'caption="See `a` and *b* on [c](/c)"',
    'align="left"',
    'width="9" align="right"',
  ];
  document.body.innerHTML = [true, false]
    .map((captions) =>
      new MarkdownIt()
        .use(markdownItMermaid, { lightbox: false, captions })
        .render(
          fences.map((meta) => `~~~mermaid ${meta}\nflowchart LR\n  A --> B\n~~~`).join('\n\n'),
        ),
    )
    .join('');
  for (const pre of document.querySelectorAll('pre.mermaid')) {
    pre.innerHTML =
      '<svg><text class="cluster-label">Group</text><g class="cluster-label"><text>Column</text></g>' +
      '<text class="messageText">Hello</text><g class="edge-step-badge"><text>1</text></g></svg>';
  }
  return document;
}

/** Whether a selector finds anything on the page, in any state (`:hover`) and part (`::before`). */
const matches = (doc: Document, selector: string): boolean =>
  doc.querySelector(
    selector
      .replace(/::[\w-]+/g, '')
      .replace(/:(?:hover|focus-visible)\b/g, ':not(.none)')
      // happy-dom has no `~` here. The Enlarge button comes right after the diagram.
      .replace(':has(~ ', ':has(+ '),
  ) !== null;

// What a site with `lightbox: false` loads.
describe('the built stylesheet without the lightbox', () => {
  const css = buildStylesNoLightbox();
  const full = rulesOf(buildStyles());
  const small = rulesOf(css);

  it('is what dist/styles-no-lightbox.css holds, and what the package exports', () => {
    expect(readFileSync(join(ROOT, 'dist', 'styles-no-lightbox.css'), 'utf8')).toBe(css);
    const manifest = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(manifest.exports['./styles-no-lightbox.css']).toBe('./dist/styles-no-lightbox.css');
  });

  it('has no @import, and no rule for the lightbox, its buttons or the source view', () => {
    expect(css).not.toMatch(/@import\b/);
    expect(css).not.toContain('@keyframes mermaid-lightbox');
    expect(small.map(({ selector }) => selector).join('\n')).not.toMatch(
      /mermaid-(?:lightbox|enlarge|source)/,
    );
  });

  it('has every rule that reaches a figure without the lightbox, in the same order', () => {
    const doc = page();
    const reach = (rules: typeof full) =>
      rules
        .filter(({ selector }) => matches(doc, selector))
        // The rules for the inside of a drawing also name its enlarged copy.
        .map((rule) => ({
          ...rule,
          selector: rule.selector.replace(', .mermaid-lightbox-inner)', ')'),
          sets: rule.sets.filter((set) => !set.startsWith('--mermaid-lightbox-')),
        }));
    expect(reach(small)).toEqual(reach(full));
    // The space around a figure is the lightbox's own rule.
    expect(reach(small)[0]!.selector).toBe('.mermaid-figure');
    expect(reach(small)[0]!.sets.join()).toContain('padding-block: var(--mermaid-lightbox-gutter');
  });

  it('has no rule that reaches nothing on that page', () => {
    const doc = page();
    expect(small.filter(({ selector }) => !matches(doc, selector))).toEqual([]);
  });
});
