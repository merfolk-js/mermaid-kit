import {
  FLOWCHART,
  WIDE_FLOWCHART,
  addDiagrams,
  dialog,
  enhance,
  expect,
  openHarness,
  test,
} from './helpers';

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
});

test('the source button shows and hides the source Mermaid drew over', async ({ page }) => {
  await enhance(page);
  await addDiagrams(page, [FLOWCHART]);
  const button = page.getByRole('button', { name: 'Show flowchart source' });
  const source = page.locator('pre.mermaid-source');
  await expect(button).toHaveAttribute('aria-expanded', 'false');
  await expect(source).toBeHidden();

  await button.focus();
  await page.keyboard.press('Enter');
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await expect(source).toBeVisible();
  await expect(source).toHaveText(FLOWCHART, { useInnerText: true });
  await expect(dialog(page)).toBeHidden();

  await button.click();
  await expect(source).toBeHidden();
});

test('a diagram drawn before the library ran has no source button, unless it names its source', async ({
  page,
}) => {
  await addDiagrams(page, [FLOWCHART, FLOWCHART]);
  await page
    .locator('pre.mermaid')
    .last()
    .evaluate((pre, text) => pre.setAttribute('data-mermaid-source-text', text), FLOWCHART);
  await enhance(page);
  await expect(page.locator('.mermaid-enlarge')).toHaveCount(2);
  await expect(page.locator('.mermaid-source-toggle')).toHaveCount(1);
  await expect(page.locator('pre.mermaid-source code')).toHaveText(FLOWCHART, {
    useInnerText: true,
  });
});

test('source: false and data-mermaid-source turn the button off and on', async ({ page }) => {
  await enhance(page, { source: false });
  await addDiagrams(page, [FLOWCHART]);
  await addDiagrams(page, [FLOWCHART], '<pre class="mermaid" data-mermaid-source="on"></pre>');
  await expect(page.locator('.mermaid-enlarge')).toHaveCount(2);
  await expect(page.locator('.mermaid-source-toggle')).toHaveCount(1);
  await expect(page.locator('[data-mermaid-source="on"] ~ .mermaid-source-toggle')).toHaveCount(1);
});

test("a source block that came with the page is shown as it is, with the page's styling", async ({
  page,
}) => {
  await enhance(page);
  await addDiagrams(
    page,
    [FLOWCHART],
    `<div class="mermaid-figure"><pre class="mermaid"></pre>
       <div class="mermaid-source" hidden><pre style="border: 3px solid red"><b>themed</b></pre></div>
     </div>`,
  );
  const source = page.locator('.mermaid-source');
  await expect(source).toHaveCount(1);
  await expect(source).toBeHidden();
  await page.getByRole('button', { name: 'Show flowchart source' }).click();
  await expect(source).toBeVisible();
  await expect(source.locator('b')).toHaveText('themed');
  // None of the built-in block's look is put on the page's own.
  expect(await source.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe('0px');
  const svg = (await page.locator('pre.mermaid > svg').boundingBox())!;
  expect((await source.boundingBox())!.y).toBeGreaterThanOrEqual(svg.y + svg.height);
});

for (const placement of ['wrap', 'inside'] as const) {
  test(`the buttons sit above the diagram, not over it, with placement '${placement}'`, async ({
    page,
  }) => {
    await enhance(page, { placement });
    await addDiagrams(page, [WIDE_FLOWCHART]);
    const svg = (await page.locator('pre.mermaid > svg').boundingBox())!;
    const enlarge = (await page.locator('.mermaid-enlarge').boundingBox())!;
    const toggle = (await page.locator('.mermaid-source-toggle').boundingBox())!;
    expect(enlarge.y + enlarge.height).toBeLessThanOrEqual(svg.y);
    expect(toggle.y + toggle.height).toBeLessThanOrEqual(svg.y);
    expect(toggle.x + toggle.width).toBeLessThanOrEqual(enlarge.x);

    // The open source sits under the diagram, as wide as the diagram's block.
    await page.locator('.mermaid-source-toggle').click();
    const source = (await page.locator('pre.mermaid-source').boundingBox())!;
    expect(source.y).toBeGreaterThanOrEqual(svg.y + svg.height);
  });

  test(`the source opens the source gap below the diagram, with placement '${placement}'`, async ({
    page,
  }) => {
    await enhance(page, { placement });
    await addDiagrams(page, [FLOWCHART, FLOWCHART]);
    // Without the browser's margin on <pre>, which would collapse into the gap.
    await page.addStyleTag({ content: 'pre.mermaid { margin: 0 }' });
    const toggles = page.locator('.mermaid-source-toggle');
    await toggles.nth(0).click();
    await toggles.nth(1).click();
    await page
      .locator('pre.mermaid-source')
      .nth(1)
      .evaluate((el) => el.style.setProperty('--mermaid-lightbox-source-gap', '3rem'));
    // From the bottom of the diagram's content box, inside any gutter, to the
    // source. Measured together, as opening the source may scroll the page.
    const gap = (i: number) =>
      page.evaluate((i) => {
        const pre = document.querySelectorAll('pre.mermaid')[i]!;
        const source = document.querySelectorAll('pre.mermaid-source')[i]!;
        const bottom =
          pre.getBoundingClientRect().bottom - parseFloat(getComputedStyle(pre).paddingBottom);
        return source.getBoundingClientRect().top - bottom;
      }, i);
    // 1.5rem by default; the custom property changes it.
    expect(await gap(0)).toBeCloseTo(24, 0);
    expect(await gap(1)).toBeCloseTo(48, 0);
  });
}

test('the source scrolls into view when it opens below the fold, and only then', async ({
  page,
}) => {
  await page.setViewportSize({ width: 800, height: 500 });
  await enhance(page);
  const TALL = `flowchart TB\n  ${Array.from({ length: 12 }, (_, i) => `N${i}[Step ${i}]`).join(' --> ')}`;
  await addDiagrams(page, [FLOWCHART, TALL]);
  const scrollY = () => page.evaluate(() => window.scrollY);

  // A short diagram's source opens in view: the page stays where it is.
  await page.getByRole('button', { name: 'Show flowchart source' }).first().click();
  await expect(page.locator('pre.mermaid-source').first()).toBeInViewport();
  expect(await scrollY()).toBe(0);

  // A tall diagram's opens below the fold, and the page scrolls to show it.
  const toggle = page.getByRole('button', { name: 'Show flowchart source' }).last();
  await toggle.scrollIntoViewIfNeeded();
  const before = await scrollY();
  const source = page.locator('pre.mermaid-source').last();
  await toggle.click();
  await expect(source).toBeInViewport({ ratio: 0.99 });
  expect(await scrollY()).toBeGreaterThan(before);
});
