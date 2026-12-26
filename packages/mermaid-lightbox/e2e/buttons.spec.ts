import type { Page } from '@playwright/test';
import {
  FLOWCHART,
  addDiagrams,
  enhance,
  enhanceWithZoom,
  expect,
  openHarness,
  test,
} from './helpers';

const PILL = '.mermaid-lightbox-zoom';
const ENLARGE = '.mermaid-enlarge';
const SOURCE = '.mermaid-source-toggle';
const CLOSE = '.mermaid-lightbox-close';
const BUTTONS = [ENLARGE, SOURCE, CLOSE];
/** The buttons on the page, which are quiet until the pointer or the keyboard reaches them. */
const ON_PAGE = [ENLARGE, SOURCE];

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
});

/** A drawn diagram with both of its buttons: the library sees the source first. */
async function setup(page: Page, options: Record<string, unknown> = {}, zoom = false) {
  await (zoom ? enhanceWithZoom(page, {}, options) : enhance(page, options));
  await addDiagrams(page, [FLOWCHART]);
  await expect(page.locator(SOURCE)).toBeVisible();
}

const look = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const { backgroundColor, color, borderTopLeftRadius, width, height, opacity } =
      getComputedStyle(el);
    return {
      background: backgroundColor,
      color,
      opacity: Number(opacity),
      radius: parseFloat(borderTopLeftRadius),
      width: parseFloat(width),
      height: parseFloat(height),
    };
  });

/** A button's name chip: how much of it shows, and the box it takes, from its computed insets. */
const chip = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const style = getComputedStyle(el, '::after');
    const button = el.getBoundingClientRect();
    const right = button.right - parseFloat(style.right);
    const top = button.top + parseFloat(style.top);
    return {
      // Some engines give the function and not what it comes to.
      text: style.content.replace('attr(aria-label)', `"${el.getAttribute('aria-label')}"`),
      opacity: style.display === 'none' ? 0 : Number(style.opacity),
      left: right - parseFloat(style.width),
      right,
      top,
      bottom: top + parseFloat(style.height),
      below: top - button.bottom,
    };
  });

const shown = async (page: Page, selector: string) =>
  expect.poll(async () => (await chip(page, selector)).opacity).toBe(1);

/** How far the content of an element reaches past it, across and down. 0 is no scrollbar. */
const overflow = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => ({
    across: Math.max(0, el.scrollWidth - el.clientWidth),
    down: Math.max(0, el.scrollHeight - el.clientHeight),
  }));
/** The page may be longer than the screen, but not wider. */
const expectNoSidewaysScroll = async (page: Page) =>
  expect((await overflow(page, 'html')).across).toBe(0);

const TRANSPARENT = 'rgba(0, 0, 0, 0)';
/** The faint background of a button that is over what it belongs to, on a white page. */
const BACKING = 'color(srgb 1 1 1 / 0.7)';
const textColour = (page: Page) => page.evaluate(() => getComputedStyle(document.body).color);
/** Move the pointer off everything, to the corner of the page. */
const pointAway = (page: Page) => page.mouse.move(0, 0);

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the buttons are round, and look like the zoom pill when in use, in ${colorScheme} mode`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await page.addStyleTag({ content: ':root { color-scheme: light dark; }' });
    await setup(page, {}, true);
    const { background, color } = await look(page, PILL);
    // A tint of the page's background, with the icons in the text colour, and no shadow.
    expect(color).toBe(await textColour(page));
    expect(background).toMatch(/^(rgb\(|color\(srgb [\d. ]+\)$)/);
    expect(background).not.toBe(color);
    await expect(page.locator(PILL)).toHaveCSS('box-shadow', 'none');
    const solid = { background, color, opacity: 1 };
    const quiet = { background: TRANSPARENT, color: await textColour(page), opacity: 0.45 };
    const expectLook = (selector: string, expected: Record<string, unknown>) =>
      expect.poll(() => look(page, selector), selector).toMatchObject(expected);

    await pointAway(page);
    // A key first, so that focus() counts as the keyboard's.
    await page.keyboard.press('Shift');
    for (const selector of ON_PAGE) {
      await expectLook(selector, { ...quiet, width: 32, height: 32 });
      await expect(page.locator(selector)).toHaveCSS('box-shadow', 'none');
      await page.locator(selector).hover();
      await expectLook(selector, solid);
      await pointAway(page);
      await expectLook(selector, quiet);
      await page.locator(selector).focus();
      await expectLook(selector, solid);
      await page.locator(selector).blur();
      await expectLook(selector, quiet);
    }
    // The source button, for as long as the source shows.
    await page.locator(SOURCE).click();
    await page.locator(SOURCE).blur();
    await pointAway(page);
    await expectLook(ENLARGE, quiet);
    await expectLook(SOURCE, solid);

    await page.locator(ENLARGE).click();
    await expectLook(CLOSE, { ...solid, width: 40, height: 40 });
    for (const selector of BUTTONS) {
      const button = await look(page, selector);
      expect(button.radius, selector).toBeGreaterThanOrEqual(button.width / 2);
    }
  });
}

const opacityOf = (page: Page, selector: string) =>
  expect.poll(async () => (await look(page, selector)).opacity, selector);

for (const placement of ['wrap', 'inside'] as const) {
  test(`the pointer over a diagram brings out its buttons: ${placement}`, async ({ page }) => {
    await setup(page, { placement });
    await pointAway(page);
    for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(0.45);
    await page.locator('pre.mermaid > svg').hover();
    for (const selector of ON_PAGE) {
      await opacityOf(page, selector).toBe(0.75);
      // Inside, the diagram's own background could hide an icon with nothing behind it.
      expect((await look(page, selector)).background).toBe(
        placement === 'wrap' ? TRANSPARENT : BACKING,
      );
    }
    // A page that wants them stronger at rest doesn't see them fade.
    await page.addStyleTag({ content: ':root { --mermaid-lightbox-rest-opacity: 0.9; }' });
    for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(0.9);
    await pointAway(page);
    for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(0.9);
  });
}

test('where nothing can hover, the buttons are a little stronger at rest', async ({
  browser,
  browserName,
  baseURL,
  mermaidMajor,
}) => {
  test.skip(browserName === 'firefox', 'Playwright has no mobile Firefox');
  const context = await browser.newContext({ baseURL: baseURL!, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  await openHarness(page, mermaidMajor);
  await setup(page);
  expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
  for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(0.6);
  await page.addStyleTag({ content: ':root { --mermaid-lightbox-rest-opacity: 0.3; }' });
  for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(0.3);
  await context.close();
});

test('the buttons change at once with reduced motion', async ({ page }) => {
  await setup(page);
  const durations = () =>
    page.locator(ENLARGE).evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(await durations()).toMatch(/^0\.15s/);
  // The icon with its background, or it would blink out against it.
  await expect(page.locator(ENLARGE)).toHaveCSS('transition-property', /\bcolor, background-color/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await durations()).toBe('0s');
});

for (const dir of ['ltr', 'rtl'] as const) {
  for (const placement of ['wrap', 'inside'] as const) {
    test(`hover shows the buttons' names inside a phone's screen: ${placement}, ${dir}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate((dir) => (document.documentElement.dir = dir), dir);
      // Boxes that would scroll if a name reached out of them.
      await page.addStyleTag({ content: '#main, pre.mermaid { overflow: auto; }' });
      await setup(page, { placement });
      const settled = async () => {
        await expectNoSidewaysScroll(page);
        expect(await overflow(page, '#main')).toEqual({ across: 0, down: 0 });
        expect(await overflow(page, 'pre.mermaid')).toEqual({ across: 0, down: 0 });
      };
      const shows = async (selector: string, text: string) => {
        expect((await chip(page, selector)).opacity).toBe(0);
        await page.locator(selector).hover();
        await shown(page, selector);
        const name = await chip(page, selector);
        expect(name.text).toBe(`"${text}"`);
        expect(name.below).toBeCloseTo(8, 0);
        expect(name.left).toBeGreaterThanOrEqual(0);
        expect(name.right).toBeLessThanOrEqual(390);
        expect(name.top).toBeGreaterThanOrEqual(0);
        expect(name.bottom).toBeLessThanOrEqual(844);
        await settled();
      };
      await settled();
      await shows(SOURCE, 'Show flowchart source');
      await shows(ENLARGE, 'Enlarge flowchart');
      await page.locator(ENLARGE).click();
      await shows(CLOSE, 'Close enlarged diagram');
      expect(await overflow(page, 'dialog.mermaid-lightbox')).toEqual({ across: 0, down: 0 });
    });
  }
}

/** Call `enhanceImages()` or `enhanceLightbox()` on `html`. */
const enhanceHtml = (page: Page, call: string, html: string, options: object = {}) =>
  page.evaluate(
    ({ call, html, options }) => {
      document.getElementById('main')!.innerHTML = html;
      const { MermaidLightbox } = window as unknown as {
        MermaidLightbox: Record<string, (options: object) => unknown>;
      };
      MermaidLightbox[call]!(options);
    },
    { call, html, options },
  );

const image = (width: number, alt: string) =>
  `<img width="${width}" height="80" alt="${alt}" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='800' height='600'/%3E">`;

for (const [call, html, options] of [
  ['enhanceImages', image(300, 'A cat'), {}],
  [
    'enhanceLightbox',
    '<table aria-label="Prices" style="width: 300px; height: 80px"><tr><td>1</td></tr></table>',
    { selector: 'table' },
  ],
] as const) {
  test(`${call}() has the same quiet button`, async ({ page }) => {
    await enhanceHtml(page, call, html, options);
    await pointAway(page);
    await opacityOf(page, ENLARGE).toBe(0.45);
    // The content behind it could hide an icon with nothing behind it.
    expect((await look(page, ENLARGE)).background).toBe(BACKING);
    await page.locator('.mermaid-lightbox-item > :first-child').hover();
    await opacityOf(page, ENLARGE).toBe(0.75);
    await page.locator(ENLARGE).hover();
    const { background } = await look(page, CLOSE);
    await expect.poll(() => look(page, ENLARGE)).toMatchObject({ background, opacity: 1 });
  });
}

test.describe('images and other elements name their button with `title`', () => {
  test.beforeEach(({ page }) => page.setViewportSize({ width: 390, height: 844 }));

  const expectTitle = async (page: Page, selector: string, title: string) => {
    await page.locator(selector).hover();
    await expect(page.locator(selector)).toHaveAttribute('title', title);
    await expect(page.locator(selector)).toHaveAttribute('aria-label', title);
    expect((await chip(page, selector)).text).toBe('none');
  };

  test('a short table in a box that scrolls sideways gets no scrollbar', async ({ page }) => {
    await enhanceHtml(
      page,
      'enhanceLightbox',
      '<div id="box" style="overflow-x: auto"><table aria-label="Prices" style="width: 200px; height: 46px"><tr><td>1</td></tr></table></div>',
      { selector: 'table' },
    );
    // The button itself ends 40px down, so it fits.
    expect(await overflow(page, '#box')).toEqual({ across: 0, down: 0 });
    await expectTitle(page, ENLARGE, 'Enlarge: Prices');
    expect(await overflow(page, '#box')).toEqual({ across: 0, down: 0 });
  });

  for (const dir of ['ltr', 'rtl'] as const) {
    test(`a narrow image at the left edge: ${dir}`, async ({ page }) => {
      await page.evaluate((dir) => (document.documentElement.dir = dir), dir);
      const style = 'position: absolute; left: 0; top: 0';
      await enhanceHtml(
        page,
        'enhanceImages',
        `<div style="${style}">${image(100, 'A cat asleep on a warm windowsill')}</div>`,
      );
      await expectNoSidewaysScroll(page);
      await expectTitle(page, ENLARGE, 'Enlarge image: A cat asleep on a warm windowsill');
      await expectNoSidewaysScroll(page);
    });
  }

  test('two columns of images', async ({ page }) => {
    await page.evaluate(() => (document.documentElement.dir = 'rtl'));
    await enhanceHtml(
      page,
      'enhanceImages',
      `<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; direction: ltr; margin-inline: -24px">${image(160, 'The first of two photos')}${image(160, 'The second of two photos')}</div>`,
    );
    const left = `span:first-child > ${ENLARGE}`;
    await expectNoSidewaysScroll(page);
    await expectTitle(page, left, 'Enlarge image: The first of two photos');
    await expectNoSidewaysScroll(page);
  });

  test("the dialog's close button still has a chip", async ({ page }) => {
    await enhanceHtml(page, 'enhanceImages', image(300, 'A cat'));
    await page.locator(ENLARGE).click();
    await page.locator(CLOSE).hover();
    await shown(page, CLOSE);
    await page.keyboard.press('Escape');
    await expect(page.locator(ENLARGE)).toBeFocused();
    await expect(page.locator(ENLARGE)).toHaveAttribute('class', 'mermaid-enlarge');
  });
});

test('a long name wraps', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await setup(page, { labels: { 'flowchart-v2': 'a very long name '.repeat(8).trim() } });
  await page.locator(ENLARGE).hover();
  await expect.poll(async () => (await chip(page, ENLARGE)).opacity).toBe(1);
  expect((await chip(page, ENLARGE)).left).toBeGreaterThanOrEqual(0);
});

test('without tooltips the buttons have titles and no chips', async ({ page }) => {
  await setup(page, { tooltips: false });
  await page.locator(ENLARGE).hover();
  expect((await chip(page, ENLARGE)).text).toBe('none');
  await expect(page.locator(ENLARGE)).toHaveAttribute('title', 'Enlarge flowchart');
});

test('keyboard focus shows a ring and the name', async ({ page }) => {
  await setup(page);
  const outline = (selector: string) =>
    page.locator(selector).evaluate((el) => {
      const { outlineStyle, outlineWidth, outlineColor, color } = getComputedStyle(el);
      return { outlineStyle, outlineWidth, inIconColour: outlineColor === color };
    });
  const ring = { outlineStyle: 'solid', outlineWidth: '2px', inIconColour: true };
  // A key first, so that focus() counts as the keyboard's: WebKit doesn't Tab to buttons.
  await page.keyboard.press('Shift');
  for (const selector of [ENLARGE, SOURCE]) {
    await page.locator(selector).focus();
    expect(await outline(selector), selector).toEqual(ring);
    await expect.poll(async () => (await chip(page, selector)).opacity).toBe(1);
  }
  await page.locator(ENLARGE).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator(CLOSE)).toBeFocused();
  expect(await outline(CLOSE)).toEqual(ring);
  await page.locator(CLOSE).blur();
  await page.locator(CLOSE).focus();
  await expect.poll(async () => (await chip(page, CLOSE)).opacity).toBe(1);
});

test('opening and closing leaves no name showing, whichever button gets the focus', async ({
  page,
}) => {
  // Without the fade, a name that is to show on focus does so at once.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  await page.locator('pre.mermaid > svg').click();
  await expect(page.locator(CLOSE)).toBeFocused();
  expect((await chip(page, CLOSE)).opacity).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator(ENLARGE)).toBeFocused();
  expect((await chip(page, ENLARGE)).opacity).toBe(0);
  await page.locator(ENLARGE).hover();
  await expect.poll(async () => (await chip(page, ENLARGE)).opacity).toBe(1);
});

for (const [how, target] of [
  ['the diagram', 'pre.mermaid > svg'],
  ['the button', ENLARGE],
] as const) {
  test(`the button is quiet again after a click on ${how} and on Close`, async ({ page }) => {
    await setup(page);
    await page.locator(target).click();
    await page.locator(CLOSE).click();
    await expect(page.locator(ENLARGE)).toBeFocused();
    await pointAway(page);
    await expect
      .poll(() => look(page, ENLARGE))
      .toMatchObject({ background: TRANSPARENT, opacity: 0.45 });
    await expect(page.locator(ENLARGE)).toHaveCSS('outline-style', 'none');
  });
}

for (const key of ['Escape', 'Enter']) {
  test(`the button is solid, with its ring, after Enter opened the dialog and ${key} closed it`, async ({
    page,
  }) => {
    await setup(page);
    // A key first, so that focus() counts as the keyboard's.
    await page.keyboard.press('Shift');
    await page.locator(ENLARGE).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator(CLOSE)).toBeFocused();
    const { background } = await look(page, CLOSE);
    await page.keyboard.press(key);
    await expect(page.locator(ENLARGE)).toBeFocused();
    await expect.poll(() => look(page, ENLARGE)).toMatchObject({ background, opacity: 1 });
    await expect(page.locator(ENLARGE)).toHaveCSS('outline-style', 'solid');
  });
}

test('forced colours draw an edge around the buttons', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'only Chromium emulates forced colours in full');
  await page.emulateMedia({ forcedColors: 'active' });
  await setup(page);
  await pointAway(page);
  for (const selector of ON_PAGE) await opacityOf(page, selector).toBe(1);
  await page.locator(ENLARGE).click();
  for (const selector of BUTTONS) {
    await expect(page.locator(selector)).toHaveCSS('border-top-width', '1px');
    await expect(page.locator(selector)).toHaveCSS('border-top-style', 'solid');
  }
});

test('a page can restyle every control from the root', async ({ page }) => {
  await page.addStyleTag({
    content: `:root {
      --mermaid-lightbox-control-bg: rgb(1, 2, 3);
      --mermaid-lightbox-control-text: rgb(4, 5, 6);
      --mermaid-lightbox-control-radius: 7px;
    }`,
  });
  await setup(page, {}, true);
  const restyled = { background: 'rgb(1, 2, 3)', color: 'rgb(4, 5, 6)', radius: 7 };
  for (const selector of ON_PAGE) {
    await page.locator(selector).hover();
    await expect.poll(() => look(page, selector), selector).toMatchObject(restyled);
  }
  await page.locator(ENLARGE).click();
  for (const selector of [CLOSE, PILL]) {
    expect(await look(page, selector), selector).toMatchObject(restyled);
  }
});

test.describe('icons', () => {
  const ZOOM_IN = '.mermaid-lightbox-zoom-in';
  const ZOOM_OUT = '.mermaid-lightbox-zoom-out';
  // Space around it, as in a template string, which a <pre> would otherwise show.
  const SQUARE = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
      <title>Not the name</title>
      <path d="M2 2h20v20H2z" />
      <circle cx="12" cy="12" r="6" fill="rgb(255, 0, 0)" />
    </svg>
  `;

  const maskOf = (page: Page, selector: string) =>
    page.locator(selector).evaluate((el) => getComputedStyle(el, '::before').maskImage);

  /** Where a button's own icon is, from the middle of the button, and how large. */
  const iconBox = (page: Page, selector: string) =>
    page.locator(selector).evaluate((el) => {
      const button = el.getBoundingClientRect();
      const svg = el.querySelector('svg')!.getBoundingClientRect();
      return {
        width: Math.round(svg.width),
        height: Math.round(svg.height),
        across: Math.round(svg.x + svg.width / 2 - button.x - button.width / 2),
        down: Math.round(svg.y + svg.height / 2 - button.y - button.height / 2),
      };
    });

  test('a page can replace each one from the root, and set their size', async ({ page }) => {
    await setup(page, {}, true);
    await page.locator(ENLARGE).click();
    const icons = {
      enlarge: ENLARGE,
      source: SOURCE,
      close: CLOSE,
      'zoom-in': ZOOM_IN,
      'zoom-out': ZOOM_OUT,
      fit: '.mermaid-lightbox-zoom-fit',
    };
    const before = new Map<string, string>();
    for (const [name, selector] of Object.entries(icons)) {
      before.set(name, await maskOf(page, selector));
      expect(before.get(name), name).toContain('data:image/svg+xml');
    }
    const url = (name: string) =>
      `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='${name}'/%3E`;
    const rules = Object.keys(icons).map(
      (name) => `--mermaid-lightbox-icon-${name}: url("${url(name)}");`,
    );
    await page.addStyleTag({
      content: `:root { --mermaid-lightbox-icon-size: 21px; ${rules.join('')} }`,
    });
    for (const [name, selector] of Object.entries(icons)) {
      const mask = await maskOf(page, selector);
      expect(mask, name).not.toBe(before.get(name));
      expect(mask, name).toContain(`id='${name}'`);
      const width = await page
        .locator(selector)
        .evaluate((el) => getComputedStyle(el, '::before').width);
      expect(width, name).toBe('21px');
    }
  });

  test('markup takes the place of the mask, at its size, and keeps the names', async ({ page }) => {
    await setup(page, {
      icons: { enlarge: SQUARE, source: SQUARE, close: SQUARE },
      placement: 'inside',
    });
    await expect(
      page.getByRole('button', { name: 'Enlarge flowchart', exact: true }),
    ).toBeVisible();
    const toggle = page.getByRole('button', { name: 'Show flowchart source', exact: true });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    // The pointer is on the button, not on an <svg>, which in a diagram has a cursor of its own.
    const cursor = await toggle.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2)!;
      return { onButton: hit === el, cursor: getComputedStyle(hit).cursor };
    });
    expect(cursor).toEqual({ onButton: true, cursor: 'pointer' });
    await page.locator(ENLARGE).click();
    const close = page.getByRole('button', { name: 'Close enlarged diagram', exact: true });
    await expect(close.locator('svg')).toBeVisible();
    for (const [selector, size] of [
      [ENLARGE, 16],
      [SOURCE, 16],
      [CLOSE, 18],
    ] as const) {
      expect(await iconBox(page, selector), selector).toEqual({
        width: size,
        height: size,
        across: 0,
        down: 0,
      });
      const drawn = await page.locator(selector).evaluate((el) => {
        const [svg, circle] = [el.querySelector('svg')!, el.querySelector('circle')!];
        return {
          mask: getComputedStyle(el, '::before').display,
          inButtonColour: getComputedStyle(svg).stroke === getComputedStyle(el).color,
          ownColour: getComputedStyle(circle).fill,
        };
      });
      expect(drawn, selector).toEqual({
        mask: 'none',
        inButtonColour: true,
        ownColour: 'rgb(255, 0, 0)',
      });
    }
    await close.click();
    await expect(page.locator(ENLARGE)).toBeFocused();
  });

  test('a zoom button with nothing to do dims its own icon too', async ({ page }) => {
    await enhanceWithZoom(page, { max: 1, icons: { zoomIn: SQUARE, zoomOut: SQUARE } });
    await addDiagrams(page, [FLOWCHART]);
    await page.locator(ENLARGE).click();
    const zoomIn = page.getByRole('button', { name: 'Zoom in', exact: true });
    const zoomOut = page.getByRole('button', { name: 'Zoom out', exact: true });
    const opacity = (selector: string) =>
      page
        .locator(`${selector} > .mermaid-lightbox-icon`)
        .evaluate((el) => getComputedStyle(el).opacity);
    await expect(zoomIn).toHaveAttribute('aria-disabled', 'true');
    expect(await opacity(ZOOM_IN)).toBe('0.32');
    expect(await iconBox(page, ZOOM_IN)).toEqual({ width: 18, height: 18, across: 0, down: 0 });
    await zoomOut.click();
    await expect(zoomIn).not.toHaveAttribute('aria-disabled');
    expect(await opacity(ZOOM_IN)).toBe('1');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`markup shows in forced colours: ${colorScheme}`, async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chromium emulates forced colours in full');
      await page.emulateMedia({ forcedColors: 'active', colorScheme });
      await enhanceWithZoom(page, { icons: { zoomOut: SQUARE } }, { icons: { close: SQUARE } });
      await addDiagrams(page, [FLOWCHART]);
      await page.locator(ENLARGE).click();
      for (const [selector, painted] of [
        [CLOSE, CLOSE],
        // The pill paints what is behind its buttons.
        [ZOOM_OUT, PILL],
      ] as const) {
        const { background } = await look(page, painted);
        const stroke = await page
          .locator(`${selector} svg`)
          .evaluate((el) => getComputedStyle(el).stroke);
        // Without the alpha: the pill lets a little of what is behind it through.
        const channels = (colour: string) => colour.match(/[\d.]+/g)!.slice(0, 3);
        expect(channels(stroke), selector).not.toEqual(channels(background));
      }
    });
  }
});
