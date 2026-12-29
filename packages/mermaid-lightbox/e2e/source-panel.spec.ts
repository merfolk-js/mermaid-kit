import type { Page } from '@playwright/test';
import {
  FLOWCHART,
  WIDE_FLOWCHART,
  addDiagrams,
  dialog,
  enhance,
  enhanceWithSource,
  enhanceWithZoom,
  expect,
  openHarness,
  test,
} from './helpers';

// The add-on that shows the source in the enlarged view. source.spec.ts covers the button that
// shows it on the page.

const TOGGLE = '.mermaid-lightbox-source-toggle';
const CLOSE = '.mermaid-lightbox-close';
const PANEL = '.mermaid-lightbox-source-panel';
const INNER = '.mermaid-lightbox-inner';
const PILL = '.mermaid-lightbox-zoom';

const WIDE = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };

const toggle = (page: Page) => page.locator(TOGGLE);
const panel = (page: Page) => page.getByRole('region', { name: 'Mermaid source' });
const BODY = '.mermaid-lightbox-source-body';
const code = (page: Page) => page.locator(`${BODY} pre`);

/** An element's box by the layout, unrounded, with its edges and middle. */
const box = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const { left, right, top, bottom, width, height } = el.getBoundingClientRect();
    return { left, right, top, bottom, width, height, middle: (left + right) / 2 };
  });
const copyBox = (page: Page) => box(page, `${INNER} > *`);

test.beforeEach(async ({ page, mermaidMajor }) => {
  await page.setViewportSize(WIDE);
  await openHarness(page, mermaidMajor);
});

/** Draw `source` with the add-on on, and open the enlarged view. */
async function openEnlarged(
  page: Page,
  { source = FLOWCHART, ...options }: Record<string, unknown> & { source?: string } = {},
) {
  // Without the pill rising in, which would move what is measured.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await enhanceWithSource(page, options);
  await addDiagrams(page, [source]);
  await page.locator('.mermaid-enlarge').click();
  await expect(toggle(page)).toBeVisible();
}

for (const viewport of [WIDE, PHONE]) {
  for (const zoom of [false, true]) {
    test(`the closed panel changes nothing of the view: ${viewport.width}px, zoom ${zoom}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const measure = async () => {
        await addDiagrams(page, [FLOWCHART]);
        await page.locator('.mermaid-enlarge').click();
        await expect(dialog(page)).toBeVisible();
        return [
          await copyBox(page),
          await box(page, '.mermaid-lightbox-panel'),
          await box(page, CLOSE),
        ];
      };
      await (zoom ? enhanceWithZoom(page) : enhance(page));
      const before = await measure();
      await page.evaluate(() => {
        (window as unknown as { lightbox: { destroy(): void } }).lightbox.destroy();
        document.getElementById('main')!.replaceChildren();
      });
      await enhanceWithSource(page, { zoom });
      expect(await measure()).toEqual(before);

      // And back again, once it has been open.
      await toggle(page).click();
      await expect(panel(page)).toBeVisible();
      await toggle(page).click();
      await expect(panel(page)).toBeHidden();
      expect(await copyBox(page)).toEqual(before[0]);
    });
  }
}

test('focus starts on the close button, and the button is beside it', async ({ page }) => {
  await openEnlarged(page);
  await expect(page.locator(CLOSE)).toBeFocused();
  const [button, close] = [await box(page, TOGGLE), await box(page, CLOSE)];
  expect(button.top).toBe(close.top);
  expect([button.width, button.height]).toEqual([close.width, close.height]);
  expect(close.left - button.right).toBeCloseTo(8, 0);
  await expect(toggle(page)).toHaveCSS(
    'background-color',
    await page.locator(CLOSE).evaluate((el) => getComputedStyle(el).backgroundColor),
  );
});

test("the button's colors change places while the source shows", async ({ page }) => {
  await openEnlarged(page);
  const color = await page
    .locator('.mermaid-lightbox-panel')
    .evaluate((el) => getComputedStyle(el).color);
  await expect(toggle(page)).not.toHaveCSS('background-color', color);
  await toggle(page).click();
  await expect(toggle(page)).toHaveCSS('background-color', color);
  await expect(toggle(page)).not.toHaveCSS('color', color);
  await toggle(page).click();
  await expect(toggle(page)).not.toHaveCSS('background-color', color);
});

for (const zoom of [false, true]) {
  test(`on a wide screen the source goes beside the content, zoom ${zoom}`, async ({ page }) => {
    await openEnlarged(page, { zoom });
    const before = await copyBox(page);
    const close = await box(page, CLOSE);
    await toggle(page).click();
    await expect(panel(page)).toBeVisible();
    await expect(code(page)).toHaveText(FLOWCHART, { useInnerText: true });

    const [content, source] = [await copyBox(page), await box(page, PANEL)];
    expect(content.right).toBeLessThanOrEqual(source.left);
    expect(content.width).toBeLessThan(before.width);
    expect(source.width).toBe(352);
    const outer = await box(page, '.mermaid-lightbox-panel');
    // Under the buttons, which stay in the corner, with the same space around all of them.
    const after = await box(page, CLOSE);
    expect(outer.right - after.right).toBeCloseTo(8, 0);
    expect(outer.right - source.right).toBeCloseTo(8, 0);
    expect(outer.bottom - source.bottom).toBeCloseTo(8, 0);
    expect(source.top - after.bottom).toBeCloseTo(8, 0);
    if (zoom) expect(after).toEqual(close);
  });
}

test('the source has room beside a diagram much smaller than the screen', async ({ page }) => {
  await openEnlarged(page, { source: 'flowchart LR\n  A' });
  await toggle(page).click();
  const [content, source] = [await copyBox(page), await box(page, PANEL)];
  expect(content.right).toBeLessThanOrEqual(source.left);
  expect(source.height).toBeGreaterThan(500);
});

test('the zoom buttons centre under the content, and still zoom', async ({ page }) => {
  await openEnlarged(page, { zoom: true });
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  const before = await copyBox(page);
  expect(Math.abs((await box(page, PILL)).middle - before.middle)).toBeLessThan(1);
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await copyBox(page)).width / before.width).toBeCloseTo(1.25, 2);
  // Zoomed past the view, it is still not under the source.
  expect((await box(page, INNER)).right).toBeLessThanOrEqual((await box(page, PANEL)).left);
});

test('on a phone the source covers the content and the zoom buttons', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openEnlarged(page, { zoom: true });
  const [content, view] = [await copyBox(page), await box(page, INNER)];
  await expect(page.locator(PILL)).toBeVisible();
  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  await expect(page.locator(PILL)).toBeHidden();
  await expect(page.locator(INNER)).toBeHidden();
  const source = await box(page, PANEL);
  expect(source.left).toBeLessThanOrEqual(view.left);
  expect(source.right).toBeGreaterThanOrEqual(view.right);
  expect(source.top).toBeLessThanOrEqual(view.top);
  expect(source.bottom).toBeGreaterThanOrEqual(view.bottom);
  // Underneath it stays as it was.
  expect(await copyBox(page)).toEqual(content);
  await toggle(page).click();
  await expect(page.locator(PILL)).toBeVisible();
});

test('zoom does nothing to a diagram that the source covers', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await openEnlarged(page, { zoom: true, source: WIDE_FLOWCHART });
  const state = async () => ({
    content: await copyBox(page),
    scroll: await page.locator(INNER).evaluate((el) => [el.scrollLeft, el.scrollTop]),
  });
  // Not a real one: with nothing to prevent it, Firefox on Linux would zoom the page.
  const pinch = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const { left, top, width, height } = el.getBoundingClientRect();
      el.dispatchEvent(
        new WheelEvent('wheel', {
          ctrlKey: true,
          deltaY: -100,
          clientX: left + width / 2,
          clientY: top + height / 2,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
  // Away from where it opens, so that a scroll would show too.
  await page.locator(INNER).evaluate((el) => (el.scrollLeft = 60));
  const before = await state();
  expect(before.scroll).toEqual([60, 0]);

  await toggle(page).click();
  await expect(panel(page)).toBeVisible();
  for (const focused of [toggle(page), page.locator(CLOSE)]) {
    await focused.focus();
    for (const key of ['+', '+', 'ArrowRight']) await page.keyboard.press(key);
  }
  await pinch(BODY);
  await pinch(CLOSE);
  // Enter still presses the focused button.
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeHidden();
  expect(await state()).toEqual(before);

  // With the source hidden, the same input zooms, so it would have before.
  await page.keyboard.press('+');
  await expect
    .poll(async () => (await copyBox(page)).width / before.content.width)
    .toBeCloseTo(1.25, 2);
  await pinch(INNER);
  await expect
    .poll(async () => (await copyBox(page)).width / before.content.width)
    .toBeGreaterThan(1.3);
});

test('a plain wheel scrolls source that covers the diagram', async ({ page }) => {
  await page.setViewportSize(PHONE);
  const comments = Array.from({ length: 80 }, (_, i) => `%% Line ${i}`).join('\n  ');
  await openEnlarged(page, { zoom: true, source: `${FLOWCHART}\n  ${comments}` });
  await toggle(page).click();
  const pre = page.locator(BODY);
  await pre.hover();
  await page.mouse.wheel(0, 200);
  await expect.poll(() => pre.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
});

test("shows the text of the page's own source block when Mermaid ran first", async ({ page }) => {
  await addDiagrams(
    page,
    [FLOWCHART],
    '<pre class="mermaid"></pre><div class="mermaid-source" hidden><button>Copy</button><pre></pre></div>',
  );
  await page.locator('.mermaid-source > pre').evaluate((pre, text) => {
    pre.innerHTML = '<b></b>';
    pre.firstChild!.textContent = text;
  }, FLOWCHART);
  await enhanceWithSource(page);
  await expect(page.locator('.mermaid-source-toggle')).toBeVisible();
  await page.locator('.mermaid-enlarge').click();
  await toggle(page).click();
  await expect(code(page)).toHaveText(FLOWCHART, { useInnerText: true });
});

test("shows the page's own highlighting, filling the box with its background", async ({ page }) => {
  await addDiagrams(
    page,
    [FLOWCHART],
    '<pre class="mermaid"></pre><div class="mermaid-source" hidden><div class="hl"><button>Copy</button><pre style="background-color:rgb(1, 2, 3)"></pre></div></div>',
  );
  await page.locator('.mermaid-source pre').evaluate((pre, text) => {
    pre.innerHTML = '<code><b></b></code>';
    pre.querySelector('b')!.textContent = text;
  }, FLOWCHART);
  // As a highlighter's styles do, by what is around the code.
  // And it gives the code a frame, which wins over source.css where a page loads that in a layer.
  await page.addStyleTag({
    content:
      '.hl pre b { color: rgb(200, 0, 0); } dialog.mermaid-lightbox section div .hl pre { margin: 9px; padding: 0; border: 5px solid; border-radius: 9px; overflow: auto; }',
  });
  await enhanceWithSource(page);
  await page.locator('.mermaid-enlarge').click();
  await toggle(page).click();
  await expect(page.locator(`${BODY} b`)).toHaveCSS('color', 'rgb(200, 0, 0)');
  await expect(page.locator(`${BODY} button`)).toHaveCount(0);
  await expect(code(page)).toHaveCSS('background-color', 'rgb(1, 2, 3)');
  const [pre, body] = [await box(page, `${BODY} pre`), await box(page, BODY)];
  expect(pre.width).toBeCloseTo(body.width, 0);
  expect(pre.height).toBeCloseTo(body.height, 0);
  await expect(code(page)).toHaveCSS('border-top-width', '0px');
  await expect(code(page)).toHaveCSS('padding-left', '14px');
});

test("the page's custom properties style the box", async ({ page }) => {
  await page.addStyleTag({
    content: `:root {
      --mermaid-lightbox-source-bg: rgb(1, 1, 1);
      --mermaid-lightbox-source-text: rgb(2, 2, 2);
      --mermaid-lightbox-source-border: rgb(3, 3, 3);
      --mermaid-lightbox-source-border-width: 3px;
      --mermaid-lightbox-source-radius: 4px;
      --mermaid-lightbox-source-font: 20px/2 serif;
      --mermaid-lightbox-source-padding: 7px;
      --mermaid-lightbox-source-width: 400px;
    }`,
  });
  await openEnlarged(page, { zoom: true });
  const close = await box(page, CLOSE);
  await toggle(page).click();
  const css = {
    'background-color': 'rgb(1, 1, 1)',
    'border-top-color': 'rgb(3, 3, 3)',
    'border-top-width': '3px',
    'border-top-left-radius': '4px',
    width: '400px',
  };
  for (const [name, value] of Object.entries(css)) await expect(panel(page)).toHaveCSS(name, value);
  await expect(code(page)).toHaveCSS('color', 'rgb(2, 2, 2)');
  await expect(code(page)).toHaveCSS('font-size', '20px');
  await expect(code(page)).toHaveCSS('padding-top', '7px');
  // The rest makes room for the width it has.
  expect((await copyBox(page)).right).toBeLessThanOrEqual((await box(page, PANEL)).left);
  expect(await box(page, CLOSE)).toEqual(close);
});

test('a resize while it is open changes the layout at 56rem', async ({ page }) => {
  // Free to shrink, so that only the width of the panel decides.
  await openEnlarged(page, { zoom: true, minScale: 0.1 });
  await toggle(page).click();
  const beside = async () => (await box(page, INNER)).right <= (await box(page, PANEL)).left;
  expect(await beside()).toBe(true);
  // The dialog's padding is 24px a side, and 56rem is 896px.
  await page.setViewportSize({ width: 943, height: 720 });
  await expect.poll(beside).toBe(false);
  await expect(page.locator(PILL)).toBeHidden();
  const covered = (await copyBox(page)).width;
  await page.setViewportSize({ width: 944, height: 720 });
  await expect.poll(beside).toBe(true);
  await expect(page.locator(PILL)).toBeVisible();
  // Fitted to the space that is left.
  await expect.poll(async () => (await copyBox(page)).width).toBeLessThan(covered);
});

for (const zoom of [false, true]) {
  test(`a wide diagram shrinks to fit beside its source, zoom ${zoom}`, async ({ page }) => {
    await openEnlarged(page, { zoom, minScale: 1, maxScale: 1 });
    const before = await copyBox(page);
    const clipped = () => page.locator(INNER).evaluate((el) => el.scrollWidth > el.clientWidth + 1);
    // The dialog's padding and the panel's take 80px. Whole on its own here, and too
    // wide at its smallest scale for what the source leaves, which is 400px less.
    await page.setViewportSize({
      width: Math.max(944, Math.ceil(before.width) + 280),
      height: 720,
    });
    expect(await clipped()).toBe(false);
    await toggle(page).click();
    await expect(dialog(page)).toHaveClass(/mermaid-lightbox-source-beside/);
    expect(await clipped()).toBe(false);
    expect((await copyBox(page)).width).toBeLessThan(before.width);
    // And back to the size it had.
    await toggle(page).click();
    await expect.poll(async () => (await copyBox(page)).width).toBeCloseTo(before.width, 0);
  });
}

test('a diagram far too wide stays beside its source, and scrolls', async ({ page }) => {
  await openEnlarged(page, { source: WIDE_FLOWCHART, minScale: 2 });
  await toggle(page).click();
  await expect(dialog(page)).toHaveClass(/mermaid-lightbox-source-beside/);
  expect(await page.locator(INNER).evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect((await box(page, INNER)).right).toBeLessThanOrEqual((await box(page, PANEL)).left);
});

test('Tab goes from the buttons to the source', async ({ page }) => {
  await openEnlarged(page);
  await toggle(page).focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  const pre = page.locator(BODY);
  for (const next of [page.locator(CLOSE), pre]) {
    await page.keyboard.press('Tab');
    await expect(next).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(page.locator('.mermaid-enlarge')).toBeFocused();
});

test('keys pressed in the source scroll it, and leave a zoomed diagram alone', async ({ page }) => {
  const comments = Array.from({ length: 40 }, (_, i) => `%% Line ${i}`).join('\n  ');
  await openEnlarged(page, { zoom: true, source: `${WIDE_FLOWCHART}\n  ${comments}` });
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await toggle(page).click();
  const pre = page.locator(BODY);
  await pre.focus();
  const content = await copyBox(page);
  // Pressed until it scrolls, as WebKit ignores the first press after the focus moves.
  for (const [key, side] of [
    ['ArrowDown', 'scrollTop'],
    ['ArrowRight', 'scrollLeft'],
  ] as const) {
    await expect
      .poll(async () => {
        await page.keyboard.press(key);
        return pre.evaluate((el, side) => el[side], side);
      })
      .toBeGreaterThan(0);
  }
  for (const key of ['+', '-', '0']) await page.keyboard.press(key);
  expect(await copyBox(page)).toEqual(content);
});

test('selecting the source out past the panel does not close the dialog', async ({ page }) => {
  await openEnlarged(page, { zoom: true });
  await toggle(page).click();
  const start = await box(page, `${BODY} pre`);
  await page.mouse.move(start.left + 5, start.top + 5);
  await page.mouse.down();
  await page.mouse.move(start.left + 60, start.top + 40);
  await page.mouse.move(WIDE.width - 5, start.top + 60);
  await page.mouse.up();
  expect(await page.evaluate(() => getSelection()!.toString())).not.toBe('');
  await expect(dialog(page)).toBeVisible();
  // A click there still closes it.
  await page.mouse.click(WIDE.width - 5, 300);
  await expect(dialog(page)).toBeHidden();
});

test('every opening starts with the source closed', async ({ page }) => {
  await openEnlarged(page, { zoom: true });
  const opening = await copyBox(page);
  await toggle(page).click();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await page.locator('.mermaid-enlarge').click();
  await expect(toggle(page)).toHaveAccessibleName('Show source');
  await expect(panel(page)).toBeHidden();
  expect(await copyBox(page)).toEqual(opening);
});

test('a page that reads right to left mirrors it', async ({ page }) => {
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  await openEnlarged(page, { zoom: true });
  const [button, close] = [await box(page, TOGGLE), await box(page, CLOSE)];
  expect(button.left - close.right).toBeCloseTo(8, 0);
  await toggle(page).click();
  const [content, source] = [await copyBox(page), await box(page, PANEL)];
  expect(source.right).toBeLessThanOrEqual(content.left);
  expect(Math.abs((await box(page, PILL)).middle - content.middle)).toBeLessThan(1);
  expect(await box(page, CLOSE)).toEqual(close);
  await expect(page.locator(BODY)).toHaveCSS('direction', 'ltr');
});

test('forced colours draw an edge around the button and the panel', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'only Chromium emulates forced colours in full');
  await page.emulateMedia({ forcedColors: 'active' });
  await openEnlarged(page);
  await toggle(page).click();
  for (const element of [toggle(page), panel(page)]) {
    await expect(element).toHaveCSS('border-top-width', '1px');
    await expect(element).toHaveCSS('border-top-style', 'solid');
  }
});
