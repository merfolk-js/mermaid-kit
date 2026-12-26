import { expect, openHarness, test } from './helpers';

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
  await page.evaluate(() => {
    const main = document.getElementById('main')!;
    const cells = Array.from({ length: 12 }, (_, i) => `<td>Column number ${i + 1}</td>`).join('');
    main.innerHTML = `
      <div style="width: 320px; overflow-x: auto">
        <table id="wide" aria-label="Wide table" style="border-collapse: collapse; white-space: nowrap">
          <tr>${cells}</tr><tr>${cells}</tr>
        </table>
      </div>`;
    const globals = window as unknown as {
      MermaidLightbox: { enhanceLightbox(options: object): unknown };
      content?: unknown;
    };
    globals.content = globals.MermaidLightbox.enhanceLightbox({ selector: '#wide' });
  });
});

test('opens a copy of a wide table at its full width, and returns focus', async ({ page }) => {
  const button = page.getByRole('button', { name: 'Enlarge: Wide table' });
  await expect(button).toBeVisible();
  const full = await page.locator('#wide').evaluate((el) => el.scrollWidth);

  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Enlarged: Wide table' });
  await expect(dialog).toBeVisible();
  const copy = dialog.locator('table');
  await expect(copy).not.toHaveAttribute('id', 'wide');
  const width = await copy.evaluate((el) => el.getBoundingClientRect().width);
  // Shown at its own size, not squeezed into the page's 320px column.
  expect(width).toBeGreaterThan(320);
  expect(Math.abs(width - full)).toBeLessThan(4);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test('opens on a click on the table too', async ({ page }) => {
  await page.locator('#wide td').first().click();
  await expect(page.getByRole('dialog', { name: 'Enlarged: Wide table' })).toBeVisible();
});
