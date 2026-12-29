// Eleventy 3 and its plugin have no types. These are for what the site's configs use.
declare module '@11ty/eleventy-plugin-syntaxhighlight' {
  const syntaxHighlight: () => void;
  export default syntaxHighlight;
}

/** Eleventy's config object: what the kit's plugin reads of it, and what the site's configs call. */
type SiteConfig = import('@merfolk-js/eleventy-mermaid-kit').EleventyConfig & {
  addPlugin<Options>(
    plugin: (config: SiteConfig, options?: Options) => void,
    options?: NoInfer<Options>,
  ): void;
  addGlobalData(name: string, data: unknown): void;
};
