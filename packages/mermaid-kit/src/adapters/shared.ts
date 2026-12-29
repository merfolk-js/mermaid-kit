// What the Sätteri, remark and markdown-it adapters share: their options, the figure's slot
// builders and the invalid-fence messages. Imports no Markdown processor, so each adapter's types
// stay free of the others'.
import { readFileSync } from 'node:fs';
import type { FigureNode, FigureOptions, FigureSlots } from '../figure.js';
import { isResolvedWording, resolveCaptions } from '../captions.js';
import type { CaptionOptions, CaptionWording } from '../captions.js';
import { resolveFences } from '../fence-meta.js';
import type { FenceMode } from '../fence-meta.js';
import { resolveLangs } from '../langs.js';
import type { ResolvedOptions } from '../options.js';

/**
 * The `meta` of the `mermaid` fence left in the source view for Expressive Code. The adapters
 * skip fences carrying it, so the copy is not turned into a second figure.
 */
export const SOURCE_COPY_META = 'diagram-source';

/** Where an invalid fence is. Either part is missing when the processor cannot tell. */
export interface InvalidFenceInfo {
  /** The Markdown file's path. */
  file?: string;
  /** The fence's line in that file, counted from 1. */
  line?: number;
}

/** The Markdown plugins' options with every default filled in. */
export type AdapterOptions = FigureOptions & {
  /** The fence languages that become figures. Default: `['mermaid']`. */
  langs: string[];
  /**
   * Which fences in `langs` are drawn. `'all'` (the default): every one but those with the word
   * `code` after the language. `'marked'`: only those with the word `diagram`. A fence that is
   * not drawn stays a code block, and is not checked by `validate`.
   */
  fences: FenceMode;
  /** What to do with a fence that fails `isValid`, or `false` to not check. Default: `false`. */
  validate: ResolvedOptions['validate'];
  /** Asked about each fence when `validate` is on. */
  isValid?: (source: string) => Promise<boolean>;
  /** Called for each fence left as a code block. Defaults to a console warning. */
  onInvalid?: (info: InvalidFenceInfo) => void;
};

/**
 * What `satteriMermaid()` and `remarkMermaid` take: the adapter options, with `captions` in
 * the integration's form (`true`, `false`, or wording per diagram type).
 */
export type AdapterInput = Omit<Partial<AdapterOptions>, 'captions' | 'captionWording'> & {
  /** The caption under each diagram: `false` for none, or an object to word it per diagram type. */
  captions?: boolean | CaptionOptions;
};

/**
 * What the integration passes: `captions` as a boolean and the wording it resolved, as is. A
 * `captionWording` is accepted only if `resolveCaptions` made it.
 */
export type ResolvedAdapterInput = Omit<AdapterInput, 'captions'> & {
  captions: boolean;
  captionWording: CaptionWording;
};

export const DEFAULTS: AdapterOptions = {
  ...resolveCaptions(true),
  lightbox: true,
  sourceView: 'shiki',
  figureClasses: [],
  langs: ['mermaid'],
  fences: 'all',
  validate: false,
};

/** The options with the defaults filled in, and the validator checked. */
export function adapterOptions(
  options: AdapterInput | ResolvedAdapterInput,
  pluginName: string,
): AdapterOptions {
  const { captions, ...rest } = options;
  let wording: Pick<AdapterOptions, 'captions' | 'captionWording'>;
  if ('captionWording' in options) {
    if (!isResolvedWording(options.captionWording) || typeof captions !== 'boolean') {
      throw new Error(
        `mermaid-kit: ${pluginName} takes caption wording as the captions option; ` +
          'captionWording is internal',
      );
    }
    wording = { captions, captionWording: options.captionWording };
  } else {
    wording = resolveCaptions(captions);
  }
  const o: AdapterOptions = { ...DEFAULTS, ...rest, ...wording };
  o.langs = resolveLangs(rest.langs);
  o.fences = resolveFences(rest.fences);
  if (o.validate !== false && o.isValid === undefined) {
    throw new Error(`mermaid-kit: ${pluginName} needs isValid when validate is on`);
  }
  return o;
}

/** The part of the adapter options `buildFigure` reads. */
export function figureOptions(o: AdapterOptions): FigureOptions {
  return {
    captions: o.captions,
    captionWording: o.captionWording,
    lightbox: o.lightbox,
    sourceView: o.sourceView,
    figureClasses: o.figureClasses,
  };
}

/**
 * The diagram source as a leaf node with a `value`. Both processors keep it as it is: Sätteri
 * escapes it and keeps its indentation, and remark-rehype turns it into a hast text node. A
 * `text` node would lose the whitespace around its line breaks, and indentation is syntax in
 * mindmaps.
 */
const sourceLeaf = (source: string): FigureNode => ({ type: 'mermaid-source', value: source });

/** `pre > code`, with `language-mermaid` for Astro's Shiki step to highlight. */
const preCode = (source: string, className: string[]): FigureNode => ({
  type: 'mermaid-pre',
  data: { hName: 'pre', hProperties: {} },
  children: [
    {
      type: 'mermaid-code',
      // An array, as the highlighter reads `className` to find the language.
      data: { hName: 'code', hProperties: className.length > 0 ? { className } : {} },
      children: [sourceLeaf(source)],
    },
  ],
});

export function slotsFor(sourceView: FigureOptions['sourceView']): FigureSlots {
  return {
    diagramSource: sourceLeaf,
    sourceView: (source) => {
      switch (sourceView) {
        case 'expressive-code':
          // A real `code` node: Expressive Code reads the language from a `code` node only.
          // Marked, so the adapter does not turn the copy into a second figure.
          return [{ type: 'code', lang: 'mermaid', meta: SOURCE_COPY_META, value: source }];
        case 'plain':
          return [preCode(source, [])];
        default:
          return [preCode(source, ['language-mermaid'])];
      }
    },
  };
}

/**
 * A diagram fence: a fence in one of `langs` that is not the source view's own copy. The copy is
 * left alone whatever its language. Whether the fence is drawn is then `planFence`'s to say, from
 * the words on its line and the `fences` option.
 */
export const isDiagramFence = (
  node: { lang?: string | null | undefined; meta?: string | null | undefined },
  langs: readonly string[],
): boolean =>
  typeof node.lang === 'string' && langs.includes(node.lang) && node.meta !== SOURCE_COPY_META;

/**
 * The line in the file on disk for a line the processor reported. Astro hands a content
 * collection's Markdown to the processor without its frontmatter, so the processor counts lines
 * from the start of the body. The compiled text is found in the file, and the lines before it
 * are added. Line breaks are compared as LF, so a CRLF file works either way. When the file cannot be read, or the text is not in it as it is, the processor's
 * line is kept. Only called for invalid fences, so the file is read rarely.
 */
function lineInFile(file: string, compiled: string, line: number): number {
  let text: string;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return line;
  }
  // Either may have CRLF line breaks; compare them as LF.
  const lf = (value: string) => value.replace(/\r\n?/g, '\n');
  text = lf(text);
  compiled = lf(compiled);
  const start = compiled ? text.indexOf(compiled) : -1;
  if (start <= 0) return line;
  return line + (text.slice(0, start).match(/\n/g)?.length ?? 0);
}

/** `file:line`, or whichever part is known. */
export function describeFence(info: InvalidFenceInfo): string {
  if (info.file === undefined) return info.line === undefined ? 'a file' : `line ${info.line}`;
  return info.line === undefined ? info.file : `${info.file}:${info.line}`;
}

/** Where the processor found an invalid fence. Either part is missing when it cannot tell. */
export interface FencePlace {
  /** The path of the file being compiled. */
  file?: string | undefined;
  /** The text the processor was given, which may be the file without its frontmatter. */
  compiled: string;
  /** The fence's line in `compiled`. */
  line?: number | undefined;
}

/**
 * Reports a fence that failed validation and stays a code block: throws with
 * `validate.onInvalid: 'error'`, and otherwise calls `onInvalid`, or warns on the console.
 */
export function reportInvalid(
  o: Pick<AdapterOptions, 'validate' | 'onInvalid'>,
  { file, compiled, line }: FencePlace,
): void {
  const info: InvalidFenceInfo = {};
  if (file) info.file = file;
  if (line !== undefined) info.line = file ? lineInFile(file, compiled, line) : line;
  if (o.validate !== false && o.validate.onInvalid === 'error') {
    throw new Error(`mermaid-kit: invalid mermaid diagram in ${describeFence(info)}`);
  }
  (o.onInvalid ?? warnInvalid)(info);
}

/** The default `onInvalid`: a console warning. */
function warnInvalid(info: InvalidFenceInfo): void {
  console.warn(
    `[mermaid-kit] invalid mermaid diagram in ${describeFence(info)}; left as a code block`,
  );
}
