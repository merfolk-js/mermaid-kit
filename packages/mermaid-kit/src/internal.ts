// Not public API: what our framework packages need while a page renders, through one entry point
// (`@merfolk-js/mermaid-kit/internal`). It loads no Markdown adapter, feed code or optional peer.
// `./internal-build.ts` has the parts for the build itself.
export { separatorAfter } from './captions.js';
export { diagramMeta, diagramName, enlargeButtonAttributes } from './diagram-meta.js';
export { htmlText, inlineHtml, inlineText, parseInline } from './inline-markdown.js';
export { layoutAttributes } from './layout.js';
export { clientConfig, stylesheetFor } from './options.js';
export { paletteCss } from './palettes/css.js';
export { hasState, readState } from './state.js';
export type { ShikiTheme, ShikiThemeSettings } from './state.js';
export { resetWarnings, warnOnce } from './warnings.js';
