// Copies the core's built stylesheets to dist/, which `./styles.css` and the `./styles-no-*.css` files
// export. Copies and not CSS files that import the core's: a site's own CSS pipeline resolves a bare
// `@import` from the site's folders, where under pnpm the core is not found. Run by `pnpm build`.
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(import.meta.dirname, '..', 'dist');
mkdirSync(dist, { recursive: true });
for (const file of [
  'styles.css',
  'styles-no-zoom.css',
  'styles-no-source-panel.css',
  'styles-no-zoom-no-source-panel.css',
  'styles-no-lightbox.css',
]) {
  copyFileSync(
    fileURLToPath(import.meta.resolve(`@merfolk-js/mermaid-kit/${file}`)),
    join(dist, file),
  );
  console.log(`copy-styles: wrote dist/${file} from the core package's`);
}
