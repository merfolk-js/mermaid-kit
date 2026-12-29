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

test('a click between a diagram and its caption opens the diagram', async ({ page }) => {
  const figure = page.locator('.mermaid-figure:has(+ .mermaid-caption)').first();
  await figure.scrollIntoViewIfNeeded();
  const { x, bottom, top } = await figure.evaluate((el) => {
    const pre = el.querySelector('pre.mermaid')!.getBoundingClientRect();
    return {
      x: pre.left + pre.width / 3,
      bottom: pre.bottom,
      top: el.nextElementSibling!.getBoundingClientRect().top,
    };
  });
  expect(top - bottom).toBeGreaterThan(4);
  await page.mouse.click(x, (top + bottom) / 2);
  await expect(page.getByRole('dialog')).toBeVisible();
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
  // Without the glide, so that a width is the one it ends at.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.mermaid-enlarge').first().click();

  const dialog = page.getByRole('dialog');
  const group = dialog.getByRole('group', { name: 'Zoom' });
  await expect(group).toBeVisible();
  // From the zoom rules in the stylesheet: without them the group is a plain block.
  await expect(group).toHaveCSS('position', 'absolute');

  const width = async () => (await dialog.locator('svg').first().boundingBox())!.width;
  const button = (name: string) => group.getByRole('button', { name });
  // This diagram opens smaller than fit. At fit the button is dimmed.
  const opening = await width();
  await button('Fit to view').click();
  await expect(button('Fit to view')).toHaveAttribute('aria-disabled', 'true');
  const fit = await width();
  expect(fit).toBeGreaterThan(opening * 1.1);
  await button('Zoom in').click();
  await expect.poll(width).toBeGreaterThan(fit * 1.2);
  await button('Zoom out').click();
  await expect.poll(width).toBeLessThan(fit * 1.05);
  await button('Zoom in').click();
  await expect.poll(width).toBeGreaterThan(fit * 1.2);
  await button('Fit to view').click();
  await expect.poll(async () => Math.abs((await width()) - fit)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('the dialog shows the source, line breaks included, and hides it', async ({ page }) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  await page.locator('.mermaid-enlarge').first().click();
  const dialog = page.getByRole('dialog');
  const panel = dialog.getByRole('region', { name: 'Mermaid source' });
  await expect(panel).toBeHidden();

  await dialog.getByRole('button', { name: 'Show source' }).click();
  await expect(panel).toBeVisible();
  // From the stylesheet: without the panel's rules it is a plain block.
  await expect(panel).toHaveCSS('position', 'absolute');
  // The highlighted code from the page, without the copy button some highlighters put beside it.
  await expect(panel.getByRole('button')).toHaveCount(0);
  // Not `toHaveText`, which ignores line breaks. As it is seen: Expressive Code has a `<div>` a line.
  const source = await page.locator('pre.mermaid').first().getAttribute('data-diagram');
  expect(source).toContain('\n');
  expect((await panel.locator('pre').innerText()).trim()).toBe(source!.trim());

  await dialog.getByRole('button', { name: 'Hide source' }).click();
  await expect(panel).toBeHidden();
});
