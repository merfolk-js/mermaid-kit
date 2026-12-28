// `@merfolk-js/mermaid-kit/lightbox`: the enlarged view, for a page to add to its images or to other
// elements itself. The runtime (`./client`) loads the same module, so a page that uses both gets
// one copy of the library.
//
// The library is `packages/mermaid-lightbox` in this repository, which is not published on its own.
// `pnpm build` copies it into dist/ and points this import there: see scripts/build-lightbox.mjs.
export { enhanceImages, enhanceLightbox, enhanceMermaid } from '@merfolk-js/mermaid-lightbox';
export type {
  ContentLightboxHandle,
  ContentOptions,
  ContentText,
  EnhanceIcons,
  EnhanceOptions,
  EnhanceText,
  ImageLightboxHandle,
  ImageOptions,
  ImageText,
  LightboxHandle,
  LightboxIcons,
} from '@merfolk-js/mermaid-lightbox';
