import type { Element, ElementContent, Root, RootContent } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { matches, select } from 'hast-util-select';
import { toHtml } from 'hast-util-to-html';
import { h } from 'hastscript';
import { accessibleText, diagramMeta, spokenText } from '../diagram-meta.js';
import type { FeedMode, ResolvedOptions } from '../options.js';
import { readState, recordFeedImage } from '../state.js';
import { warnOnce } from '../warnings.js';
import { findChromium } from './chromium.js';
import { diagramImagePath, normaliseBase } from './image-path.js';

/** What `feedHtml()` and `feedFigure()` take. */
export interface FeedOptions {
  /** The absolute URL of the page the HTML belongs to. Images and links point at it. */
  url: string;
  /** Defaults to the integration's `feed.mode`. */
  mode?: FeedMode;
  /** Defaults to the integration's `feed.format`. */
  format?: 'png' | 'svg';
}

const FIGURE = 'div.mermaid-figure';
const CAPTION = 'p.mermaid-caption';

const WARNING =
  'Playwright Chromium was not found, so feeds show diagram source instead of images. ' +
  'To render images, run: pnpm exec playwright install chromium';

const UNAVAILABLE =
  "mermaid-kit: feed images need Playwright's Chromium, and feed.onUnavailable is " +
  "'error'. Install it: pnpm exec playwright install chromium";

/** What one `feedHtml` or `feedFigure` call needs to swap its figures. */
interface Context {
  url: string;
  mode: FeedMode;
  format: 'png' | 'svg';
  options: ResolvedOptions;
  base: string;
  /** Image paths already recorded by this call, so a repeated figure is recorded once. */
  recorded: Set<string>;
}

/**
 * Settles the output mode. Image modes need Playwright's Chromium at build time; without it,
 * or with `feed: false`, the figure falls back to its source. A site that set
 * `feed.onUnavailable: 'error'` gets an error in place of the fallback, which fails the build.
 * Under `astro dev` it gets the fallback all the same: a contributor without Chromium should
 * not lose the feed route to a setting that guards what is published. The check runs only
 * here, so a site that never asks for an image never sees the warning or the error.
 */
async function createContext(options: FeedOptions): Promise<Context> {
  if (typeof options.url !== 'string' || !URL.canParse(options.url)) {
    throw new Error(
      `mermaid-kit: feed helpers need an absolute "url" for the post (got "${String(options.url)}")`,
    );
  }
  const state = readState();
  const feed = state.options.feed;
  let mode = options.mode ?? (feed ? feed.mode : 'source');
  if (mode === 'image' || mode === 'image-and-source') {
    if (!feed) {
      mode = 'source';
    } else if (!(await findChromium())) {
      if (feed.onUnavailable === 'error' && state.command !== 'dev') throw new Error(UNAVAILABLE);
      warnOnce('chromium', WARNING);
      mode = 'source';
    }
  }
  return {
    url: options.url,
    mode,
    format: options.format ?? (feed ? feed.format : 'png'),
    options: state.options,
    base: normaliseBase(state.base),
    recorded: new Set(),
  };
}

function sourceBlock(source: string): Element {
  return h('pre', [h('code', { className: ['language-mermaid'] }, source)]);
}

/** The figure's replacement, without its caption. */
function swap(figure: Element, ctx: Context): ElementContent[] {
  const source = select('pre.mermaid', figure)?.properties.dataDiagram;
  if (typeof source !== 'string') return [];
  const { types } = ctx.options.captionWording;
  const alt = accessibleText(source) ?? spokenText(diagramMeta(source, types));
  if (ctx.mode === 'source') return [sourceBlock(source)];
  if (ctx.mode === 'link') return [h('p', [h('a', { href: ctx.url }, alt)])];

  const path = diagramImagePath(source, ctx.options, ctx.format);
  if (!ctx.recorded.has(path)) {
    ctx.recorded.add(path);
    recordFeedImage({ page: ctx.url, source, path });
  }
  const src = new URL(ctx.base + path, ctx.url).href;
  const image = h('p', [h('a', { href: ctx.url }, [h('img', { src, alt })])]);
  if (ctx.mode === 'image') return [image];
  return [image, h('details', [h('summary', 'Diagram source'), sourceBlock(source)])];
}

const isWhitespace = (node: RootContent | undefined): boolean =>
  node?.type === 'text' && node.value.trim() === '';

/**
 * Replaces each figure among `nodes`, and in their descendants. A figure takes its caption
 * with it, along with the whitespace between them; in `source` mode the caption comes back
 * as a plain paragraph with its links.
 */
function swapAll<T extends RootContent>(nodes: T[], ctx: Context): T[] {
  const out: RootContent[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i] as RootContent;
    if (node.type !== 'element') {
      out.push(node);
      continue;
    }
    if (!matches(FIGURE, node)) {
      node.children = swapAll(node.children, ctx);
      out.push(node);
      continue;
    }
    out.push(...swap(node, ctx));
    let next = i + 1;
    while (isWhitespace(nodes[next])) next++;
    const caption = nodes[next];
    if (caption?.type === 'element' && matches(CAPTION, caption)) {
      if (ctx.mode === 'source') out.push(h('p', caption.children));
      i = next;
    }
  }
  return out as T[];
}

/**
 * Turns a page's rendered HTML into HTML for a feed: each Mermaid figure and its caption
 * becomes the chosen output (an image of the diagram linking to the page by default), and
 * image URLs are made absolute. Everything else comes back as parsing and serialising the
 * HTML leaves it.
 */
export async function feedHtml(html: string, options: FeedOptions): Promise<string> {
  const tree: Root = fromHtml(html, { fragment: true });
  if (!select(FIGURE, tree)) return toHtml(tree);
  const ctx = await createContext(options);
  tree.children = swapAll(tree.children, ctx);
  return toHtml(tree);
}

/**
 * The path a diagram's feed image is served at, under the site's base and without the origin:
 * `/_mermaid/<hash>.png`, or `/docs/_mermaid/<hash>.png` with `base: '/docs/'`. It is the path
 * the feed helpers link to, for site code that runs during the build, such as a list of
 * redirects from older image URLs. `format` defaults to the integration's `feed.format`. The
 * path is computed, not looked up: the file exists only if a feed helper linked that diagram in
 * that format during the build. Throws with `feed: false`, where no image is drawn.
 */
export function feedImagePath(source: string, options: { format?: 'png' | 'svg' } = {}): string {
  const { options: resolved, base } = readState();
  if (!resolved.feed) {
    throw new Error('mermaid-kit: feedImagePath needs feed images on (feed is false)');
  }
  const format = options.format ?? resolved.feed.format;
  return normaliseBase(base) + diagramImagePath(source, resolved, format);
}

/**
 * Swaps one `div.mermaid-figure` element for the chosen output, for sites that walk the tree
 * themselves. Its caption is a sibling, so it is left to the caller.
 */
export async function feedFigure(figure: Element, options: FeedOptions): Promise<ElementContent[]> {
  return swap(figure, await createContext(options));
}
