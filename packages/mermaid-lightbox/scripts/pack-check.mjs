// Packs the package as a release would and checks the tarball with check-package.mjs.
// Run `pnpm build` first.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const out = mkdtempSync(join(tmpdir(), 'mermaid-lightbox-pack-'));
try {
  execFileSync('pnpm', ['pack', '--pack-destination', out], { cwd: root, stdio: 'inherit' });
  const tarballs = readdirSync(out).filter((file) => file.endsWith('.tgz'));
  if (tarballs.length !== 1) throw new Error(`Expected one tarball, found ${tarballs.length}`);
  execFileSync('node', [join(root, 'scripts/check-package.mjs'), join(out, tarballs[0]), version], {
    stdio: 'inherit',
  });
} finally {
  rmSync(out, { recursive: true, force: true });
}
