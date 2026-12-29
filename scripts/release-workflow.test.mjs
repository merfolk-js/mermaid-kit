// release.yml, without publishing: which jobs run when one fails, and what the steps that talk to npm do
// with each answer npm gives. The steps' own scripts run here, with stand-ins for `npm`, `curl` and
// `sleep`.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';

const root = new URL('../', import.meta.url);
/**
 * A step of a job in release.yml, as far as the tests read it.
 *
 * @typedef {{ name?: string, uses?: string, run?: string }} Step
 */
/**
 * A job in release.yml, as far as the tests read it.
 *
 * @typedef {object} Job
 * @property {string | string[]} [needs]
 * @property {string | boolean} [if]
 * @property {Record<string, string>} [env]
 * @property {Record<string, string>} [permissions]
 * @property {string} [environment]
 * @property {number} timeout-minutes
 * @property {Step[]} steps
 */
/**
 * A package's package.json, as far as the tests read it, and its folder.
 *
 * @typedef {object} Manifest
 * @property {string} dir
 * @property {string} name
 * @property {boolean} [private]
 * @property {Record<string, string>} [dependencies]
 * @property {Record<string, string>} [optionalDependencies]
 * @property {Record<string, string>} [peerDependencies]
 */

/** @param {string} path */
const read = (path) => readFileSync(new URL(path, root), 'utf8');
/** @type {{ concurrency: unknown, jobs: Record<string, Job> }} */
const { concurrency, jobs } = parse(read('.github/workflows/release.yml'), { merge: true });

/** @type {Manifest[]} */
const manifests = readdirSync(new URL('packages/', root), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    dir: `packages/${entry.name}`,
    ...JSON.parse(read(`packages/${entry.name}/package.json`)),
  }));
/** The published packages, each with the suffix its five jobs' names share: '' for the kit's. */
const packages = manifests
  .filter((manifest) => !manifest.private)
  .map((manifest) => {
    const build = Object.keys(jobs).find((id) => jobs[id]?.env?.PACKAGE_DIR === manifest.dir);
    assert.ok(build, `release.yml has no build job for ${manifest.dir}`);
    return { ...manifest, suffix: build.replace(/^build/, '') };
  });
const builds = packages.map(({ suffix }) => `build${suffix}`);
/** @param {string} id */
const needsOf = (id) => [jobs[id]?.needs ?? []].flat();

/**
 * The packages of this repository that `manifest` installs.
 *
 * @param {Manifest} manifest
 */
const ownDependencies = ({ dependencies, optionalDependencies, peerDependencies }) =>
  Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies })
    .filter((name) => name.startsWith('@merfolk-js/'))
    .map((name) => {
      const own = manifests.find((manifest) => manifest.name === name);
      assert.ok(own, `${name} is not in packages/`);
      return own;
    });

// --- The jobs' order ---

test('nothing is published until every package is built', () => {
  for (const { suffix } of packages) {
    const missing = builds.filter((id) => !needsOf(`publish${suffix}`).includes(id));
    assert.deepEqual(missing, [], `publish${suffix} does not need them`);
    assert.deepEqual(needsOf(`build${suffix}`), [], `build${suffix} waits for another job`);
  }
});

test('a package is published after the wait for each package it depends on', () => {
  for (const manifest of packages) {
    for (const dependency of ownDependencies(manifest)) {
      assert.ok(!dependency.private, `${manifest.name} depends on ${dependency.name}, private`);
      const suffix = packages.find(({ name }) => name === dependency.name)?.suffix;
      assert.ok(suffix !== undefined, `${dependency.name} is not published`);
      const needs = needsOf(`publish${manifest.suffix}`);
      assert.ok(needs.includes(`wait${suffix}`), `publish${manifest.suffix} lacks wait${suffix}`);
    }
  }
});

test('a job that can publish runs nothing from the repository or its dependencies', () => {
  const canPublish = Object.entries(jobs).filter(([, job]) => job.permissions?.['id-token']);
  assert.deepEqual(
    canPublish.map(([id]) => id).sort(),
    packages.map(({ suffix }) => `publish${suffix}`).sort(),
  );
  for (const [, job] of canPublish) {
    const actions = job.steps.flatMap(({ uses }) => (uses ? [uses.split('@')[0]] : []));
    assert.deepEqual(actions, ['actions/setup-node', 'actions/download-artifact']);
    for (const { run = '' } of job.steps)
      assert.doesNotMatch(run, /\b(pnpm|npx|npm (ci|i|install|run))\b/);
    assert.equal(job.environment, 'npm');
  }
});

test('a wait has no permissions and runs no action', () => {
  for (const { suffix } of packages) {
    const job = jobs[`wait${suffix}`];
    assert.deepEqual(job?.permissions, {});
    assert.ok(job.steps.every(({ uses }) => !uses));
  }
});

// A run waits for npm for up to an hour per package. By default GitHub keeps one run waiting behind it, and
// cancels that one for the next, even for a run that then skips every job.
test('a run that waits for another release is not cancelled by the next run', () => {
  assert.deepEqual(concurrency, {
    group: 'npm-release',
    'cancel-in-progress': false,
    queue: 'max',
  });
});

// --- Which jobs run ---

/**
 * Runs the workflow's `if` conditions as GitHub does, and returns each job's result. `publish` and
 * `release` list the packages (by suffix) whose build says so, `fail` the jobs that fail, and `cancel` the
 * ones that end as cancelled, as a job that reaches its time limit may.
 *
 * @typedef {object} Run
 * @property {string[]} [publish]
 * @property {string[]} [release]
 * @property {string[]} [fail]
 * @property {string[]} [cancel]
 * @property {boolean} [enabled]
 *
 * @param {Run} run
 */
function simulate({ publish = [], release = publish, fail = [], cancel = [], enabled = true }) {
  /** @type {Record<string, string>} */
  const results = {};
  /** @type {Record<string, { publish?: string, release?: string }>} */
  const outputs = {};
  /** @type {(id: string) => string[]} */
  const ancestors = (id) => needsOf(id).flatMap((need) => [need, ...ancestors(need)]);
  const runJob = (/** @type {string} */ id) => {
    if (id in results) return;
    needsOf(id).forEach(runJob);
    const needs = Object.fromEntries(
      needsOf(id).map((need) => [need, { result: results[need], outputs: outputs[need] }]),
    );
    const condition = String(jobs[id]?.if ?? '')
      .trim()
      .replace(/^\$\{\{|\}\}$/g, '');
    // A condition without a status function also needs every job before it to have succeeded.
    const implicit = !/\b(cancelled|always|failure|success)\(\)/.test(condition);
    const code = condition
      .replace(/needs\.\*\.result/g, 'Object.values(needs).map((need) => need.result)')
      .replace(/needs\.([\w-]+)/g, "needs['$1']")
      .replace(/([^=!])==([^=])/g, '$1===$2')
      .replace(/!=([^=])/g, '!==$1');
    const github = {
      repository: 'merfolk-js/mermaid-kit',
      event: {
        workflow_run: {
          conclusion: 'success',
          event: 'push',
          head_branch: 'main',
          head_repository: { full_name: 'merfolk-js/mermaid-kit' },
        },
      },
    };
    const evaluate = new Function(
      ...['needs', 'github', 'vars', 'cancelled', 'contains'],
      `return (${code || 'true'});`,
    );
    const runs =
      evaluate(
        needs,
        github,
        { NPM_RELEASE_ENABLED: String(enabled) },
        () => false,
        (/** @type {string[]} */ list, /** @type {string} */ item) => list.includes(item),
      ) &&
      (!implicit || ancestors(id).every((need) => results[need] === 'success'));
    if (!runs) results[id] = 'skipped';
    else if (fail.includes(id)) results[id] = 'failure';
    else results[id] = cancel.includes(id) ? 'cancelled' : 'success';
    const suffix = id.replace(/^build/, '');
    // A build that fails may have said "publish" before it did.
    outputs[id] =
      runs && builds.includes(id)
        ? { publish: String(publish.includes(suffix)), release: String(release.includes(suffix)) }
        : {};
  };
  Object.keys(jobs).forEach(runJob);
  return results;
}

/**
 * The jobs that ran, without the builds.
 *
 * @param {Run} options
 */
const ran = (options) => {
  const results = simulate(options);
  return Object.keys(results)
    .filter((id) => !builds.includes(id) && results[id] !== 'skipped')
    .sort();
};
/** @param {string[]} suffixes */
const jobsOf = (...suffixes) =>
  suffixes
    .flatMap((suffix) => ['publish', 'tag', 'wait', 'release'].map((job) => `${job}${suffix}`))
    .sort();
const ALL = ['-core', '', '-starlight', '-vitepress'];

test('a release of every package runs every job', () => {
  assert.deepEqual(ran({ publish: ALL }), jobsOf(...ALL));
});

test('nothing runs after the builds when there is nothing to release', () => {
  assert.deepEqual(ran({}), []);
});

test('nothing runs at all while releases are off', () => {
  const results = simulate({ publish: ALL, enabled: false });
  assert.ok(Object.values(results).every((result) => result === 'skipped'));
});

for (const suffix of ALL) {
  test(`a release of the package of build${suffix} alone skips the others`, () => {
    assert.deepEqual(ran({ publish: [suffix] }), jobsOf(suffix));
  });

  for (const end of ['fail', 'cancel']) {
    test(`nothing is published when build${suffix} ends in ${end}`, () => {
      // Also when the core has nothing new: then its jobs, which the others wait for, stop nothing.
      for (const publish of [ALL, ALL.slice(1)]) {
        assert.deepEqual(ran({ publish, [end]: [`build${suffix}`] }), []);
      }
    });
  }
}

test('nothing that depends on the core is published when npm never lists it', () => {
  assert.deepEqual(ran({ publish: ALL, fail: ['wait-core'] }), [
    'publish-core',
    'tag-core',
    'wait-core',
  ]);
});

test('nothing that depends on the core is published when its publish fails', () => {
  assert.deepEqual(ran({ publish: ALL, fail: ['publish-core'] }), ['publish-core']);
});

test('a kit that fails stops the plugin, not the VitePress package', () => {
  assert.deepEqual(
    ran({ publish: ALL, fail: ['wait'] }),
    ['publish', 'tag', 'wait', ...jobsOf('-core', '-vitepress')].sort(),
  );
});

// A later run finds the version on npm, at a later commit. The tag has to be there by then.
test('a version is tagged at once, before npm lists it', () => {
  for (const { suffix } of packages) {
    assert.deepEqual(needsOf(`tag${suffix}`), [`build${suffix}`, `publish${suffix}`]);
  }
});

test('a GitHub Release is not created for a version npm does not list', () => {
  for (const suffix of ALL) {
    for (const end of ['fail', 'cancel']) {
      const jobsRun = ran({ publish: [suffix], [end]: [`wait${suffix}`] });
      assert.deepEqual(jobsRun, [`publish${suffix}`, `tag${suffix}`, `wait${suffix}`]);
    }
  }
});

// A package's first version is published by hand.
for (const suffix of ALL) {
  test(`the version of build${suffix} gets its GitHub Release if it is on npm already`, () => {
    assert.deepEqual(ran({ release: [suffix] }), [`release${suffix}`]);
  });
}

// --- What the steps do with npm's answers ---

/**
 * Runs a step's script with `commands` (name to Bash) in place of the real ones.
 *
 * @param {string} job
 * @param {string} name
 * @param {Record<string, string>} commands
 * @param {(dir: string) => Record<string, string>} env
 * @param {Record<string, string>} [files]
 */
function runStep(job, name, commands, env, files = {}) {
  const step = jobs[job]?.steps.find((candidate) => candidate.name === name);
  assert.ok(step?.run, `${job} has no step "${name}" with a script`);
  const dir = mkdtempSync(join(tmpdir(), 'release-workflow-'));
  try {
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    for (const [command, body] of Object.entries(commands)) {
      writeFileSync(
        join(bin, command),
        `#!/bin/bash\necho "${command} $*" >> "${dir}/calls"\n${body}\n`,
        { mode: 0o755 },
      );
    }
    for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text);
    writeFileSync(join(dir, 'calls'), '');
    writeFileSync(join(dir, 'step.sh'), step.run);
    // As GitHub runs a step that names no shell.
    const result = spawnSync('bash', ['-e', join(dir, 'step.sh')], {
      cwd: dir,
      encoding: 'utf8',
      timeout: 60_000,
      env: { ...process.env, DIR: dir, PATH: `${bin}:${process.env.PATH}`, ...env(dir) },
    });
    const calls = readFileSync(join(dir, 'calls'), 'utf8').split('\n').filter(Boolean);
    return { status: result.status, output: result.stdout + result.stderr, calls };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const TARBALL = 'https://registry.npmjs.org/@merfolk-js/mermaid-kit/-/mermaid-kit-1.2.3.tgz';
/**
 * A registry that lists 1.2.3 from request `listed` on, and serves its tarball from `served` on.
 *
 * @param {number} listed
 * @param {number} [served]
 */
const registry = (listed, served = listed) => `
count=$(($(cat "$DIR/count" 2>/dev/null || echo 0) + 1))
case "$*" in
  *.tgz*) [[ "$count" -gt ${served} ]] || exit 22 ;;
  *)
    echo "$count" > "$DIR/count"
    if [[ "$count" -ge ${listed} ]]; then
      echo '{"versions":{"1.2.2":{"dist":{"tarball":"old"}},"1.2.3":{"dist":{"tarball":"${TARBALL}"}}}}'
    else
      echo '{"versions":{"1.2.2":{"dist":{"tarball":"old"}}}}'
    fi ;;
esac`;
/**
 * Runs the step that waits for npm.
 *
 * @param {string} curl
 * @param {Record<string, string>} [env]
 */
const wait = (curl, env = {}) =>
  runStep('wait-core', 'Wait for npm to list the version', { curl, sleep: '' }, () => ({
    NAME: '@merfolk-js/mermaid-kit',
    VERSION: '1.2.3',
    ...env,
  }));
/** @param {string[]} calls */
const slept = (calls) =>
  calls
    .filter((call) => call.startsWith('sleep '))
    .reduce((total, call) => total + Number(call.split(' ')[1]), 0);

/** The wait's time limit, in minutes. */
const waitLimit = jobs['wait-core']?.['timeout-minutes'] ?? 0;

test('the wait ends as soon as npm lists the version and serves its tarball', () => {
  const { status, calls, output } = wait(registry(1, 0));
  assert.equal(status, 0, output);
  assert.equal(slept(calls), 0);
  assert.ok(calls.some((call) => call.includes(TARBALL)));
});

test('the wait outlasts the slowest listing this repository has seen, 247 seconds', () => {
  const { status, calls, output } = wait(registry(20, 19));
  assert.equal(status, 0, output);
  assert.ok(slept(calls) >= 247);
});

test('a listed version whose tarball is not served yet is still waited for', () => {
  const { status, calls, output } = wait(registry(1, 3));
  assert.equal(status, 0, output);
  assert.ok(slept(calls) > 0);
});

test('a registry that fails for a while does not end the wait', () => {
  const { status, output } = wait(`
if [[ ! -e "$DIR/failed" ]]; then touch "$DIR/failed"; echo 'curl: (22) 503' >&2; exit 22; fi
${registry(1, 0)}`);
  assert.equal(status, 0, output);
});

test('a version npm never lists fails the wait after an hour, within the job limit', () => {
  const { status, calls, output } = wait(registry(100_000));
  assert.equal(status, 1);
  assert.match(output, /::error::.*@merfolk-js\/mermaid-kit@1\.2\.3/);
  assert.ok(slept(calls) >= 3600 - 60 && slept(calls) <= 3600, `${slept(calls)} seconds`);
  assert.ok(waitLimit > 60);
});

// Bash counts on from the SECONDS it is given.
test('a registry that hangs ends the wait before the job limit does', () => {
  const limit = waitLimit * 60;
  const { status, calls, output } = wait(registry(100_000), { SECONDS: String(limit - 120) });
  assert.equal(status, 1);
  assert.match(output, /::error::/);
  assert.ok(calls.length <= 2, `${calls.length} calls`);
});

/**
 * Runs the publish step on a real tarball. `npm view` finds no version unless `viewed`.
 *
 * @param {string} npmPublish
 * @param {{ viewed?: string }} [options]
 */
const publish = (npmPublish, { viewed = '' } = {}) =>
  runStep(
    'publish-core',
    'Publish to npm',
    { npm: `if [[ "$1" == view ]]; then echo -n '${viewed}'; else ${npmPublish}; fi` },
    (dir) => {
      mkdirSync(join(dir, 'package'));
      writeFileSync(
        join(dir, 'package/package.json'),
        '{"name":"@merfolk-js/mermaid-kit","version":"1.2.3"}',
      );
      execFileSync('tar', ['-czf', join(dir, 'kit.tgz'), '-C', dir, 'package']);
      return { TARBALL_DIR: dir, TARBALL: 'kit.tgz' };
    },
  );
/** @param {string[]} calls */
const published = (calls) => calls.filter((call) => call.startsWith('npm publish')).length;

test('a version npm does not have is published, without scripts', () => {
  const { status, calls, output } = publish('echo "+ @merfolk-js/mermaid-kit@1.2.3"');
  assert.equal(status, 0, output);
  assert.equal(published(calls), 1);
  assert.match(calls.find((call) => call.startsWith('npm publish')) ?? '', /--ignore-scripts/);
});

test('a version npm lists is not published again', () => {
  const { status, calls } = publish('exit 1', { viewed: '1.2.3' });
  assert.equal(status, 0);
  assert.equal(published(calls), 0);
});

test('a version npm has accepted and not listed yet counts as published', () => {
  const { status, output } = publish(
    `{ echo 'npm error code E403'
       echo 'npm error 403 Forbidden - PUT https://registry.npmjs.org/@merfolk-js%2fmermaid-kit - You cannot publish over the previously published versions: 1.2.3.'
     } >&2; exit 1`,
  );
  assert.equal(status, 0, output);
  assert.doesNotMatch(output, /::error::/);
});

for (const [reason, message] of [
  ['the trusted publisher is missing', 'npm error code E404'],
  ['npm refuses the login', 'npm error code E403\nnpm error 403 You do not have permission'],
]) {
  test(`the publish fails when ${reason}`, () => {
    const { status, output } = publish(`{ echo '${message}' >&2; exit 1; }`);
    assert.equal(status, 1);
    assert.match(output, /::error::npm publish failed/);
    assert.match(output, /npm error code/);
  });
}
