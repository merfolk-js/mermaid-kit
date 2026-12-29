// Imports nothing from Node: `resolveMermaidConfig` is public and may run in the browser.
import type { MermaidConfig } from 'mermaid';
import { resolveCaptions } from './captions.js';
import { resolveIconPacks } from './icon-packs.js';
import { resolveFences } from './fence-meta.js';
import type { FenceMode } from './fence-meta.js';
import { resolveLangs } from './langs.js';
import type { IconPackOption, ResolvedIconPack } from './icon-packs.js';
import type { CaptionOptions, CaptionWording } from './captions.js';
import type { ClientConfig } from './client/index.js';
import { resolvePalette } from './palettes/index.js';
import type { Mode, PaletteOption, ResolvedPalette } from './palettes/index.js';
import { MERMAID_THEMES } from './palettes/mermaid.js';
import { themeVariables } from './palettes/theme-variables.js';

/**
 * What a diagram becomes in a feed: an `'image'` drawn at build time, its Mermaid `'source'`,
 * `'image-and-source'` with the source folded away under the image, or a `'link'` to the post.
 */
export type FeedMode = 'image' | 'source' | 'image-and-source' | 'link';

/**
 * What an image mode does when Playwright's Chromium is not there to draw with: `'source'`
 * gives the diagram source with one warning, `'error'` fails the build.
 */
export type FeedOnUnavailable = 'source' | 'error';

/** Options for `mermaidKit()`. */
export interface MermaidKitOptions {
  /**
   * The colours diagrams are drawn in: a preset of the kit's (default `'neutral'`), a preset with
   * per-role overrides, or `'mermaid'` for Mermaid's own look: its `default` theme in light mode
   * and its `dark` theme in dark mode, with none of the kit's colours, font or sizes.
   */
  palette?: PaletteOption;
  /** CSS selector the root element matches in dark mode. */
  darkSelector?: string;
  /**
   * The caption under each diagram: `false` for none, or an object to word it per diagram
   * type (see `CaptionOptions`).
   */
  captions?: boolean | CaptionOptions;
  /**
   * The Enlarge button and dialog. `false` also turns off the source view, which only the
   * lightbox's `</>` button shows, and the stylesheet a framework package adds is then the one
   * without the lightbox's rules (`styles-no-lightbox.css`).
   */
  lightbox?: boolean;
  /**
   * Whether the lightbox's buttons (Enlarge, source, close, zoom and the source panel's) show their names in the browser's
   * own tooltips, from `title`. Default `true`. With `false` they have no `title`, for a site that
   * shows tooltips of its own; each button keeps its `aria-label`.
   */
  tooltips?: boolean;
  /**
   * Whether the lightbox zooms: zoom in, zoom out and fit buttons, pinch, drag, double-click and
   * the `+`, `-` and `0` keys. Default `true`. With `false`, no page loads any of its code, and the
   * stylesheet a framework package adds is the one without its rules (`styles-no-zoom.css`). Always
   * off with `lightbox: false`.
   */
  zoom?: boolean;
  /**
   * Whether the lightbox's dialog can show the diagram's source: a `</>` button there opens a panel
   * with the source, highlighted as `sourceView` has it on the page, or as plain text with that off.
   * Default `true`. With `false`, no page loads any of its code, and the stylesheet a framework
   * package adds is one without its rules (`styles-no-source-panel.css`). Always off with
   * `lightbox: false`. `sourceView` is the source on the page, and each can be off without the other.
   */
  sourcePanel?: boolean;
  /**
   * What highlights the diagram source that the `</>` button beside Enlarge shows on the page.
   * `'auto'` (the default) uses what highlights the site's code blocks. `false` leaves that button
   * and source out, and so does `lightbox: false`. `sourcePanel` is the source in the dialog.
   */
  sourceView?: 'auto' | 'shiki' | 'expressive-code' | false;
  /** Extra class names for the figure and the caption, e.g. `not-prose`. */
  figureClass?: string;
  /**
   * The fence languages that become figures. Default `['mermaid']`. The list replaces the
   * default: `['mermaid', 'mmd']` draws both, `['mmd']` leaves a `mermaid` fence a code block.
   */
  langs?: string[];
  /**
   * Which fences in `langs` are drawn. `'all'` (the default) draws every one but those with the
   * word `code` after the language (```` ```mermaid code ````), which stay code blocks. `'marked'`
   * draws only those with the word `diagram` (```` ```mermaid diagram ````) and leaves the rest
   * as code blocks.
   */
  fences?: FenceMode;
  /**
   * Whether the build checks that each fence parses. Default `false`. Needs `@mermaid-lint/core`
   * installed. `'mermaid-lint'` leaves a fence that fails as a code block and logs a warning, the
   * same as `{ onInvalid: 'code-block' }`. `{ onInvalid: 'error' }` fails the build.
   */
  validate?: false | 'mermaid-lint' | { onInvalid: 'code-block' | 'error' };
  /**
   * What `feedHtml()` and `feedFigure()` put in a feed in place of each diagram. `false` draws
   * no images, and a diagram becomes its source.
   */
  feed?:
    | false
    | {
        /** What each diagram becomes. Default `'image'`. */
        mode?: FeedMode;
        /** The images' file format. Default `'png'`. */
        format?: 'png' | 'svg';
        /** The device pixel ratio PNGs are drawn at. Default `2`. */
        scale?: number;
        /**
         * What an image mode does without Playwright's Chromium: `'source'` (the default) puts
         * the diagram source in the feed and warns once; `'error'` fails the build.
         */
        onUnavailable?: FeedOnUnavailable;
      };
  /** Deep-merged over the kit's pinned Mermaid defaults. */
  mermaidConfig?: Record<string, unknown>;
  /**
   * Iconify icon sets for architecture diagrams and flowchart icon shapes, registered with
   * Mermaid before the first diagram on a page draws. Each is a name with either `url`, for the
   * browser to fetch, or `icons`, the icon set's JSON itself.
   */
  iconPacks?: IconPackOption[];
  /**
   * Opt-in motion for flowcharts that ask for it in their Mermaid text. Default `false`: Mermaid
   * draws `animate` and `step` edges its own way, and no page loads any code for motion. With
   * `true`, an edge with `animate` keeps its line and small pulses travel it; on `step` edges the
   * travelling dot takes the palette's accent and each node lights as the story reaches it, a node
   * with the class `fail` in the palette's critical colour. A reader who asked for reduced motion
   * gets a still diagram, and so does a feed image.
   */
  motion?: boolean;
  /**
   * Whether the integration adds the Markdown plugin that draws the fences. Default `true`. With
   * `false`, add `satteriMermaid()` or `remarkMermaid` to the site's Markdown processor yourself.
   */
  autoRegister?: boolean;
  /**
   * What the integration adds to every page: the stylesheet (`styles`), the palette's custom
   * properties (`palette`) and the browser runtime (`runtime`). Turn one off to add it only
   * where you want it: import `@merfolk-js/astro-mermaid-kit/styles.css` yourself, and place
   * `<MermaidAssets />` for the palette and the runtime.
   */
  inject?: boolean | { styles?: boolean; palette?: boolean; runtime?: boolean };
}

/**
 * What a framework package found out about the site. All of it may be left out: a caller that
 * reads no option that depends on the site, such as `resolveMermaidConfig` or `./setup`, passes none.
 */
export interface SiteEnv {
  /** What highlights the site's code blocks, for `sourceView: 'auto'`. Default `'shiki'`. */
  highlighter?: 'shiki' | 'expressive-code' | 'none';
  /** Class names the framework needs on every figure and caption, before the site's own. */
  figureClasses?: string[];
}

/** The options with every default filled in and every value checked, as `resolveOptions` returns them. */
export interface ResolvedOptions {
  /** The kit's colours in both modes, or `'mermaid'` when Mermaid draws with its own themes. */
  palette: ResolvedPalette;
  darkSelector: string;
  /** Whether diagrams have captions. */
  captions: boolean;
  /** The wording table every caption, Enlarge label and feed alt text uses. */
  captionWording: CaptionWording;
  /** Whether diagrams have an Enlarge button, which opens the lightbox. */
  lightbox: boolean;
  tooltips: boolean;
  /** Never `true` without the lightbox. */
  zoom: boolean;
  /** Never `true` without the lightbox. */
  sourcePanel: boolean;
  /**
   * What highlights the source that a `</>` button shows on the page. `'plain'` is text without
   * highlighting. `false` leaves that source out.
   */
  sourceView: 'shiki' | 'expressive-code' | 'plain' | false;
  /** Extra class names for every figure and caption. */
  figureClasses: string[];
  langs: string[];
  fences: FenceMode;
  /** What to do with a fence that does not parse, or `false` to not check. */
  validate: false | { onInvalid: 'code-block' | 'error' };
  feed:
    | false
    | { mode: FeedMode; format: 'png' | 'svg'; scale: number; onUnavailable: FeedOnUnavailable };
  mermaidConfig: Record<string, unknown>;
  iconPacks: ResolvedIconPack[];
  motion: boolean;
  autoRegister: boolean;
  inject: { styles: boolean; palette: boolean; runtime: boolean };
}

const DEFAULT_DARK_SELECTOR = "html[data-theme='dark']";

/**
 * The dark selector is tested with `document.documentElement.matches()`, so it has to
 * describe the root element itself. A combinator or a list can never be what we mean.
 */
function checkDarkSelector(selector: string): void {
  // Quoted strings and attribute brackets may hold spaces and commas legitimately.
  const structure = selector
    .replace(/"[^"]*"|'[^']*'/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  if (structure === '' || /[\s>+~,]/.test(structure)) {
    throw new Error(
      `mermaid-kit: darkSelector "${selector}" must match the root element itself, ` +
        `like "html.dark" or "html[data-theme='dark']", with no descendant or list parts`,
    );
  }
}

function resolveSourceView(
  option: NonNullable<MermaidKitOptions['sourceView']> | undefined,
  highlighter: NonNullable<SiteEnv['highlighter']>,
): ResolvedOptions['sourceView'] {
  if (option === false) return false;
  if (option === 'shiki' || option === 'expressive-code') return option;
  return highlighter === 'none' ? 'plain' : highlighter;
}

function resolveInject(option: unknown): ResolvedOptions['inject'] {
  if (option === undefined || typeof option === 'boolean') {
    const on = option ?? true;
    return { styles: on, palette: on, runtime: on };
  }
  if (typeof option !== 'object' || option === null || Array.isArray(option)) {
    throw new Error('mermaid-kit: inject must be a boolean or an object');
  }
  const values = option as Record<string, unknown>;
  const key = (name: 'styles' | 'palette' | 'runtime'): boolean => {
    const value = values[name];
    if (value === undefined) return true;
    if (typeof value !== 'boolean') {
      throw new Error(`mermaid-kit: inject.${name} must be a boolean`);
    }
    return value;
  };
  return { styles: key('styles'), palette: key('palette'), runtime: key('runtime') };
}

function resolveOnUnavailable(option: unknown): FeedOnUnavailable {
  if (option === undefined) return 'source';
  if (option !== 'source' && option !== 'error') {
    throw new Error(
      `mermaid-kit: feed.onUnavailable must be 'source' or 'error' (got ${JSON.stringify(option)})`,
    );
  }
  return option;
}

/** A boolean option, or its default. Throws on anything else, `null` included. */
function resolveBoolean(name: string, option: unknown, byDefault: boolean): boolean {
  if (option === undefined) return byDefault;
  if (typeof option !== 'boolean') {
    throw new Error(`mermaid-kit: ${name} must be a boolean (got ${JSON.stringify(option)})`);
  }
  return option;
}

/** Fills in the defaults and checks the values. Throws on a bad one, with a message that names the option. */
export function resolveOptions(user: MermaidKitOptions, env: SiteEnv = {}): ResolvedOptions {
  const darkSelector = user.darkSelector ?? DEFAULT_DARK_SELECTOR;
  checkDarkSelector(darkSelector);

  const figureClasses = [
    ...(env.figureClasses ?? []),
    ...(user.figureClass?.split(/\s+/).filter(Boolean) ?? []),
  ];

  const { validate } = user;
  const feed = user.feed === undefined ? {} : user.feed;
  const lightbox = user.lightbox ?? true;

  return {
    palette: user.palette === 'mermaid' ? 'mermaid' : resolvePalette(user.palette),
    darkSelector,
    ...resolveCaptions(user.captions),
    lightbox,
    tooltips: resolveBoolean('tooltips', user.tooltips, true),
    zoom: resolveBoolean('zoom', user.zoom, true) && lightbox,
    sourcePanel: resolveBoolean('sourcePanel', user.sourcePanel, true) && lightbox,
    // The source view is shown only by the lightbox's </> button, so without the lightbox
    // nothing could show it.
    sourceView: lightbox ? resolveSourceView(user.sourceView, env.highlighter ?? 'shiki') : false,
    figureClasses: [...new Set(figureClasses)],
    langs: resolveLangs(user.langs),
    fences: resolveFences(user.fences),
    validate:
      validate === undefined || validate === false
        ? false
        : validate === 'mermaid-lint'
          ? { onInvalid: 'code-block' }
          : { onInvalid: validate.onInvalid },
    feed:
      feed === false
        ? false
        : {
            mode: feed.mode ?? 'image',
            format: feed.format ?? 'png',
            scale: feed.scale ?? 2,
            onUnavailable: resolveOnUnavailable(feed.onUnavailable),
          },
    mermaidConfig: user.mermaidConfig ?? {},
    iconPacks: resolveIconPacks(user.iconPacks),
    motion: resolveBoolean('motion', user.motion, false),
    autoRegister: user.autoRegister ?? true,
    inject: resolveInject(user.inject),
  };
}

const FONT_FAMILY =
  'ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Merges `over` onto `base` without touching either. Arrays and scalars are replaced. */
function deepMerge(
  base: Record<string, unknown>,
  over: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(over)) {
    const existing = out[key];
    out[key] =
      isPlainObject(existing) && isPlainObject(value)
        ? deepMerge(existing, value)
        : isPlainObject(value)
          ? deepMerge({}, value)
          : value;
  }
  return out;
}

/** The object passed to `mermaid.initialize()` for one colour mode. */
export function mermaidInitConfig(o: ResolvedOptions, mode: Mode): Record<string, unknown> {
  // What the runtime needs whatever the diagrams look like.
  const runtime: Record<string, unknown> = {
    // Mermaid 13's default from npm as well. Stated, so only the kit's own `run()` draws.
    startOnLoad: false,
    // Without this, `run()` draws a "Syntax error" picture in place of a diagram that
    // fails, and the reader never sees its source.
    suppressErrorRendering: true,
  };
  if (o.palette === 'mermaid') {
    // Mermaid's own look: one of its themes by name, and nothing else of the kit's. No theme
    // variables, no font and no flowchart sizes, so a diagram is drawn as Mermaid draws it by
    // default. `mermaidConfig` is still merged over this, so a site's own `theme` wins.
    return deepMerge({ ...runtime, theme: MERMAID_THEMES[mode] }, o.mermaidConfig);
  }
  const pinned: Record<string, unknown> = {
    ...runtime,
    // No `layout` and no `look`: Mermaid 13's default layout is its built-in `layered` engine
    // (Mermaid 12 defaulted to ELK, which the kit pinned away), and `look` is gone, its classic
    // geometry now part of the `base` theme. Pinning `layout` would also override the engines
    // architecture and mindmap diagrams pick for themselves. ELK stays opt-in: a site opts in
    // with `mermaidConfig: { layout: 'elk' }`, and one diagram with its frontmatter config;
    // tests/build-output/elk.test.ts and tests/e2e/elk.spec.ts cover both.
    //
    // Mermaid 12 and 13 wrap flowchart labels at 120px (Mermaid 11: 200px) and widen every
    // node to at least 120px. Keep the Mermaid 11 sizing. The subgraph title margin is layout
    // space, so it has to come from Mermaid rather than CSS; Mermaid reads only `top`.
    flowchart: {
      wrappingWidth: 200,
      minNodeWidth: 0,
      subGraphTitleMargin: { top: 4 },
    },
    theme: 'base',
    fontFamily: FONT_FAMILY,
    themeVariables: themeVariables(o.palette[mode], mode),
  };
  return deepMerge(pinned, o.mermaidConfig);
}

/** What the browser runtime's `start()` is given, by the injected script or `<MermaidAssets>`. */
export function clientConfig(o: ResolvedOptions): ClientConfig {
  return {
    darkSelector: o.darkSelector,
    lightbox: o.lightbox,
    // Only when they are off, so a site that sets nothing sends the same config as before.
    ...(o.tooltips ? {} : { tooltips: false as const }),
    // The same for these two, which without the lightbox are off anyway.
    ...(o.lightbox && !o.zoom ? { zoom: false as const } : {}),
    ...(o.lightbox && !o.sourcePanel ? { sourcePanel: false as const } : {}),
    light: mermaidInitConfig(o, 'light'),
    dark: mermaidInitConfig(o, 'dark'),
    // Only with Mermaid's own look, so every other site sends the same config as before.
    ...(o.palette === 'mermaid' ? { palette: 'mermaid' as const } : {}),
    // Left out when there are none, so a site without packs sends the same config as before.
    ...(o.iconPacks.length ? { iconPacks: o.iconPacks } : {}),
    // The same for motion: only a site that turned it on sends the key.
    ...(o.motion ? { motion: true as const } : {}),
  };
}

/**
 * The full Mermaid config the kit draws with in one colour mode, given the options passed to
 * `mermaidKit()`: the pinned defaults, the palette's theme variables and `mermaidConfig` merged
 * over them. With `palette: 'mermaid'` it names Mermaid's `default` or `dark` theme and carries
 * no theme variables, font or sizes of the kit's. It is what the browser runtime passes to
 * `mermaid.initialize()`, for drawing a diagram outside a figure in the site's colours, such as in
 * a playground. It runs in the browser.
 * Throws on a bad palette or dark selector, as the integration does.
 */
export function resolveMermaidConfig(options: MermaidKitOptions, mode: Mode): MermaidConfig {
  // Typed from the `mermaid` peer with a type-only import, which compiles away. The object is
  // the kit's pinned settings with `mermaidConfig` merged over them, so it is Mermaid's config.
  return mermaidInitConfig(resolveOptions(options), mode) as MermaidConfig;
}

/** The file name of the stylesheet with the rules these settings need, and no others. */
export function stylesheetFor(
  config: Pick<ClientConfig, 'lightbox' | 'zoom' | 'sourcePanel'>,
): string {
  if (!config.lightbox) return 'styles-no-lightbox.css';
  const zoom = config.zoom === false ? '-no-zoom' : '';
  const sourcePanel = config.sourcePanel === false ? '-no-source-panel' : '';
  return `styles${zoom}${sourcePanel}.css`;
}
