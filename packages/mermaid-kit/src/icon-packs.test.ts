import type { Mermaid } from 'mermaid';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { resolveIconPacks } from './icon-packs.js';
import type { IconifyIconSet, IconPackOption } from './icon-packs.js';
import { clientConfig, resolveOptions } from './options.js';
import type { SiteEnv } from './options.js';

const ICONS = { prefix: 'kit', icons: { box: { body: '<rect width="16" height="16"/>' } } };
const plain: SiteEnv = { highlighter: 'none' };

describe('resolveIconPacks', () => {
  it('is empty when the option is not set', () => {
    expect(resolveIconPacks(undefined)).toEqual([]);
  });

  it('keeps url and inline packs in order', () => {
    expect(
      resolveIconPacks([
        { name: 'logos', url: 'https://unpkg.com/@iconify-json/logos@1/icons.json' },
        { name: 'kit', icons: ICONS },
        { name: 'local-set', url: '/icons/local.json' },
      ]),
    ).toEqual([
      { name: 'logos', url: 'https://unpkg.com/@iconify-json/logos@1/icons.json' },
      { name: 'kit', icons: ICONS },
      { name: 'local-set', url: '/icons/local.json' },
    ]);
  });

  it('copies inline icons, so later changes to the object do not leak in', () => {
    const icons = structuredClone(ICONS);
    const [pack] = resolveIconPacks([{ name: 'kit', icons }]);
    icons.icons.box.body = 'changed';
    expect(pack).toEqual({ name: 'kit', icons: ICONS });
  });

  it.each([
    [{}, /must be an array/],
    ['logos', /must be an array/],
    [[null], /iconPacks\[0\] must be \{ name, url \} or \{ name, icons \}/],
    [[{ url: '/a.json' }], /iconPacks\[0\]\.name must be an Iconify prefix/],
    [[{ name: 'Logos', url: '/a.json' }], /name must be an Iconify prefix.*"Logos"/],
    [[{ name: 'a:b', url: '/a.json' }], /name must be an Iconify prefix/],
    [[{ name: 'a--b', url: '/a.json' }], /name must be an Iconify prefix/],
    [[{ name: 'logos' }], /"logos"\) needs exactly one of url and icons/],
    [[{ name: 'logos', url: '/a.json', icons: ICONS }], /needs exactly one of url and icons/],
    [[{ name: 'logos', url: '' }], /url must be a non-empty string/],
    [[{ name: 'logos', url: 42 }], /url must be a non-empty string/],
    [[{ name: 'logos', url: 'javascript:alert(1)' }], /must be an http\(s\) URL or a path/],
    [[{ name: 'logos', url: 'data:application/json,{}' }], /must be an http\(s\) URL or a path/],
    [[{ name: 'logos', icons: [] }], /icons must be an Iconify JSON object/],
    [[{ name: 'logos', icons: { icons: {} } }], /at least one icon/],
    [
      [{ name: 'logos', icons: { icons: { a: { width: 1 } } } }],
      /\["a"\] must be an object with a string "body"/,
    ],
    [[{ name: 'logos', icons: ICONS, colour: 'red' }], /unknown keys: colour/],
    [
      [
        { name: 'logos', url: '/a.json' },
        { name: 'logos', icons: ICONS },
      ],
      /iconPacks\[1\]: the icon pack "logos" is registered twice/,
    ],
  ])('rejects %j', (option, message) => {
    expect(() => resolveIconPacks(option)).toThrow(message);
  });

  it('rejects a loader function, naming the data forms to use instead', () => {
    const loader = () => Promise.resolve(ICONS);
    expect(() => resolveIconPacks([{ name: 'logos', loader }])).toThrow(
      /iconPacks\[0\] \("logos"\) has a loader function, which cannot be sent to the browser.*\{ name, icons \}.*\{ name, url \}/,
    );
  });

  it('rejects icons that are not plain data', () => {
    class IconSet {
      icons = { box: { body: '' } };
    }
    expect(() => resolveIconPacks([{ name: 'kit', icons: new IconSet() }])).toThrow(
      /must be an Iconify JSON object/,
    );
    const cyclic: Record<string, unknown> = { icons: { box: { body: '' } } };
    cyclic.self = cyclic;
    expect(() => resolveIconPacks([{ name: 'kit', icons: cyclic }])).toThrow(/plain JSON data/);
  });
});

describe('icon packs in the client config', () => {
  it('sends names, URLs and inline data, and nothing else', () => {
    const resolved = resolveOptions(
      {
        iconPacks: [
          { name: 'remote', url: '/icons/remote.json' },
          { name: 'kit', icons: ICONS },
        ],
      },
      plain,
    );
    const config = clientConfig(resolved);
    expect(config.iconPacks).toEqual([
      { name: 'remote', url: '/icons/remote.json' },
      { name: 'kit', icons: ICONS },
    ]);
    // It survives the trip through JSON unchanged.
    expect(JSON.parse(JSON.stringify(config))).toEqual(config);
  });

  it('leaves iconPacks out of the config of a site without packs', () => {
    expect(clientConfig(resolveOptions({}, plain))).not.toHaveProperty('iconPacks');
    expect(clientConfig(resolveOptions({ iconPacks: [] }, plain))).not.toHaveProperty('iconPacks');
  });

  it('throws from resolveOptions, at config time', () => {
    expect(() => resolveOptions({ iconPacks: [{ name: 'Bad', url: '/a.json' }] }, plain)).toThrow(
      /^mermaid-kit: iconPacks\[0\]\.name/,
    );
  });
});

// Iconify's `IconifyJSON`, as Mermaid's own types name it: what `getIcons()` from `@iconify/utils`
// and an `@iconify-json/*` package's JSON give a site.
type IconifyJSON = Extract<
  Parameters<Mermaid['registerIconPacks']>[0][number],
  { icons: unknown }
>['icons'];

describe('the iconPacks types', () => {
  it('accept Iconify JSON as getIcons() returns it', () => {
    expectTypeOf<IconifyJSON>().toExtend<IconifyIconSet>();
    expectTypeOf<{ name: string; icons: IconifyJSON }>().toExtend<IconPackOption>();
  });
});
