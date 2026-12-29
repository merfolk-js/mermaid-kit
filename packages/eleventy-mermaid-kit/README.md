# eleventy-mermaid-kit

[Mermaid](https://mermaid.js.org/) diagrams for [Eleventy](https://www.11ty.dev/) sites. It turns
every `mermaid` code fence into a figure: the diagram, drawn in the browser in the page's light or
dark colours; a caption naming the diagram type; an Enlarge button that opens the diagram in a
dialog; and a button that shows the source. A filter gives the site's feed an image of each diagram.

It uses the Markdown plugin, browser runtime, stylesheet and feed images of
[`@merfolk-js/mermaid-kit`](https://github.com/merfolk-js/mermaid-kit/tree/main/packages/mermaid-kit).
It does not need `astro`.

Documentation: <https://merfolk-astro.jasonworden.com/eleventy/>.

> **Status:** not on npm yet. The install command below works from the first release.

## Install

```bash
pnpm add -D @merfolk-js/eleventy-mermaid-kit mermaid
```

You need Eleventy 3, Mermaid 13 and Node 22.12 or later.

## Set up

Add the plugin to the config:

```js
// eleventy.config.js
import mermaidKit from '@merfolk-js/eleventy-mermaid-kit';

export default function (eleventyConfig) {
  eleventyConfig.addPlugin(mermaidKit);
}
```

In a CommonJS config, `require` gives the plugin itself:

```js
// eleventy.config.cjs
const mermaidKit = require('@merfolk-js/eleventy-mermaid-kit');

module.exports = function (eleventyConfig) {
  eleventyConfig.addPlugin(mermaidKit);
};
```

Then write a fence:

````md
```mermaid caption="Login flow"
flowchart LR
  Visitor --> Login
```
````

Each `mermaid` fence is now a figure, as on an Astro site: the diagram in the page's colours, a
caption, an Enlarge button, and a button that shows the source. Diagrams are drawn again when the
page changes between light and dark.

Each HTML page with a diagram gets a stylesheet and a script in its head. The plugin writes both to
`/_mermaid-kit/` in the output folder. It bundles the script itself, so the site needs no bundler. A
page loads Mermaid only when it has a diagram, and then only the code for its types of diagram.

If the site already draws Mermaid another way, such as with a script or a highlighter that returns
`<pre class="mermaid">`, remove that.

## Options

`eleventyConfig.addPlugin(mermaidKit, options)` takes these, all optional:

| Option          | Type                                                                     | Default                     |
| --------------- | ------------------------------------------------------------------------ | --------------------------- |
| `palette`       | `'neutral' \| 'rose-teal' \| 'mermaid'`, or `{ preset?, light?, dark? }` | `'neutral'`                 |
| `darkSelector`  | CSS selector that `<html>` matches in dark mode                          | `"html[data-theme='dark']"` |
| `captions`      | `boolean \| { mermaid?, types?, generated?, order?, separator? }`        | `true`                      |
| `lightbox`      | `boolean`                                                                | `true`                      |
| `tooltips`      | `boolean`                                                                | `true`                      |
| `zoom`          | `boolean`                                                                | `true`                      |
| `sourcePanel`   | `boolean`                                                                | `true`                      |
| `sourceView`    | `'highlight' \| 'plain' \| false`                                        | `'highlight'`               |
| `figureClass`   | `string`                                                                 | none                        |
| `langs`         | `string[]`                                                               | `['mermaid']`               |
| `fences`        | `'all' \| 'marked'`                                                      | `'all'`                     |
| `mermaidConfig` | Mermaid config object                                                    | `{}`                        |
| `iconPacks`     | `Array<{ name, url } \| { name, icons }>`                                | `[]`                        |
| `feed`          | `false \| { mode?, format?, scale?, onUnavailable? }`                    | PNG images                  |
| `inject`        | `boolean`                                                                | `true`                      |
| `assetsPath`    | `string`                                                                 | `'/_mermaid-kit/'`          |

Most mean what they do in the Astro integration: see [Options](https://merfolk-astro.jasonworden.com/options/). These differ:

- `sourceView: 'highlight'` colours the source with the site's Markdown highlighter, such as
  [Eleventy's syntax highlighting plugin](https://www.11ty.dev/docs/plugins/syntaxhighlight/).
  Without a highlighter, or with `'plain'`, it has no colours. `false` leaves the source button out,
  and so does `lightbox: false`.
- `inject: false` adds no tags to any page: see [Place the tags yourself](#place-the-tags-yourself).
- `assetsPath` is where the plugin puts the stylesheet and the script, from the site's root. It cannot
  have spaces or `%` in it.

A fence can also set its own `caption`, `width` and `align`, and the word `code` after its
language leaves it a code block: see [Per-diagram settings](https://merfolk-astro.jasonworden.com/options/#per-diagram-settings).

## Place the tags yourself

With `inject: false`, the `mermaidKitAssets` shortcode gives the same two tags. Put it in the head of
each layout whose pages have diagrams:

```liquid
<head>
  <title>{{ title }}</title>
  {% mermaidKitAssets %}
</head>
```

The tags and the feed's image addresses include the site's `pathPrefix`. Eleventy's HTML base plugin
does not add it a second time.

## Images in a feed

Feed readers do not run scripts, so a diagram needs an image there. Pass each post's content through
the `mermaidFeed` filter, with the post's absolute URL:

```xml
---
permalink: /feed.xml
---
<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>My blog</title>
  {% for post in collections.posts %}
  {% set link = "https://example.com" + (post.url | url) %}
  <entry>
    <title>{{ post.data.title }}</title>
    <id>{{ link }}</id>
    <link href="{{ link }}"/>
    <updated>{{ post.date.toISOString() }}</updated>
    <content type="html">{{ post.content | mermaidFeed(link) }}</content>
  </entry>
  {% endfor %}
</feed>
```

This is a Nunjucks template, `feed.njk`. In Liquid the filter is `{{ post.content | mermaidFeed: link }}`,
and you need `| escape` after it.

Each figure and its caption become an image that links to the post. After the build, the plugin opens
those posts in Playwright's Chromium and saves each diagram to `/_mermaid/` in the output folder, so
install both where the site is built:

```bash
pnpm add -D playwright
pnpm exec playwright install chromium
```

Without them, the feed has each diagram's source instead, and the build warns once. Set
`feed: { onUnavailable: 'error' }` to fail the build instead. `feed.mode`, `feed.format` and
`feed.scale` are described on the [Feeds](https://merfolk-astro.jasonworden.com/feeds/) page.

`eleventy --serve` and `--watch` do not draw images. Run `eleventy` for the build you publish. It
draws every image again, so an image is never left over from an older version of Mermaid. With
`--incremental` it keeps the images that are already in the output folder. `--dryrun` writes none.

## With the rest of your site

- Eleventy reads Markdown files as Liquid templates first, and `{{ }}`, which is a hexagon in
  Mermaid, is an output tag there. Put `{% raw %}` before a fence that has one and `{% endraw %}`
  after it, or set `markdownTemplateEngine: false` for the site.
- Fences become figures where Eleventy renders Markdown. In a Nunjucks, Liquid or HTML template they
  do not.
- To show a diagram's source without drawing it, use the language `mmd` on the fence.
- The names of `styles.css` and `main.js` do not change from one build to the next. Do not serve
  `/_mermaid-kit/` with a long cache lifetime.

## Not included

There is no component for diagrams and no build-time validation: the `validate` option is an error
here. Those are [parts of the Astro package](https://merfolk-astro.jasonworden.com/).

## Licence

MIT
