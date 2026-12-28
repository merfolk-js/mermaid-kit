// The runtime and the styles, apart from src/theme.ts so that theme.d.ts, which a site's type check
// reads, does not import the virtual modules.
import { start } from '@merfolk-js/mermaid-kit/client';
import { clientConfig } from 'virtual:vitepress-mermaid-kit';
// A static import: VitePress puts it in the stylesheet every page links, so the Enlarge button is
// hidden and the caption is styled before any script runs.
import 'virtual:vitepress-mermaid-kit/styles.css';

/** Starts the runtime the first time, and draws the diagrams added to the page since the last. */
export function draw(): void {
  // A second start() starts nothing and returns the same runtime. refresh() leaves alone what is
  // drawn or being drawn.
  void start(clientConfig).refresh();
}
