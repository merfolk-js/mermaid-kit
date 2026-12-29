import { defineConfig, devices } from '@playwright/test';
import {
  ELEVENTY,
  FIXTURES,
  INJECT_OFF,
  OWN_LOOK,
  PLAIN_SITES,
  VITEPRESS_SITES,
} from './tests/build-output/fixtures.js';
import type { FixtureOptions } from './tests/e2e/helpers.js';
import { portBase } from './tests/port-base.js';

const CI = !!process.env.CI;

/**
 * Each fixture's preview server gets its own port: 4401 for the first, 4407 for the last. The
 * inject-off build of satteri-shiki comes after them. `E2E_PORT_BASE` moves them all, for a machine
 * where another checkout's servers run: outside CI a server already on a port is reused, whichever
 * build it serves.
 */
const PORT_BASE = portBase();
const port = (index: number) => PORT_BASE + index;
const INJECT_OFF_PORT = port(FIXTURES.length);
/** Runs only against the inject-off build, which no other project serves. */
const INJECT_OFF_SPEC = 'inject-off.spec.ts';
/**
 * The spec the Firefox and WebKit projects run, on one Shiki and one Expressive Code fixture. The
 * Chromium projects run it with every other spec.
 */
const SMOKE_SPEC = 'smoke.spec.ts';
const SMOKE_FIXTURES = ['satteri-shiki', 'satteri-ec'];
const SMOKE_BROWSERS = { firefox: devices['Desktop Firefox'], webkit: devices['Desktop Safari'] };
/**
 * With `E2E_LIGHT=1` (set by CI on pull requests), these fixtures run a light pass: the smoke spec
 * and the render routes whose markup differs by pipeline (`light` in render.spec.ts). The other
 * three still run every spec, and between them cover both Markdown processors, both highlighters,
 * Starlight, and every check that runs on one fixture only. Pushes to main run everything.
 */
const LIGHT = process.env.E2E_LIGHT === '1';
const LIGHT_FIXTURES = ['unified-shiki', 'starlight-satteri'];
const LIGHT_SPECS = [SMOKE_SPEC, 'render.spec.ts'];
/**
 * These always run the light pass. The Starlight plugin sets up the same kit, and the build-output
 * suites check that its pages have the same markup, so this checks that the runtime reaches them.
 */
const PLUGIN_FIXTURES = ['starlight-plugin-satteri', 'starlight-plugin-unified'];
/** The built docs site, after the fixtures, and the specs that run against it. */
const DOCS_PORT = port(FIXTURES.length + 1);
const DOCS_SPEC = 'docs-*.spec.ts';
/** The sites without Astro, and the one spec that runs against them. */
const plainPort = (index: number) => port(FIXTURES.length + 2 + index);
const PLAIN_SPEC = 'plain.spec.ts';
/** The VitePress sites, and the one spec that runs against them. */
const vitepressPort = (index: number) => plainPort(PLAIN_SITES.length + index);
const VITEPRESS_SPEC = 'vitepress.spec.ts';
/** The Eleventy site: its build, its inject-off build, and the one spec that runs on both. */
const ELEVENTY_PORT = vitepressPort(VITEPRESS_SITES.length);
const ELEVENTY_SITES = [
  { name: ELEVENTY.name, outDir: 'dist', port: ELEVENTY_PORT },
  { name: `${ELEVENTY.name}-inject-off`, outDir: ELEVENTY.injectOffDir, port: ELEVENTY_PORT + 1 },
];
const ELEVENTY_SPEC = 'eleventy.spec.ts';
/** satteri-shiki's own-look build, after them all, and the one spec that runs against it. */
const OWN_LOOK_PORT = ELEVENTY_PORT + ELEVENTY_SITES.length;
const OWN_LOOK_SPEC = 'own-look.spec.ts';

// Browser tests for the kit's runtime on every fixture site: rendering, colour modes, the
// lightbox and view transitions. Every spec runs in Chromium; Firefox and WebKit run the smoke
// spec on two fixtures. The `docs-site` project runs axe on the built docs site, and the plain,
// VitePress and Eleventy projects run one spec each on the sites without Astro. The inject-off and
// own-look builds of satteri-shiki have a project and a spec each. They run against
// `astro preview` (`vite preview` and `vitepress preview` for the others), so run `pnpm build` and
// `pnpm build:fixtures` first.
export default defineConfig<FixtureOptions>({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  // Playwright's default is half the cores, 2 on GitHub's 4-vCPU runner. The specs wait on the
  // browser, not on each other, so CI uses every core.
  ...(CI ? { workers: '100%' } : {}),
  reporter: CI ? [['github'], ['list']] : 'list',
  use: {
    // Start every test in light mode, whatever the machine's setting: Starlight follows it.
    colorScheme: 'light',
    trace: 'on-first-retry',
  },
  webServer: [
    ...FIXTURES.map((fixture, index) => ({
      // Astro 7 moves `astro preview` to the background when it detects a coding agent, which
      // makes the command exit at once. `--ignore-lock` keeps it in the foreground, where
      // Playwright can stop it when the run ends.
      command: `pnpm exec astro preview --port ${port(index)} --ignore-lock`,
      cwd: fixture.dir,
      // Not every fixture has a home page; every one has the flowchart.
      url: `http://localhost:${port(index)}/flowchart/`,
      reuseExistingServer: !CI,
    })),
    {
      // The fixture's config reads the same switches, so preview serves the inject-off output.
      command: `pnpm exec astro preview --port ${INJECT_OFF_PORT} --ignore-lock`,
      cwd: INJECT_OFF.fixture.dir,
      env: { ...INJECT_OFF.env },
      url: `http://localhost:${INJECT_OFF_PORT}/assets/`,
      reuseExistingServer: !CI,
    },
    {
      // docs-site/dist/, which `pnpm build:fixtures` builds last.
      command: `pnpm exec astro preview --port ${DOCS_PORT} --ignore-lock`,
      cwd: 'docs-site',
      url: `http://localhost:${DOCS_PORT}/`,
      reuseExistingServer: !CI,
    },
    ...PLAIN_SITES.map((site, index) => ({
      command: `pnpm exec vite preview --port ${plainPort(index)} --strictPort`,
      cwd: site.dir,
      url: `http://localhost:${plainPort(index)}/flowchart/`,
      reuseExistingServer: !CI,
    })),
    ...VITEPRESS_SITES.map((site, index) => ({
      command: `pnpm exec vitepress preview --port ${vitepressPort(index)}`,
      cwd: site.dir,
      url: `http://localhost:${vitepressPort(index)}/flowchart.html`,
      reuseExistingServer: !CI,
    })),
    ...ELEVENTY_SITES.map((site) => ({
      // Both servers run in one project, which Vite refuses without --bypass-lock.
      command: `pnpm exec vite preview --outDir ${site.outDir} --port ${site.port} --strictPort --bypass-lock`,
      cwd: ELEVENTY.dir,
      url: `http://localhost:${site.port}/posts/login/`,
      reuseExistingServer: !CI,
    })),
    {
      // As for the inject-off build: the switches make preview serve `dist-own-look/`.
      command: `pnpm exec astro preview --port ${OWN_LOOK_PORT} --ignore-lock`,
      cwd: OWN_LOOK.fixture.dir,
      env: { ...OWN_LOOK.env },
      url: `http://localhost:${OWN_LOOK_PORT}/fence-flags/`,
      reuseExistingServer: !CI,
    },
  ],
  projects: [
    ...FIXTURES.map((fixture, index) => {
      const light =
        PLUGIN_FIXTURES.includes(fixture.name) || (LIGHT && LIGHT_FIXTURES.includes(fixture.name));
      return {
        name: fixture.name,
        testIgnore: [
          INJECT_OFF_SPEC,
          OWN_LOOK_SPEC,
          DOCS_SPEC,
          PLAIN_SPEC,
          VITEPRESS_SPEC,
          ELEVENTY_SPEC,
        ],
        ...(light ? { testMatch: LIGHT_SPECS } : {}),
        use: {
          ...devices['Desktop Chrome'],
          baseURL: `http://localhost:${port(index)}`,
          fixture,
          light,
        },
      };
    }),
    {
      name: INJECT_OFF.name,
      testMatch: INJECT_OFF_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://localhost:${INJECT_OFF_PORT}`,
        fixture: INJECT_OFF.fixture,
      },
    },
    {
      name: OWN_LOOK.name,
      testMatch: OWN_LOOK_SPEC,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: `http://localhost:${OWN_LOOK_PORT}`,
        fixture: OWN_LOOK.fixture,
      },
    },
    {
      // axe on the docs site, and its header, sidebar, search dialog and page actions, in Chromium.
      // Its specs use no fixture.
      name: 'docs-site',
      testMatch: DOCS_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${DOCS_PORT}` },
    },
    ...PLAIN_SITES.map((site, index) => ({
      name: site.name,
      testMatch: PLAIN_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${plainPort(index)}` },
    })),
    ...VITEPRESS_SITES.map((site, index) => ({
      name: site.name,
      testMatch: VITEPRESS_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${vitepressPort(index)}` },
    })),
    ...ELEVENTY_SITES.map((site) => ({
      name: site.name,
      testMatch: ELEVENTY_SPEC,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${site.port}` },
    })),
    ...Object.entries(SMOKE_BROWSERS).flatMap(([browser, device]) =>
      SMOKE_FIXTURES.map((name) => {
        const index = FIXTURES.findIndex((fixture) => fixture.name === name);
        if (index === -1) throw new Error(`playwright.config: no fixture named ${name}`);
        return {
          name: `${browser}-${name}`,
          testMatch: SMOKE_SPEC,
          use: { ...device, baseURL: `http://localhost:${port(index)}`, fixture: FIXTURES[index]! },
        };
      }),
    ),
  ],
});
