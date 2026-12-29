import { parseFenceMeta, planFence } from '../fence-meta.js';
import { figureHtml } from '../figure-html.js';
import { buildFigure } from '../figure.js';
import type { FigureNode, FigureSlots } from '../figure.js';
import { adapterOptions, figureOptions, isDiagramFence, slotsFor } from './shared.js';
import type { AdapterInput } from './shared.js';

/** What `markdownItMermaid` takes. */
export type MarkdownItMermaidOptions = Pick<
  AdapterInput,
  'captions' | 'lightbox' | 'figureClasses' | 'langs' | 'fences'
> & {
  /**
   * The source view behind the lightbox's </> button. `'highlight'` (the default) is what the
   * site's own `highlight` function gives for `mermaid`, if that is a `<pre>`, else
   * `pre > code.language-mermaid`. `'plain'` is `pre > code`. `false` leaves it out.
   */
  sourceView?: 'highlight' | 'plain' | false;
  /**
   * Extra attributes for the figure's `div` and the caption's `p`, such as `{ 'v-pre': '' }`. For
   * classes, use `figureClasses`.
   */
  attributes?: Record<string, string>;
};

/** markdown-it's `RenderRule`, written out as `MarkdownItInstance` is. */
type FenceRule = (
  // `any`, so a rule typed with markdown-it's own `Token`, `Options` and `Renderer` fits.
  tokens: any[],
  idx: number,
  options: any,
  env: any,
  self: any,
) => string;

/**
 * The parts of a `MarkdownIt` instance the plugin uses, written out so the published types need
 * no `@types/markdown-it`: markdown-it has its own types only from version 15.
 */
export interface MarkdownItInstance {
  /** The instance's options. The source view uses `highlight`. */
  options: {
    highlight?: ((source: string, lang: string, attrs: string) => string) | null | undefined;
  };
  /** The rules that turn tokens into HTML. The plugin replaces `fence`. */
  renderer: { rules: { fence?: FenceRule | undefined } };
  /** markdown-it's helpers. `unescapeAll` resolves the backslashes and entities in a fence's info. */
  utils: { unescapeAll(text: string): string };
}

/**
 * The markdown-it plugin, for `md.use(markdownItMermaid, options)`: turns each ```mermaid fence,
 * or a fence in another of `langs`, into the kit's figure. Every other fence goes to the rule that
 * was there before, and so does a fence with `code` after its language and, with
 * `fences: 'marked'`, one without `diagram`. There is no `validate`: markdown-it renders
 * synchronously, and the check is async.
 */
export function markdownItMermaid(
  md: MarkdownItInstance,
  options: MarkdownItMermaidOptions = {},
): void {
  const { sourceView = 'highlight', attributes, ...shared } = options;
  if ('validate' in shared && shared.validate !== undefined) {
    throw new Error(
      'mermaid-kit: markdownItMermaid does not support validate: markdown-it rendering is ' +
        'synchronous, and checking a diagram is not',
    );
  }
  const o = adapterOptions(
    { ...shared, sourceView: sourceView === 'highlight' ? 'shiki' : sourceView },
    'markdownItMermaid',
  );
  const figure = figureOptions(o);
  // 'shiki' is the fallback: `pre > code.language-mermaid`.
  const slots = slotsFor(o.sourceView);
  const highlighted: FigureSlots = {
    ...slots,
    sourceView: (source) => {
      // Read here, not when the plugin is added: a site may set its highlighter later.
      const html = md.options.highlight?.(source, 'mermaid', '');
      return typeof html === 'string' && html.startsWith('<pre')
        ? [{ type: 'mermaid-html', value: html }]
        : slots.sourceView(source);
    },
  };

  // markdown-it always has a fence rule: its own, unless a plugin wrapped or replaced it.
  const previous = md.renderer.rules.fence!;
  md.renderer.rules.fence = (tokens, idx, ...rest) => {
    const token = tokens[idx] as { info: string; content: string };
    // Split before the escapes and character references are read, as remark does.
    const [, lang, meta] = /^(\S*)\s*([^]*)$/.exec(token.info.trim())!;
    const node = { lang: md.utils.unescapeAll(lang!), meta: md.utils.unescapeAll(meta!) };
    if (!isDiagramFence(node, o.langs)) return previous(tokens, idx, ...rest);
    const plan = planFence(node.meta, o.fences);
    if (!plan.draw) {
      if (!plan.changed) return previous(tokens, idx, ...rest);
      // Left as code. The rule before, and the highlighter behind it, read the fence's line
      // without `code` or `diagram`. Only for this call: a token rendered twice is planned twice.
      const info = token.info;
      // The words were read from the decoded line, as the other plugins read it. The line as
      // written, without them, is what goes back when it says the same once decoded. It does not
      // when a word was written with an entity or an escape (`c&#111;de`), or when decoding
      // changed where a quoted string ends. Then the decoded line goes back, escaped for the rule
      // before, which decodes it again.
      let kept = plan.meta.replace(/[\\&]/g, (char) => (char === '&' ? '&amp;' : '\\\\'));
      try {
        const written = planFence(meta!, o.fences).meta;
        if (md.utils.unescapeAll(written) === plan.meta) kept = written;
      } catch {
        // The line as written reads as having both words, and the decoded one does not.
      }
      token.info = kept ? `${lang} ${kept}` : lang!;
      try {
        return previous(tokens, idx, ...rest);
      } finally {
        token.info = info;
      }
    }
    const nodes = buildFigure(
      // The line break before the closing fence is not part of the diagram.
      token.content.replace(/\n$/, ''),
      figure,
      sourceView === 'highlight' ? highlighted : slots,
      parseFenceMeta(plan.meta),
    );
    // The figure and its caption are the only top-level nodes.
    return `${figureHtml(nodes.map((n) => withAttributes(n, attributes)))}\n`;
  };
}

function withAttributes(node: FigureNode, attributes: Record<string, string> = {}): FigureNode {
  const data = node.data as { hProperties: Record<string, unknown> };
  return { ...node, data: { ...data, hProperties: { ...data.hProperties, ...attributes } } };
}
