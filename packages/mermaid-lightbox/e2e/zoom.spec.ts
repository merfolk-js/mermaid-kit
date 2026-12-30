import type { CDPSession, Page } from '@playwright/test';
import {
  FLOWCHART,
  WIDE_FLOWCHART,
  addDiagrams,
  dialog,
  enhance,
  enhanceWithZoom,
  expect,
  openHarness,
  test,
} from './helpers';

const group = (page: Page) => page.getByRole('group', { name: 'Zoom' });
const button = (page: Page, name: string) => group(page).getByRole('button', { name, exact: true });

/** The box of the first match, unrounded. */
const box = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return { x, y, width, height };
    });
const copyBox = (page: Page) => box(page, '.mermaid-lightbox-inner > *');
const copyWidth = async (page: Page) => (await copyBox(page)).width;

/** Wait for a zoom to end at `width`. */
const expectWidth = (page: Page, width: number) =>
  expect.poll(async () => Math.abs((await copyWidth(page)) - width)).toBeLessThan(0.5);

interface Point {
  x: number;
  y: number;
}

/** The client point at fractions of the scrolling element's width and height. */
async function pointIn(page: Page, fx: number, fy: number): Promise<Point> {
  const view = await box(page, '.mermaid-lightbox-inner');
  // Whole pixels, as some engines round the position of a mouse event.
  return { x: Math.round(view.x + view.width * fx), y: Math.round(view.y + view.height * fy) };
}

/** The scrolling element's box inside its padding, which is clear of the buttons. */
const clearBox = (page: Page) =>
  inner(page).evaluate((el) => {
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const [top, right, bottom, left] = [
      style.paddingTop,
      style.paddingRight,
      style.paddingBottom,
      style.paddingLeft,
    ].map(parseFloat) as [number, number, number, number];
    return {
      x: box.x + left,
      y: box.y + top,
      width: box.width - left - right,
      height: box.height - top - bottom,
    };
  });

/** The client point at the middle of the space that is clear of the buttons. */
async function middle(page: Page) {
  const { x, y, width, height } = await clearBox(page);
  return { x: x + width / 2, y: y + height / 2 };
}

/** The point of the diagram at a client point, as fractions of its width and height. */
async function fractionAt(page: Page, { x, y }: Point) {
  const copy = await copyBox(page);
  return { fx: (x - copy.x) / copy.width, fy: (y - copy.y) / copy.height };
}

async function expectSameFraction(
  page: Page,
  at: Point,
  before: { fx: number; fy: number },
  within: number,
) {
  const after = await fractionAt(page, at);
  expect(Math.abs(after.fx - before.fx)).toBeLessThan(within);
  expect(Math.abs(after.fy - before.fy)).toBeLessThan(within);
}

const inner = (page: Page) => page.locator('.mermaid-lightbox-inner');
/** The height that a classic scrollbar takes from the scrolling element. */
const scrollbarHeight = (page: Page) =>
  inner(page).evaluate((el) => (el as HTMLElement).offsetHeight - el.clientHeight);
const scrolled = (page: Page) =>
  inner(page).evaluate((el) => ({ left: el.scrollLeft, top: el.scrollTop }));

/** Drag with the left button held, ending before the release. */
async function dragBy(page: Page, from: Point, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2);
  await page.mouse.move(from.x + dx, from.y + dy);
}

/** Wait for what opens the dialog to end, such as an image growing out of the page. */
const stillness = (page: Page) =>
  dialog(page).evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map(({ finished }) => finished)),
  );

/** Count the animations that start on the buttons from now on, by name. */
const watchAnimations = (page: Page) =>
  group(page).evaluate((el) => {
    const names: string[] = [];
    (window as unknown as { started: string[] }).started = names;
    el.addEventListener('animationstart', (event) => {
      names.push((event as AnimationEvent).animationName);
    });
  });
const startedAnimations = (page: Page) =>
  page.evaluate(() => (window as unknown as { started: string[] }).started);

/** Four rows of boxes: enough height and width to move about in both directions. */
const GRID = `flowchart LR
  ${[0, 1, 2, 3]
    .map((row) => [0, 1, 2, 3, 4].map((col) => `N${row}${col}[Step ${row}${col}]`).join(' --> '))
    .join('\n  ')}`;

/** Zoom in a step, and check that the content in the middle of the view stays there. */
async function expectZoomInKeepsMiddle(page: Page) {
  const before = await copyBox(page);
  const from = await middle(page);
  const fx = (from.x - before.x) / before.width;
  const fy = (from.y - before.y) / before.height;
  await button(page, 'Zoom in').click();
  await expectWidth(page, before.width * 1.25);
  const after = await copyBox(page);
  const to = await middle(page);
  expect(Math.abs(after.x + fx * after.width - to.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(after.y + fy * after.height - to.y)).toBeLessThanOrEqual(2);
}

/** The panel's box, and the space inside the dialog's padding. */
const panelAndSpace = (page: Page) =>
  dialog(page).evaluate((el) => {
    const { paddingLeft, paddingTop } = getComputedStyle(el);
    const outer = el.getBoundingClientRect();
    const panel = el.querySelector('.mermaid-lightbox-panel')!.getBoundingClientRect();
    return {
      panel: { width: panel.width, height: panel.height },
      space: {
        width: outer.width - 2 * parseFloat(paddingLeft),
        height: outer.height - 2 * parseFloat(paddingTop),
      },
    };
  });

test.describe('zoom', () => {
  test.beforeEach(async ({ page, mermaidMajor }) => {
    await openHarness(page, mermaidMajor);
  });

  /** Draw `source`, turn zoom on and open the enlarged view. */
  async function openZoomed(page: Page, source = FLOWCHART) {
    await addDiagrams(page, [source]);
    await enhanceWithZoom(page);
    await page.locator('.mermaid-enlarge').click();
    await expect(group(page)).toBeVisible();
  }

  /**
   * Open `source` in a window whose space for it is exactly the diagram's natural size,
   * so that it opens at fit, at a scale of 1, with no space around it. Any
   * point of it can then stay where it is as it grows.
   */
  async function openFilling(page: Page, source = GRID) {
    await addDiagrams(page, [source]);
    const natural = await page.locator('pre.mermaid > svg').evaluate((svg) => {
      const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number);
      return { width: width!, height: height! };
    });
    await enhanceWithZoom(page);
    await page.locator('.mermaid-enlarge').click();
    // The view goes on under the buttons, where fitted content doesn't.
    const view = await clearBox(page);
    const viewport = page.viewportSize()!;
    await page.setViewportSize({
      width: Math.ceil(viewport.width - view.width + natural.width),
      height: Math.ceil(viewport.height - view.height + natural.height),
    });
    await expectWidth(page, natural.width);
    await expect(button(page, 'Fit to view')).toHaveAttribute('aria-disabled', 'true');
    return natural;
  }

  /** `openFilling()`, then two steps in: more to see on every side. */
  async function openPannable(page: Page, source = GRID) {
    // Without a glide, which would still be scrolling it.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const natural = await openFilling(page, source);
    await button(page, 'Zoom in').click();
    await button(page, 'Zoom in').click();
    await expectWidth(page, natural.width * 1.25 ** 2);
  }

  test('shows three named buttons at the bottom centre of the panel', async ({ page }) => {
    await openZoomed(page);
    await expect(group(page).getByRole('button')).toHaveCount(3);
    for (const name of ['Zoom out', 'Fit to view', 'Zoom in']) {
      await expect(button(page, name)).toBeVisible();
    }
    const panel = await box(page, '.mermaid-lightbox-panel');
    const pill = await box(page, '.mermaid-lightbox-zoom');
    expect(Math.abs(pill.x + pill.width / 2 - (panel.x + panel.width / 2))).toBeLessThanOrEqual(2);
    // 1.75rem above the panel's edge, once it has risen in.
    await expect
      .poll(async () => {
        const { y, height } = await box(page, '.mermaid-lightbox-zoom');
        return Math.abs(panel.y + panel.height - (y + height) - 28);
      })
      .toBeLessThanOrEqual(1);
  });

  test('fills the dialog with the panel', async ({ page }) => {
    await openZoomed(page);
    const { panel, space } = await panelAndSpace(page);
    expect(Math.abs(panel.width - space.width)).toBeLessThanOrEqual(1);
    expect(Math.abs(panel.height - space.height)).toBeLessThanOrEqual(1);
  });

  test('without zoom the panel shrinks to the diagram and has no buttons', async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator('.mermaid-lightbox-zoom')).toHaveCount(0);
    const { panel, space } = await panelAndSpace(page);
    expect(panel.height).toBeLessThan(space.height - 1);
  });

  test('zooms in a step and keeps the middle of the view in place', async ({ page }) => {
    await openZoomed(page);
    await expectZoomInKeepsMiddle(page);
    // And again from somewhere other than the middle of the diagram.
    await page.locator('.mermaid-lightbox-inner').evaluate((el) => el.scrollBy(-80, 0));
    await expectZoomInKeepsMiddle(page);
  });

  test('opens at a readable size, and fills the view with Fit', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1728, height: 965 });
    await openZoomed(page);
    const opening = await copyWidth(page);
    const fit = button(page, 'Fit to view');
    await expect(fit).not.toHaveAttribute('aria-disabled');
    await fit.click();
    await expect(fit).toHaveAttribute('aria-disabled', 'true');
    expect(await copyWidth(page)).toBeGreaterThan(opening * 1.1);
    // A double-click goes back to the size it opened at, not to fit.
    const { x, y } = await middle(page);
    await page.mouse.dblclick(x, y);
    await expectWidth(page, opening);
    await page.mouse.dblclick(x, y);
    await expectWidth(page, opening * 2);
    await page.mouse.dblclick(x, y);
    await expectWidth(page, opening);
  });

  test('keeps the focus on a button that dims, and the keys working', async ({ page }) => {
    const { width: opening } = await openFilling(page);
    const fit = button(page, 'Fit to view');
    await fit.focus();
    await page.keyboard.press('+');
    await expectWidth(page, opening * 1.25);
    await expect(fit).not.toHaveAttribute('aria-disabled');
    await page.keyboard.press('Enter');
    await expect(fit).toHaveAttribute('aria-disabled', 'true');
    await expect(fit).toBeFocused();
    await expectWidth(page, opening);
    await page.keyboard.press('+');
    await expectWidth(page, opening * 1.25);
  });

  test('keeps the keys working after a click on the diagram', async ({ page }) => {
    await openZoomed(page);
    const opening = await copyWidth(page);
    const { x, y } = await middle(page);
    await page.mouse.click(x, y);
    await page.keyboard.press('+');
    await expectWidth(page, opening * 1.25);
  });

  test('does not glide with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openZoomed(page);
    const [before, after] = await page.evaluate(async () => {
      const copy = document.querySelector('.mermaid-lightbox-inner svg')!;
      const width = () => copy.getBoundingClientRect().width;
      const before = width();
      document.querySelector<HTMLElement>('.mermaid-lightbox-zoom-in')!.click();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      return [before, width()] as const;
    });
    expect(after / before).toBeCloseTo(1.25, 2);
  });

  test("keeps the reader's scale when the window changes size", async ({ page }) => {
    await openZoomed(page);
    const zoomed = (await copyWidth(page)) * 1.25;
    await button(page, 'Zoom in').click();
    await expectWidth(page, zoomed);
    const { width: panelBefore } = await box(page, '.mermaid-lightbox-panel');
    await page.setViewportSize({ width: 1000, height: 700 });
    await expect
      .poll(async () => (await box(page, '.mermaid-lightbox-panel')).width)
      .toBeLessThan(panelBefore);
    // The core sizes the diagram again on `resize`, which comes before a frame.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await expectWidth(page, zoomed);
  });

  test('brings the whole of a wide diagram into view on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openZoomed(page, WIDE_FLOWCHART);
    const view = await box(page, '.mermaid-lightbox-inner');
    expect(await copyWidth(page)).toBeGreaterThan(view.width);
    await button(page, 'Fit to view').click();
    // The view reaches the edges of the screen, and the diagram keeps 1rem from them.
    await expectWidth(page, view.width - 32);
    await expect(button(page, 'Zoom out')).toHaveAttribute('aria-disabled', 'true');
  });

  test('Tab reaches the buttons after the close button', async ({ page }) => {
    await openZoomed(page);
    await dialog(page).getByRole('button', { name: 'Close enlarged diagram' }).focus();
    for (const name of ['Zoom out', 'Fit to view', 'Zoom in']) {
      await page.keyboard.press('Tab');
      await expect(button(page, name)).toBeFocused();
    }
  });

  test('leaves an image that is already at its largest as it is without zoom', async ({ page }) => {
    /** Open the image with or without zoom, and measure the panel and the copy. */
    const measure = async (withZoom: boolean) => {
      await page.evaluate(async (withZoom) => {
        const globals = window as unknown as {
          MermaidLightbox: { enhanceImages(options?: object): { destroy(): void } };
          MermaidLightboxZoom: { zoom(): unknown };
          images?: { destroy(): void };
        };
        globals.images?.destroy();
        const img = document.createElement('img');
        img.alt = 'A small square';
        img.src = `data:image/svg+xml,${encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100"><rect width="200" height="100" fill="teal"/></svg>',
        )}`;
        document.getElementById('main')!.replaceChildren(img);
        await img.decode();
        globals.images = globals.MermaidLightbox.enhanceImages(
          withZoom ? { zoom: globals.MermaidLightboxZoom.zoom() } : {},
        );
      }, withZoom);
      await page.getByRole('button', { name: 'Enlarge image: A small square' }).click();
      await expect(dialog(page)).toBeVisible();
      await stillness(page);
      return { panel: await box(page, '.mermaid-lightbox-panel'), copy: await copyBox(page) };
    };

    const plain = await measure(false);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    const zoomed = await measure(true);
    expect(zoomed).toEqual(plain);
    expect(zoomed.copy.width).toBe(200);
    await expect(dialog(page)).not.toHaveClass(/mermaid-lightbox-zoomable/);
    await expect(page.locator('.mermaid-lightbox-zoom')).toBeHidden();

    // Were the key to zoom, reduced motion would make it do so at once.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.keyboard.press('+');
    expect(await copyBox(page)).toEqual(plain.copy);
  });

  test('Ctrl + wheel zooms at the pointer', async ({ page }) => {
    const { width } = await openFilling(page);
    const at = await pointIn(page, 0.7, 0.35);
    const before = await fractionAt(page, at);
    await page.mouse.move(at.x, at.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    // Each wheel event counts for at most 30 of its 100.
    await expectWidth(page, width * Math.exp(0.9));
    await expectSameFraction(page, at, before, 0.005);
  });

  test('Ctrl + wheel over the buttons or the backdrop zooms the diagram and not the page', async ({
    page,
  }) => {
    const { width } = await openFilling(page);
    await dialog(page).evaluate((el) => {
      const globals = window as unknown as { prevented: boolean[] };
      globals.prevented = [];
      el.addEventListener('wheel', (event) => globals.prevented.push(event.defaultPrevented));
    });
    const pill = await box(page, '.mermaid-lightbox-zoom');
    await page.mouse.move(pill.x + pill.width / 2, pill.y + pill.height / 2);
    // Without Ctrl it does nothing there, and the browser keeps it.
    await page.mouse.wheel(0, -100);
    const prevented = () =>
      page.evaluate(() => (window as unknown as { prevented: boolean[] }).prevented);
    await expect.poll(prevented).toEqual([false]);
    await expect(group(page)).not.toHaveClass(/mermaid-lightbox-zoom-pulse/);
    expect(Math.abs((await copyWidth(page)) - width)).toBeLessThan(0.5);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expectWidth(page, width * Math.exp(0.3));
    expect(await prevented()).toEqual([false, true]);
    // Nor does the page zoom from the backdrop around the panel.
    await page.mouse.move(6, 6);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expectWidth(page, width * Math.exp(0.6));
    expect(await prevented()).toEqual([false, true, true]);
  });

  test('⌘ + wheel zooms too', async ({ page }) => {
    const { width } = await openFilling(page);
    const at = await pointIn(page, 0.5, 0.5);
    const prevented = await inner(page).evaluate((el, { x, y }) => {
      const event = new WheelEvent('wheel', {
        deltaY: -20,
        metaKey: true,
        clientX: x,
        clientY: y,
        bubbles: true,
        cancelable: true,
      });
      el.dispatchEvent(event);
      return event.defaultPrevented;
    }, at);
    expect(prevented).toBe(true);
    await expectWidth(page, width * Math.exp(0.2));
  });

  test('a plain wheel with nothing to scroll pulses the buttons once', async ({ page }) => {
    const { width } = await openFilling(page);
    // The buttons have to have risen in, or that is one of the animations seen.
    await group(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    await watchAnimations(page);
    const at = await pointIn(page, 0.5, 0.5);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, 100);
    await expect(group(page)).toHaveClass(/mermaid-lightbox-zoom-pulse/);
    await page.mouse.wheel(0, 100);
    // Once it is over, neither the second wheel nor the rise has started anything.
    await expect(group(page)).not.toHaveClass(/mermaid-lightbox-zoom-pulse/);
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    expect(await startedAnimations(page)).toEqual(['mermaid-lightbox-zoom-pulse']);
    expect(Math.abs((await copyWidth(page)) - width)).toBeLessThan(0.5);
    // And it can pulse again.
    await page.mouse.wheel(0, 100);
    await expect(group(page)).toHaveClass(/mermaid-lightbox-zoom-pulse/);
  });

  test('with reduced motion the pulse is a ring that fades, and nothing moves', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openFilling(page);
    const before = await box(page, '.mermaid-lightbox-zoom');
    const during = await group(page).evaluate((el) => {
      // In the same task as the rest, or a slow machine could miss the ring.
      document
        .querySelector('.mermaid-lightbox-inner')!
        .dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true }));
      const [animation] = el.getAnimations() as CSSAnimation[];
      animation!.pause();
      // Where the full pulse is at its largest.
      animation!.currentTime = 210;
      const { x, y, width, height } = el.getBoundingClientRect();
      const { boxShadow } = getComputedStyle(el);
      return { name: animation!.animationName, box: { x, y, width, height }, boxShadow };
    });
    expect(during.name).toBe('mermaid-lightbox-zoom-ring');
    expect(during.box).toEqual(before);
    // The ring is the shadow with no blur.
    expect(during.boxShadow).toMatch(/0px 0px 0px 6px/);
  });

  test('a plain wheel on a zoomed diagram scrolls it', async ({ page }) => {
    await openPannable(page);
    const width = await copyWidth(page);
    await watchAnimations(page);
    const before = await scrolled(page);
    const at = await pointIn(page, 0.5, 0.5);
    await page.mouse.move(at.x, at.y);
    await page.mouse.wheel(0, 40);
    await expect.poll(async () => (await scrolled(page)).top).toBeGreaterThan(before.top);
    expect(await copyWidth(page)).toBe(width);
    expect(await startedAnimations(page)).toEqual([]);
  });

  test('dragging with the mouse moves the diagram', async ({ page }) => {
    await openPannable(page);
    await expect(inner(page)).toHaveClass(/mermaid-lightbox-pannable/);
    await expect(inner(page)).toHaveCSS('cursor', 'grab');

    const before = await scrolled(page);
    await dragBy(page, await pointIn(page, 0.6, 0.6), -100, -50);
    await expect(inner(page)).toHaveCSS('cursor', 'grabbing');
    const after = await scrolled(page);
    expect(Math.abs(after.left - before.left - 100)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.top - before.top - 50)).toBeLessThanOrEqual(2);
    await page.mouse.up();
    await expect(inner(page)).toHaveCSS('cursor', 'grab');
    // Moving on without the button leaves it where it is.
    const { x, y } = await pointIn(page, 0.3, 0.3);
    await page.mouse.move(x, y);
    expect(await scrolled(page)).toEqual(after);
    // Nothing to move once it fits again.
    await button(page, 'Fit to view').click();
    await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-pannable/);
  });

  test('a drag stops a glide and moves the diagram from where it is', async ({ page }) => {
    const { width } = await openFilling(page);
    for (let steps = 1; steps <= 2; steps++) {
      await button(page, 'Zoom in').click();
      await expectWidth(page, width * 1.25 ** steps);
    }
    const from = await pointIn(page, 0.6, 0.6);
    await page.mouse.move(from.x, from.y);
    await page.evaluate(() =>
      document.querySelector<HTMLElement>('.mermaid-lightbox-zoom-in')!.click(),
    );
    await page.mouse.down();
    await page.mouse.move(from.x - 10, from.y);
    await expect(inner(page)).toHaveClass(/mermaid-lightbox-panning/);
    const start = { ...(await scrolled(page)), width: await copyWidth(page) };
    await page.mouse.move(from.x - 110, from.y - 50);
    // Longer than the glide would have gone on for.
    await page.waitForTimeout(400);
    const end = { ...(await scrolled(page)), width: await copyWidth(page) };
    expect(end.width).toBe(start.width);
    expect(Math.abs(end.left - start.left - 100)).toBeLessThanOrEqual(2);
    expect(Math.abs(end.top - start.top - 50)).toBeLessThanOrEqual(2);
    await page.mouse.up();
  });

  test('a drag keeps what something else scrolled on the way', async ({ page }) => {
    await openPannable(page);
    const from = await pointIn(page, 0.6, 0.6);
    await dragBy(page, from, -20, 0);
    const before = await scrolled(page);
    // As a wheel does. Not with one, as WebKit can drop a wheel that comes in the
    // same frame as a scroll from a script, which the drag has just made.
    await inner(page).evaluate((el) => el.scrollBy(0, 40));
    await page.mouse.move(from.x - 30, from.y);
    const after = await scrolled(page);
    expect(Math.abs(after.left - before.left - 10)).toBeLessThanOrEqual(2);
    expect(Math.abs(after.top - before.top - 40)).toBeLessThanOrEqual(2);
    await page.mouse.up();
  });

  test('a press that is released outside the content does not stick', async ({ page }) => {
    await openPannable(page);
    const before = await scrolled(page);
    const view = await box(page, '.mermaid-lightbox-inner');
    // Over the buttons, and too short to be a drag, so nothing has captured the pointer.
    const pill = await box(page, '.mermaid-lightbox-zoom');
    const x = Math.round(pill.x + pill.width / 2);
    await page.mouse.move(x, Math.floor(pill.y) - 2);
    await page.mouse.down();
    await page.mouse.move(x, Math.ceil(pill.y) + 1);
    await page.mouse.up();
    await page.mouse.move(x, Math.round(view.y + view.height / 2));
    await page.mouse.move(x + 30, Math.round(view.y + view.height / 2) + 30);
    expect(await scrolled(page)).toEqual(before);
    await expect(inner(page)).toHaveCSS('cursor', 'grab');
  });

  test('a drag that ends over the backdrop leaves the dialog open', async ({ page }) => {
    await openPannable(page);
    const from = await pointIn(page, 0.5, 0.5);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 50, from.y - 50);
    await page.mouse.move(6, 6);
    await page.mouse.up();
    // The click, if the browser makes one of this, has come by the next frame.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await expect(dialog(page)).toBeVisible();
    // The next click there is one, whether or not the drag ended with a click.
    await page.mouse.click(6, 6);
    await expect(dialog(page)).toBeHidden();
  });

  test('a drag that starts on a link does not follow it, and a click does', async ({ page }) => {
    await openPannable(page, `${GRID}\n  click N11 href "#followed"`);
    const link = await box(page, '.mermaid-lightbox-inner svg a .node, .mermaid-lightbox-inner a');
    const on = { x: link.x + link.width / 2, y: link.y + link.height / 2 };
    const before = await scrolled(page);
    // Engines differ in what they send the click after a drag to, so count any.
    await inner(page).evaluate((el) => {
      const globals = window as unknown as { clicks: number };
      globals.clicks = 0;
      el.addEventListener('click', () => globals.clicks++);
    });
    const clicks = () => page.evaluate(() => (window as unknown as { clicks: number }).clicks);
    await dragBy(page, on, -40, -20);
    await page.mouse.up();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    expect(await page.evaluate(() => location.hash)).toBe('');
    expect(await clicks()).toBe(0);
    // It moved the diagram, so it was the drag that kept the link from being followed.
    expect((await scrolled(page)).left).toBeGreaterThan(before.left);
    await page.mouse.click(on.x - 40, on.y - 20);
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#followed');
    expect(await clicks()).toBe(1);
  });

  test('a shaky click on a link in a fitted diagram follows it', async ({ page }) => {
    await openFilling(page, `${GRID}\n  click N11 href "#followed"`);
    const link = await box(page, '.mermaid-lightbox-inner svg a .node, .mermaid-lightbox-inner a');
    const on = { x: link.x + link.width / 2, y: link.y + link.height / 2 };
    await dragBy(page, on, 6, 0);
    await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-panning/);
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => location.hash)).toBe('#followed');
  });

  /** Six boxes, one above the other: as tall as the view and narrower than the buttons need. */
  const TALL_FLOWCHART = `flowchart TD
  ${[1, 2, 3, 4, 5, 6].map((i) => `N${i}[Step ${i}]`).join(' --> ')}`;

  /** The top of the buttons once they have risen in. */
  const buttonsTop = async (page: Page) => {
    await group(page).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    return (await box(page, '.mermaid-lightbox-zoom')).y;
  };

  test('opens a tall diagram clear of the buttons', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await openZoomed(page, TALL_FLOWCHART);
    const top = await buttonsTop(page);
    const copy = await copyBox(page);
    expect(copy.y + copy.height).toBeLessThanOrEqual(top);
    // It takes the space there is, and there is nothing to scroll.
    expect(copy.y + copy.height).toBeGreaterThan(top - 30);
    await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-pannable/);
    await expect(button(page, 'Fit to view')).toHaveAttribute('aria-disabled', 'true');
  });

  test('without zoom a tall diagram takes the whole height', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 });
    await addDiagrams(page, [TALL_FLOWCHART]);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    // The window, less the padding of the dialog (48) and the panel (24), the
    // close button (40) and the gap under it (4).
    expect((await copyBox(page)).height).toBeCloseTo(604, 0);
    await expect(inner(page)).toHaveCSS('padding-bottom', '0px');
  });

  test('scrolls the end of a zoomed diagram clear of the buttons on a phone', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openZoomed(page, TALL_FLOWCHART);
    const opening = await copyWidth(page);
    await button(page, 'Zoom in').click();
    await button(page, 'Zoom in').click();
    await expectWidth(page, opening * 1.25 ** 2);
    await inner(page).evaluate((el) => el.scrollTo(0, el.scrollHeight));
    expect((await scrolled(page)).top).toBeGreaterThan(0);
    const copy = await copyBox(page);
    expect(copy.y + copy.height).toBeLessThanOrEqual(await buttonsTop(page));
  });

  test('the arrow, page, Home and End keys scroll a zoomed diagram', async ({ page }) => {
    const { width } = await openFilling(page);
    await dialog(page).getByRole('button', { name: 'Close enlarged diagram' }).focus();
    await page.keyboard.press('+');
    await expectWidth(page, width * 1.25);
    await page.keyboard.press('+');
    await expectWidth(page, width * 1.25 ** 2);
    const before = await scrolled(page);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowDown');
    // At once: were it smooth, it would not have got there yet.
    const after = await scrolled(page);
    expect(Math.abs(after.left - before.left - 40)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.top - before.top - 40)).toBeLessThanOrEqual(1);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowUp');
    const back = await scrolled(page);
    expect(Math.abs(back.left - before.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(back.top - before.top)).toBeLessThanOrEqual(1);

    const bottom = await inner(page).evaluate((el) => el.scrollHeight - el.clientHeight);
    await page.keyboard.press('End');
    expect(Math.abs((await scrolled(page)).top - bottom)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Home');
    expect((await scrolled(page)).top).toBe(0);
    const page90 = await inner(page).evaluate((el) => el.clientHeight * 0.9);
    await page.keyboard.press('PageDown');
    expect(Math.abs((await scrolled(page)).top - Math.min(bottom, page90))).toBeLessThanOrEqual(1);
    await page.keyboard.press('PageUp');
    expect((await scrolled(page)).top).toBe(0);
  });

  test('the scroll keys are left alone with nowhere to go, or with a modifier', async ({
    page,
  }) => {
    /** Whether the dialog keeps `key` from the browser. */
    const takes = (key: string, modifiers: Record<string, boolean> = {}) =>
      dialog(page).evaluate(
        (el, init) =>
          !el.dispatchEvent(
            new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }),
          ),
        { key, ...modifiers },
      );
    await openPannable(page);
    const before = await scrolled(page);
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      expect(await takes('ArrowRight', { [modifier]: true }), modifier).toBe(false);
    }
    expect(await scrolled(page)).toEqual(before);
    expect(await takes('Home')).toBe(true);
    expect(await takes('Home')).toBe(false);
    await button(page, 'Fit to view').click();
    await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-pannable/);
    expect(await takes('ArrowRight')).toBe(false);
  });

  test('with tooltips off the buttons have no titles', async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhanceWithZoom(page, { tooltips: false });
    await page.locator('.mermaid-enlarge').click();
    await expect(button(page, 'Zoom in')).not.toHaveAttribute('title');
  });

  test.describe('HTML', () => {
    /** Open a table that is wider than a phone, with zoom on. */
    async function openTable(page: Page) {
      await page.evaluate(() => {
        const globals = window as unknown as {
          MermaidLightbox: { enhanceLightbox(options: object): unknown };
          MermaidLightboxZoom: { zoom(): unknown };
          tables?: unknown;
        };
        const cells = Array.from({ length: 8 }, (_, i) => `<td>Column ${i}</td>`).join('');
        document.getElementById('main')!.innerHTML =
          `<table class="wide" aria-label="Prices" style="white-space: nowrap; border-spacing: 12px">${`<tr>${cells}</tr>`.repeat(6)}</table>`;
        globals.tables = globals.MermaidLightbox.enhanceLightbox({
          selector: 'table.wide',
          zoom: globals.MermaidLightboxZoom.zoom(),
        });
      });
      await page.getByRole('button', { name: 'Enlarge: Prices' }).click();
    }
    /**
     * Open it where HTML can be zoomed, and skip the test where it can't: the add-on zooms HTML
     * only with standardised CSS zoom, which not every WebKit build that Playwright ships has.
     */
    async function openZoomableTable(page: Page) {
      test.skip(
        !(await page.evaluate(() => 'currentCSSZoom' in document.body)),
        'this browser has no standardised CSS zoom',
      );
      await openTable(page);
      await expect(group(page)).toBeVisible();
    }
    /** What a cell's text takes up, which a larger box alone would not change. */
    const textBox = (page: Page) =>
      page
        .locator('.mermaid-lightbox-inner td')
        .first()
        .evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          const { width, height } = range.getBoundingClientRect();
          return { width, height };
        });
    const cellBox = (page: Page) => box(page, '.mermaid-lightbox-inner td');

    test('opens as it does without zoom where the browser can not zoom HTML', async ({ page }) => {
      // Take the property away, as on a browser from before standardised CSS zoom.
      await page.addInitScript(() => {
        delete (Element.prototype as { currentCSSZoom?: number }).currentCSSZoom;
      });
      await page.reload();
      await openTable(page);
      await expect(dialog(page)).toBeVisible();
      await expect(group(page)).toHaveCount(0);
      await expect(dialog(page)).not.toHaveClass(/mermaid-lightbox-zoomable/);
      const opening = await copyBox(page);
      // No Ctrl + wheel here: with nothing to zoom it is the browser's, and may zoom the page.
      await page.keyboard.press('+');
      await page.mouse.dblclick(opening.x + 20, opening.y + 20);
      expect(await copyBox(page)).toEqual(opening);
    });

    test('zooming in makes the cells and their text larger', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await openZoomableTable(page);
      const cell = await cellBox(page);
      const text = await textBox(page);
      const { width } = await copyBox(page);
      await button(page, 'Zoom in').click();
      await expectWidth(page, width * 1.25);
      const larger = await cellBox(page);
      expect(larger.width / cell.width).toBeCloseTo(1.25, 1);
      expect(larger.height / cell.height).toBeCloseTo(1.25, 1);
      const largerText = await textBox(page);
      expect(largerText.width / text.width).toBeCloseTo(1.25, 1);
      expect(largerText.height / text.height).toBeGreaterThan(1.15);
      await button(page, 'Fit to view').click();
      await expectWidth(page, width);
      expect(await cellBox(page)).toEqual(cell);
    });

    test('fit brings all of it into view on a phone', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await openZoomableTable(page);
      const right = async () => {
        const table = await copyBox(page);
        const view = await box(page, '.mermaid-lightbox-inner');
        return table.x + table.width - (view.x + view.width);
      };
      expect(await right()).toBeGreaterThan(50);
      await button(page, 'Fit to view').click();
      await expect.poll(right).toBeLessThanOrEqual(1);
      await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-pannable/);
    });

    test('Ctrl + wheel zooms at the pointer, and closing forgets it', async ({ page }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize({ width: 390, height: 844 });
      await openZoomableTable(page);
      const opening = await copyBox(page);
      await inner(page).evaluate((el) => el.scrollTo(80, 0));
      // Across only: there is no room to scroll down in.
      const at = await pointIn(page, 0.6, 0.5);
      const before = await fractionAt(page, at);
      await page.mouse.move(at.x, at.y);
      await page.keyboard.down('Control');
      for (let i = 0; i < 3; i++) await page.mouse.wheel(0, -100);
      await page.keyboard.up('Control');
      await expectWidth(page, opening.width * Math.exp(0.9));
      const after = await fractionAt(page, at);
      expect(Math.abs(after.fx - before.fx)).toBeLessThan(0.005);

      await page.keyboard.press('Escape');
      await expect(dialog(page)).toBeHidden();
      await page.getByRole('button', { name: 'Enlarge: Prices' }).click();
      expect(await copyBox(page)).toEqual(opening);
    });
  });

  test('double-click goes to twice fit at the pointer, and back', async ({ page }) => {
    const { width } = await openFilling(page);
    const at = await pointIn(page, 0.7, 0.35);
    const before = await fractionAt(page, at);
    await page.mouse.dblclick(at.x, at.y);
    await expectWidth(page, width * 2);
    await expectSameFraction(page, at, before, 0.005);
    await page.mouse.dblclick(at.x, at.y);
    await expectWidth(page, width);
  });

  test('fades the edges that have more beyond them', async ({ page }) => {
    // Without the nudge, which would scroll it.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openZoomed(page, WIDE_FLOWCHART);
    test.skip((await scrollbarHeight(page)) > 1, 'classic scrollbars already show there is more');
    await expect(inner(page)).toHaveAttribute('data-more', 'right');
    await inner(page).evaluate((el) => el.scrollBy(100, 0));
    await expect(inner(page)).toHaveAttribute('data-more', 'left right');
    await inner(page).evaluate((el) => el.scrollBy(el.scrollWidth, 0));
    await expect(inner(page)).toHaveAttribute('data-more', 'left');
    await button(page, 'Fit to view').click();
    await expect(inner(page)).not.toHaveAttribute('data-more');
  });

  for (const viewport of [
    { width: 390, height: 844 },
    { width: 1280, height: 720 },
  ]) {
    test(`a diagram scrolls to the panel's edges, and clear of the buttons at its ends: ${viewport.width}px`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.setViewportSize(viewport);
      await openZoomed(page, GRID);
      while ((await button(page, 'Zoom in').getAttribute('aria-disabled')) !== 'true') {
        await button(page, 'Zoom in').click();
      }
      const panel = await box(page, '.mermaid-lightbox-panel');
      expect(await box(page, '.mermaid-lightbox-inner')).toEqual(panel);

      // Its ends keep 1rem from the sides, and from the buttons what they had of a row of their own.
      const close = dialog(page).getByRole('button', { name: 'Close enlarged diagram' });
      const closeBox = (await close.boundingBox())!;
      await inner(page).evaluate((el) => el.scrollTo(0, 0));
      const start = await copyBox(page);
      // Within a pixel, as the browser rounds how far it scrolls.
      expect(Math.abs(start.x - (panel.x + 16))).toBeLessThanOrEqual(1);
      expect(Math.abs(start.y - (closeBox.y + closeBox.height + 4))).toBeLessThanOrEqual(1);
      await inner(page).evaluate((el) => el.scrollTo(el.scrollWidth, el.scrollHeight));
      const end = await copyBox(page);
      expect(Math.abs(end.x + end.width - (panel.x + panel.width - 16))).toBeLessThanOrEqual(1);
      expect(end.y + end.height).toBeLessThanOrEqual(await buttonsTop(page));

      // In between it goes on under the close button, which still takes the click.
      await inner(page).evaluate((el) => el.scrollTo(200, 100));
      expect((await copyBox(page)).y).toBeLessThan(closeBox.y);
      await close.click();
      await expect(dialog(page)).toBeHidden();
    });
  }

  test('the fit button leaves nothing to scroll to on a phone', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await openZoomed(page, WIDE_FLOWCHART);
    await button(page, 'Fit to view').click();
    await expectWidth(page, 390 - 2 * 16);
    expect(
      await inner(page).evaluate((el) => [
        el.scrollWidth - el.clientWidth,
        el.scrollHeight - el.clientHeight,
      ]),
    ).toEqual([0, 0]);
  });

  test('fades the other edge on a page that reads right to left', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await openZoomed(page, WIDE_FLOWCHART);
    await expect(inner(page)).toHaveAttribute('data-more', 'left');
  });

  test('leaves classic scrollbars to show there is more, and to be dragged', async ({
    playwright,
    browserName,
    baseURL,
    mermaidMajor,
  }) => {
    test.skip(browserName !== 'chromium', 'only Chromium can be made to draw them');
    // Playwright hides the scrollbars of the browser it shares between tests.
    const browser = await playwright.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
    try {
      const page = await browser.newPage({ baseURL: baseURL!, reducedMotion: 'reduce' });
      await openHarness(page, mermaidMajor);
      await page.addStyleTag({
        content: `::-webkit-scrollbar { width: 12px; height: 12px; background: #ddd }
        ::-webkit-scrollbar-thumb { background: #888 }`,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await openZoomed(page, WIDE_FLOWCHART);
      await expect(inner(page)).toHaveClass(/mermaid-lightbox-pannable/);
      expect(await scrollbarHeight(page)).toBe(12);
      await expect(inner(page)).not.toHaveAttribute('data-more');

      const view = await box(page, '.mermaid-lightbox-inner');
      await dragBy(page, { x: view.x + 20, y: view.y + view.height - 6 }, 60, 0);
      // The other way from a drag on the content, and further than the mouse went.
      await expect.poll(async () => (await scrolled(page)).left).toBeGreaterThan(60);
      await expect(inner(page)).not.toHaveClass(/mermaid-lightbox-panning/);
      await page.mouse.up();
    } finally {
      await browser.close();
    }
  });

  /** Keep the furthest the content scrolls from now on in `window.furthest`. */
  const watchScroll = (page: Page) =>
    inner(page).evaluate((el) => {
      const globals = window as unknown as { furthest: number };
      globals.furthest = 0;
      el.addEventListener('scroll', () => {
        globals.furthest = Math.max(globals.furthest, Math.abs(el.scrollLeft));
      });
    });
  const furthest = (page: Page) =>
    page.evaluate(() => (window as unknown as { furthest: number }).furthest);

  test('nudges content that opens larger than the view, once', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await addDiagrams(page, [WIDE_FLOWCHART]);
    await enhanceWithZoom(page);
    await watchScroll(page);
    await page.locator('.mermaid-enlarge').click();
    await expect.poll(() => furthest(page)).toBeGreaterThan(40);
    await expect.poll(async () => (await scrolled(page)).left).toBe(0);
    expect(await furthest(page)).toBeLessThanOrEqual(48);
  });

  test('nudges the other way on a page that reads right to left', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await addDiagrams(page, [WIDE_FLOWCHART]);
    await enhanceWithZoom(page);
    // Scrolling to the left is negative there, and a scroll to the right does nothing.
    await watchScroll(page);
    await page.locator('.mermaid-enlarge').click();
    await expect.poll(() => furthest(page)).toBeGreaterThan(40);
    await expect.poll(async () => Math.abs((await scrolled(page)).left)).toBe(0);
    expect(await furthest(page)).toBeLessThanOrEqual(48);
  });

  test('does not nudge with reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await addDiagrams(page, [WIDE_FLOWCHART]);
    await enhanceWithZoom(page);
    await watchScroll(page);
    await page.locator('.mermaid-enlarge').click();
    // Longer than the 650 ms before a nudge and the 900 ms it takes.
    await page.waitForTimeout(2000);
    expect(await furthest(page)).toBe(0);
  });

  test("the reader's first input calls off the nudge", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await addDiagrams(page, [WIDE_FLOWCHART]);
    await enhanceWithZoom(page);
    await watchScroll(page);
    // In the page, so that the key comes before the nudge however slow the machine.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('.mermaid-enlarge')!.click();
      document
        .querySelector('dialog')!
        .dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    });
    await page.waitForTimeout(2000);
    expect(await furthest(page)).toBe(0);
  });

  test('a glide cut short by closing does not reach the next diagram', async ({ page }) => {
    await addDiagrams(page, [GRID, FLOWCHART]);
    await enhanceWithZoom(page);
    const enlarge = page.locator('.mermaid-enlarge');
    await enlarge.nth(1).click();
    const opening = await copyWidth(page);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await enlarge.nth(0).click();
    // All in one task, so the glide has not ended.
    await page.evaluate(() => {
      document.querySelector<HTMLElement>('.mermaid-lightbox-zoom-in')!.click();
      document.querySelector<HTMLElement>('.mermaid-lightbox-close')!.click();
      document.querySelectorAll<HTMLElement>('.mermaid-enlarge')[1]!.click();
    });
    await page.waitForTimeout(1000);
    expect(await copyWidth(page)).toBeCloseTo(opening, 1);
    expect((await scrolled(page)).left).toBe(0);
  });

  test('a nudge cut short by closing does not go on in the next opening', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openZoomed(page, WIDE_FLOWCHART);
    const seen = await page.evaluate(async () => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const inner = document.querySelector('.mermaid-lightbox-inner')!;
      while (inner.scrollLeft < 5) await frame();
      // Not with the button, as a press of that is input, which stops a nudge anyway.
      document.querySelector('dialog')!.close();
      document.querySelector<HTMLElement>('.mermaid-enlarge')!.click();
      const start = performance.now();
      const seen: number[] = [];
      for (;;) {
        await frame();
        const { scrollLeft } = inner;
        // The new opening's own nudge starts at 650 ms.
        if (performance.now() - start > 600) return seen;
        seen.push(scrollLeft);
      }
    });
    expect(seen.length).toBeGreaterThan(0);
    expect(Math.max(...seen)).toBe(0);
  });

  for (const [over, selector] of [
    ['content', '.mermaid-lightbox-inner'],
    ['buttons', '.mermaid-lightbox-zoom'],
    ['backdrop', 'dialog.mermaid-lightbox'],
  ] as const) {
    test(`Safari's gesture events zoom from over the ${over}`, async ({ page }) => {
      const { width } = await openFilling(page);
      const at = await pointIn(page, 0.7, 0.35);
      const before = await fractionAt(page, at);
      // No test engine makes these, so they are made by hand.
      const gesture = (type: string, scale?: number) =>
        page.locator(selector).evaluate(
          (el, { type, scale, x, y }) => {
            const event = new Event(type, { bubbles: true, cancelable: true });
            el.dispatchEvent(Object.assign(event, { scale, clientX: x, clientY: y }));
            return event.defaultPrevented;
          },
          { type, scale, ...at },
        );
      expect(await gesture('gesturestart', 1)).toBe(true);
      expect(await gesture('gesturechange', 1.5)).toBe(true);
      await expectWidth(page, width * 1.5);
      // One without a scale is ignored.
      await gesture('gesturechange');
      await expectWidth(page, width * 1.5);
      expect(await gesture('gestureend', 1.5)).toBe(true);
      await expectSameFraction(page, at, before, 0.005);
      await gesture('gesturechange', 3);
      await expectWidth(page, width * 1.5);
    });
  }

  test('an image stops at its natural size', async ({ page }) => {
    await page.evaluate(async () => {
      const globals = window as unknown as {
        MermaidLightbox: { enhanceImages(options?: object): unknown };
        MermaidLightboxZoom: { zoom(): unknown };
        images?: unknown;
      };
      const img = document.createElement('img');
      img.alt = 'A teal square';
      img.style.maxWidth = '100%';
      img.src = `data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000"><rect width="1600" height="1000" fill="teal"/></svg>',
      )}`;
      document.getElementById('main')!.replaceChildren(img);
      await img.decode();
      globals.images = globals.MermaidLightbox.enhanceImages({
        zoom: globals.MermaidLightboxZoom.zoom(),
      });
    });
    await page.getByRole('button', { name: 'Enlarge image: A teal square' }).click();
    expect(await copyWidth(page)).toBeLessThan(1300);
    const at = await pointIn(page, 0.5, 0.5);
    await page.mouse.move(at.x, at.y);
    await page.keyboard.down('Control');
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expectWidth(page, 1600);
    await expect(button(page, 'Zoom in')).toHaveAttribute('aria-disabled', 'true');
  });

  test("an image zooms past its natural size to the reader's `max`", async ({ page }) => {
    await page.evaluate(async () => {
      const globals = window as unknown as {
        MermaidLightbox: { enhanceImages(options?: object): unknown };
        MermaidLightboxZoom: { zoom(options?: object): unknown };
        images?: unknown;
      };
      const figure = document.createElement('figure');
      const img = document.createElement('img');
      img.alt = 'A teal square';
      img.src = `data:image/svg+xml,${encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="300"><rect width="600" height="300" fill="teal"/></svg>',
      )}`;
      figure.append(img, document.createElement('figcaption'));
      figure.lastElementChild!.textContent = 'Teal';
      document.getElementById('main')!.replaceChildren(figure);
      await img.decode();
      globals.images = globals.MermaidLightbox.enhanceImages({
        zoom: globals.MermaidLightboxZoom.zoom({ max: 3 }),
      });
    });
    await page.getByRole('button', { name: 'Enlarge image: A teal square' }).click();
    await stillness(page);
    await expectWidth(page, 600);
    // The image has no frame, so its caption is right under it and the buttons are in the corner.
    const caption = page.locator('.mermaid-lightbox-caption');
    const image = await copyBox(page);
    const said = (await caption.boundingBox())!;
    expect(said.y - image.y - image.height).toBeGreaterThanOrEqual(0);
    expect(said.y - image.y - image.height).toBeLessThan(10);
    const buttons = await box(page, '.mermaid-lightbox-zoom');
    const close = await box(page, '.mermaid-lightbox-close');
    expect(buttons.x + buttons.width).toBeLessThanOrEqual(close.x);
    expect(buttons.y + buttons.height).toBeLessThanOrEqual(image.y);

    for (let i = 0; i < 5; i++) await button(page, 'Zoom in').click();
    await expectWidth(page, 1800);
    await expect(button(page, 'Zoom in')).toHaveAttribute('aria-disabled', 'true');
    await expect(caption).toBeHidden();

    // A drag moves it, to the edges of the screen, and neither that nor a click closes it.
    const before = await copyBox(page);
    await page.mouse.move(640, 360);
    await page.mouse.down();
    await page.mouse.move(540, 330, { steps: 5 });
    await page.mouse.up();
    const after = await copyBox(page);
    expect(after.x - before.x).toBeCloseTo(-100, 0);
    expect(after.y - before.y).toBeCloseTo(-30, 0);
    await page.mouse.click(640, 360);
    await expect(dialog(page)).toBeVisible();

    await button(page, 'Fit to view').click();
    await expectWidth(page, 600);
    await expect(caption).toBeVisible();
    await page.mouse.click(20, 360);
    await expect(dialog(page)).toBeHidden();
  });

  test.describe('touch', () => {
    test.use({ hasTouch: true });
    test.skip(({ browserName }) => browserName !== 'chromium', 'only Chromium sends real touches');

    type TouchType = 'touchStart' | 'touchMove' | 'touchEnd';
    const touch = (session: CDPSession, type: TouchType, points: Point[]) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((point, id) => ({ ...point, id })),
      });

    test('two fingers zoom about the point between them', async ({ page }) => {
      const { width } = await openFilling(page);
      const session = await page.context().newCDPSession(page);
      const at = await pointIn(page, 0.6, 0.4);
      const before = await fractionAt(page, at);
      const apart = (distance: number) => [
        { x: at.x - distance / 2, y: at.y },
        { x: at.x + distance / 2, y: at.y },
      ];
      await touch(session, 'touchStart', apart(80));
      for (let distance = 90; distance <= 160; distance += 10) {
        await touch(session, 'touchMove', apart(distance));
      }
      await touch(session, 'touchEnd', []);
      await expectWidth(page, width * 2);
      await expectSameFraction(page, at, before, 0.006);
    });

    test('one finger scrolls', async ({ page }) => {
      await openPannable(page);
      const session = await page.context().newCDPSession(page);
      const width = await copyWidth(page);
      const { left } = await scrolled(page);
      const at = await pointIn(page, 0.6, 0.5);
      await touch(session, 'touchStart', [at]);
      for (let moved = 10; moved <= 80; moved += 10) {
        await touch(session, 'touchMove', [{ x: at.x - moved, y: at.y }]);
      }
      await touch(session, 'touchEnd', []);
      await expect.poll(async () => (await scrolled(page)).left).toBeGreaterThan(left + 30);
      expect(await copyWidth(page)).toBe(width);
    });

    test('a double-tap toggles exactly once', async ({ page }) => {
      const { width } = await openFilling(page);
      const session = await page.context().newCDPSession(page);
      const at = await pointIn(page, 0.6, 0.4);
      // Timed by the events' own clock, so a slow machine can't pull the taps apart.
      const start = Date.now() / 1000;
      const tap = async (after: number) => {
        for (const [type, time] of [
          ['touchStart', after],
          ['touchEnd', after + 0.03],
        ] as const) {
          await session.send('Input.dispatchTouchEvent', {
            type,
            touchPoints: type === 'touchStart' ? [at] : [],
            timestamp: start + time,
          });
        }
      };
      await tap(0);
      await tap(0.09);
      await expectWidth(page, width * 2);
      // Time for a `dblclick` of the same taps to undo it, were it not ignored.
      await page.waitForTimeout(600);
      await expectWidth(page, width * 2);
    });
  });
});
