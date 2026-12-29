// The `captions` option: on or off, and the wording of the generated captions per diagram
// type. Resolved once, in option resolving, into a plain table the adapters, the component and
// the feed helper all read (the component and the feed through the build-state file). Imports
// nothing from Node: options.ts is browser-safe.
import { BUILT_IN_TYPES, SYNTAX_REFERENCE_URL, articleFor, typeKey } from './diagram-meta.js';
import type { CaptionType, CaptionTypes } from './diagram-meta.js';

/** A site's wording for one diagram type, keyed by the diagram's first keyword. */
export interface CaptionTypeOptions {
  /**
   * Spoken name: the Enlarge button's label and the feed's alt text, e.g. "task board".
   * Required for a new keyword; for a built-in one it keeps the kit's when left out.
   */
  label?: string;
  /** Caption words before the keyword, e.g. "user ". */
  before?: string;
  /** Caption words after the keyword, e.g. " board". */
  after?: string;
  /**
   * The caption's "A" or "An" with `mermaid: false`. Chosen from the words before the keyword, or
   * the keyword. With "Mermaid" in the caption it is always "A".
   */
  article?: 'A' | 'An';
  /** "A" or "An" before `label` in the feed's alt and link text. Chosen from the label. */
  labelArticle?: 'A' | 'An';
  /** The caption's link. Default: the kit's link for a built-in type, else Mermaid's syntax reference. */
  docUrl?: string;
}

/** The object form of the `captions` option. */
export interface CaptionOptions {
  /** The word "Mermaid" before the type: "A Mermaid flowchart". Default true. */
  mermaid?: boolean;
  /**
   * Add a diagram type, or reword one. Keyed by the diagram's first keyword, matched as the
   * built-in table matches it: case-insensitive, and only the part before the first `-`
   * (`xychart-beta` and `xychart` are one key; `my-chart` is `my`).
   */
  types?: Record<string, CaptionTypeOptions>;
  /**
   * Where the generated type caption ("A Mermaid flowchart") shows. `'always'` (the default):
   * under every diagram, beside the author's caption where one is written. `'unless-written'`:
   * only under a diagram without a written caption. `'never'`: only written captions show.
   */
  generated?: CaptionGenerated;
  /** Which part comes first when a diagram has both. Default `'generated-first'`. */
  order?: CaptionOrder;
  /**
   * The text between the two parts. Default `': '`, or `'. '` with `order: 'written-first'`.
   * After a written caption that ends in punctuation, a separator's own leading punctuation is
   * dropped: "Done! A Mermaid flowchart".
   */
  separator?: string;
}

/** When the generated type caption shows: see `CaptionOptions.generated`. */
export type CaptionGenerated = 'always' | 'unless-written' | 'never';
/** Which part of a caption comes first, the author's or the generated one. */
export type CaptionOrder = 'written-first' | 'generated-first';

/** The resolved wording: plain data, carried in the build-state file. */
export interface CaptionWording {
  mermaid: boolean;
  types: CaptionTypes;
  generated: CaptionGenerated;
  order: CaptionOrder;
  separator: string;
}

/** How a written caption and the generated one share the line, until a site says otherwise. */
const LAYOUT = { generated: 'always', order: 'generated-first', separator: ': ' } as const;
/** The default separator after a written caption that comes first: the type starts a sentence. */
const WRITTEN_FIRST_SEPARATOR = '. ';
const GENERATED: readonly string[] = ['always', 'unless-written', 'never'];
const ORDER: readonly string[] = ['written-first', 'generated-first'];

/**
 * The separator after `written`, the author's caption as plain text: as given, or without its
 * leading punctuation mark when the caption already ends in one.
 */
export function separatorAfter(written: string, separator: string): string {
  return /[.!?:;,]\s*$/.test(written) && /^[.!?:;,]/.test(separator)
    ? separator.slice(1)
    : separator;
}

const FIELDS = ['label', 'before', 'after', 'article', 'labelArticle', 'docUrl'] as const;
const FIELD_NAMES: ReadonlySet<string> = new Set(FIELDS);

/**
 * Wordings `resolveCaptions` made. The integration hands one to the adapters as is; the adapters
 * accept a `captionWording` only from this set, so its internal fields never come from a site.
 */
const RESOLVED = new WeakSet<CaptionWording>();

/** Whether `value` is a wording `resolveCaptions` returned. */
export function isResolvedWording(value: unknown): value is CaptionWording {
  return typeof value === 'object' && value !== null && RESOLVED.has(value as CaptionWording);
}

function fail(message: string): never {
  throw new Error(`mermaid-kit: captions${message}`);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isHttpUrl(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol } = new URL(value);
  return protocol === 'http:' || protocol === 'https:';
}

/** One entry merged over the built-in one for its key, if any. */
function resolveType(key: string, name: string, given: unknown): CaptionType {
  const where = `.types.${name}`;
  if (!isObject(given)) fail(`${where} must be an object`);
  for (const field of Object.keys(given)) {
    if (!FIELD_NAMES.has(field)) fail(`${where}.${field} is not an option`);
  }
  const base: CaptionType | undefined = Object.hasOwn(BUILT_IN_TYPES, key)
    ? BUILT_IN_TYPES[key]
    : undefined;
  const { label, before, after, article, labelArticle, docUrl } = given;
  if (label === undefined) {
    if (!base) {
      fail(
        `${where}.label is required: "${name}" is not a built-in diagram type, so it is a new one`,
      );
    }
  } else if (typeof label !== 'string' || label === '') {
    fail(`${where}.label must be a non-empty string`);
  }
  for (const [field, value] of [
    ['before', before],
    ['after', after],
  ] as const) {
    if (value !== undefined && typeof value !== 'string')
      fail(`${where}.${field} must be a string`);
  }
  for (const [field, value] of [
    ['article', article],
    ['labelArticle', labelArticle],
  ] as const) {
    if (value !== undefined && value !== 'A' && value !== 'An') {
      fail(`${where}.${field} must be 'A' or 'An'`);
    }
  }
  if (docUrl !== undefined && (typeof docUrl !== 'string' || !isHttpUrl(docUrl))) {
    fail(`${where}.docUrl must be an absolute http(s) URL`);
  }
  const merged = { ...(base ?? { docUrl: SYNTAX_REFERENCE_URL }) } as Record<string, unknown>;
  // A built-in article belongs to the built-in words: "A user journey" is chosen for "user ",
  // "An XY chart" for "XY chart". New words get one chosen for them, unless given.
  if (before !== undefined) delete merged.article;
  if (label !== undefined) delete merged.labelArticle;
  for (const field of FIELDS) if (given[field] !== undefined) merged[field] = given[field];
  merged.labelArticle ??= articleFor(merged.label as string);
  return merged as unknown as CaptionType;
}

/**
 * A key `diagramMeta` can produce: it splits the first line at whitespace and at `( { : ;`,
 * and keys by the part before the first `-`.
 */
function checkKey(name: string): string {
  if (name.trim() === '' || /[\s({:;]/.test(name)) {
    fail(`.types key "${name}" cannot be a diagram keyword: it is empty or has a space or ( { : ;`);
  }
  const key = typeKey(name);
  if (!key) fail(`.types key "${name}" has nothing before its first "-"`);
  return key;
}

/**
 * `captions`, resolved: whether captions show, and the wording table. The table is the kit's
 * own unless the option is an object with `types`. Throws on anything malformed.
 */
export function resolveCaptions(option: unknown): {
  captions: boolean;
  captionWording: CaptionWording;
} {
  if (option === undefined || typeof option === 'boolean') {
    return {
      captions: option ?? true,
      captionWording: brand({ mermaid: true, types: BUILT_IN_TYPES, ...LAYOUT }),
    };
  }
  if (!isObject(option)) fail(' must be a boolean or an object');
  const { mermaid, types, generated, order, separator } = option;
  // Removed in 0.6.0. Said out loud, because ignoring it would bring the word back unasked.
  if ('mermaidLink' in option) {
    fail('.mermaidLink was removed: "Mermaid" is no longer a link. Use captions.mermaid instead');
  }
  if (mermaid !== undefined && typeof mermaid !== 'boolean') fail('.mermaid must be a boolean');
  if (generated !== undefined && !GENERATED.includes(generated as string)) {
    fail(".generated must be 'always', 'unless-written' or 'never'");
  }
  if (order !== undefined && !ORDER.includes(order as string)) {
    fail(".order must be 'written-first' or 'generated-first'");
  }
  if (separator !== undefined && typeof separator !== 'string') {
    fail('.separator must be a string');
  }
  if (types !== undefined && !isObject(types)) fail('.types must be an object');
  // Own properties only, set with fromEntries so a `__proto__` key stays an ordinary key.
  const named = new Map<string, string>();
  const entries = Object.entries(types ?? {}).map(([name, given]) => {
    const key = checkKey(name);
    const other = named.get(key);
    if (other !== undefined) {
      fail(`.types has both "${other}" and "${name}", which name the same type`);
    }
    named.set(key, name);
    return [key, resolveType(key, name, given)] as const;
  });
  return {
    captions: true,
    captionWording: brand({
      mermaid: mermaid ?? true,
      types: Object.fromEntries([...Object.entries(BUILT_IN_TYPES), ...entries]),
      generated: (generated as CaptionGenerated | undefined) ?? LAYOUT.generated,
      order: (order as CaptionOrder | undefined) ?? LAYOUT.order,
      separator:
        (separator as string | undefined) ??
        (order === 'written-first' ? WRITTEN_FIRST_SEPARATOR : LAYOUT.separator),
    }),
  };
}

function brand(wording: CaptionWording): CaptionWording {
  RESOLVED.add(wording);
  return wording;
}
