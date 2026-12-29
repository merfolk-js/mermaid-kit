import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import { collectErrors, expect, expectDiagramsRendered, rgb, setMode, test } from './helpers.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
});

test('Enlarge opens the diagram in a dialog and Escape closes it', async ({ page }) => {
  const enlarge = page.locator('.mermaid-enlarge').first();
  await enlarge.click();

  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('svg').first()).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(enlarge).toBeFocused();
});

test('the </> button shows the highlighted source', async ({ page }) => {
  const figure = page.locator('.mermaid-figure').first();
  const source = figure.locator('.mermaid-source');
  await expect(source).toBeHidden();

  await figure.locator('.mermaid-source-toggle').click();
  await expect(source).toBeVisible();
  await expect(source).toContainText('flowchart LR');
});

test('Enlarge still opens the dialog after a mode change redraws the diagram', async ({
  page,
  fixture,
}) => {
  await setMode(page, fixture, 'dark');
  // Wait for the redraw: the node turns the dark palette's colour.
  const node = page.locator('pre.mermaid > svg g.node rect').first();
  await expect(node).toHaveCSS('fill', rgb(neutral.dark.node));

  await page.locator('.mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('svg').first()).toBeVisible();
});

test('the dialog has buttons that zoom the diagram in, out and back to fit', async ({ page }) => {
  const errors = collectErrors(page);
  await page.locator('.mermaid-enlarge').first().click();

  const dialog = page.getByRole('dialog');
  const group = dialog.getByRole('group', { name: 'Zoom' });
  await expect(group).toBeVisible();
  // From the zoom rules in the stylesheet: without them the group is a plain block.
  await expect(group).toHaveCSS('position', 'absolute');

  const width = async () => (await dialog.locator('svg').first().boundingBox())!.width;
  await group.getByRole('button', { name: 'Fit to view' }).click();
  await expect(group.getByRole('button', { name: 'Fit to view' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  const fit = await width();
  await group.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(width).toBeGreaterThan(fit * 1.2);
  await group.getByRole('button', { name: 'Zoom out' }).click();
  await expect.poll(width).toBeLessThan(fit * 1.05);
  expect(errors).toEqual([]);
});
