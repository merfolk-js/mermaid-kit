// `@merfolk-js/mermaid-kit/lightbox/source`: the diagram's source in the enlarged view, to pass to
// `enhanceMermaid()` from `./lightbox`. The runtime loads the same module, and only with the
// `sourcePanel` option on. Its styles are `./source-panel.css`. `pnpm build` copies the library's
// file: see scripts/build-lightbox.mjs.
export { sourcePanel } from '@merfolk-js/mermaid-lightbox/source';
export type {
  SourcePanelIcons,
  SourcePanelOptions,
  SourcePanelText,
} from '@merfolk-js/mermaid-lightbox/source';
