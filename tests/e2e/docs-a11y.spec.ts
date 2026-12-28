import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectDiagramsRendered } from './helpers.js';

// axe on the built docs site, in both themes, and its header and sidebar. Runs only in the
// `docs-site` project, which serves `docs-site/dist/` (built by `pnpm build:fixtures`). Any
// violation fails the test.

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

/** Starlight's page background (`--sl-color-black` in merfolk.css) in each theme. */
const BACKGROUND: Record<Theme, string> = {
  light: 'rgb(255, 255, 255)',
  dark: 'rgb(20, 22, 31)',
};

const PAGES = [
  { name: 'home', path: '/', diagrams: true },
  { name: 'a docs page', path: '/options/', diagrams: false },
  { name: 'a page with a diagram', path: '/getting-started/', diagrams: true },
];

/** Opens `path` in `theme` and waits until fonts, the theme and any diagrams have settled. */
async function open(page: Page, path: string, theme: Theme, diagrams: boolean): Promise<void> {
  // Starlight's head script reads the saved choice before the page paints; the colour scheme
  // covers anything that follows the system setting instead.
  await page.addInitScript((value) => localStorage.setItem('starlight-theme', value), theme);
  await page.emulateMedia({ colorScheme: theme });
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  // The theme attribute alone does not prove the page is drawn in that theme.
  await expect(page.locator('body')).toHaveCSS('background-color', BACKGROUND[theme]);
  if (diagrams) await expectDiagramsRendered(page);
  await page.evaluate(() => document.fonts.ready);
  // Expressive Code makes each code block that scrolls sideways focusable (tabindex="0") from a
  // script that runs when the browser is idle. Before then axe sees a scroll area the keyboard
  // can't reach.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.querySelectorAll('.expressive-code pre')].filter(
            (pre) => pre.scrollWidth > pre.clientWidth && !pre.hasAttribute('tabindex'),
          ).length,
      ),
    )
    .toBe(0);
}

/**
 * axe with the exceptions below, each from a dependency or waiting on a design decision. Keep
 * this list short, and say why for each one.
 */
function axe(page: Page): AxeBuilder {
  return (
    new AxeBuilder({ page })
      .disableRules([
        // Expressive Code gives every code block that scrolls `role="region"` with no name, so a
        // page with two such blocks has two landmarks that read the same (a best-practice rule).
        'landmark-unique',
      ])
      // Starlight's search button: its accessible name is "Search", while its visible text also
      // shows the shortcut (⌘K / Ctrl K).
      .exclude('button[data-open-modal]')
  );
}

for (const theme of THEMES) {
  for (const { name, path, diagrams } of PAGES) {
    test(`axe finds no violations on ${name} (${path}), ${theme} theme`, async ({ page }) => {
      await open(page, path, theme, diagrams);
      const { violations } = await axe(page).analyze();
      const summary = violations.map(
        (v) => `${v.id}: ${v.help} (${v.nodes.map((n) => n.target.join(' ')).join(', ')})`,
      );
      expect(summary).toEqual([]);
    });
  }
}

// On a wide docs page the header divides as the page does (docs-site/src/styles/header.css).
test('the header lines up with the sidebar and "On this page"', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/options/');
  const left = (selector: string) =>
    page.locator(selector).evaluate((el) => el.getBoundingClientRect().left);
  // Search's icon starts where the page's text does.
  expect(await left('header button[data-open-modal] svg')).toBeCloseTo(await left('h1#_top'), 0);
  // The theme switch's box starts where the "On this page" column does.
  expect(await left('header theme-toggle')).toBeCloseTo(await left('.right-sidebar'), 0);
  // Only the icon and the padding around it are the switch, not the whole column's width.
  const button = await page.locator('header theme-toggle button').boundingBox();
  expect(button!.width).toBeLessThan(80);
  // The logo has as much room before the sidebar's line as before it.
  const logo = await page.locator('header .site-title img:visible').boundingBox();
  const edge = await page
    .locator('.sidebar-pane')
    .evaluate((el) => el.getBoundingClientRect().right);
  expect(edge - (logo!.x + logo!.width)).toBeGreaterThanOrEqual(logo!.x);
  // The current page's row is tinted and reaches the sidebar's edges.
  const row = page.locator('nav.sidebar a[aria-current="page"]');
  await expect(row).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  const pane = await page.locator('.sidebar-pane').evaluate((el) => el.clientWidth);
  expect(await row.evaluate((el) => el.getBoundingClientRect().width)).toBeCloseTo(pane, 0);
});

// Starlight centers the text only from 72rem (1152px) up. Below that merfolk.css does, and the header
// and the "On this page" bar follow it. The widths are on both sides of where the text gets to its
// full width, with and without the sidebar.
for (const path of ['/options/', '/']) {
  test(`the text is centered at every width (${path})`, async ({ page }) => {
    await page.goto(path);
    for (const width of [375, 740, 776, 799, 800, 1000, 1100, 1130, 1151]) {
      await page.setViewportSize({ width, height: 900 });
      const gaps = await page.evaluate(() => {
        const box = (selector: string) =>
          [...document.querySelectorAll(selector)]
            .map((el) => el.getBoundingClientRect())
            .find((rect) => rect.width > 0);
        const pane = box('.main-pane')!;
        const text = box('.sl-markdown-content')!;
        return {
          left: text.left - pane.left,
          right: pane.right - text.right,
          bar: (box('mobile-starlight-toc .display-current')?.left ?? text.left) - text.left,
          search: box('header button[data-open-modal] svg')!.left - text.left,
        };
      });
      expect(Math.abs(gaps.left - gaps.right), `${width}px`).toBeLessThanOrEqual(1);
      expect(Math.abs(gaps.bar), `"On this page" bar, ${width}px`).toBeLessThanOrEqual(1);
      // On a phone, and on a page with no sidebar, search is not over the text.
      if (width >= 800 && path !== '/') {
        expect(Math.abs(gaps.search), `search, ${width}px`).toBeLessThanOrEqual(1);
      }
    }
  });
}

/**
 * The contrast between `locator`'s background and what is behind it or, with `line`, between that
 * border and the background it is drawn on.
 */
function fillContrast(
  locator: Locator,
  line?: 'borderInlineStartColor' | 'borderBottomColor',
): Promise<number> {
  return locator.evaluate((el, line) => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    // Paints the backgrounds over each other, so see-through and color-mix() ones come out right.
    const luminance = (backgrounds: string[]) => {
      for (const background of ['#fff', ...backgrounds]) {
        context.fillStyle = background;
        context.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const behind: string[] = [];
    for (let parent = el.parentElement; parent; parent = parent.parentElement) {
      behind.unshift(getComputedStyle(parent).backgroundColor);
    }
    const style = getComputedStyle(el);
    if (line) behind.push(style.backgroundColor);
    const [low, high] = [
      luminance(behind),
      luminance([...behind, style[line ?? 'backgroundColor']]),
    ].sort((a, b) => a - b);
    return (high! + 0.05) / (low! + 0.05);
  }, line);
}

// The header and, in the dark theme, the sidebar are gray-6, not the page's colour, so a gray-6
// tint would not show on them (--hover-tint in docs-site/src/styles/merfolk.css).
for (const theme of THEMES) {
  test(`the header's and sidebar's hover tint shows, ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/options/', theme, false);
    for (const selector of [
      'header button[data-open-modal]',
      'header .llms-link',
      'header .social-icons > a[rel~="me"]',
      'nav.sidebar .top-level ul a:not([aria-current="page"])',
      'nav.sidebar .top-level > li > a',
      'nav.sidebar .top-level > li > details > summary',
    ]) {
      const control = page.locator(selector).first();
      await control.hover();
      // Polled, since the header's tint fades in.
      await expect.poll(() => fillContrast(control), { message: selector }).toBeGreaterThan(1.1);
    }
  });
}

// Starlight's own line colour is gray-6 in the light theme, which is the header's colour here.
for (const theme of THEMES) {
  test(`the header's and sidebar's lines show, ${theme} theme`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/options/', theme, false);
    for (const [selector, line] of [
      ['header.header', 'borderBottomColor'],
      ['header .right-group theme-toggle', 'borderInlineStartColor'],
      ['nav.sidebar .top-level', 'borderBottomColor'],
    ] as const) {
      const box = page.locator(selector).first();
      expect(await fillContrast(box, line), selector).toBeGreaterThan(1.1);
    }
  });
}

// It has no tint: on a docs page it is only part of its box, so its icon does the work. The icon
// is one drawing (ThemeSelect.astro) whose disc is smaller as the sun than as the moon.
const TOGGLE_GREY = { light: 'rgb(53, 56, 65)', dark: 'rgb(193, 195, 200)' };
const TOGGLE_ICON = {
  sun: { r: '6px', color: { light: 'rgb(168, 88, 0)', dark: 'rgb(255, 179, 71)' } },
  moon: { r: '9px', color: { light: 'rgb(11, 122, 110)', dark: 'rgb(63, 207, 184)' } },
};
for (const [theme, own, other] of [
  ['light', 'sun', 'moon'],
  ['dark', 'moon', 'sun'],
] as const) {
  test(`the theme switch shows the other theme's icon under the pointer, ${theme} theme`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await open(page, '/options/', theme, false);
    const button = page.locator('header theme-toggle button');
    const icon = button.locator('svg');
    const disc = icon.locator('g circle.disc');
    await expect(disc).toHaveCSS('r', TOGGLE_ICON[own].r);

    await button.hover();
    await expect(disc).toHaveCSS('r', TOGGLE_ICON[other].r);
    await expect(icon).toHaveCSS('color', TOGGLE_ICON[other].color[theme]);

    // A click makes that icon the new theme's own, so it goes grey and stays, however the pointer
    // moves on the button, until the pointer has left and come back.
    const next = theme === 'light' ? 'dark' : 'light';
    await button.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', next);
    await expect(icon).toHaveCSS('color', TOGGLE_GREY[next]);
    await page.waitForTimeout(700);
    const box = (await button.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2 + 3, box.y + box.height / 2, { steps: 3 });
    await expect(button).not.toHaveAttribute('data-preview');
    await expect(disc).toHaveCSS('r', TOGGLE_ICON[other].r);
    await expect(icon).toHaveCSS('color', TOGGLE_GREY[next]);

    await page.mouse.move(600, 500);
    await button.hover();
    await expect(disc).toHaveCSS('r', TOGGLE_ICON[own].r);
    await expect(icon).toHaveCSS('color', TOGGLE_ICON[own].color[next]);
  });
}

// The switch is on the page twice, in the header and in the phone's menu, and its icon is drawn
// with masks: with the same ids, one copy would use the other's.
test("each theme switch's icon has masks of its own", async ({ page }) => {
  await page.goto('/options/');
  const ids = await page
    .locator('theme-toggle mask')
    .evaluateAll((masks) => masks.map((mask) => mask.id));
  expect(ids).toHaveLength(4);
  expect(new Set(ids).size).toBe(4);
});

test('the hero buttons respond to the pointer', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Get started', 'See every diagram type']) {
    const button = page.locator('.hero').getByRole('link', { name });
    const background = () => button.evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.mouse.move(0, 0);
    const atRest = await background();
    await button.hover();
    await expect.poll(background).not.toBe(atRest);
    await expect(button).toHaveCSS('translate', '0px -2px');
  }
});

// The home page hero's drawing stays on a phone, after the buttons, without widening the page.
test('the home page hero art shows on a phone with no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  await expect(page.locator('.kit-hero-art')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Get started', exact: true })).toBeInViewport();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
});
