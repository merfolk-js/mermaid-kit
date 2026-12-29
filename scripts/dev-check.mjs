// Runs the browser checks in tests/e2e-dev against `astro dev` and `vitepress dev`, on copies of
// fixtures with the packed tarballs installed:
// - satteri-shiki with the injected runtime, and again with inject: false and <MermaidAssets />;
// - starlight-satteri, where <MermaidDiagram> gets Expressive Code's <Code> through Starlight.
//   It has its own install, so `astro-expressive-code` is only where pnpm puts Starlight's copy;
// - starlight-plugin-satteri, which installs the Starlight plugin and not the kit, so the kit is only
//   where pnpm puts the plugin's copy;
// - vitepress, whose Vite plugin and theme entry come from @merfolk-js/vitepress-mermaid-kit, and
//   vitepress-2, the same site on VitePress 2.
// A workspace link hides dev-only failures (Vite optimises a linked package differently from an
// installed one), so this uses real installs. Run `pnpm build` first.
// Set KEEP_DEV_CHECK=1 to keep the temp dir.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FIXTURE, cleanEnv, installCopy, pack, root } from './packed-copy.mjs';

/** The folders under the temp dir that hold the installs, and the sites in the last four. */
const SHIKI_DIR = 'shiki-site';
const EXPRESSIVE_CODE_DIR = 'expressive-code-site';
const EXPRESSIVE_CODE_FIXTURE = 'starlight-satteri';
const PLUGIN_DIR = 'starlight-plugin-site';
const PLUGIN_FIXTURE = 'starlight-plugin-satteri';
const VITEPRESS_DIR = 'vitepress-site';
const VITEPRESS_FIXTURE = 'vitepress';
const VITEPRESS_2_DIR = 'vitepress-2-site';
const VITEPRESS_2_FIXTURE = 'vitepress-2';

const temp = mkdtempSync(join(tmpdir(), 'astro-mermaid-kit-dev-'));
let failed = false;
try {
  const tarballs = pack(temp);
  // Each install in its own folder, side by side: an install inside another's folder would
  // run the outer one's Astro.
  for (const dir of [SHIKI_DIR, EXPRESSIVE_CODE_DIR, PLUGIN_DIR, VITEPRESS_DIR, VITEPRESS_2_DIR]) {
    mkdirSync(join(temp, dir));
  }
  installCopy(join(temp, SHIKI_DIR), tarballs);
  // A second copy for the inject-off server, so the two dev servers keep separate Vite caches.
  // It shares the install and ../shared with the first.
  cpSync(join(temp, SHIKI_DIR, FIXTURE), join(temp, SHIKI_DIR, `${FIXTURE}-inject-off`), {
    recursive: true,
  });
  installCopy(join(temp, EXPRESSIVE_CODE_DIR), tarballs, EXPRESSIVE_CODE_FIXTURE);
  installCopy(join(temp, PLUGIN_DIR), tarballs, PLUGIN_FIXTURE);
  installCopy(join(temp, VITEPRESS_DIR), tarballs, VITEPRESS_FIXTURE);
  installCopy(join(temp, VITEPRESS_2_DIR), tarballs, VITEPRESS_2_FIXTURE);
  execFileSync('pnpm', ['exec', 'playwright', 'test', '--config', 'playwright.dev.config.ts'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...cleanEnv(), DEV_CHECK_ROOT: temp },
  });
} catch (error) {
  console.error(`dev-check: ${error instanceof Error ? error.message : String(error)}`);
  failed = true;
} finally {
  if (process.env.KEEP_DEV_CHECK === '1') console.log(`dev-check: kept ${temp}`);
  else rmSync(temp, { recursive: true, force: true });
}

if (failed) process.exit(1);
console.log(
  'dev-check: diagrams draw in astro dev, injected, from <MermaidAssets />, with Expressive Code ' +
    'and from the Starlight plugin, and in vitepress dev on VitePress 1 and 2',
);
