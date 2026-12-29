import syntaxHighlight from '@11ty/eleventy-plugin-syntaxhighlight';
import mermaidKit from '@merfolk-js/eleventy-mermaid-kit';

// The tests build this site again with these switches.
const env = process.env;
const inject = env.MERMAID_KIT_INJECT !== 'false';

/** @param {SiteConfig} eleventyConfig */
export default function (eleventyConfig) {
  eleventyConfig.addPlugin(syntaxHighlight);
  eleventyConfig.addPlugin(mermaidKit, {
    darkSelector: 'html.dark',
    inject,
    ...(env.MERMAID_KIT_FEED_UNAVAILABLE
      ? {
          feed: {
            onUnavailable: /** @type {'source' | 'error'} */ (env.MERMAID_KIT_FEED_UNAVAILABLE),
          },
        }
      : {}),
  });

  // For the layout: with injection off, it has the shortcode.
  eleventyConfig.addGlobalData('inject', inject);
  eleventyConfig.addGlobalData('site', { url: 'https://example.test' });

  return { dir: { input: 'src', output: env.MERMAID_KIT_OUT ?? 'dist' } };
}
