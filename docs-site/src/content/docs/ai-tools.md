---
title: Use with AI tools
description: The plain-text copies of these docs that the build writes for AI tools, what each holds, and how to copy one page.
---

The build writes these docs as plain text, following the [llms.txt](https://llmstxt.org/)
convention, so an AI tool can read them without the page around them. Every diagram in them is its
`mermaid` source, so a model can read and reuse it.

| File                                 | What it holds                                                              |
| ------------------------------------ | -------------------------------------------------------------------------- |
| [`/llms.txt`](/llms.txt)             | The index: the site's title and description, with links to the other two.  |
| [`/llms-full.txt`](/llms-full.txt)   | Every page as Markdown.                                                    |
| [`/llms-small.txt`](/llms-small.txt) | The same, without notes, tips and `<details>`, for a small context window. |

Give a tool `/llms.txt` and let it pick, or paste the one file the task needs. The `llms.txt`
button in the header leads here from every page.

## Copy one page

Two boxes sit under each page's title. **Copy page** copies the page as Markdown, to paste into an
AI tool, and **View Markdown** opens the same text. It is at the page's address with `.md` in place
of the last slash: this page's is [`/ai-tools.md`](/ai-tools.md). Each page's `<head>` links it as
`rel="alternate"`, so a tool can find it.

## How the files are made

[starlight-llms-txt](https://delucis.github.io/starlight-llms-txt/) writes the `llms.txt` files, with the fix from
[llms.txt](/llms-txt/) that keeps each diagram to one copy. To do the same for your own site, see
that page.
