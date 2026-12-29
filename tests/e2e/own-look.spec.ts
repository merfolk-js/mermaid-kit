import { MERMAID_FIGURE } from '../../packages/mermaid-kit/src/palettes/mermaid.js';
import { collectErrors, expect, expectDiagramsRendered, rgb, setMode, test } from './helpers.js';

// satteri-shiki built with `palette: 'mermaid'`, `fences: 'marked'`, `zoom: false` and `sourcePanel: true` (`OWN_LOOK` in
// tests/build-output/fixtures.ts). On /fence-flags/ only the fence with `diagram` is drawn: a
// flowchart with a subgraph.

/**
 * A node's fill and outline in Mermaid's `default` and `dark` themes: their `mainBkg`, and
 * `nodeBorder` or `primaryBorderColor`. packages/mermaid-kit/src/palettes/mermaid.test.ts reads them
 * from the installed Mermaid, so a release that changes a theme fails there first.
 */
const THEME = {
  light: { node: '#f0f1fe', outline: '#6a6fdc' },
  dark: { node: '#23254a', outline: '#8a8ff5' },
} as const;

test("the diagram is in Mermaid's default theme in light mode and its dark theme in dark mode", async ({
  page,
  fixture,
}) => {
  const errors = collectErrors(page);
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  await expect(page.locator('pre.mermaid > svg')).toHaveCount(1);
  const node = page.locator('pre.mermaid > svg g.node rect').first();

  // The page loads in light mode, with no `data-theme` yet.
  for (const mode of ['light', 'dark', 'light'] as const) {
    if (mode === 'dark' || (await page.locator('html').getAttribute('data-theme'))) {
      await setMode(page, fixture, mode);
    }
    await expect(node).toHaveCSS('fill', rgb(THEME[mode].node));
    await expect(node).toHaveCSS('stroke', rgb(THEME[mode].outline));
    await expect(page.locator('pre.mermaid > svg g.edge path').first()).toHaveCSS(
      'stroke',
      rgb(MERMAID_FIGURE[mode].line),
    );
  }
  expect(errors).toEqual([]);
});

test("the drawing has none of the kit's look: its font weight, subgraph titles or sizes", async ({
  page,
  fixture,
}) => {
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  for (const mode of ['light', 'dark'] as const) {
    if (mode === 'dark') await setMode(page, fixture, mode);
    const pre = page.locator('pre.mermaid');
    const svg = pre.locator(':scope > svg');
    // The marks the stylesheet's rules for the inside of a drawing skip.
    await expect(pre).toHaveAttribute('data-palette', 'mermaid');
    await expect(svg).toHaveAttribute('data-palette', 'mermaid');
    await expect(svg).toHaveCSS('font-weight', '400');
    const title = svg.locator('text.cluster-label');
    await expect(title).toHaveText('Group');
    await expect(title).toHaveCSS('text-transform', 'none');
    await expect(title).toHaveCSS('letter-spacing', 'normal');
    await expect(title).not.toHaveCSS('font-weight', '700');
    // Mermaid's own font, not the system font the kit sets.
    expect(await svg.evaluate((el) => el.outerHTML)).not.toContain('ui-sans-serif');
  }
});

test("the figure keeps its caption, dialog and source view, in the theme's colours", async ({
  page,
  fixture,
}) => {
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  const figure = page.locator('.mermaid-figure');
  const caption = page.locator('p.mermaid-caption');
  await expect(caption).toHaveText('A Mermaid flowchart: Marked fence');

  for (const mode of ['light', 'dark'] as const) {
    if (mode === 'dark') await setMode(page, fixture, mode);
    await expectDiagramsRendered(page);
    await expect(caption).toHaveCSS('color', rgb(MERMAID_FIGURE[mode].line));

    await figure.locator('.mermaid-enlarge').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    // The canvas the theme is drawn for.
    await expect(dialog.locator('.mermaid-lightbox-panel')).toHaveCSS(
      'background-color',
      rgb(MERMAID_FIGURE[mode].page),
    );
    const copy = dialog.locator('svg').first();
    await expect(copy).toBeVisible();
    // The copy is the page's drawing, mark included, so it is not restyled in the dialog either.
    await expect(copy).toHaveAttribute('data-palette', 'mermaid');
    await expect(copy.locator('g.node rect').first()).toHaveCSS('fill', rgb(THEME[mode].node));
    await expect(copy.locator('text.cluster-label')).toHaveCSS('text-transform', 'none');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }

  const source = figure.locator('.mermaid-source');
  await expect(source).toBeHidden();
  await figure.locator('.mermaid-source-toggle').click();
  await expect(source).toBeVisible();
  await expect(source).toContainText('subgraph Group');
});

test('an <svg> inside the drawing, such as an icon, is left alone in the dialog too', async ({
  page,
}) => {
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  // An icon is an <svg> of its own inside the drawing, and does not carry the drawing's mark.
  await page
    .locator('pre.mermaid > svg')
    .first()
    .evaluate((svg) => {
      svg.insertAdjacentHTML(
        'beforeend',
        '<svg class="probe-icon" width="10" height="10"><text class="messageText">x</text></svg>',
      );
    });
  const onPage = page.locator('pre.mermaid svg.probe-icon');
  await expect(onPage).toHaveCSS('font-weight', '400');

  await page.locator('.mermaid-figure .mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const icon = dialog.locator('svg[data-palette="mermaid"] svg.probe-icon');
  await expect(icon).toHaveCount(1);
  // The kit's label weight and its halo behind sequence messages: neither reaches it.
  await expect(icon).toHaveCSS('font-weight', '400');
  await expect(icon.locator('.messageText')).toHaveCSS('paint-order', 'normal');
});

test("with fences: 'marked', a fence without diagram is a code block and nothing is drawn", async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/flowchart/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('pre.mermaid')).toHaveCount(0);
  await expect(page.locator('main svg')).toHaveCount(0);
  const block = page.locator('pre.astro-code[data-language="mermaid"]');
  await expect(block).toBeVisible();
  await expect(block).toContainText('A[Start] --> B{Ready?}');

  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  // Three fences with `code` and the one with neither word.
  await expect(page.locator('pre.astro-code[data-language="mermaid"]:visible')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test("<MermaidDiagram> still draws, in Mermaid's theme", async ({ page }) => {
  await page.goto('/component/');
  await expectDiagramsRendered(page);
  const node = page.locator('#flowchart pre.mermaid > svg g.node rect').first();
  await expect(node).toHaveCSS('fill', rgb(THEME.light.node));
});

test('with zoom off, the dialog has no zoom buttons and the page none of its styles', async ({
  page,
}) => {
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('svg').first()).toBeVisible();
  await expect(dialog.getByRole('group', { name: 'Zoom' })).toHaveCount(0);
  const css = await page.evaluate(() =>
    [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).map((rule) => rule.cssText),
  );
  expect(css.join('\n')).toContain('.mermaid-lightbox-panel');
  // Its buttons' rules. The source panel's styles name the group, to make room for it.
  expect(css.join('\n')).not.toContain('mermaid-lightbox-zoom-');
});

test('with sourcePanel on, the dialog shows the source beside the diagram, and hides it', async ({
  page,
}) => {
  const errors = collectErrors(page);
  await page.goto('/fence-flags/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  const panel = dialog.getByRole('region', { name: 'Mermaid source' });
  await expect(panel).toBeHidden();

  await dialog.getByRole('button', { name: 'Show source' }).click();
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('subgraph Group');
  // From source-panel.css, which the integration adds: without it the panel is a plain block.
  await expect(panel).toHaveCSS('position', 'absolute');
  await expect(panel.getByRole('button', { name: 'Copy' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Hide source' }).click();
  await expect(panel).toBeHidden();
  expect(errors).toEqual([]);
});
