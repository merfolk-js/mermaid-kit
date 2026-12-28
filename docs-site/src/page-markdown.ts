import type { CollectionEntry } from 'astro:content';

type Page = Pick<CollectionEntry<'docs'>, 'id' | 'data'>;

const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');

/**
 * The path of a page's Markdown version: `/options/` has `/options.md`. Undefined for the pages
 * with nothing to read as text: the 404 page and splash pages, such as the home page.
 */
export function markdownPath({ id, data }: Page): string | undefined {
  return id === '404' || data.template === 'splash' ? undefined : `${base}${id}.md`;
}

/**
 * A fenced code block, inline code, or a link's address (`](../options/`, `[ref]: ../options/`)
 * that leads to this site. The code comes first, so an address inside it is not taken for a link.
 */
const CODE_OR_LINK =
  /^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1|(`+)[^`][\s\S]*?\2|(\]\(|^\[[^\]\n]+\]: +)((?:\.{0,2}\/(?!\/)|#)[^)\s]*)/gm;

/**
 * A page as one Markdown document, from its source: the title, the description, then the text, with
 * each link to this site made absolute, so it still works once the text is out of the page.
 */
export function pageMarkdown({ id, data, body = '' }: CollectionEntry<'docs'>, site: URL) {
  const page = new URL(`${base}${id === 'index' ? '' : `${id}/`}`, site);
  const text = body.replace(
    CODE_OR_LINK,
    (match, _fence, _ticks, before?: string, address?: string) =>
      before && address ? before + new URL(address, page).href : match,
  );
  return `${[`# ${data.title}`, data.description && `> ${data.description}`, text.trim()]
    .filter(Boolean)
    .join('\n\n')}\n`;
}
