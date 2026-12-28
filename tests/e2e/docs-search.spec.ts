import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';

// The docs site's search dialog (docs-site/src/components/Search.astro, src/styles/search.css and
// src/scripts/search-keys.ts). Its markup is Pagefind's, so a Starlight or Pagefind bump can break
// it. Runs only in the `docs-site` project.

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`${locator.toString()} not drawn`);
  return box;
}

async function openSearch(page: Page): Promise<Locator> {
  await page.goto('/getting-started/');
  const field = page.locator('.pagefind-ui__search-input');
  // Pagefind draws the field once the browser is idle.
  await expect(field).toBeAttached();
  await page.locator('button[data-open-modal]').click();
  return field;
}

/** Opens the dialog and searches for a word with more than one page of results. */
async function search(page: Page): Promise<Locator> {
  const field = await openSearch(page);
  await field.fill('diagram');
  await expect(page.locator('.pagefind-ui__result').first()).toBeVisible();
  return field;
}

for (const { name, viewport } of [
  { name: 'a desktop', viewport: { width: 1280, height: 800 } },
  { name: 'a phone', viewport: { width: 375, height: 812 } },
]) {
  test(`the field stays put and "Load more" reaches both edges on ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const field = await search(page);
    const more = page.locator('.pagefind-ui__button');
    const results = page.locator('.pagefind-ui__result');
    const before = await boxOf(field);
    const count = await results.count();

    await more.scrollIntoViewIfNeeded();
    expect(await boxOf(field)).toEqual(before);

    const row = await boxOf(more);
    expect(row.x).toBeCloseTo((await boxOf(page.locator('.dialog-frame'))).x, 0);
    // Less a scrollbar, where one takes up room.
    const width = await page.locator('.pagefind-ui__drawer').evaluate((el) => el.clientWidth);
    expect(row.width).toBeCloseTo(width, 0);

    // Its tint shows on the dialog's own color.
    const color = (locator: Locator) =>
      locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    const rest = await color(more);
    await more.hover();
    await expect.poll(() => color(more)).not.toBe(rest);
    await expect(more).not.toHaveCSS(
      'background-color',
      await color(page.locator('site-search dialog')),
    );

    await more.click();
    await expect.poll(() => results.count()).toBeGreaterThan(count);
  });
}

test('the dialog is as tall while it searches as with its results', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // Hold the index back, to look at the dialog while the search runs.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/pagefind/index/**', async (route) => {
    await held;
    await route.continue();
  });
  const field = await openSearch(page);
  await field.fill('diagram');
  await expect(page.locator('.pagefind-ui__message')).toContainText('Searching');
  const dialog = page.locator('site-search dialog');
  const { height } = await boxOf(dialog);
  release();
  await expect(page.locator('.pagefind-ui__button')).toBeVisible();
  expect((await boxOf(dialog)).height).toBe(height);
});

test('matched words are highlighted in the results', async ({ page }) => {
  await search(page);
  const mark = page.locator('.pagefind-ui__result-excerpt mark').first();
  await expect(mark).toBeVisible();
  await expect(mark).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
});

test('on a phone, clear and Cancel do not overlap', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await search(page);
  const clear = await boxOf(page.locator('.pagefind-ui__search-clear'));
  const cancel = await boxOf(page.locator('button[data-close-modal]'));
  expect(clear.x + clear.width).toBeLessThanOrEqual(cancel.x);
});

test('pages to start from show until something is typed', async ({ page }) => {
  const field = await openSearch(page);
  const start = page.getByRole('navigation', { name: 'Start here' });
  await expect(start).toBeVisible();
  // Straight from the field to the list: the clear button is not there yet.
  await expect(field).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(start.getByRole('link').first()).toBeFocused();

  const links = await start.getByRole('link').all();
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    const href = (await link.getAttribute('href')) ?? '';
    expect((await page.request.get(href)).status(), href).toBe(200);
  }

  await field.fill('diagram');
  await expect(page.locator('.pagefind-ui__result').first()).toBeVisible();
  await expect(start).toBeHidden();
  await page.locator('.pagefind-ui__search-clear').click();
  await expect(start).toBeVisible();

  await start.getByRole('link', { name: 'Palettes' }).click();
  await expect(page).toHaveURL('/palettes/');
});

test('the pages to start from stay below the field in a short window', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 340 });
  const field = await openSearch(page);
  const { y, height } = await boxOf(field);
  const start = await boxOf(page.locator('.search-start'));
  expect(start.y).toBeGreaterThanOrEqual(y + height);
});

for (const theme of ['light', 'dark'] as const) {
  test(`axe finds no accessibility violations in the dialog, ${theme} theme`, async ({ page }) => {
    await page.addInitScript((saved) => localStorage.setItem('starlight-theme', saved), theme);
    const field = await openSearch(page);
    await expect(page.locator('.search-start')).toBeVisible();
    const axe = () =>
      new AxeBuilder({ page })
        .include('site-search dialog')
        // Pagefind names its field with a title and a placeholder only.
        .disableRules(['label-title-only'])
        .analyze();
    expect((await axe()).violations).toEqual([]);
    await field.fill('diagram');
    await expect(page.locator('.pagefind-ui__result').first()).toBeVisible();
    expect((await axe()).violations).toEqual([]);
    // And once it is cleared.
    await page.locator('.pagefind-ui__search-clear').click();
    await expect(page.locator('.search-start')).toBeVisible();
    expect((await axe()).violations).toEqual([]);
  });
}

// The keys (src/scripts/search-keys.ts): focus stays in the field, and one highlight
// moves through the results and "Load more results".

const input = (page: Page) => page.locator('.pagefind-ui__search-input');
const options = (page: Page) => page.locator('site-search dialog').getByRole('option');
const lit = (page: Page) => page.locator('site-search dialog [aria-selected="true"]');
const hints = (page: Page) => page.locator('site-search .search-keys');

/** Until the results are those of this search, each with its link drawn. */
async function drawn(page: Page, term: string) {
  await expect(page.locator('.pagefind-ui__message')).toHaveText(new RegExp(`for ${term}$`));
  await expect(page.locator('.pagefind-ui__result-link').first()).toBeVisible();
  await expect(page.locator('.pagefind-ui__result:not(:has(a))')).toHaveCount(0);
}

async function expectLit(page: Page, index: number) {
  const option = options(page).nth(index);
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await expect(lit(page)).toHaveCount(1);
  await expect(input(page)).toHaveAttribute(
    'aria-activedescendant',
    (await option.getAttribute('id')) ?? 'no id',
  );
}

/** The address of a search's first result, leaving an empty field. */
async function topResult(page: Page, term: string) {
  await input(page).fill(term);
  await drawn(page, term);
  const href = await options(page).first().getAttribute('href');
  await input(page).fill('');
  return href ?? '';
}

/** Holds back what Pagefind fetches from here on, until the call returned. */
async function hold(page: Page) {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/pagefind/**', async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

test('arrow keys move one highlight, and focus stays in the field', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const count = await options(page).count();
  await expect(options(page).last()).toHaveText('Load more results');
  await expectLit(page, 0);
  await page.keyboard.press('ArrowDown');
  await expectLit(page, 1);
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expectLit(page, count - 1);
  await page.keyboard.press('ArrowDown');
  await expectLit(page, 0);
  await expect(input(page)).toBeFocused();
  await expect(input(page)).toHaveAttribute('role', 'combobox');
  await expect(input(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('listbox', { name: 'Results' })).toBeVisible();
});

test('one row at most is tinted, and its title keeps its color', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const rows = page.locator(
    '.pagefind-ui__result-title:not(.pagefind-ui__result-nested *), .pagefind-ui__result-nested',
  );
  const tints = () =>
    rows.evaluateAll((all) => all.map((row) => getComputedStyle(row).backgroundColor));
  const tinted = async () => {
    const all = await tints();
    // What most rows have is the color at rest.
    const rest = all.at(-1);
    return all.flatMap((color, i) => (color === rest ? [] : [i]));
  };
  const titles = () =>
    page
      .locator('.pagefind-ui__result-link')
      .evaluateAll((all) => [...new Set(all.map((link) => getComputedStyle(link).color))]);
  expect(await tinted()).toEqual([0]);
  await page.keyboard.press('ArrowDown');
  await expect.poll(tinted).toEqual([1]);
  // Also under the pointer, with focus elsewhere in the dialog.
  await page.locator('.pagefind-ui__search-clear').focus();
  expect(await tinted()).toEqual([1]);
  expect(await titles()).toHaveLength(1);
});

test('the highlight is an outline under forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await search(page);
  await drawn(page, 'diagram');
  await page.keyboard.press('ArrowUp');
  const more = page.locator('.pagefind-ui__button');
  await expect(more).toHaveAttribute('aria-selected', 'true');
  await expect(more).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.pagefind-ui__result-title').first()).toHaveCSS(
    'outline-style',
    'solid',
  );
});

test('Enter opens the highlighted result', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const href = await options(page).nth(1).getAttribute('href');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(href ?? 'no href');
});

test('typing goes on after moving, and highlights the first result', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.type(' type');
  await expect(input(page)).toHaveValue('diagram type');
  await drawn(page, 'diagram type');
  await expectLit(page, 0);
});

test('Enter before the results arrive opens the first once they do', async ({ page }) => {
  await search(page);
  const href = await topResult(page, 'palette');
  await input(page).fill('diagram');
  await drawn(page, 'diagram');
  await page.keyboard.press('ArrowDown');
  await input(page).fill('palette');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(href);
});

test('Enter after deleting letters waits for the new results', async ({ page }) => {
  await search(page);
  const href = await topResult(page, 'diagr');
  await input(page).fill('diagram');
  await drawn(page, 'diagram');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Enter');
  // The old highlight is on "Load more results", which Enter would press.
  await expect(page).toHaveURL(href);
});

for (const { name, cancel, after } of [
  { name: 'Escape', cancel: 'Escape', after: '' },
  { name: 'an edit', cancel: 's', after: 'palettes' },
]) {
  test(`${name} cancels an Enter that is waiting`, async ({ page }) => {
    await page.goto('/getting-started/');
    await expect(input(page)).toBeAttached();
    await page.locator('button[data-open-modal]').click();
    const release = await hold(page);
    await input(page).fill('palette');
    await expect(page.locator('.pagefind-ui__message')).toContainText('palette');
    await page.keyboard.press('Enter');
    await page.keyboard.press(cancel);
    release();
    if (cancel === 'Escape') {
      await expect(page.locator('site-search dialog')).toBeHidden();
      await page.locator('button[data-open-modal]').click();
      await input(page).fill('palette');
    }
    await drawn(page, after || 'palette');
    await expect(page).toHaveURL('/getting-started/');
  });
}

test('Enter on "Load more results" highlights the first new result', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const links = page.locator('.pagefind-ui__result-link');
  const count = await links.count();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Enter');
  await expect.poll(() => links.count()).toBeGreaterThan(count);
  await expectLit(page, count);
  await expect(options(page).nth(count)).toBeInViewport();
  await expect(input(page)).toBeFocused();
});

test('a mouse moves the same highlight', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await options(page).nth(2).hover();
  await expectLit(page, 2);
  await page.keyboard.press('ArrowDown');
  await expectLit(page, 3);
});

test('pressing on a result keeps focus in the field', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await options(page).nth(1).hover();
  await page.mouse.down();
  await expect(input(page)).toBeFocused();
  await page.mouse.up();
});

test('a click still opens a result, and loads more', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const links = page.locator('.pagefind-ui__result-link');
  const count = await links.count();
  await page.locator('.pagefind-ui__button').click();
  await expect.poll(() => links.count()).toBeGreaterThan(count);
  await expectLit(page, count);
  await expect(input(page)).toBeFocused();
  const href = await options(page).nth(1).getAttribute('href');
  await options(page).nth(1).click();
  await expect(page).toHaveURL(href ?? 'no href');
});

test('pressing between two rows keeps focus in the field', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const results = page.locator('.pagefind-ui__result');
  const above = await boxOf(results.first());
  const below = await boxOf(results.nth(1));
  const y = (above.y + above.height + below.y) / 2;
  expect(below.y).toBeGreaterThan(above.y + above.height);
  await page.mouse.click(above.x + above.width / 2, y);
  await expect(input(page)).toBeFocused();
});

test('the highlight stays in view, whatever a resting mouse is over', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await search(page);
  await drawn(page, 'diagram');
  // The mouse rests here from the start, and rows scroll under it.
  await options(page).nth(1).hover();
  await expectLit(page, 1);
  const count = await options(page).count();
  for (let i = 2; i < count; i++) {
    await page.keyboard.press('ArrowDown');
    await expectLit(page, i);
    // All but a fraction of a pixel: the list's height is not a whole number.
    await expect(options(page).nth(i)).toBeInViewport({ ratio: 0.99 });
  }
});

test('arrow keys from elsewhere in the dialog go back to the field', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await page.locator('.pagefind-ui__search-clear').focus();
  await expectLit(page, 0);
  await page.keyboard.press('ArrowDown');
  await expect(input(page)).toBeFocused();
  await expectLit(page, 1);
});

test('⌘-click opens a result in a new tab', async ({ page, context }) => {
  await search(page);
  await drawn(page, 'diagram');
  const opened = context.waitForEvent('page');
  await options(page)
    .nth(1)
    .click({ modifiers: ['ControlOrMeta'] });
  await (await opened).close();
  await expect(page.locator('site-search dialog')).toBeVisible();
  await expect(page).toHaveURL('/getting-started/');
});

const escKey = (page: Page) => page.getByRole('button', { name: 'Esc to close' });
/** The hints for the arrow keys and Enter. */
const moving = (page: Page) => hints(page).locator('[aria-hidden="true"]');
/** Every button to see that closes the dialog. */
const closers = (page: Page) =>
  page.locator('site-search dialog').getByRole('button', { name: /^(Cancel|Esc to close)$/ });

/** Types a search that finds nothing. */
async function findNothing(page: Page) {
  await input(page).fill('qqqqzzzz');
  await expect(page.locator('.pagefind-ui__message')).toHaveText(/No results for qqqqzzzz$/);
}

test('the line of keys is the bottom row, whatever the search', async ({ page }) => {
  await openSearch(page);
  // Where Esc is, from the dialog's end and bottom.
  const place = async () => {
    const frame = await boxOf(page.locator('.dialog-frame'));
    const esc = await boxOf(escKey(page));
    const line = await boxOf(hints(page));
    expect(line.y + line.height).toBeCloseTo(frame.y + frame.height, 0);
    return [
      frame.x + frame.width - (esc.x + esc.width),
      frame.y + frame.height - (esc.y + esc.height),
    ].map(Math.round);
  };
  const before = await place();
  // The button's own padding reaches into the dialog's, so its words don't.
  expect(before[0]).toBeCloseTo(24 - 6, 0);
  for (const hint of await moving(page).all()) await expect(hint).toBeVisible();

  await input(page).fill('diagram');
  await drawn(page, 'diagram');
  expect(await place()).toEqual(before);
  for (const hint of await moving(page).all()) await expect(hint).toBeVisible();
  // It stays put while the results scroll.
  const row = await boxOf(hints(page));
  await page.locator('.pagefind-ui__button').scrollIntoViewIfNeeded();
  expect(await boxOf(hints(page))).toEqual(row);

  await findNothing(page);
  expect(await place()).toEqual(before);
  await expect(moving(page)).toHaveCount(2);
  for (const hint of await moving(page).all()) await expect(hint).toBeHidden();
});

test('there is nothing to move through while a search runs', async ({ page }) => {
  await openSearch(page);
  const release = await hold(page);
  await input(page).fill('diagram');
  await expect(page.locator('.pagefind-ui__message')).toContainText('diagram');
  await expect(escKey(page)).toBeVisible();
  for (const hint of await moving(page).all()) await expect(hint).toBeHidden();
  release();
  await drawn(page, 'diagram');
  for (const hint of await moving(page).all()) await expect(hint).toBeVisible();
});

test('Esc in the line closes the dialog and gives focus back', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const esc = escKey(page);
  await expect(esc).toHaveAttribute('type', 'button');
  const box = await boxOf(esc);
  expect(box.height).toBeGreaterThanOrEqual(24);
  const key = await boxOf(esc.locator('kbd'));
  expect(key.height).toBe(22);
  expect(key.width).toBeGreaterThanOrEqual(key.height);
  // In the site's font, not a browser's for keys.
  const font = (el: Element) => getComputedStyle(el).fontFamily;
  expect(await esc.locator('kbd').evaluate(font)).toBe(await esc.evaluate(font));
  await esc.click();
  await expect(page.locator('site-search dialog')).toBeHidden();
  await expect(page.locator('button[data-open-modal]')).toBeFocused();
  await expect(page.locator('body')).not.toHaveAttribute('data-search-modal-open');
});

test('pressing on the line of keys keeps focus in the field', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await moving(page).first().click();
  await page.keyboard.type('s');
  await expect(input(page)).toHaveValue('diagrams');
  // And on its blank part.
  const line = await boxOf(hints(page));
  const esc = await boxOf(escKey(page));
  await page.mouse.click(esc.x - 40, line.y + line.height / 2);
  await page.keyboard.type('x');
  await expect(input(page)).toHaveValue('diagramsx');
});

test('Tab reaches Esc after the results, with a ring', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  // The field, the clear button, then past the results.
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    if (await escKey(page).evaluate((el) => el === document.activeElement)) {
      break;
    }
  }
  await expect(escKey(page)).toBeFocused();
  await expect(escKey(page)).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(page.locator('site-search dialog')).toBeHidden();
});

for (const { name, viewport, touch, line } of [
  { name: 'a desktop', viewport: { width: 1280, height: 800 }, line: true },
  {
    name: 'a narrow desktop',
    viewport: { width: 700, height: 600 },
    line: true,
  },
  { name: 'a narrow window', viewport: { width: 375, height: 812 } },
  { name: 'a short wide window', viewport: { width: 1280, height: 400 } },
  { name: 'a short window', viewport: { width: 1000, height: 320 } },
  { name: 'a phone', viewport: { width: 375, height: 812 }, touch: true },
  {
    name: 'a wide touch screen',
    viewport: { width: 1280, height: 800 },
    touch: true,
  },
]) {
  test(`${name} has exactly one button that closes the dialog`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport,
      hasTouch: !!touch,
      isMobile: !!touch,
    });
    const page = await context.newPage();
    await openSearch(page);
    const one = async () => {
      await expect(closers(page)).toHaveCount(1);
      await expect(closers(page)).toHaveText(line ? /to close/ : 'Cancel');
      await expect(closers(page)).toBeInViewport({ ratio: 1 });
      await expect(hints(page).filter({ visible: true })).toHaveCount(line ? 1 : 0);
    };
    await one();
    await input(page).fill('diagram');
    await drawn(page, 'diagram');
    await one();
    // Clear and close don't overlap.
    const clear = await boxOf(page.locator('.pagefind-ui__search-clear'));
    const close = await boxOf(closers(page));
    expect(clear.x + clear.width <= close.x || close.y >= clear.y + clear.height).toBe(true);
    await findNothing(page);
    await one();
    await closers(page).click();
    await expect(page.locator('site-search dialog')).toBeHidden();
    await context.close();
  });
}

test('the keys and their words are evenly spaced', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const key = (i: number) => boxOf(hints(page).locator('kbd').nth(i));
  const [up, down, enter] = await Promise.all([key(0), key(1), key(2)]);
  for (const each of [up, down, enter]) {
    expect(each.height).toBe(up.height);
    expect(each.width).toBeGreaterThanOrEqual(each.height);
  }
  expect(down.x - (up.x + up.width)).toBeCloseTo(4, 0);
  // Where each hint's words start and end.
  const [move, open] = await hints(page).evaluate((line) => {
    const words = (hint: Element) => {
      const range = document.createRange();
      range.selectNodeContents(hint.lastChild as Node);
      const { left, right, top, height } = range.getBoundingClientRect();
      return { left, right, middle: top + height / 2 };
    };
    const [first, second] = line.children as unknown as [Element, Element];
    return [words(first), words(second)] as const;
  });
  expect(move.left - (down.x + down.width)).toBeCloseTo(8, 0);
  expect(enter.x - move.right).toBeCloseTo(20, 0);
  expect(open.left - (enter.x + enter.width)).toBeCloseTo(8, 0);
  expect(Math.abs(move.middle - (up.y + up.height / 2))).toBeLessThan(2);
  const line = await boxOf(hints(page));
  const pad = await page
    .locator('.pagefind-ui__message')
    .evaluate((el) => el.getBoundingClientRect().x);
  expect(up.x).toBeCloseTo(pad, 0);
  // The line above the row is one of the pixels.
  expect(up.y - line.y).toBeCloseTo(13, 0);
  expect(line.y + line.height - (up.y + up.height)).toBeCloseTo(12, 0);
});

// The old count line has the new text in it: "37 results for diagram".
test('Enter never opens a result of an older search', async ({ page }) => {
  await search(page);
  const href = await topResult(page, 'result');
  await input(page).fill('diagram');
  await drawn(page, 'diagram');
  await input(page).fill('result');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(href);
});

test('Enter opens a result after a letter is deleted', async ({ page }) => {
  await search(page);
  await input(page).fill('results');
  await drawn(page, 'results');
  await page.keyboard.press('Backspace');
  await drawn(page, 'result');
  const href = await options(page).first().getAttribute('href');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(href ?? 'no href');
});

test('Enter waits for a search started while a slow one runs', async ({ page, context }) => {
  const other = await context.newPage();
  await search(other);
  const href = await topResult(other, 'palette');
  await other.close();

  await openSearch(page);
  const release = await hold(page);
  const message = page.locator('.pagefind-ui__message');
  await input(page).fill('diagram');
  await expect(message).toContainText('diagram');
  await input(page).fill('palette');
  await expect(message).toContainText('palette');
  await page.keyboard.press('Enter');
  release();
  await expect(page).toHaveURL(href);
});

test('a waiting Enter is dropped once focus leaves the field', async ({ page }) => {
  await openSearch(page);
  const release = await hold(page);
  await input(page).fill('palette');
  await expect(page.locator('.pagefind-ui__message')).toContainText('palette');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await expect(input(page)).not.toBeFocused();
  release();
  await drawn(page, 'palette');
  await expect(page).toHaveURL('/getting-started/');
});

// Safari ends a composition with an Enter that isn't marked as composing.
test('an Enter that ends an input method composition opens nothing', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  await input(page).dispatchEvent('keydown', { key: 'Enter', keyCode: 229 });
  await expect(page.locator('site-search dialog')).toBeVisible();
  await expect(page).toHaveURL('/getting-started/');
});

test('"Load more results" keeps its tint under the pointer', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const more = page.locator('.pagefind-ui__button');
  await page.keyboard.press('ArrowUp');
  // Past the color's transition.
  await more.evaluate((el) => {
    el.style.transition = 'none';
  });
  const color = () => more.evaluate((el) => getComputedStyle(el).backgroundColor);
  const tint = await color();
  expect(tint).not.toBe('rgba(0, 0, 0, 0)');
  await more.hover();
  await expect(more).toHaveAttribute('aria-selected', 'true');
  expect(await color()).toBe(tint);
});

type Spot = { spot: { x: number; y: number } };

// WebKit sends pointermove when rows scroll under a mouse at rest.
test('a pointermove that did not move leaves the highlight', async ({ page }) => {
  await page.goto('/getting-started/');
  await expect(input(page)).toBeAttached();
  // The mouse comes to rest before the dialog opens over it.
  await page.evaluate(() => {
    document.addEventListener('pointermove', (event) => {
      (window as unknown as Spot).spot = {
        x: event.screenX,
        y: event.screenY,
      };
    });
  });
  await page.mouse.move(5, 5);
  const at = await page.evaluate(() => (window as unknown as Spot).spot);
  await page.keyboard.press('Control+k');
  await input(page).fill('diagram');
  await drawn(page, 'diagram');
  await expectLit(page, 0);
  // The same place on the screen, now over a row.
  const move = (by: number) =>
    options(page)
      .nth(3)
      .evaluate(
        (el, [x, y]) => {
          el.dispatchEvent(
            new PointerEvent('pointermove', {
              bubbles: true,
              pointerType: 'mouse',
              screenX: x,
              screenY: y,
            }),
          );
        },
        [at.x + by, at.y] as const,
      );
  await move(0);
  await expectLit(page, 0);
  await move(1);
  await expectLit(page, 3);
});

test('the keys are the last row, after the pages to start from', async ({ page }) => {
  await page.goto('/getting-started/');
  await expect(page.locator('.search-start')).toBeAttached();
  await expect(page.locator('.dialog-frame > :last-child')).toHaveClass('search-keys');
});

test('the list is named by the template', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const name = await page.locator('template#search-keys').getAttribute('data-results');
  expect(name).toBe('Results');
  await expect(page.getByRole('listbox', { name: name ?? '' })).toBeVisible();
});

test('each arrow is drawn in the middle of its square key', async ({ page }) => {
  await search(page);
  await drawn(page, 'diagram');
  const keys = await moving(page)
    .locator('kbd')
    .evaluateAll((all) =>
      all.map((key) => {
        const box = key.getBoundingClientRect();
        // What is drawn, which may not fill the svg around it.
        const lines = [...key.querySelectorAll('polyline')].map((line) =>
          line.getBoundingClientRect(),
        );
        const middle = (from: number[], to: number[]) => (Math.min(...from) + Math.max(...to)) / 2;
        return {
          width: box.width,
          height: box.height,
          lines: lines.length,
          x:
            middle(
              lines.map((l) => l.left),
              lines.map((l) => l.right),
            ) -
            (box.left + box.width / 2),
          y:
            middle(
              lines.map((l) => l.top),
              lines.map((l) => l.bottom),
            ) -
            (box.top + box.height / 2),
        };
      }),
    );
  expect(keys).toHaveLength(3);
  for (const key of keys) {
    expect(key.width).toBe(22);
    expect(key.height).toBe(22);
    expect(key.lines).toBe(2);
    expect(Math.abs(key.x)).toBeLessThanOrEqual(0.25);
    expect(Math.abs(key.y)).toBeLessThanOrEqual(0.25);
  }
});

test('without a mouse, search is as it was', async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1280, height: 800 },
  });
  const page = await context.newPage();
  await search(page);
  await drawn(page, 'diagram');
  await expect(hints(page)).toHaveCount(0);
  await expect(options(page)).toHaveCount(0);
  await expect(input(page)).not.toHaveAttribute('role', 'combobox');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(lit(page)).toHaveCount(0);
  await expect(page).toHaveURL('/getting-started/');
  await context.close();
});

test('arrow keys reach the pages to start from', async ({ page }) => {
  await openSearch(page);
  const links = page.getByRole('navigation', { name: 'Start here' }).getByRole('link');
  await page.keyboard.press('ArrowDown');
  await expect(links.first()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(links.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(input(page)).toBeFocused();
});

for (const theme of ['light', 'dark'] as const) {
  test(`Esc's tint under the pointer shows on the dialog, ${theme} theme`, async ({ page }) => {
    await page.addInitScript((saved) => localStorage.setItem('starlight-theme', saved), theme);
    await openSearch(page);
    const esc = escKey(page);
    const color = (locator: Locator) =>
      locator.evaluate((el) => getComputedStyle(el).backgroundColor);
    const rest = await color(esc);
    await esc.hover();
    await expect.poll(() => color(esc)).not.toBe(rest);
    // As drawn: the tint may be see-through, so compare pixels beside the words.
    const pixel = async () => {
      const { x, y, height } = await boxOf(esc);
      return page.screenshot({ clip: { x: x + 2, y: y + height / 2, width: 1, height: 1 } });
    };
    const hovered = await pixel();
    await page.mouse.move(0, 0);
    await expect.poll(async () => (await pixel()).equals(hovered)).toBe(false);
  });
}

test('Esc shows an outline under the pointer in forced colors', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await openSearch(page);
  const esc = escKey(page);
  await expect(esc).toHaveCSS('outline-style', 'none');
  await esc.hover();
  await expect(esc).toHaveCSS('outline-style', 'solid');
});

for (const viewport of [
  { width: 1280, height: 800 },
  { width: 700, height: 500 },
]) {
  test(`a long list scrolls inside the dialog at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await search(page);
    await drawn(page, 'diagram');
    const links = page.locator('.pagefind-ui__result-link');
    const count = await links.count();
    await page.locator('.pagefind-ui__button').click();
    await expect.poll(() => links.count()).toBeGreaterThan(count);
    const drawer = page.locator('.pagefind-ui__drawer');
    expect(await drawer.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await drawer.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(hints(page)).toBeInViewport({ ratio: 1 });
    const line = await boxOf(hints(page));
    const list = await boxOf(drawer);
    expect(list.y + list.height).toBeLessThanOrEqual(line.y);
    const frame = await boxOf(page.locator('.dialog-frame'));
    expect(line.y + line.height).toBeCloseTo(frame.y + frame.height, 0);
  });
}
