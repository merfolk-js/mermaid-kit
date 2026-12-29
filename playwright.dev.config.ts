import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { portBase } from './tests/port-base.js';

// Browser checks against `astro dev` and `vitepress dev`, run by scripts/dev-check.mjs. The
// fixtures are copies with the packed tarballs installed, not the workspace links: Vite's
// dependency optimiser treats a linked package differently, which hides dev-only failures. The
// script sets DEV_CHECK_ROOT to the folder holding the copies.
const root = process.env.DEV_CHECK_ROOT;
if (!root) throw new Error('playwright.dev.config.ts is run by scripts/dev-check.mjs');

/** Each runs only against its own Starlight site or sites. */
const EXPRESSIVE_CODE_SPEC = 'expressive-code.spec.ts';
const PLUGIN_SPEC = 'starlight-plugin.spec.ts';
const VITEPRESS_SPEC = 'vitepress.spec.ts';

/** 4501 for the first server: 100 above playwright.config.ts's, so `E2E_PORT_BASE` moves both. */
const PORT_BASE = portBase() + 100;

interface Server {
  name: string;
  /** The folder with the install, relative to `root`. */
  install: string;
  /** The fixture copy in it. */
  dir: string;
  port: number;
  env: Record<string, string>;
  /** The only specs the project runs. Without it, every spec that is not another project's. */
  specs?: string[];
  /** Whether it is a VitePress site, run with `vitepress dev`. */
  vitepress?: boolean;
}

const SERVERS: Server[] = [
  // The integration injects the runtime and the stylesheet.
  { name: 'dev-injected', install: 'shiki-site', dir: 'satteri-shiki', port: PORT_BASE, env: {} },
  // inject: false; /assets/ gets the runtime from <MermaidAssets />.
  {
    name: 'dev-mermaid-assets',
    install: 'shiki-site',
    dir: 'satteri-shiki-inject-off',
    port: PORT_BASE + 1,
    env: { MERMAID_KIT_INJECT: 'false' },
  },
  // Starlight, in its own install: <MermaidDiagram> renders its source with Expressive Code.
  {
    name: 'dev-expressive-code',
    install: 'expressive-code-site',
    dir: 'starlight-satteri',
    port: PORT_BASE + 2,
    env: {},
    specs: [EXPRESSIVE_CODE_SPEC],
  },
  // The Starlight plugin, on a site that does not install the kit itself.
  {
    name: 'dev-starlight-plugin',
    install: 'starlight-plugin-site',
    dir: 'starlight-plugin-satteri',
    port: PORT_BASE + 3,
    env: {},
    specs: [PLUGIN_SPEC, EXPRESSIVE_CODE_SPEC],
  },
  // VitePress, with both packages installed from their tarballs.
  {
    name: 'dev-vitepress',
    install: 'vitepress-site',
    dir: 'vitepress',
    port: PORT_BASE + 4,
    env: {},
    specs: [VITEPRESS_SPEC],
    vitepress: true,
  },
  // The same site, on VitePress 2.
  {
    name: 'dev-vitepress-2',
    install: 'vitepress-2-site',
    dir: 'vitepress-2',
    port: PORT_BASE + 5,
    env: {},
    specs: [VITEPRESS_SPEC],
    vitepress: true,
  },
];

export default defineConfig({
  testDir: 'tests/e2e-dev',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { colorScheme: 'light' },
  webServer: SERVERS.map(({ install, dir, port, env, vitepress }) => ({
    // `--root`: the fixture copy has no package.json of its own (the install is in `root`), and
    // pnpm 10 runs `pnpm exec` from the nearest package root, not from `cwd`: without it the
    // server would serve `root`, where there are no pages. `--host 127.0.0.1` pins the address
    // family the checks use. `--ignore-lock` keeps the server in the foreground, as in
    // playwright.config.ts.
    command: vitepress
      ? `pnpm exec vitepress dev ${dir} --host 127.0.0.1 --port ${port} --strictPort`
      : `pnpm exec astro dev --root ${dir} --host 127.0.0.1 --port ${port} --ignore-lock`,
    cwd: join(root, install),
    env: { ...env, ASTRO_TELEMETRY_DISABLED: '1' },
    // A page with no diagram: the server answers once it is ready, before any browser has
    // asked for the client code, so the test's load is the first one.
    url: `http://127.0.0.1:${port}/${vitepress ? 'code.html' : 'plain/'}`,
    // A cold start includes Vite's first dependency optimisation.
    timeout: 120_000,
    reuseExistingServer: false,
    // Show the dev servers' output: without it a server that never answers fails with no reason.
    stdout: 'pipe',
    stderr: 'pipe',
  })),
  projects: SERVERS.map(({ name, port, specs }) => ({
    name,
    ...(specs
      ? { testMatch: specs }
      : { testIgnore: [EXPRESSIVE_CODE_SPEC, PLUGIN_SPEC, VITEPRESS_SPEC] }),
    use: { ...devices['Desktop Chrome'], baseURL: `http://127.0.0.1:${port}` },
  })),
});
