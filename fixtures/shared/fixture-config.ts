import type { AstroIntegration, AstroUserConfig } from 'astro';
import type { MermaidKitOptions } from '@merfolk-js/astro-mermaid-kit';
import { fixtureIconPacks } from './icon-packs';

/**
 * The integrations, with `mermaidKit()` first or last as `MERMAID_KIT_ORDER` says (`first`
 * when unset), or without it when `MERMAID_KIT_ABSENT=1`. The build-output tests build some
 * fixtures both ways and compare.
 */
export function placeKit(kit: AstroIntegration, others: AstroIntegration[]): AstroIntegration[] {
  // A site that forgot the integration: component-fallback.test.ts checks what its build says.
  if (process.env.MERMAID_KIT_ABSENT === '1') return others;
  return process.env.MERMAID_KIT_ORDER === 'last' ? [...others, kit] : [kit, ...others];
}

/**
 * Settings every fixture shares: lossless HTML, `outDir` from `MERMAID_KIT_OUT` and `cacheDir`
 * from `MERMAID_KIT_CACHE` when set. A test that builds a fixture while another test builds it
 * too gives each build its own cache, where the kit keeps its state and feed manifest. The
 * settings tests also set `MERMAID_KIT_COMPRESS_HTML=jsx`, `MERMAID_KIT_SYNTAX_HIGHLIGHT=false`
 * and `MERMAID_KIT_CODE_THEMES=light-dark` (a light and a dark Shiki theme, with word wrap) on a
 * fixture that sets no `markdown` options of its own.
 */
export const shared = {
  // The URL icon pack is served from here.
  publicDir: new URL('./public/', import.meta.url).pathname,
  compressHTML: process.env.MERMAID_KIT_COMPRESS_HTML === 'jsx' ? 'jsx' : true,
  ...(process.env.MERMAID_KIT_SYNTAX_HIGHLIGHT === 'false'
    ? { markdown: { syntaxHighlight: false } }
    : {}),
  ...(process.env.MERMAID_KIT_CODE_THEMES === 'light-dark'
    ? {
        markdown: {
          shikiConfig: {
            themes: { light: 'github-light', dark: 'github-dark' },
            wrap: true,
          },
        },
      }
    : {}),
  ...(process.env.MERMAID_KIT_OUT ? { outDir: process.env.MERMAID_KIT_OUT } : {}),
  ...(process.env.MERMAID_KIT_CACHE ? { cacheDir: process.env.MERMAID_KIT_CACHE } : {}),
} satisfies AstroUserConfig;

/**
 * `mermaidKit()` options for a fixture that takes them: `langs` with `mmd` beside `mermaid`,
 * `motion` on (the other fixtures leave it off; see `motion` in tests/build-output/fixtures.ts),
 * and these, set by environment switches:
 * `MERMAID_KIT_INJECT=false` turns injection off, so only pages whose layout includes
 * `<MermaidAssets />` and imports the stylesheet get the kit's assets.
 * `MERMAID_KIT_PALETTE=mermaid` sets `palette: 'mermaid'`, Mermaid's own look.
 * `MERMAID_KIT_FENCES=marked` sets `fences: 'marked'`, so only a fence with `diagram` is drawn.
 * `MERMAID_KIT_ZOOM=false` turns the lightbox's zoom off.
 * `MERMAID_KIT_SOURCE_PANEL=false` turns the lightbox's source panel off.
 * `MERMAID_KIT_PARTS=off` turns captions, the lightbox and the source view off.
 * `MERMAID_KIT_PARTS=no-lightbox` turns only the lightbox off.
 * `MERMAID_KIT_CAPTIONS=custom` rewords the flowchart and mindmap captions, adds a `wardley`
 * type, leaves out the word "Mermaid", and puts the generated caption after a written one, with
 * ": " between them.
 */
export function kitOptions(): MermaidKitOptions {
  const parts = process.env.MERMAID_KIT_PARTS;
  return {
    iconPacks: fixtureIconPacks(),
    // A second fence language: /langs/ has an `mmd` fence.
    langs: ['mermaid', 'mmd'],
    // /motion/ has the edges it changes; tests/e2e/motion.spec.ts checks both settings.
    motion: true,
    ...(process.env.MERMAID_KIT_INJECT === 'false' ? { inject: false } : {}),
    ...(process.env.MERMAID_KIT_PALETTE === 'mermaid' ? { palette: 'mermaid' } : {}),
    ...(process.env.MERMAID_KIT_FENCES === 'marked' ? { fences: 'marked' } : {}),
    ...(process.env.MERMAID_KIT_ZOOM === 'false' ? { zoom: false } : {}),
    ...(process.env.MERMAID_KIT_SOURCE_PANEL === 'false' ? { sourcePanel: false } : {}),
    ...(parts === 'off' ? { captions: false, lightbox: false, sourceView: false } : {}),
    ...(parts === 'no-lightbox' ? { lightbox: false } : {}),
    ...(process.env.MERMAID_KIT_CAPTIONS === 'custom'
      ? {
          captions: {
            mermaid: false,
            // On /written-caption/: "Login flow. A process flowchart".
            order: 'written-first',
            types: {
              flowchart: {
                label: 'process map',
                before: 'process ',
                docUrl: 'https://example.test/flowcharts',
              },
              mindmap: { label: 'idea tree', after: ' of ideas' },
              // Not a built-in type: shows on /new-type/.
              'wardley-beta': {
                label: 'Wardley map',
                after: ' map',
                docUrl: 'https://example.test/wardley',
              },
            },
          },
        }
      : {}),
  };
}

/**
 * Starlight's `expressiveCode` option: the given settings, or `false` when
 * `MERMAID_KIT_STARLIGHT_EC=false`, which turns Expressive Code off on a Starlight fixture.
 */
export function starlightExpressiveCode<T>(settings: T): T | false {
  return process.env.MERMAID_KIT_STARLIGHT_EC === 'false' ? false : settings;
}

/** A language of a site's own, on /code-settings/ of the sites that use the Starlight plugin. */
export const tides = {
  name: 'tides',
  scopeName: 'source.tides',
  repository: {},
  patterns: [{ match: '\\b(high|low)\\b', name: 'keyword.control.tides' }],
};

/**
 * Expressive Code settings for a site that uses the Starlight plugin: an alias, which
 * /code-settings/ uses, and frame settings, none of them the kit's. `tides` is not here: one
 * fixture adds it to `shiki.langs`, the other to Astro's `markdown.shikiConfig.langs`, which
 * Expressive Code reads when `shiki.langs` is not set.
 */
export const pluginExpressiveCode = {
  shiki: { langAlias: { reef: 'js' } },
  frames: { showCopyToClipboardButton: true },
  styleOverrides: { borderRadius: '7px' },
};

/**
 * The integrations of a site that uses the Starlight plugin, with `mermaidKit()` listed as well
 * when `MERMAID_KIT_BOTH` is `first` or `last`: a site that added the plugin and kept its old
 * setup. Imported only then, as such a site's own dependencies do not include the kit.
 */
export async function alsoListKit(
  options: MermaidKitOptions,
  others: AstroIntegration[],
): Promise<AstroIntegration[]> {
  const where = process.env.MERMAID_KIT_BOTH;
  if (!where) return others;
  const { default: mermaidKit } = await import('@merfolk-js/astro-mermaid-kit');
  const kit = mermaidKit(options);
  return where === 'last' ? [...others, kit] : [kit, ...others];
}
