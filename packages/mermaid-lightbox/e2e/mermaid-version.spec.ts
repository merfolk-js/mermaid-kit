import { expect, openHarness, test } from './helpers';

// Guards the test setup itself: if a `mermaid-<major>` alias drifted to another
// major, every other test would pass against the wrong version.
test('the test page loads the Mermaid major its project names', async ({
  page,
  request,
  mermaidMajor,
}) => {
  await openHarness(page, mermaidMajor);
  const script = await page.locator('script[src*="/mermaid.min.js"]').getAttribute('src');
  expect(script).toBe(`/node_modules/mermaid-${mermaidMajor}/dist/mermaid.min.js`);
  const manifest = await request.get(`/node_modules/mermaid-${mermaidMajor}/package.json`);
  const { name, version } = (await manifest.json()) as { name: string; version: string };
  expect(name).toBe('mermaid');
  expect(version.split('.')[0]).toBe(String(mermaidMajor));
  expect(await page.evaluate(() => typeof (window as never)['mermaid']['run'])).toBe('function');
});
