import { satteriMermaid } from '@merfolk-js/mermaid-kit/satteri';
import { markdownToHtml } from 'satteri';
import { buildSite } from '../shared/plain/build.mjs';

await buildSite(
  import.meta.dirname,
  async (markdown) => (await markdownToHtml(markdown, { mdastPlugins: [satteriMermaid()] })).html,
);
