// Packs the packages and installs the tarballs into a copy of a fixture outside the workspace, as
// a site installing from npm gets them: each is a real package in node_modules, not a
// workspace link. A site's own manifest names only the package it uses; the core that package
// depends on comes from its tarball too, as it is not on npm. Used by packed-install.mjs (the
// build and file checks) and dev-check.mjs (astro dev in a browser). Run `pnpm build` first.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = dirname(dirname(fileURLToPath(import.meta.url)));
export const FIXTURE = 'satteri-shiki';

/** Credentials the freshly resolved dependencies installed here must never see. */
const SECRETS = new Set(['GITHUB_TOKEN', 'GH_TOKEN', 'NODE_AUTH_TOKEN', 'NPM_TOKEN']);

/**
 * The environment for the install and build. Drops the settings pnpm sets for the script that
 * runs this one (they would point at the workspace), and, as defence in depth, every
 * `ACTIONS_*` variable (such as the OIDC token request URL and token) and token variable.
 */
export function cleanEnv() {
  /** @type {NodeJS.ProcessEnv} */
  const env = { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' };
  for (const key of Object.keys(env)) {
    if (
      key.startsWith('npm_') ||
      key.startsWith('PNPM_SCRIPT') ||
      key.startsWith('ACTIONS_') ||
      SECRETS.has(key)
    ) {
      delete env[key];
    }
  }
  return env;
}

/**
 * Runs a command in the folder `cwd`, and prints it first.
 *
 * @param {string} command
 * @param {string[]} args
 * @param {string} cwd
 */
export function run(command, args, cwd) {
  console.log(`\n$ ${command} ${args.join(' ')}   (in ${cwd})`);
  execFileSync(command, args, { cwd, stdio: 'inherit', env: cleanEnv() });
}

/**
 * Copies a fixture folder without its install and build output.
 *
 * @param {string} name
 * @param {string} to
 */
function copyFixture(name, to) {
  cpSync(join(root, 'fixtures', name), to, {
    recursive: true,
    filter: (path) =>
      !['node_modules', 'dist', '.astro'].includes(basename(path)) &&
      !path.endsWith(join('.vitepress', 'cache')),
  });
}

/** Our packages: each one's name on npm, and its folder in `packages/`. */
const PACKAGES = {
  '@merfolk-js/mermaid-kit': 'mermaid-kit',
  '@merfolk-js/astro-mermaid-kit': 'astro-mermaid-kit',
  '@merfolk-js/starlight-mermaid': 'starlight-mermaid',
  '@merfolk-js/vitepress-mermaid-kit': 'vitepress-mermaid-kit',
  '@merfolk-js/eleventy-mermaid-kit': 'eleventy-mermaid-kit',
};

/**
 * Packs every package, each into its own folder in `to`, and returns the tarballs' paths by
 * package name. Exits when one has not been built.
 *
 * @param {string} to
 */
export function pack(to) {
  /** @type {Record<string, string>} */
  const tarballs = {};
  for (const [name, folder] of Object.entries(PACKAGES)) {
    const dir = join(root, 'packages', folder);
    if (!existsSync(join(dir, 'dist'))) {
      console.error(`packages/${folder}/dist is missing. Run pnpm build first.`);
      process.exit(1);
    }
    const destination = join(to, 'tarballs', folder);
    mkdirSync(destination, { recursive: true });
    run('pnpm', ['pack', '--pack-destination', destination], dir);
    const tarball = readdirSync(destination).find((file) => file.endsWith('.tgz'));
    if (!tarball) throw new Error(`pnpm pack wrote no tarball for ${name}`);
    tarballs[name] = join(destination, tarball);
  }
  return tarballs;
}

/**
 * Copies a fixture and `shared` into `dir` and installs the fixture's dependencies there, with
 * our own packages from the tarballs. The site gets only what its own manifest lists, as a site
 * installing from npm does: one with the Starlight plugin gets the kit as the plugin's dependency.
 * With `strictPeers`, the install fails on a peer dependency the manifest does not list, unless it
 * is optional or in `ignorePeers`.
 *
 * @param {string} dir
 * @param {Record<string, string>} tarballs What `pack` returned.
 * @param {string} [fixture]
 * @param {{ strictPeers?: boolean, ignorePeers?: string[] }} [options]
 */
export function installCopy(
  dir,
  tarballs,
  fixture = FIXTURE,
  { strictPeers = false, ignorePeers = [] } = {},
) {
  // The fixture imports from ../shared, so both go in `dir` side by side, and one install at
  // the top serves both.
  copyFixture(fixture, join(dir, fixture));
  copyFixture('shared', join(dir, 'shared'));
  /** @type {{ dependencies: Record<string, string> }} */
  const fixtureManifest = JSON.parse(readFileSync(join(dir, fixture, 'package.json'), 'utf8'));
  rmSync(join(dir, fixture, 'package.json'));
  rmSync(join(dir, 'shared', 'package.json'));
  const files = Object.fromEntries(
    Object.entries(tarballs).map(([name, tarball]) => [name, `file:${tarball}`]),
  );
  const manifest = {
    name: 'astro-mermaid-kit-packed-install',
    private: true,
    type: 'module',
    dependencies: Object.fromEntries(
      Object.entries(fixtureManifest.dependencies).map(([name, range]) => [
        name,
        files[name] ?? range,
      ]),
    ),
    pnpm: { onlyBuiltDependencies: ['esbuild', 'sharp'] },
  };
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  // A dependency of one of our packages on another is a version range, which would come from npm.
  // VitePress's esbuild has an install script, and a pnpm that does not read the manifest's `pnpm`
  // field fails the install unless the script is allowed here. JSON is YAML too.
  const settings = {
    overrides: files,
    peerDependencyRules: { ignoreMissing: ignorePeers },
    allowBuilds: { esbuild: true, sharp: true },
  };
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), `${JSON.stringify(settings)}\n`);
  // By default pnpm installs a missing peer itself, which would hide it from the strict check.
  const peers = strictPeers
    ? ['--strict-peer-dependencies', '--config.auto-install-peers=false']
    : [];
  run('pnpm', ['install', '--prefer-offline', '--no-frozen-lockfile', ...peers], dir);
}
