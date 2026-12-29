// `@merfolk-js/mermaid-kit/lightbox/zoom`: zoom in the enlarged view, to pass to the functions of
// `./lightbox`. The runtime loads the same module, unless the `zoom` option is off. Its styles
// are in `./styles.css`. `pnpm build` copies the library's file: see scripts/build-lightbox.mjs.
export { zoom } from '@merfolk-js/mermaid-lightbox/zoom';
export type { ZoomIcons, ZoomOptions, ZoomText } from '@merfolk-js/mermaid-lightbox/zoom';
