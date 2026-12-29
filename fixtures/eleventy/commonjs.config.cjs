// The site's config as CommonJS. One test builds with it, by `--config`.
const mermaidKit = require('@merfolk-js/eleventy-mermaid-kit');

/** @param {SiteConfig} eleventyConfig */
module.exports = function (eleventyConfig) {
  eleventyConfig.addPlugin(mermaidKit);
  eleventyConfig.addGlobalData('inject', true);
  eleventyConfig.addGlobalData('site', { url: 'https://example.test' });

  return { dir: { input: 'src', output: process.env.MERMAID_KIT_OUT } };
};
