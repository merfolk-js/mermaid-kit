// Everything a site can import from a package has a JSDoc comment, so an editor shows what it is.
// Reads the built types that each package's `exports` names: run `pnpm build` first.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACKAGES = join(ROOT, 'packages');

/** Entry points for our own packages. What they export needs a comment; its members do not. */
const INTERNAL = /^\.\/internal(\/|$)/;

/**
 * The entry points of a package that have types, as [subpath, file] pairs.
 * @param {string} folder
 * @returns {[string, string][]}
 */
function entryPoints(folder) {
  /** @type {{ exports?: Record<string, string | { types?: string }> }} */
  const manifest = JSON.parse(readFileSync(join(PACKAGES, folder, 'package.json'), 'utf8'));
  return Object.entries(manifest.exports ?? {}).flatMap(([subpath, target]) => {
    const types = typeof target === 'string' ? target : target.types;
    return types && /\.ts$/.test(types) ? [[subpath, join(PACKAGES, folder, types)]] : [];
  });
}

/**
 * The names of a package's exports, and of their members, that have no JSDoc comment.
 * @param {[string, string][]} entries
 */
function undocumented(entries) {
  const program = ts.createProgram(
    entries.map(([, file]) => file),
    {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      target: ts.ScriptTarget.ES2023,
      strict: true,
      skipLibCheck: true,
      noEmit: true,
      types: ['node'],
    },
  );
  const checker = program.getTypeChecker();

  /** Whether one of our packages declares it: a dependency's types are not ours to document. */
  const isOurs = (/** @type {ts.Symbol} */ symbol) => {
    const file = symbol.declarations?.[0]?.getSourceFile().fileName;
    if (!file) return false;
    const path = relative(PACKAGES, file).split(sep);
    return path[0] !== '..' && !path.includes('node_modules');
  };
  const isBare = (/** @type {ts.Symbol} */ symbol) =>
    isOurs(symbol) && symbol.getDocumentationComment(checker).length === 0;

  /** @type {Set<string>} */
  const missing = new Set();
  for (const [subpath, file] of entries) {
    const source = program.getSourceFile(file);
    const module = source && checker.getSymbolAtLocation(source);
    assert.ok(module, `${subpath} has no types at ${relative(ROOT, file)}`);
    for (const exported of checker.getExportsOfModule(module)) {
      const symbol =
        exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      if (isBare(symbol)) missing.add(`${subpath}: ${exported.name}`);
      if (INTERNAL.test(subpath) || !(symbol.flags & ts.SymbolFlags.Type)) continue;
      for (const member of checker.getDeclaredTypeOfSymbol(symbol).getProperties()) {
        if (isBare(member)) missing.add(`${subpath}: ${exported.name}.${member.name}`);
      }
    }
  }
  return [...missing];
}

for (const folder of readdirSync(PACKAGES)) {
  if (!existsSync(join(PACKAGES, folder, 'package.json'))) continue;
  const entries = entryPoints(folder);
  if (entries.length === 0) continue;
  test(`everything ${folder} exports has a JSDoc comment`, () => {
    assert.deepEqual(undocumented(entries), []);
  });
}
