import type { Code, Parent, Root } from 'mdast';
import { parseFenceMeta, planFence } from '../fence-meta.js';
import type { FenceMode } from '../fence-meta.js';
import { buildFigure } from '../figure.js';
import {
  adapterOptions,
  figureOptions,
  isDiagramFence,
  reportInvalid,
  slotsFor,
} from './shared.js';
import type { AdapterInput, ResolvedAdapterInput } from './shared.js';

export { SOURCE_COPY_META } from './shared.js';
export type { AdapterInput, AdapterOptions, InvalidFenceInfo } from './shared.js';

/**
 * The transformer `remarkMermaid` returns: unified's `Transformer<Root>` in the parts the
 * plugin uses, written out so the published types need no `unified` or `vfile`.
 */
export type RemarkMermaidTransformer = (
  tree: Root,
  file: { path?: string; value?: unknown },
  ...rest: unknown[]
) => Promise<void>;

interface Fence {
  parent: Parent;
  code: Code;
  /** The fence's meta without `diagram`. */
  meta: string;
  /** Whether the fence had the word, so `meta` differs from its own. */
  changed: boolean;
}

/**
 * Every fence under `node` that is to be drawn, with the parent that holds it, in document
 * order. A fence in `langs` that is left as code loses its `code` or `diagram` word here, so the
 * highlighter does not read it.
 */
function collect(
  node: Root | Parent,
  o: { langs: readonly string[]; fences: FenceMode },
  found: Fence[] = [],
): Fence[] {
  for (const child of node.children) {
    if (child.type === 'code') {
      if (!isDiagramFence(child, o.langs)) continue;
      const plan = planFence(child.meta, o.fences);
      if (plan.draw) {
        found.push({ parent: node, code: child, meta: plan.meta, changed: plan.changed });
      } else if (plan.changed) child.meta = plan.meta || null;
    } else if ('children' in child) {
      collect(child as Parent, o, found);
    }
  }
  return found;
}

/**
 * The remark plugin: turns each ```mermaid fence, or a fence in another of `langs`, into the
 * kit's figure. A fence with `code` after its language stays a code block, and with
 * `fences: 'marked'` so does every fence without `diagram`. The transformer is
 * async, to ask `isValid` about each fence when `validate` is on.
 */
export function remarkMermaid(
  options: AdapterInput | ResolvedAdapterInput = {},
): RemarkMermaidTransformer {
  const o = adapterOptions(options, 'remarkMermaid');
  const { validate, isValid } = o;
  const figure = figureOptions(o);

  return async (tree, file) => {
    const found = collect(tree, o);
    const keep: boolean[] = [];
    // One at a time: each check can load mermaid.js's parser for the diagram's type.
    for (const { code, meta, changed } of found) {
      if (validate === false || isValid === undefined || (await isValid(code.value))) {
        keep.push(true);
        continue;
      }
      keep.push(false);
      // It stays a code block, so the highlighter reads its line: without `diagram`.
      if (changed) code.meta = meta || null;
      reportInvalid(o, {
        file: file.path,
        compiled: String(file.value ?? ''),
        line: code.position?.start.line,
      });
    }
    // Last first, so a replacement never moves a node still to be handled.
    for (let i = found.length - 1; i >= 0; i--) {
      if (!keep[i]) continue;
      const { parent, code, meta } = found[i]!;
      const nodes = buildFigure(code.value, figure, slotsFor(o.sourceView), parseFenceMeta(meta));
      parent.children.splice(parent.children.indexOf(code), 1, ...(nodes as never[]));
    }
  };
}
