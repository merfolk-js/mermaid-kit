import { dialog, expect, expectCleanCopy, MERMAID_MAJORS, test } from './helpers';

// The demo imports the library and Mermaid as ES modules, the other way to load
// them without a build step.
test('the demo page enhances every diagram', async ({ page, mermaidMajor }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/demo/?mermaid=${mermaidMajor}`);
  await expect(page.locator('.mermaid-figure > .mermaid-enlarge')).toHaveCount(4);
  await expect(page.locator('#mermaid-version')).toHaveText(
    new RegExp(`^Mermaid ${mermaidMajor}\\.`),
  );
  await expect(page.getByRole('button', { name: 'Enlarge flowchart' })).toHaveCount(2);
  await expect(page.locator('.mermaid-source-toggle')).toHaveCount(4);
  await page.getByRole('button', { name: 'Show pie chart source' }).click();
  await expect(page.locator('pre.mermaid-source:visible')).toHaveText(/^pie title Page weight/);
  await page.getByRole('button', { name: 'Enlarge sequence diagram' }).click();
  await expect(dialog(page)).toBeVisible();
  await expectCleanCopy(page);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Enlarge pie chart' }).click();
  await expect(page.getByRole('dialog', { name: 'Enlarged pie chart' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Enlarge image: Mountains/ }).click();
  await expect(page.getByRole('dialog', { name: /^Enlarged image: Mountains/ })).toBeVisible();
  expect(errors).toEqual([]);
});

// A browser runs no animation frames in a hidden tab, such as one opened in the
// background, so the buttons can't wait for one.
test('the demo page enhances every diagram in a hidden tab', async ({ page, mermaidMajor }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' });
    Object.defineProperty(document, 'hidden', { get: () => true });
    window.requestAnimationFrame = () => 0;
  });
  await page.goto(`/demo/?mermaid=${mermaidMajor}`);
  await expect(page.locator('pre.mermaid svg')).toHaveCount(4);
  await expect(page.locator('.mermaid-figure > .mermaid-enlarge')).toHaveCount(4);
  await expect(page.locator('.mermaid-figure[data-mermaid-lightbox-ready]')).toHaveCount(4);
});

// Mermaid draws its error message as an <svg> too, so counting drawings doesn't show that they
// worked; each one has to be the diagram its source asks for. Both color schemes, because the
// pages pick Mermaid's theme from it.
const PAGES = [
  { path: '/demo/', diagrams: [/^flowchart/, 'sequence', /^flowchart/, 'pie'] },
  { path: '/demo/vue.html', diagrams: [/^flowchart/, 'pie'] },
];
for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`in ${colorScheme} mode`, () => {
    test.use({ colorScheme });
    for (const { path, diagrams } of PAGES) {
      test(`${path} draws every diagram`, async ({ page, mermaidMajor }) => {
        await page.goto(`${path}?mermaid=${mermaidMajor}`);
        const drawings = page.locator('pre.mermaid > svg');
        await expect(drawings).toHaveCount(diagrams.length);
        for (const [i, type] of diagrams.entries())
          await expect(drawings.nth(i)).toHaveAttribute('aria-roledescription', type);
      });
    }
  });
}

for (const { path } of PAGES) {
  test(`${path} uses the latest Mermaid by default`, async ({ page, mermaidMajor }) => {
    const latest = Math.max(...MERMAID_MAJORS);
    test.skip(mermaidMajor !== latest, 'The address names no version, so one project is enough');
    await page.goto(path);
    await expect(page.locator('#mermaid-version')).toHaveText(new RegExp(`^Mermaid ${latest}\\.`));
  });
}

// The demo turns zoom on, so the built zoom files have to load and work.
for (const { path } of PAGES) {
  test(`${path} can zoom an enlarged diagram`, async ({ page, mermaidMajor }) => {
    await page.goto(`${path}?mermaid=${mermaidMajor}`);
    await page.getByRole('button', { name: 'Enlarge flowchart' }).first().click();
    await expect(dialog(page).getByRole('group', { name: 'Zoom' })).toBeVisible();
  });
}

// So do the source files.
for (const { path } of PAGES) {
  test(`${path} shows the source of an enlarged diagram`, async ({ page, mermaidMajor }) => {
    await page.goto(`${path}?mermaid=${mermaidMajor}`);
    await page.getByRole('button', { name: 'Enlarge flowchart' }).first().click();
    await dialog(page).getByRole('button', { name: 'Show source' }).click();
    const source = dialog(page).getByRole('region', { name: 'Mermaid source' });
    await expect(source.locator('code')).toHaveText(/^flowchart /);
    await expect(source).toBeVisible();
  });
}

test('the demo page zooms the text of its table', async ({ page, mermaidMajor }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/demo/?mermaid=${mermaidMajor}`);
  test.skip(
    !(await page.evaluate(() => 'currentCSSZoom' in document.body)),
    'this browser has no standardised CSS zoom, so the table opens as it does without zoom',
  );
  // The diagrams push the table down as they are drawn, away from a click.
  await expect(page.locator('pre.mermaid > svg')).toHaveCount(4);
  await page.getByRole('button', { name: /^Enlarge: / }).click();
  const open = page.locator('dialog.mermaid-lightbox[open]');
  const textWidth = () =>
    open
      .locator('td')
      .first()
      .evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().width;
      });
  const before = await textWidth();
  await open.getByRole('button', { name: 'Zoom in' }).click();
  await expect.poll(async () => (await textWidth()) / before).toBeGreaterThan(1.2);
});

// Mermaid imports each diagram type's file when it first draws one. A browser keeps a failed
// import for the rest of the page load, so the page says so and offers the reload that clears it,
// in place of Mermaid's "Syntax error in text" graphic.
for (const { path, diagrams } of PAGES) {
  test(`${path} offers a reload when part of Mermaid fails to load`, async ({
    page,
    mermaidMajor,
  }) => {
    // The pie chart's file: `pieDiagram-<hash>.mjs` in Mermaid 11 and 12, `diagram-pie.mjs` in 13.
    const chunk = /\/(pieDiagram-[^/]*|diagram-pie)\.mjs$/;
    await page.route(chunk, (route) => route.abort());
    await page.goto(`${path}?mermaid=${mermaidMajor}`);
    const hint = page.locator('pre.mermaid > .load-error');
    await expect(hint).toHaveText("Couldn't load part of Mermaid. Reload the page");
    await expect(page.locator('svg[aria-roledescription="error"]')).toHaveCount(0);
    await expect(page.locator('pre.mermaid > svg')).toHaveCount(diagrams.length - 1);

    await page.unroute(chunk);
    await hint.getByRole('button', { name: 'Reload the page' }).click();
    await expect(page.locator('pre.mermaid > svg')).toHaveCount(diagrams.length);
    await expect(hint).toHaveCount(0);
  });
}

// The header's toggle overrides the system's colour scheme, for the page and for Mermaid's theme.
for (const { path, diagrams } of PAGES) {
  test(`${path} switches between light and dark, and keeps the choice`, async ({
    page,
    mermaidMajor,
  }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(`${path}?mermaid=${mermaidMajor}`);
    const toDark = page.getByRole('button', { name: 'Switch to dark mode' });
    const toLight = page.getByRole('button', { name: 'Switch to light mode' });
    const scheme = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
    /** The fill of the first diagram's first node, once every diagram is drawn. */
    const nodeFill = async () => {
      await expect(page.locator('pre.mermaid > svg')).toHaveCount(diagrams.length);
      return page
        .locator('pre.mermaid > svg')
        .first()
        .locator('.node :is(rect, path, polygon)')
        .first()
        .evaluate((el) => getComputedStyle(el).fill);
    };

    await expect(toDark).toBeVisible();
    expect(await scheme()).toBe('light dark');
    const light = await nodeFill();

    // Each name appears only on the page that the press reloads.
    await toDark.click();
    await expect(toLight).toBeVisible();
    expect(await scheme()).toBe('dark');
    const dark = await nodeFill();
    expect(dark).not.toBe(light);

    await page.reload();
    await expect(toLight).toBeVisible();
    expect(await scheme()).toBe('dark');
    expect(await nodeFill()).toBe(dark);

    // A stored choice of light wins over a dark system.
    await page.emulateMedia({ colorScheme: 'dark' });
    await toLight.click();
    await expect(toDark).toBeVisible();
    expect(await scheme()).toBe('light');
    expect(await nodeFill()).toBe(light);
  });

  test(`${path} still switches when storage is blocked`, async ({ page, mermaidMajor }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      Object.defineProperty(window, 'localStorage', {
        get: () => {
          throw new DOMException('Blocked', 'SecurityError');
        },
      });
    });
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(`${path}?mermaid=${mermaidMajor}`);
    await expect(page.locator('pre.mermaid > svg')).toHaveCount(diagrams.length);
    await page.getByRole('button', { name: 'Switch to light mode' }).click();
    await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
    expect(errors).toEqual([]);
  });
}
