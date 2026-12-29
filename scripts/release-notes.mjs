// The notes of a package's GitHub Release: its version's section of the changelog. release.yml's build
// jobs run it, and release-notes.test.mjs checks that every version has its section before a merge.
//
//   node scripts/release-notes.mjs packages/astro-mermaid-kit
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
/** @param {string} path */
const read = (path) => readFileSync(new URL(path, root), 'utf8');
/** @param {string} dir */
const versionOf = (dir) => JSON.parse(read(`${dir}/package.json`)).version;

const KIT = 'packages/astro-mermaid-kit';
const STARLIGHT = 'packages/starlight-mermaid';
const VITEPRESS = 'packages/vitepress-mermaid-kit';

/**
 * Where each published package's changes are listed. The core has no list of its own: the kit's covers
 * it, under the kit's version, and the two are released together.
 *
 * @type {Record<string, { file: string, versionFrom: string }>}
 */
const CHANGELOGS = {
  'packages/mermaid-kit': { file: 'CHANGELOG.md', versionFrom: KIT },
  [KIT]: { file: 'CHANGELOG.md', versionFrom: KIT },
  [STARLIGHT]: { file: `${STARLIGHT}/CHANGELOG.md`, versionFrom: STARLIGHT },
  [VITEPRESS]: { file: `${VITEPRESS}/CHANGELOG.md`, versionFrom: VITEPRESS },
};

/**
 * The text under `## <version>`, up to the next `## `. Throws if there is none.
 *
 * @param {string} changelog
 * @param {string} version
 */
export function changelogSection(changelog, version) {
  const [, ...sections] = changelog.split(/^## /m);
  const section = sections.find((text) => text.split('\n', 1)[0]?.trim() === version);
  const body = section?.slice(section.indexOf('\n')).trim();
  if (!body) throw new Error(`The changelog has no entry for ${version}.`);
  return body;
}

/**
 * Joins the lines of each paragraph and list item. GitHub shows a line break in a release's notes as
 * one, and the changelogs are wrapped at 100 columns. Code blocks stay as they are.
 *
 * @param {string} markdown
 */
export function unwrap(markdown) {
  /** @type {string[]} */
  const out = [];
  let fence = false;
  let open = false;
  for (const line of markdown.split('\n')) {
    const isFence = /^\s*(```|~~~)/.test(line);
    const startsBlock = /^\s*([-*+] |\d+\. |#{1,6} |>|\|)/.test(line);
    if (open && !fence && !isFence && !startsBlock && line.trim()) {
      out[out.length - 1] += ` ${line.trim()}`;
      continue;
    }
    out.push(line);
    if (isFence) fence = !fence;
    open = !fence && !isFence && line.trim() !== '' && !/^\s*(#{1,6} |\|)/.test(line);
  }
  return out.join('\n');
}

/**
 * The release notes of the package in `dir`, at the version its package.json has.
 *
 * @param {string} dir
 */
export function releaseNotes(dir) {
  const source = CHANGELOGS[dir];
  if (!source) throw new Error(`${dir} has no changelog in scripts/release-notes.mjs.`);
  const notes = unwrap(changelogSection(read(source.file), versionOf(source.versionFrom)));
  // A release page has no file next to it for a relative link to point at.
  const relative = notes.match(/\]\((?!https?:\/\/)[^)]*\)/);
  if (relative) throw new Error(`${source.file} has a relative link: ${relative[0]}`);
  return notes;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.stdout.write(`${releaseNotes(process.argv[2] ?? '')}\n`);
}
