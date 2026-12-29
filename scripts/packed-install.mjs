// Checks each packed tarball's file list, then installs them into copies of nine fixtures outside
// the workspace, each with its own install, and builds them. This proves what a site installing
// from npm gets: the `files` and `exports` fields, the licence and README, and that
// `<MermaidDiagram>`, which ships as source and imports `@merfolk-js/astro-mermaid-kit/internal` and
// `@merfolk-js/astro-mermaid-kit/grammar`, resolves from a real node_modules. The first three sites are the
// three ways the component's source view is rendered, the fourth is the Starlight plugin:
// - satteri-shiki: Shiki. `astro-expressive-code` is not installed, and the build must not need it.
// - satteri-ec: Expressive Code, which the site depends on.
// - starlight-satteri: Expressive Code through Starlight. The site does not depend on
//   `astro-expressive-code`, so under pnpm neither the site nor the kit can import it by name.
// - starlight-plugin-unified: `@merfolk-js/starlight-mermaid`. The site does not depend on the kit,
//   so under pnpm it cannot import the kit by name, and the kit has to find its own modules.
// plain-satteri, plain-markdown-it, vitepress, vitepress-2 and eleventy have no Astro: they install
// with strict peer dependencies, which fails if the core requires `astro` or another Markdown
// processor. The first two depend on the core, @merfolk-js/mermaid-kit, and build with their own
// script. The two VitePress sites depend on @merfolk-js/vitepress-mermaid-kit alone and eleventy on
// @merfolk-js/eleventy-mermaid-kit, and they get the core through it, as the Astro sites do through
// @merfolk-js/astro-mermaid-kit. The Eleventy build also bundles the browser runtime with esbuild,
// from the installed packages. No site without Astro gets the Astro package.
// Run `pnpm build` first. Set KEEP_PACKED_INSTALL=1 to keep the temp dir.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { FIXTURE, cleanEnv, installCopy, pack, run } from './packed-copy.mjs';

// The figure's class list is left open: Starlight sites add `not-content` to it.
const FIGURE = ['class="mermaid-figure', 'class="mermaid-source"'];

/**
 * A site to build.
 *
 * @typedef {object} Site
 * @property {string} fixture
 * @property {{ page: string, needs: string[], lacks?: string[] }[]} checks Pages, and what each must
 *   contain or must not.
 * @property {boolean} expressiveCode Whether `astro-expressive-code` resolves from the site's root.
 * @property {boolean} [kit] Whether the Astro package does. On an Astro site it does unless `false`.
 * @property {boolean} [astro] `false` is a site without Astro: a strict install that must not bring
 *   it, and a build by the site's `build.mjs` or by `cli`.
 * @property {(folder: string) => void} [cli] Runs the site's build command, given the site's folder.
 * @property {string[]} [files] Must be in the build output too.
 * @property {string[]} [ignorePeers] Peers that a package which is not ours leaves missing.
 */

/** @type {Site[]} */
const SITES = [
  {
    fixture: FIXTURE,
    expressiveCode: false,
    checks: [
      { page: 'flowchart/index.html', needs: FIGURE },
      // The <MermaidDiagram> page. Its source view is highlighted by Shiki (`astro-code`).
      {
        page: 'component/index.html',
        needs: [...FIGURE, 'astro-code'],
        lacks: ['expressive-code'],
      },
    ],
  },
  {
    fixture: 'satteri-ec',
    expressiveCode: true,
    checks: [
      { page: 'flowchart/index.html', needs: [...FIGURE, 'class="expressive-code"'] },
      // Its source view is rendered by Expressive Code's <Code>.
      {
        page: 'component/index.html',
        needs: [...FIGURE, 'class="expressive-code"', 'class="copy"'],
        lacks: ['astro-code'],
      },
    ],
  },
  {
    fixture: 'starlight-satteri',
    expressiveCode: false,
    checks: [
      { page: 'flowchart/index.html', needs: [...FIGURE, 'class="expressive-code"'] },
      {
        page: 'component/index.html',
        needs: [...FIGURE, 'class="expressive-code"', 'class="copy"'],
        lacks: ['astro-code'],
      },
      {
        page: 'starlight-component/index.html',
        needs: [...FIGURE, 'class="expressive-code"', 'class="copy"'],
        lacks: ['astro-code'],
      },
    ],
  },
  {
    fixture: 'starlight-plugin-unified',
    expressiveCode: false,
    kit: false,
    checks: [
      { page: 'flowchart/index.html', needs: [...FIGURE, 'class="expressive-code"'] },
      {
        page: 'starlight-component/index.html',
        needs: [...FIGURE, 'class="expressive-code"', 'class="copy"'],
        lacks: ['astro-code'],
      },
    ],
  },
  {
    fixture: 'plain-satteri',
    astro: false,
    expressiveCode: false,
    checks: [{ page: 'flowchart/index.html', needs: [...FIGURE, 'class="mermaid-caption"'] }],
  },
  {
    fixture: 'plain-markdown-it',
    astro: false,
    expressiveCode: false,
    checks: [{ page: 'flowchart/index.html', needs: [...FIGURE, 'class="mermaid-caption"'] }],
  },
  // The same site on VitePress 1 and on VitePress 2.
  ...[
    // VitePress 1's search asks for it and does not list it. VitePress 2 needs no exception.
    { fixture: 'vitepress', ignorePeers: ['search-insights'] },
    { fixture: 'vitepress-2', ignorePeers: [] },
  ].map((site) => ({
    ...site,
    astro: false,
    cli: (/** @type {string} */ folder) =>
      run('pnpm', ['exec', 'vitepress', 'build', basename(folder)], dirname(folder)),
    expressiveCode: false,
    checks: [
      { page: 'flowchart.html', needs: [...FIGURE, 'class="mermaid-caption"', 'class="shiki '] },
      { page: 'mustache.html', needs: [...FIGURE, 'A{{Prepare}} --&gt; B{{ 1 + 1 }}'] },
    ],
  })),
  {
    fixture: 'eleventy',
    astro: false,
    // Eleventy builds the folder it runs in.
    cli: (site) => run('node', [join(dirname(site), 'node_modules/@11ty/eleventy/cmd.cjs')], site),
    expressiveCode: false,
    checks: [
      {
        page: 'posts/login/index.html',
        needs: [...FIGURE, 'class="mermaid-caption"', 'src="/_mermaid-kit/main.js"'],
      },
      // No Playwright is installed here, so the feed has the diagrams' source.
      { page: 'feed.xml', needs: ['class=&quot;language-mermaid&quot;'] },
    ],
    files: ['_mermaid-kit/main.js', '_mermaid-kit/styles.css'],
  },
];

/**
 * Whether a package resolves from the site's root in `dir`.
 *
 * @param {string} name
 * @param {string} dir
 */
function resolves(name, dir) {
  try {
    execFileSync(
      'node',
      ['--input-type=module', '-e', `import.meta.resolve(${JSON.stringify(name)});`],
      { cwd: dir, stdio: 'ignore', env: cleanEnv() },
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Installs the tarballs into a copy of the site's fixture in `dir`, builds it and checks it.
 *
 * @param {Site} site
 * @param {string} dir
 * @param {Record<string, string>} tarballs
 */
function buildSite(site, dir, tarballs) {
  let ok = true;
  const fail = (/** @type {string} */ message) => {
    console.error(`packed-install: ${site.fixture}: ${message}`);
    ok = false;
  };
  const { astro = true, cli, ignorePeers = [], files = [] } = site;
  mkdirSync(dir);
  installCopy(dir, tarballs, site.fixture, { strictPeers: !astro, ignorePeers });

  // The install is what the site's kind says: the Shiki and Starlight builds below pass
  // without `astro-expressive-code` in the site's own dependencies.
  const expected = {
    'astro-expressive-code': site.expressiveCode,
    '@merfolk-js/astro-mermaid-kit': site.kit ?? astro,
  };
  for (const [name, visible] of Object.entries(expected)) {
    if (resolves(name, dir) !== visible) {
      fail(`${name} ${visible ? 'does not resolve' : 'resolves'} from the site`);
    }
  }

  // Every installed package, also one only a dependency can reach, has a folder in .pnpm.
  const packages = readdirSync(join(dir, 'node_modules', '.pnpm'));
  if (packages.some((name) => name.startsWith('astro@')) !== astro) {
    fail(`astro is ${astro ? 'not ' : ''}installed`);
  }
  // The core reaches every site, from its tarball; the Astro package only the Astro ones.
  if (!packages.some((name) => name.startsWith('@merfolk-js+mermaid-kit@file+'))) {
    fail('the core package is not installed from its tarball');
  }
  if (packages.some((name) => name.startsWith('@merfolk-js+astro-mermaid-kit@')) !== astro) {
    fail(`the Astro package is ${astro ? 'not ' : ''}installed`);
  }

  if (astro) run('pnpm', ['exec', 'astro', 'build', '--root', site.fixture], dir);
  else if (cli) cli(join(dir, site.fixture));
  else run('node', [join(site.fixture, 'build.mjs')], dir);

  const dist = join(dir, site.fixture, 'dist');
  for (const { page, needs, lacks = [] } of site.checks) {
    const file = join(dist, page);
    const html = existsSync(file) ? readFileSync(file, 'utf8') : '';
    const missing = needs.filter((text) => !html.includes(text));
    // Looked for in the source views only: the rest of the page is not the kit's.
    const unwanted = lacks.filter((text) => sourceViews(html).some((view) => view.includes(text)));
    if (!html) fail(`${page} was not built`);
    else if (missing.length) fail(`${page} lacks ${missing.join(', ')}`);
    else if (unwanted.length) fail(`${page} has ${unwanted.join(', ')} in a source view`);
    else console.log(`packed-install: ${site.fixture}: ${page} ok`);
  }
  for (const file of files) {
    if (!existsSync(join(dist, file))) fail(`${file} was not written`);
  }
  return ok;
}

/**
 * The source views in a page: the text from each `mermaid-source` to the next figure or the end.
 *
 * @param {string} html
 */
function sourceViews(html) {
  return html
    .split('class="mermaid-source"')
    .slice(1)
    .map((rest) => rest.replace(/class="mermaid-figure[^]*/, ''));
}

/** Files each tarball must hold, under its `package/` folder. */
const REQUIRED_FILES = ['LICENSE', 'README.md', 'package.json'];

/**
 * The tarball's files, relative to its `package/` folder.
 *
 * @param {string} tarball
 */
function tarballFiles(tarball) {
  return execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .map((path) => path.replace(/^package\//, ''));
}

/**
 * Problems with the tarball's file list: a required file missing, or a test file shipped.
 *
 * @param {string[]} files
 */
function checkTarball(files) {
  const problems = REQUIRED_FILES.filter((file) => !files.includes(file)).map(
    (file) => `lacks ${file}`,
  );
  const tests = files.filter((file) => /\.test\.[^/]+$/.test(basename(file)));
  if (tests.length) problems.push(`ships test files: ${tests.join(', ')}`);
  return problems;
}

const temp = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-packed-'));
let failed = false;
try {
  const tarballs = pack(temp);
  for (const [name, tarball] of Object.entries(tarballs)) {
    const problems = checkTarball(tarballFiles(tarball));
    if (problems.length) throw new Error(`${name}: the tarball ${problems.join('; ')}`);
    console.log(
      `packed-install: ${name}: the tarball holds ${REQUIRED_FILES.join(', ')} and no test files`,
    );
  }

  const dirOf = (/** @type {string} */ fixture) => join(temp, `${fixture}-site`);
  for (const site of SITES) {
    if (!buildSite(site, dirOf(site.fixture), tarballs)) failed = true;
  }
  // The package-level checks below run in the first site's install.
  const install = dirOf(FIXTURE);

  // The stylesheets a site imports through its own CSS pipeline are self-contained: they have no
  // @import to resolve from the site's folders, and styles.css has mermaid-lightbox's rules inlined.
  // Each has the rules of the parts it is for, and no others.
  const KIT = 'pre.mermaid {';
  const LIGHTBOX = '.mermaid-lightbox-image';
  const ZOOM = '.mermaid-lightbox-zoom > button';
  const PANEL = '.mermaid-lightbox-source-panel {';
  for (const { file, has, lacks } of [
    { file: 'styles.css', has: [KIT, LIGHTBOX, ZOOM, PANEL], lacks: [] },
    { file: 'styles-no-zoom.css', has: [KIT, LIGHTBOX, PANEL], lacks: [ZOOM] },
    { file: 'styles-no-source-panel.css', has: [KIT, LIGHTBOX, ZOOM], lacks: [PANEL] },
    { file: 'styles-no-zoom-no-source-panel.css', has: [KIT, LIGHTBOX], lacks: [ZOOM, PANEL] },
    { file: 'styles-no-lightbox.css', has: [KIT], lacks: [LIGHTBOX, ZOOM, PANEL] },
  ]) {
    const name = `@merfolk-js/astro-mermaid-kit/${file}`;
    const stylesheet = readFileSync(
      execFileSync(
        'node',
        [
          '--input-type=module',
          '-e',
          `console.log(new URL(import.meta.resolve('${name}')).pathname);`,
        ],
        { cwd: install, encoding: 'utf8', env: cleanEnv() },
      ).trim(),
      'utf8',
    );
    const problems = [
      ...(/@import\b/.test(stylesheet) ? ['has an @import'] : []),
      ...has.filter((rule) => !stylesheet.includes(rule)).map((rule) => `lacks ${rule}`),
      ...lacks.filter((rule) => stylesheet.includes(rule)).map((rule) => `has ${rule}`),
    ];
    if (problems.length) {
      console.error(`packed-install: ${name} ${problems.join(', ')}`);
      failed = true;
    } else {
      console.log(`packed-install: ${name} is self-contained`);
    }
  }

  // The browser-safe entry resolves from a real install and runs without the integration.
  // The plugin passes it on, for a site that has not installed the kit.
  for (const { entry, cwd } of [
    { entry: '@merfolk-js/astro-mermaid-kit/mermaid-config', cwd: install },
    {
      entry: '@merfolk-js/starlight-mermaid/mermaid-config',
      cwd: dirOf('starlight-plugin-unified'),
    },
  ]) {
    const config = execFileSync(
      'node',
      [
        '--input-type=module',
        '-e',
        `const m = await import('${entry}'); ` +
          "console.log(m.resolveMermaidConfig({ palette: 'rose-teal' }, 'dark').theme);",
      ],
      { cwd, encoding: 'utf8', env: cleanEnv() },
    ).trim();
    if (config === 'base') {
      console.log(`packed-install: ${entry} ok`);
    } else {
      console.error(`packed-install: ${entry} gave ${config}`);
      failed = true;
    }
  }
} catch (error) {
  console.error(`packed-install: ${error instanceof Error ? error.message : String(error)}`);
  failed = true;
} finally {
  if (process.env.KEEP_PACKED_INSTALL === '1') console.log(`packed-install: kept ${temp}`);
  else rmSync(temp, { recursive: true, force: true });
}

if (failed) process.exit(1);
console.log(
  `packed-install: the packed packages install and build on ${SITES.map((site) => site.fixture).join(', ')}`,
);
