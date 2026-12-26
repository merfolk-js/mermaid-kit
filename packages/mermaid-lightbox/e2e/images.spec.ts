import { FLOWCHART, addDiagrams, enhance, expect, openHarness, test } from './helpers';

/** A 1600×1000 image with no network request. */
const IMAGE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="teal"/></svg>',
)}`;

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
  await page.evaluate(async (src) => {
    const main = document.getElementById('main')!;
    main.innerHTML = `
      <img id="photo" alt="A teal square" style="max-width: 100%">
      <div data-mermaid-lightbox="off"><img id="skipped" alt="Skipped"></div>`;
    const images = [...main.querySelectorAll('img')];
    for (const img of images) img.src = src;
    await Promise.all(images.map((img) => img.decode()));
    const globals = window as unknown as {
      MermaidLightbox: { enhanceImages(options?: object): unknown };
      images?: unknown;
    };
    globals.images = globals.MermaidLightbox.enhanceImages();
  }, IMAGE);
});

test('opens an image in a modal dialog, fitted to the viewport, and returns focus', async ({
  page,
}) => {
  const button = page.getByRole('button', { name: 'Enlarge image: A teal square' });
  await expect(button).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enlarge image: Skipped' })).toHaveCount(0);

  // The button sits over the image's top-right corner.
  const photo = await page.locator('#photo').boundingBox();
  const buttonBox = await button.boundingBox();
  expect(buttonBox!.x + buttonBox!.width).toBeLessThanOrEqual(photo!.x + photo!.width);
  expect(buttonBox!.y).toBeGreaterThanOrEqual(photo!.y);

  await button.click();
  const dialog = page.getByRole('dialog', { name: 'Enlarged image: A teal square' });
  await expect(dialog).toBeVisible();
  const copy = page.locator('.mermaid-lightbox-inner > img');
  const size = await copy.boundingBox();
  const viewport = page.viewportSize()!;
  // Shrunk to fit, keeping its shape, and never past its natural size.
  expect(size!.width).toBeLessThanOrEqual(Math.min(viewport.width, 1600));
  expect(size!.height).toBeLessThanOrEqual(viewport.height);
  expect(size!.width / size!.height).toBeCloseTo(1.6, 1);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
});

test('opens on a click on the image too', async ({ page }) => {
  await page.locator('#photo').click();
  await expect(page.getByRole('dialog', { name: 'Enlarged image: A teal square' })).toBeVisible();
  await page.getByRole('button', { name: 'Close enlarged image' }).click();
  await expect(page.locator('dialog.mermaid-lightbox[open]')).toHaveCount(0);
});

test('works beside enhanceMermaid: each control opens only its own dialog', async ({ page }) => {
  await addDiagrams(page, [FLOWCHART]);
  await enhance(page, { selector: 'pre.mermaid' });
  await expect(page.locator('dialog.mermaid-lightbox')).toHaveCount(2);
  await expect(page.locator('.mermaid-lightbox-image')).toHaveCount(1);

  await page.getByRole('button', { name: 'Enlarge flowchart' }).click();
  await expect(page.locator('dialog.mermaid-lightbox[open]')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Enlarged flowchart' })).toBeVisible();
  await expect(page.locator('dialog[open] .mermaid-lightbox-image')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Enlarge image: A teal square' }).click();
  await expect(page.locator('dialog.mermaid-lightbox[open]')).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Enlarged image: A teal square' })).toBeVisible();
});
