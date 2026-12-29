import { expect, expectDiagramsRendered, test } from './helpers.js';

// The <MermaidDiagram> sections on /component/ whose props leave a part out.
test.beforeEach(async ({ page }) => {
  await page.goto('/component/');
  await expectDiagramsRendered(page);
});

test('lightbox={false}: no Enlarge button appears and a click opens nothing', async ({ page }) => {
  for (const id of ['no-lightbox', 'bare']) {
    const section = page.locator(`#${id}`);
    await expect(section.locator('pre.mermaid > svg')).toBeVisible();
    await expect(section.locator('.mermaid-enlarge')).toHaveCount(0);
    // No source view either: only the lightbox's </> button could show it.
    await expect(section.locator('.mermaid-source-toggle')).toHaveCount(0);
    await expect(section.locator('.mermaid-source')).toHaveCount(0);
    await section.locator('pre.mermaid > svg').click();
    await expect(page.getByRole('dialog')).toBeHidden();
  }
  // The other diagrams on the page still open.
  await page.locator('#no-caption .mermaid-enlarge').click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('sourceView={false}: no source button appears', async ({ page }) => {
  await expect(page.locator('#no-caption .mermaid-source-toggle')).toHaveCount(1);
  for (const id of ['no-source-view', 'bare']) {
    await expect(page.locator(`#${id} .mermaid-source-toggle`)).toHaveCount(0);
  }
});

test('the source on the page and in the dialog can each be off without the other', async ({
  page,
}) => {
  const inDialog = page.getByRole('dialog').getByRole('button', { name: 'Show source' });
  for (const [id, onPage, enlarged] of [
    ['no-caption', 1, 1],
    ['no-source-view', 0, 1],
    ['no-source-panel', 1, 0],
  ] as const) {
    await expect(page.locator(`#${id} .mermaid-source-toggle`)).toHaveCount(onPage);
    await page.locator(`#${id} .mermaid-enlarge`).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(inDialog).toHaveCount(enlarged);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
  }
});
