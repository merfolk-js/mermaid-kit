import type { Page } from '@playwright/test';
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
  await dialog.evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map(({ finished }) => finished)),
  );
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

test('shows only the image, its caption and a close button that covers neither', async ({
  page,
}) => {
  await page.evaluate(() => {
    const figure = document.createElement('figure');
    document.getElementById('photo')!.closest('.mermaid-lightbox-image')!.before(figure);
    figure.append(figure.nextElementSibling!);
    figure.insertAdjacentHTML('beforeend', '<figcaption>By <a href="#ann">Ann</a></figcaption>');
  });
  for (const [width, height] of [
    [1600, 1100],
    [1280, 720],
    [375, 700],
    [700, 375],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.locator('#photo').click();
    const dialog = page.getByRole('dialog', { name: 'Enlarged image: A teal square' });
    await expect(dialog.locator('.mermaid-lightbox-panel')).toHaveCSS(
      'background-color',
      'rgba(0, 0, 0, 0)',
    );
    await dialog.evaluate((el) =>
      Promise.all(el.getAnimations({ subtree: true }).map((animation) => animation.finished)),
    );
    const image = (await dialog.locator('img').boundingBox())!;
    const close = (await dialog.locator('.mermaid-lightbox-close').boundingBox())!;
    const caption = (await dialog.locator('.mermaid-lightbox-caption').boundingBox())!;
    const at = `${width} by ${height}`;
    expect(close.y + close.height, at).toBeLessThanOrEqual(image.y);
    expect(image.y + image.height, at).toBeLessThanOrEqual(caption.y + 0.5);
    expect(caption.y + caption.height, at).toBeLessThanOrEqual(height);
    expect(image.width / image.height, at).toBeCloseTo(1.6, 1);
    // A click on the caption is for its text and links. One on the image closes.
    await dialog.locator('.mermaid-lightbox-caption').click({ position: { x: 2, y: 12 } });
    await expect(dialog).toBeVisible();
    await dialog.locator('img').click();
    await expect(dialog).toBeHidden();
  }
});

/** The whole image fits, so that a click on it doesn't scroll the page first. */
const TALL = { width: 1280, height: 900 };

/** Stop every animation `time` milliseconds in, and say where the enlarged copy is. */
const copyAt = (page: Page, time: number) =>
  page.evaluate((time) => {
    for (const animation of document.getAnimations()) {
      animation.pause();
      animation.currentTime = time;
    }
    const { x, y, width } = document
      .querySelector('.mermaid-lightbox-inner > img')!
      .getBoundingClientRect();
    return { x, y, width };
  }, time);

const expectNear = (a: Record<string, number>, b: Record<string, number>) => {
  for (const key of ['x', 'y', 'width']) expect(a[key], key).toBeCloseTo(b[key]!, 0);
};

for (const how of ['Escape', 'the close button', 'the backdrop'] as const) {
  test(`grows out of its place on the page, and goes back on ${how}`, async ({ page }) => {
    await page.setViewportSize(TALL);
    const photo = page.locator('#photo');
    const place = (await photo.boundingBox())!;
    await photo.click();
    expectNear(await copyAt(page, 0), { ...place });
    // The copy is the image now, so the page has a gap.
    await expect(photo).toHaveCSS('visibility', 'hidden');
    await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
    await expect(page.locator('dialog.mermaid-lightbox-moving')).toHaveCount(0);

    const dialog = page.locator('dialog.mermaid-lightbox[open]');
    if (how === 'Escape') await page.keyboard.press('Escape');
    else if (how === 'the backdrop') await page.mouse.click(4, 300);
    else await page.getByRole('button', { name: 'Close enlarged image' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(photo).toHaveCSS('visibility', 'visible');
    await expect(page.getByRole('button', { name: 'Enlarge image: A teal square' })).toBeFocused();

    // It opens again as it did.
    await photo.click();
    await expect(dialog).toHaveCount(1);
    expectNear(await copyAt(page, 0), { ...place });
  });
}

test('shrinks into its place, and a second Escape on the way closes it at once', async ({
  page,
}) => {
  await page.setViewportSize(TALL);
  const photo = page.locator('#photo');
  const place = (await photo.boundingBox())!;
  await photo.click();
  await page.evaluate(() => document.getAnimations().forEach((animation) => animation.finish()));
  await expect(page.locator('dialog.mermaid-lightbox-moving')).toHaveCount(0);
  // Held still from the first frame, so that the test can look.
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      const animation = animate.apply(this, args);
      animation.pause();
      return animation;
    };
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.mermaid-lightbox-closing')).toHaveCount(1);
  expectNear(await copyAt(page, 239.9), { ...place });
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog.mermaid-lightbox[open]')).toHaveCount(0);
  await expect(photo).toHaveCSS('visibility', 'visible');
});

test('with reduced motion it opens and closes in place', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('#photo').click();
  expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
  await expect(page.locator('#photo')).toHaveCSS('visibility', 'visible');
  await page.keyboard.press('Escape');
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
