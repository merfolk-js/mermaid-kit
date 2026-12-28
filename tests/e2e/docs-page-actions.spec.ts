import { expect, type Page, test } from '@playwright/test';

// "Copy page" and "View Markdown" (docs-site/src/components/PageTitle.astro): two boxes on the line under a
// page's title, and the same line over the footer (Footer.astro). Runs only in the `docs-site`
// project, on `docs-site/dist/`.

const DOCS = '/getting-started/';
/** The longest title. */
const LONG = '/coming-from-astro-mermaid/';

test('Copy page copies the Markdown version and says so', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(DOCS);
  const button = page.locator('page-actions button');
  const width = (await button.boundingBox())?.width;
  await button.click();
  await expect(button).toHaveText('Copied');
  await expect(page.locator('page-actions [role="status"]')).toHaveText('Copied');
  expect((await button.boundingBox())?.width).toBe(width);
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(await (await page.request.get('/getting-started.md')).text());
  await expect(button).toHaveText('Copy page');
});

test('Copy page says when it failed', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.route('**/getting-started.md', (route) => route.fulfill({ status: 500 }));
  await page.goto(DOCS);
  await page.locator('page-actions button').click();
  await expect(page.locator('page-actions button')).toHaveText('Copy failed');
});

/** The boxes, the title, the title's panel and the window's width. */
async function measure(page: Page) {
  const box = async (selector: string) => {
    const found = await page.locator(selector).boundingBox();
    if (!found) throw new Error(`${selector} is not drawn`);
    return { ...found, right: found.x + found.width, bottom: found.y + found.height };
  };
  return {
    actions: await box('page-actions'),
    title: await box('h1'),
    panel: await box('.content-panel:has(h1)'),
  };
}

for (const width of [320, 375, 900, 1280, 1600]) {
  test(`the boxes stand on the line under the title at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(LONG);
    const { actions, title, panel } = await measure(page);
    expect(actions.y).toBeGreaterThan(title.bottom);
    expect(actions.bottom).toBeCloseTo(panel.bottom, 0);
    expect(actions.right).toBeCloseTo(panel.right, 0);
    if (width < 800) {
      // A row as wide as the page, tall enough for a thumb.
      expect(actions.width).toBe(width);
      expect(actions.height).toBe(44);
    } else {
      expect(actions.width).toBeLessThan(300);
      expect(actions.height).toBe(32);
    }
  });
}

/** The line over the footer: where it is, and what draws it. */
function footerLine(page: Page) {
  return page.evaluate(() => {
    const footer = document.querySelector('.site-footer');
    const panel = footer?.closest('.content-panel');
    if (!footer || !panel) throw new Error('no footer');
    const line = getComputedStyle(footer, '::before');
    return {
      border: getComputedStyle(footer).borderTopWidth,
      line: line.content === 'none' ? null : line.backgroundImage,
      width: parseFloat(line.width),
      // From the footer's top edge, where its border was.
      top: panel.getBoundingClientRect().top + parseFloat(line.top) + parseFloat(line.marginTop),
      footerTop: footer.getBoundingClientRect().top,
      title: getComputedStyle(panel).backgroundImage,
      panelWidth: panel.clientWidth,
    };
  });
}

for (const width of [820, 1100, 1440]) {
  test(`the footer's line is the title's at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(DOCS);
    const found = await footerLine(page);
    expect(found.line).toContain('linear-gradient');
    expect(found.line).toBe(found.title);
    expect(found.width).toBe(found.panelWidth);
    expect(found.top).toBeCloseTo(found.footerTop, 0);
    expect(found.border).toBe('0px');
  });
}

test('the footer has a plain line on a phone and without a sidebar', async ({ page }) => {
  await page.goto('/');
  expect(await footerLine(page)).toMatchObject({ border: '1px', line: null });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(DOCS);
  expect(await footerLine(page)).toMatchObject({ border: '1px', line: null });
});

// Starlight's own line colour is too faint on this site's white (--page-line in merfolk.css).
for (const theme of ['light', 'dark'] as const) {
  test(`the lines on the page stand out from it, ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto(DOCS);
    const [line, hairline] = await page.evaluate(() => {
      const probe = document.body.appendChild(document.createElement('i'));
      return ['--page-line', '--sl-color-hairline'].map((name) => {
        probe.style.color = `var(${name})`;
        return getComputedStyle(probe).color;
      });
    });
    expect(line).not.toBe(hairline);
    await expect(page.locator('page-actions')).toHaveCSS('border-top-color', line!);
  });
}
