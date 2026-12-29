// The `iconPacks` option: Iconify icon sets for Mermaid's architecture diagrams and flowchart
// icon shapes. A pack reaches the browser inside the client config, so it may only be data: a
// name with a URL to fetch, or a name with the icon set itself. Imports nothing from Node:
// `resolveOptions` may run in the browser.

/**
 * An icon set in Iconify's JSON format, as an `@iconify-json/*` package's `icons.json` holds it
 * and `getIcons()` from `@iconify/utils` returns it. Only `icons` is required.
 */
export interface IconifyIconSet {
  /** The set's own name. Not read: diagrams use the pack's `name`. */
  prefix?: string;
  // No index signatures: Iconify's own `IconifyJSON` and `IconifyIcon` interfaces have none, so
  // they would not be assignable. Other fields of the set are kept as they are.
  /** The icons by name, each with its SVG content. */
  icons: Record<string, { body: string }>;
}

/** One entry of `iconPacks`: a name and either `url` or `icons`. */
export type IconPackOption =
  | {
      /** The prefix diagrams use, as in `logos:postgresql`. */
      name: string;
      /**
       * Where the browser fetches the icon set's JSON from, the first time a diagram on the page
       * uses one of its icons. Fetched as written: a path from the domain root includes the
       * site's `base`.
       */
      url: string;
    }
  | {
      /** The prefix diagrams use, as in `logos:postgresql`. */
      name: string;
      /** The icon set itself, in Iconify's JSON format. Needs no request. */
      icons: IconifyIconSet;
    };

/** A checked pack, as it is sent to the browser. */
export type ResolvedIconPack =
  { name: string; url: string } | { name: string; icons: IconifyIconSet };

/**
 * The start of the error the browser runtime logs for a pack that fails to load or register. The
 * feed renderer fails the build on it, so a feed image never ships with placeholder icons.
 */
export const ICON_PACK_ERROR = '[mermaid-kit] Icon pack';

// Iconify's rule for a prefix, which Mermaid applies when it reads `prefix:name` from a diagram.
const PREFIX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function fail(message: string): never {
  throw new Error(`mermaid-kit: ${message}`);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value) as unknown;
  return proto === Object.prototype || proto === null;
}

function checkUrl(url: unknown, where: string): string {
  if (typeof url !== 'string' || url.trim() === '') fail(`${where}.url must be a non-empty string`);
  let protocol: string;
  try {
    // Relative URLs are resolved against the page; only the scheme is checked here.
    protocol = new URL(url, 'https://example.invalid/').protocol;
  } catch {
    fail(`${where}.url "${url}" is not a valid URL`);
  }
  if (protocol !== 'https:' && protocol !== 'http:') {
    fail(`${where}.url "${url}" must be an http(s) URL or a path`);
  }
  return url;
}

function checkIcons(icons: unknown, where: string): IconifyIconSet {
  if (!isPlainObject(icons)) fail(`${where}.icons must be an Iconify JSON object`);
  const set = icons.icons;
  if (!isPlainObject(set) || Object.keys(set).length === 0) {
    fail(`${where}.icons must have an "icons" object with at least one icon, as Iconify JSON does`);
  }
  for (const [key, icon] of Object.entries(set)) {
    if (!isPlainObject(icon) || typeof icon.body !== 'string') {
      fail(`${where}.icons.icons["${key}"] must be an object with a string "body"`);
    }
  }
  // It travels to the browser as JSON, so it has to survive the trip unchanged.
  let json: string;
  try {
    json = JSON.stringify(icons);
  } catch {
    fail(`${where}.icons must be plain JSON data`);
  }
  return JSON.parse(json) as IconifyIconSet;
}

/**
 * Checks `iconPacks` and returns the packs as the browser receives them. Throws, at config time,
 * on anything that could not be sent as data, such as astro-mermaid's `loader` function.
 */
export function resolveIconPacks(option: unknown): ResolvedIconPack[] {
  if (option === undefined) return [];
  if (!Array.isArray(option))
    fail('iconPacks must be an array of { name, url } or { name, icons }');
  const seen = new Set<string>();
  return option.map((pack: unknown, i): ResolvedIconPack => {
    const where = `iconPacks[${i}]`;
    if (!isPlainObject(pack)) fail(`${where} must be { name, url } or { name, icons }`);
    const { name } = pack;
    if (typeof name !== 'string' || !PREFIX.test(name)) {
      fail(
        `${where}.name must be an Iconify prefix: lowercase letters, digits and single hyphens, ` +
          `like "logos" or "simple-icons" (got ${JSON.stringify(name)})`,
      );
    }
    if (seen.has(name)) fail(`${where}: the icon pack "${name}" is registered twice`);
    seen.add(name);
    if ('loader' in pack) {
      fail(
        `${where} ("${name}") has a loader function, which cannot be sent to the browser. Give ` +
          'the icon set as data instead: { name, icons } with the JSON imported at build time, ' +
          'or { name, url } for the browser to fetch.',
      );
    }
    const extra = Object.keys(pack).filter((key) => !['name', 'url', 'icons'].includes(key));
    if (extra.length) fail(`${where} ("${name}") has unknown keys: ${extra.join(', ')}`);
    const hasUrl = pack.url !== undefined;
    const hasIcons = pack.icons !== undefined;
    if (hasUrl === hasIcons) fail(`${where} ("${name}") needs exactly one of url and icons`);
    return hasUrl
      ? { name, url: checkUrl(pack.url, where) }
      : { name, icons: checkIcons(pack.icons, where) };
  });
}
