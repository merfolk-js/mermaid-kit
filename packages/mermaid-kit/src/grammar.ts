// Shiki's Mermaid grammar with the diagram types it leaves as plain text.
//
// The bundled grammar has a rule per diagram type and none for `timeline`,
// `kanban`, `block`, `packet`, `sankey`, `radar`, `treemap`, `C4Context` and
// most types Mermaid has added since, so a diagram of one of those gets no
// color at all. This adds a rule for `timeline` and one looser rule for any
// type without a rule of its own, including types Mermaid adds later.
// The site's highlighter config registers the result as `mermaid`, in place of
// the bundled grammar.
import type { LanguageRegistration } from 'shiki';
import bundled from 'shiki/langs/mermaid.mjs';

const KEYWORD = 'keyword.control.mermaid';

/** Every rule in the bundled grammar ends here: at a closing Markdown fence, or never. */
const END = '(^|\\G)(?=\\s*[:`~]{3,}\\s*$)';

const comment = { match: '%%.*', name: 'comment' };

/** `title My title` and `section Name`: a keyword, then text to the end of the line. */
const headingLine = (words: string) => ({
  match: `^\\s*(${words})\\b[ \\t]*(.*)$`,
  captures: { 1: { name: KEYWORD }, 2: { name: 'string' } },
});

const timeline = {
  begin: '^\\s*(timeline)\\b(?:[ \\t]+(LR|TD))?',
  beginCaptures: { 1: { name: KEYWORD }, 2: { name: 'entity.name.function.mermaid' } },
  end: END,
  patterns: [
    comment,
    headingLine('title|section'),
    // `1969 : Moon landing : Woodstock`: a time period, then its events. A line
    // that starts with a colon adds events to the period above.
    {
      begin: '^\\s*([^:\\s][^:]*?)?\\s*(:)',
      beginCaptures: { 1: { name: 'variable' }, 2: { name: KEYWORD } },
      end: '$',
      patterns: [
        { match: ':', name: KEYWORD },
        { match: '[^:\\n]+', name: 'string' },
      ],
    },
  ],
};

/**
 * For any type with no rule of its own: enough to tell keywords, labels and
 * numbers apart. It's last, so a type with a rule never reaches it. The opening
 * word can't be followed by a colon, which keeps `title: My diagram` in a front
 * matter block from being taken for a diagram type.
 */
const otherTypes = {
  begin: '^\\s*([A-Za-z][\\w-]*)(?=[\\s;]|$)(?!\\s*:)',
  beginCaptures: { 1: { name: KEYWORD } },
  end: END,
  patterns: [
    comment,
    headingLine('title'),
    { match: '"[^"\\n]*"', name: 'string' },
    // A label in square brackets, as on a kanban column or card: `todo[To do]`.
    {
      match: '(\\[)([^\\[\\]"\\n]+)(\\])',
      captures: { 1: { name: KEYWORD }, 2: { name: 'string' }, 3: { name: KEYWORD } },
    },
    {
      match: '(?<![\\w.])[-+]?\\d+(?:\\.\\d+)?(?![\\w.])',
      name: 'constant.numeric.decimal.mermaid',
    },
    { match: '<?-+>|[-=.]+>|[\\[\\](){}:,@]', name: KEYWORD },
    { match: '^\\s*([\\w-]+)(?=\\s*[\\[({@])', captures: { 1: { name: 'variable' } } },
  ],
};

const [grammar] = bundled as unknown as [LanguageRegistration];
type Repository = NonNullable<LanguageRegistration['repository']>;
const { $vscodeTextmateLocation: _location, ...repository } = (grammar.repository ??
  {}) as Repository & {
  $vscodeTextmateLocation?: unknown;
};
const mermaid = repository.mermaid ?? {};

/**
 * The TextMate grammar for Mermaid, for Shiki: Shiki's own, with the diagram types it leaves out.
 * Register it as a language to highlight Mermaid source.
 */
export const mermaidGrammar: LanguageRegistration = {
  ...grammar,
  repository: {
    ...repository,
    mermaid: {
      ...mermaid,
      patterns: [...(mermaid.patterns ?? []), timeline, otherTypes],
    },
  },
};

const FENCE = 'punctuation.definition.markdown';

/**
 * A grammar injection: a `mermaid` fence shown inside a Markdown or MDX code block is highlighted
 * as Mermaid. Shiki's Markdown grammar highlights nested fences only for the languages it lists,
 * and Mermaid is not one of them, so without this the diagram source in an example comes out in
 * one colour. Register it after `mermaidGrammar`, which it includes. The kit does so itself on a
 * Shiki site; an Expressive Code site names both in its own `shiki.langs`.
 */
export const mermaidInMarkdown: LanguageRegistration = {
  name: 'mermaid-in-markdown',
  scopeName: 'markdown.mermaid-fence.injection',
  injectTo: ['text.html.markdown', 'source.mdx'],
  // `L:` puts the rule ahead of Markdown's own plain fenced block.
  injectionSelector: 'L:text.html.markdown, L:source.mdx',
  embeddedLangs: ['mermaid'],
  repository: {},
  patterns: [
    {
      name: 'markup.fenced_code.block.markdown',
      // An opening fence of backticks or tildes with the `mermaid` language, to the closing
      // fence of the same kind and at least the same length.
      begin: '(^|\\G)(\\s*)(`{3,}|~{3,})\\s*(?i:(mermaid)(\\s+[^`~]*)?$)',
      beginCaptures: {
        3: { name: FENCE },
        4: { name: 'fenced_code.block.language.markdown' },
        5: { name: 'fenced_code.block.language.attributes.markdown' },
      },
      end: '(^|\\G)(\\2|\\s{0,3})(\\3)\\s*$',
      endCaptures: { 3: { name: FENCE } },
      patterns: [
        {
          begin: '(^|\\G)(\\s*)(.*)',
          while: '(^|\\G)(?!\\s*([`~]{3,})\\s*$)',
          contentName: 'meta.embedded.block.mermaid',
          // The scope name of the Mermaid grammar above.
          patterns: [{ include: grammar.scopeName }],
        },
      ],
    },
  ],
};
