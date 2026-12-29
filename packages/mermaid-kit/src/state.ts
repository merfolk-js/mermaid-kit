// The state directory is how the integration, which runs once in Astro's config process,
// hands its resolved options to code that runs elsewhere: the `<MermaidDiagram>` component
// (externalised in SSR, so it cannot import a virtual module), the feed helper and the build
// hook. Its absolute path travels in an environment variable.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ResolvedOptions } from './options.js';
import { paletteCss } from './palettes/css.js';

/** The environment variable that holds the state folder's path, set by `initState`. */
export const STATE_ENV = 'MERMAID_KIT_STATE_DIR';

const CONFIG_FILE = 'config.json';
const PALETTE_FILE = 'palette.css';
const MANIFEST_FILE = 'feed-manifest.jsonl';

/** A theme by name, or a theme object (a custom theme). */
export type ShikiTheme = string | Record<string, unknown>;

/** The parts of `markdown.shikiConfig` that decide how a code block looks. */
export interface ShikiThemeSettings {
  theme?: ShikiTheme;
  themes?: Record<string, ShikiTheme>;
  defaultColor?: string | false;
  wrap?: boolean | null;
}

/** What `initState` records about the site, besides the resolved options. */
export interface SiteState {
  base: string;
  /**
   * The Astro command that ran the integration: `build`, `dev`, `preview` or `sync`. The feed
   * helpers read it, as `feed.onUnavailable: 'error'` fails builds and not `astro dev`.
   */
  command?: string;
  /**
   * The site's code theme settings from `markdown.shikiConfig`, recorded once every integration
   * has run. The `<MermaidDiagram>` source view uses them on a Shiki site.
   */
  shiki?: ShikiThemeSettings;
}

/** An image a feed needs, drawn after the build. */
export interface FeedImageEntry {
  /** The URL of the page the diagram is on. */
  page: string;
  /** The diagram's Mermaid source. */
  source: string;
  /** Where the image goes, relative to the build's output folder. */
  path: string;
}

/**
 * Creates `<cacheDir>/mermaid-kit/`, writes `config.json` and `palette.css` into it
 * and points `process.env[STATE_ENV]` at it. Returns the directory.
 */
export function initState(cacheDir: URL, resolved: ResolvedOptions, site: SiteState): string {
  const dir = join(fileURLToPath(cacheDir), 'mermaid-kit');
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    join(dir, CONFIG_FILE),
    JSON.stringify({ options: resolved, base: site.base, command: site.command }, null, 2),
  );
  writeFileSync(join(dir, PALETTE_FILE), paletteCss(resolved.palette, resolved.darkSelector));
  process.env[STATE_ENV] = dir;
  return dir;
}

/** Adds the site's final code theme settings to `config.json`, in `astro:config:done`. */
export function recordShikiThemes(shiki: ShikiThemeSettings): void {
  const file = join(stateDir(), CONFIG_FILE);
  const state = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
  writeFileSync(file, JSON.stringify({ ...state, shiki }, null, 2));
}

function stateDir(): string {
  const dir = process.env[STATE_ENV];
  if (!dir) {
    // Set only in the build (or dev) process that ran the integration. A page rendered on
    // demand runs in the server, where it is not set.
    throw new Error(
      "mermaid-kit: the kit's build-time state was not found. Either mermaidKit() is " +
        'missing from integrations in astro.config, or this page is rendered on demand: ' +
        '<MermaidDiagram> and the feed helpers need prerendered pages, and <MermaidAssets> ' +
        'emits nothing without them.',
    );
  }
  return dir;
}

/** Whether this process has the kit's build-time state: false on a page rendered on demand. */
export function hasState(): boolean {
  return Boolean(process.env[STATE_ENV]);
}

/** Reads what `initState` recorded. Throws where `hasState()` is false. */
export function readState(): SiteState & { options: ResolvedOptions } {
  return JSON.parse(readFileSync(join(stateDir(), CONFIG_FILE), 'utf8')) as SiteState & {
    options: ResolvedOptions;
  };
}

/** The path of the stylesheet with the palette's custom properties, which `initState` wrote. */
export function paletteCssPath(): string {
  return join(stateDir(), PALETTE_FILE);
}

/** Empties the feed manifest. Called at the start of each build. */
export function resetManifest(): void {
  writeFileSync(join(stateDir(), MANIFEST_FILE), '');
}

/** Adds an image to the feed manifest, for `renderFeedImages` to draw after the build. */
export function recordFeedImage(entry: FeedImageEntry): void {
  appendFileSync(join(stateDir(), MANIFEST_FILE), `${JSON.stringify(entry)}\n`);
}

/** Every recorded image, one per page and path: the same figure rendered twice counts once. */
export function readManifest(): FeedImageEntry[] {
  const file = join(stateDir(), MANIFEST_FILE);
  if (!existsSync(file)) return [];
  const seen = new Set<string>();
  const entries: FeedImageEntry[] = [];
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line) continue;
    const entry = JSON.parse(line) as FeedImageEntry;
    const key = JSON.stringify([entry.page, entry.path]);
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push(entry);
  }
  return entries;
}
