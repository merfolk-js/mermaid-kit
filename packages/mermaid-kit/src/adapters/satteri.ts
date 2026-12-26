import { fileURLToPath } from 'node:url';
import type {
  Custom,
  MdastContent,
  MdastPluginDefinition,
  MdastPluginEntry,
  MdastPluginInstance,
  MdastVisitorContext,
  PluginFactoryContext,
} from 'satteri';
import { parseFenceMeta, planFence } from '../fence-meta.js';
import type { FencePlan } from '../fence-meta.js';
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

/** Sätteri's `code` node. */
type Code = Parameters<NonNullable<MdastPluginInstance['code']>>[0];

/**
 * The Sätteri Markdown plugin: turns each ```mermaid fence, or a fence in another of `langs`,
 * into the kit's figure. A fence with `code` after its language stays a code block, and with
 * `fences: 'marked'` so does every fence without `diagram`. Registered
 * as a factory so validation can name the file being compiled.
 */
export function satteriMermaid(
  options: AdapterInput | ResolvedAdapterInput = {},
): MdastPluginEntry {
  const o = adapterOptions(options, 'satteriMermaid');
  const { validate, isValid } = o;
  const figure = figureOptions(o);
  const slots = slotsFor(o.sourceView);

  /**
   * The plan for a fence that is to be drawn, whose `meta` is the fence's without `diagram`, or
   * undefined for a fence that is not drawn. One in `langs` that is left as code loses `code` or
   * `diagram` here, so the highlighter does not read it.
   */
  const planToDraw = (node: Readonly<Code>, ctx: MdastVisitorContext): FencePlan | undefined => {
    if (!isDiagramFence(node, o.langs)) return undefined;
    const plan = planFence(node.meta, o.fences);
    if (plan.draw) return plan;
    if (plan.changed) ctx.setField(node, 'meta', plan.meta);
    return undefined;
  };

  const replace = (node: Readonly<Code>, meta: string, ctx: MdastVisitorContext): void => {
    const nodes = buildFigure(node.value, figure, slots, parseFenceMeta(meta));
    ctx.replaceNode(node, nodes as Custom[] as MdastContent[]);
  };

  return ({ fileURL, source }: PluginFactoryContext): MdastPluginDefinition => {
    if (validate === false || isValid === undefined) {
      return {
        name: 'mermaid-kit',
        code(node, ctx) {
          const plan = planToDraw(node, ctx);
          if (plan) replace(node, plan.meta, ctx);
        },
      };
    }
    const file = fileURL ? fileURLToPath(fileURL) : undefined;
    return {
      name: 'mermaid-kit',
      options: { position: true },
      async code(node, ctx) {
        const plan = planToDraw(node, ctx);
        if (!plan) return;
        if (await isValid(node.value)) {
          replace(node, plan.meta, ctx);
          return;
        }
        // It stays a code block, so the highlighter reads its line: without `diagram`.
        if (plan.changed) ctx.setField(node, 'meta', plan.meta);
        reportInvalid(o, { file, compiled: source, line: node.position?.start.line });
      },
    };
  };
}
