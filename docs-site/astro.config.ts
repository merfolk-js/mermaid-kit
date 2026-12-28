import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { RehypePlugin } from '@astrojs/markdown-remark';
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';
import browserslist from 'browserslist';
import mermaidKit from '@merfolk-js/astro-mermaid-kit';
import { mermaidGrammar, mermaidInMarkdown } from '@merfolk-js/astro-mermaid-kit/grammar';
import { getIcons } from '@iconify/utils';
import starlightLlmsTxt from 'starlight-llms-txt';
import { rehypeExternalLinks } from './src/rehype-external-links';

// The Gallery's architecture diagram with icons, from two sets: full-colour logos from `logos`,
// and Astro's from `simple-icons`, which draws in the text colour so it shows in dark mode too.
// Only these icons are sent to the browser, not the whole sets (8.7 MB and 4.7 MB of JSON).
type IconifyJSON = NonNullable<ReturnType<typeof getIcons>>;

// Read from disk rather than imported: Astro bundles its config, and importing the sets would
// inline all 13 MB of JSON into that bundle, which crashed the build on Node 22.
const require = createRequire(import.meta.url);
const iconSet = (pkg: string): IconifyJSON =>
  JSON.parse(readFileSync(require.resolve(`${pkg}/icons.json`), 'utf8')) as IconifyJSON;
const logos = iconSet('@iconify-json/logos');
const simpleIcons = iconSet('@iconify-json/simple-icons');

function pick(set: IconifyJSON, names: string[]): IconifyJSON {
  const icons = getIcons(set, names);
  const missing = names.filter((name) => !icons?.icons[name]);
  if (!icons || missing.length) throw new Error(`not in ${set.prefix}: ${missing.join(', ')}`);
  return icons;
}
const iconPacks = [
  { name: 'logos', icons: pick(logos, ['cloudflare-icon', 'github-actions', 'postgresql']) },
  { name: 'simple-icons', icons: pick(simpleIcons, ['astro']) },
];

export default defineConfig({
  site: 'https://merfolk-astro.jasonworden.com',
  // The kit's `<MermaidDiagram>` needs lossless HTML; Markdown fences do not, but it keeps the
  // build free of the integration's warning.
  compressHTML: true,
  vite: {
    build: {
      // The browser support target (`browserslist` in package.json): what Vite lowers and prefixes
      // CSS for (cssTarget follows it), and lowers the code written in `<script>` blocks to. Modules
      // those scripts import are built for esnext whatever this says. See "Browser
      // support" in CONTRIBUTING.md.
      target: viteTargets(browserslist()),
    },
  },
  markdown: {
    // Links to other sites, the merfolkjs.com subdomains among them, open in a new tab.
    rehypePlugins: [
      [rehypeExternalLinks as RehypePlugin, { site: 'https://merfolk-astro.jasonworden.com' }],
    ],
  },
  integrations: [
    // `motion` is on for the live example on the Motion page.
    mermaidKit({ validate: 'mermaid-lint', iconPacks, motion: true }),
    starlight({
      title: 'astro-mermaid-kit',
      // The merfolk-js brand: the org mark beside the project name, and the org favicon set, both
      // copied from merfolk-js/brand. See BRAND.md there.
      logo: {
        light: './src/assets/astro-mermaid-kit-on-light.svg',
        dark: './src/assets/astro-mermaid-kit-on-dark.svg',
        replacesTitle: true,
      },
      favicon: '/favicon.svg',
      head: [
        { tag: 'link', attrs: { rel: 'icon', href: '/favicon.ico', sizes: '48x48' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' } },
        { tag: 'link', attrs: { rel: 'manifest', href: '/site.webmanifest' } },
        // The share card, drawn with merfolk-js/brand's card layout (scripts/og.mjs).
        {
          tag: 'meta',
          attrs: {
            property: 'og:image',
            content: 'https://merfolk-astro.jasonworden.com/og-card.png',
          },
        },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' } },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' } },
        {
          tag: 'meta',
          attrs: {
            property: 'og:image:alt',
            content: 'astro-mermaid-kit: Mermaid diagrams for Astro',
          },
        },
        { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
      ],
      // The brand's colours and fonts, then the header's boxes, the sidebar's list and the search
      // dialog, from starlight-mermaid-starter. Remove any of the last three for Starlight's own.
      customCss: [
        '@fontsource/fredoka/600.css',
        './src/styles/merfolk.css',
        './src/styles/header.css',
        './src/styles/sidebar.css',
        './src/styles/search.css',
      ],
      // Links each page's Markdown version in its head, and keeps the 404 page out of search results
      // (src/route-data.ts).
      routeMiddleware: './src/route-data.ts',
      // From starlight-mermaid-starter and mermaidlint.com's docs: an `llms.txt` button before the
      // social links, a "Built with" line in the footer, a phone menu on the pages that have no
      // sidebar (the home page and the 404 page), where Starlight shows none, a one-button theme
      // switch, and pages to start from in the search dialog.
      components: {
        SocialIcons: './src/components/SocialIcons.astro',
        // "Copy page" and "View Markdown" on the line under each docs page's title.
        PageTitle: './src/components/PageTitle.astro',
        Footer: './src/components/Footer.astro',
        Header: './src/components/Header.astro',
        // One sun/moon button in place of Starlight's Dark / Light / Auto menu.
        ThemeSelect: './src/components/ThemeSelect.astro',
        // "Edit page", in a new tab like the site's other links to GitHub.
        EditLink: './src/components/EditLink.astro',
        // The home page hero with a drawing beside it.
        Hero: './src/components/Hero.astro',
        // Starlight's search, with a few pages listed in its dialog until something is typed.
        Search: './src/components/Search.astro',
      },
      plugins: [
        // Writes /llms.txt, /llms-full.txt and /llms-small.txt for AI tools: see the Use with AI
        // tools page. The kit's own fix from the llms.txt page keeps each diagram to one copy.
        starlightLlmsTxt({
          description:
            'astro-mermaid-kit is an Astro integration that turns `mermaid` code fences into captioned figures, drawn in light and dark, with a lightbox and a source view.',
          customSelectors: {
            all: [
              // Each diagram is in the page twice: drawn from `pre.mermaid`, and as highlighted
              // source in the hidden source view. Keep the source view, which comes out as a
              // `mermaid` fence. Keep the selector unnested: the plugin checks each element
              // without its parents, so `.mermaid-figure > pre.mermaid` fails the build.
              'pre.mermaid',
              // The "Section titled" link beside each heading.
              '.sl-anchor-link',
            ],
          },
        }),
      ],
      // "Edit page" at the foot of each docs page, opening the page's source on GitHub.
      editLink: { baseUrl: 'https://github.com/merfolk-js/mermaid-kit/edit/main/docs-site/' },
      // npm first, so GitHub sits in the corner, as on merfolkjs.com.
      social: [
        {
          icon: 'npm',
          label: 'npm',
          href: 'https://www.npmjs.com/package/@merfolk-js/astro-mermaid-kit',
        },
        {
          icon: 'github',
          label: 'GitHub',
          href: 'https://github.com/merfolk-js/mermaid-kit',
        },
      ],
      expressiveCode: { shiki: { langs: [mermaidGrammar, mermaidInMarkdown] } },
      sidebar: [
        {
          label: 'Guide',
          items: [
            'getting-started',
            'starlight',
            'options',
            'palettes',
            'motion',
            'feeds',
            'llms-txt',
            'validation',
            'components',
            'manual-setup',
            'outside-astro',
            'vitepress',
            'eleventy',
            'coming-from-astro-mermaid',
          ],
        },
        'gallery',
        'ai-tools',
      ],
    }),
  ],
});

// Browserslist names browsers `safari 26.2`; Vite wants `safari26.2`, the oldest version of each
// browser it knows. Android Chrome and Firefox are left out: their desktop versions cover them.
function viteTargets(browsers: string[]): string[] {
  const names: Record<string, string> = {
    chrome: 'chrome',
    edge: 'edge',
    firefox: 'firefox',
    safari: 'safari',
    ios_saf: 'ios',
  };
  const oldest = new Map<string, string>();
  for (const entry of browsers) {
    // A range such as `ios_saf 26.6-26.7` starts at its first version.
    const [, browser = '', version = ''] = /^(\S+) ([\d.]+)/.exec(entry) ?? [];
    const name = names[browser];
    if (!name) continue;
    const current = oldest.get(name);
    if (!current || version.localeCompare(current, 'en', { numeric: true }) < 0) {
      oldest.set(name, version);
    }
  }
  return [...oldest].map(([name, version]) => `${name}${version}`);
}
