import { getCollection, type CollectionEntry } from 'astro:content';
import type { APIRoute, GetStaticPaths } from 'astro';
import { markdownPath, pageMarkdown } from '../page-markdown';

// Each page's Markdown version, at the page's address with `.md` for its last slash: /options/
// has /options.md. The boxes under a page's title copy and open it (src/components/PageTitle.astro).
export const getStaticPaths = (async () => {
  const pages = await getCollection('docs', (page) => !page.data.draft && markdownPath(page));
  return pages.map((page) => ({ params: { slug: page.id }, props: { page } }));
}) satisfies GetStaticPaths;

export const GET: APIRoute<{ page: CollectionEntry<'docs'> }> = ({ props, url, site }) =>
  new Response(pageMarkdown(props.page, site ?? url), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
