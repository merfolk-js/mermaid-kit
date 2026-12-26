import type { Page } from '@playwright/test';
import { dialog, expect, expectCleanCopy, test } from './helpers';

// The Vue demo re-renders its diagrams the ways a framework does: Mermaid redraws
// into the same element, Vue replaces the element, removes and adds it, and
// patches its class. The library runs with `placement: 'inside'`.

const diagrams = (page: Page) => page.locator('pre.mermaid');

/** Every diagram is drawn and holds exactly one Enlarge button, inside it. */
async function expectOneButtonEach(page: Page, count: number) {
  await expect(diagrams(page)).toHaveCount(count);
  await expect(page.locator('pre.mermaid > svg')).toHaveCount(count);
  await expect(page.locator('pre.mermaid > .mermaid-enlarge')).toHaveCount(count);
  await expect(page.locator('.mermaid-enlarge')).toHaveCount(count);
  // Nothing was moved into a wrapper.
  await expect(page.locator('.mermaid-figure')).toHaveCount(0);
  for (const diagram of await diagrams(page).all()) {
    await expect(diagram).toHaveClass(/\bmermaid-lightbox-host\b/);
    await expect(diagram).toHaveAttribute('data-mermaid-lightbox-ready', '');
  }
}

async function expectOpens(page: Page, label: string) {
  const button = page.getByRole('button', { name: `Enlarge ${label}` });
  await button.click();
  await expect(page.getByRole('dialog', { name: `Enlarged ${label}` })).toBeVisible();
  await expectCleanCopy(page);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toBeHidden();
  await expect(button).toBeFocused();
}

test('diagrams that Vue re-renders keep one working Enlarge button', async ({
  page,
  mermaidMajor,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/demo/vue.html?mermaid=${mermaidMajor}`);
  await expect(page.locator('#mermaid-version')).toHaveText(
    new RegExp(`^Mermaid ${mermaidMajor}\\.`),
  );
  await expectOneButtonEach(page, 2);
  await expectOpens(page, 'flowchart');

  // Mermaid redraws into the same element, removing the button with the old SVG.
  await page.getByRole('button', { name: 'Show a sequence diagram instead' }).click();
  await expect(page.getByRole('button', { name: 'Enlarge sequence diagram' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enlarge flowchart' })).toHaveCount(0);
  await expectOneButtonEach(page, 2);
  await expectOpens(page, 'sequence diagram');

  // Each diagram's source button is inside it too. An open source stays open
  // through a redraw and shows the new source.
  await expect(page.locator('pre.mermaid > .mermaid-source-toggle')).toHaveCount(2);
  await page.getByRole('button', { name: 'Show sequence diagram source' }).click();
  await expect(page.locator('pre.mermaid-source:visible')).toContainText('sequenceDiagram');
  await page.getByRole('button', { name: 'Show a flowchart instead' }).click();
  await expect(page.locator('pre.mermaid-source:visible')).toContainText('flowchart LR');
  await expect(page.getByRole('button', { name: 'Show flowchart source' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await page.getByRole('button', { name: 'Show a sequence diagram instead' }).click();
  await page.getByRole('button', { name: 'Show sequence diagram source' }).click();
  await expect(page.locator('pre.mermaid-source:visible')).toHaveCount(0);
  await expect(page.locator('pre.mermaid-source')).toHaveCount(2);

  // Vue removes an element and later adds a new one.
  await page.getByRole('button', { name: 'Remove the pie chart' }).click();
  await expectOneButtonEach(page, 1);
  await expect(page.locator('pre.mermaid-source')).toHaveCount(1);
  await page.getByRole('button', { name: 'Add the pie chart' }).click();
  await expect(page.getByRole('button', { name: 'Enlarge pie chart' })).toBeVisible();
  await expectOneButtonEach(page, 2);

  // Vue patches the class attribute, dropping classes the library added, and
  // nothing else on the page changes.
  const frame = page.getByRole('checkbox', { name: 'Frame the diagrams' });
  await frame.check();
  await expect(diagrams(page).first()).toHaveClass(/\bframed\b/);
  await expectOneButtonEach(page, 2);
  await expectOpens(page, 'pie chart');
  await frame.uncheck();
  await expect(diagrams(page).first()).not.toHaveClass(/\bframed\b/);
  await expectOneButtonEach(page, 2);

  // A new key: Vue replaces every diagram element.
  await page.getByRole('button', { name: 'Replace every diagram' }).click();
  await expect(page.locator('#status')).toHaveText('Diagrams replaced: 1');
  await expectOneButtonEach(page, 2);
  await expectOpens(page, 'sequence diagram');

  expect(errors).toEqual([]);
});
