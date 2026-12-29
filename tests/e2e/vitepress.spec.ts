import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import type { Page } from '@playwright/test';
import { collectErrors, expect, expectDiagramsRendered, rgb, test } from './helpers.js';

// The VitePress sites (`VITEPRESS_SITES` in ../build-output/fixtures.ts).

// Vue logs a hydration mismatch as a console error, so this checks for that too.
for (const route of ['flowchart', 'mustache', 'mindmap', 'elk', 'written-caption']) {
  test(`/${route} draws its diagram on load without a console error`, async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(`/${route}.html`);
    await expectDiagramsRendered(page);
    expect(errors).toEqual([]);
  });
}

test('a diagram with {{ }} draws its hexagons, and its caption keeps the braces', async ({
  page,
}) => {
  await page.goto('/mustache.html');
  await expectDiagramsRendered(page);
  await expect(page.locator('pre.mermaid > svg g.node')).toHaveText(['Prepare', '1 + 1']);
  await expect(page.locator('p.mermaid-caption')).toHaveText(
    'A Mermaid flowchart: Before {{ x }} after',
  );
  // The kit's stylesheet comes after the theme's, which gives a paragraph a margin.
  await expect(page.locator('p.mermaid-caption')).toHaveCSS('margin-top', '0px');
});

test("VitePress's appearance switch redraws the diagram in the other mode", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/flowchart.html');
  await expectDiagramsRendered(page);
  const node = page.locator('pre.mermaid > svg g.node rect').first();
  const caption = page.locator('p.mermaid-caption');
  await expect(node).toHaveCSS('fill', rgb(neutral.light.node));
  await expect(caption).toHaveCSS('color', rgb(neutral.light.line));

  await page.locator('.VPSwitchAppearance').filter({ visible: true }).click();
  await expect(node).toHaveCSS('fill', rgb(neutral.dark.node));
  await expect(caption).toHaveCSS('color', rgb(neutral.dark.line));
  expect(errors).toEqual([]);
});

test('a page reached without a reload draws its diagram, by link, sidebar and Back', async ({
  page,
}) => {
  const errors = collectErrors(page);
  // The first page has no diagram, so the runtime starts with nothing to draw.
  await page.goto('/');
  // Set on the window, so it survives only if the page is not loaded again.
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  const svg = page.locator('pre.mermaid > svg');

  await page.locator('.vp-doc').getByRole('link', { name: 'Flowchart' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', /^flowchart/);

  await page.locator('.VPSidebar').getByRole('link', { name: 'Mindmap' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', 'mindmap');

  await page.goBack();
  await expect(svg).toHaveAttribute('aria-roledescription', /^flowchart/);

  await page.locator('.mermaid-enlarge').click();
  await expect(page.getByRole('dialog').locator('svg').first()).toBeVisible();
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);
  expect(errors).toEqual([]);
});

test('going Back with the lightbox open closes it, on a page with a diagram and on one without', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/');
  await page.evaluate(() => Object.assign(window, { notReloaded: true }));
  const svg = page.locator('pre.mermaid > svg');
  const openDialog = page.locator('dialog[open]');
  const enlarge = async () => {
    await page.locator('.mermaid-enlarge').click();
    await expect(openDialog.locator('svg').first()).toBeVisible();
  };

  await page.locator('.vp-doc').getByRole('link', { name: 'Mindmap' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', 'mindmap');
  await page.locator('.VPSidebar').getByRole('link', { name: 'Flowchart' }).click();
  await expect(svg).toHaveAttribute('aria-roledescription', /^flowchart/);

  await enlarge();
  await page.goBack();
  await expect(svg).toHaveAttribute('aria-roledescription', 'mindmap');
  await expect(openDialog).toHaveCount(0);

  await enlarge();
  await page.goBack();
  await expect(page.locator('.vp-doc h1')).toContainText('VitePress');
  await expect(svg).toHaveCount(0);
  await expect(openDialog).toHaveCount(0);

  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true);
  expect(errors).toEqual([]);
});

test('Enlarge opens the lightbox, and the source button shows the highlighted source', async ({
  page,
}) => {
  await page.goto('/flowchart.html');
  await expectDiagramsRendered(page);

  await page.locator('.mermaid-enlarge').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('svg').first()).toBeVisible();
  await dialog.locator('.mermaid-lightbox-close').click();
  await expect(dialog).toBeHidden();

  const source = page.locator('.mermaid-source');
  await expect(source).toBeHidden();
  await page.locator('.mermaid-source-toggle').click();
  await expect(source).toBeVisible();
  await expect(source).toContainText('B -->|Yes| C[Ship]');
  // The keyword's colour in github-light, from VitePress's own highlighter and stylesheet. Not named
  // here, because VitePress can change the shade.
  const keyword = source.getByText('flowchart', { exact: true });
  const shade = (name: string) =>
    keyword.evaluate((span, property) => span.style.getPropertyValue(property), name);
  const plain = () => source.locator('code').evaluate((code) => getComputedStyle(code).color);
  await expect(keyword).not.toHaveCSS('color', await plain());
  await expect(keyword).toHaveCSS('color', rgb(await shade('--shiki-light')));
  const block = source.locator('pre');
  await expect(block).toHaveCSS('background-color', await codeBackground(page));

  // Then github-dark's.
  await page.locator('.VPSwitchAppearance').filter({ visible: true }).click();
  await expect(keyword).toHaveCSS('color', rgb(await shade('--shiki-dark')));
  await expect(keyword).not.toHaveCSS('color', await plain());
  await expect(block).toHaveCSS('background-color', await codeBackground(page));
});

/** The background VitePress gives a code block, as computed. */
const codeBackground = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const block = document.createElement('div');
    block.className = 'language-js';
    document.querySelector('.vp-doc > div')!.append(block);
    const { backgroundColor } = getComputedStyle(block);
    block.remove();
    return backgroundColor;
  });
