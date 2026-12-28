import type { Locator, Page } from '@playwright/test';
import { neutral } from '@merfolk-js/astro-mermaid-kit/palettes';
import {
  PULSE,
  collectErrors,
  distance,
  expect,
  expectDiagramsRendered,
  freeze,
  pulseCentres,
  rgb,
  setMode,
  test,
} from './helpers.js';

// The one spec the Firefox and WebKit projects run, on a Shiki and an Expressive Code fixture;
// the Chromium projects run it too, with everything else. It covers what a browser can get
// wrong on its own: drawing, the redraw on a mode change, the dialog, the icons (CSS masks) and
// where the stylesheet puts the caption, and the motion the `motion` option draws (SMIL).

/** The size of a button's `::before` icon and the image that draws it, a mask or a background. */
function icon(button: Locator) {
  return button.evaluate((element) => {
    const before = getComputedStyle(element, '::before');
    const image = ['mask-image', '-webkit-mask-image', 'background-image']
      .map((property) => before.getPropertyValue(property))
      .find((value) => value !== '' && value !== 'none');
    return {
      width: Number.parseFloat(before.width),
      height: Number.parseFloat(before.height),
      image: image ?? 'none',
    };
  });
}

async function expectIcon(button: Locator, size: number) {
  await expect(button).toBeVisible();
  const box = await button.boundingBox();
  expect(box!.width).toBeGreaterThan(0);
  expect(box!.height).toBeGreaterThan(0);
  const drawn = await icon(button);
  expect(drawn).toMatchObject({ width: size, height: size });
  expect(drawn.image).toMatch(/^url\(/);
}

test('a diagram draws without a console error', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  expect(errors).toEqual([]);
});

test('a mode change redraws the diagram in the other palette', async ({ page, fixture }) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  const node = page.locator('pre.mermaid > svg g.node rect').first();
  await expect(node).toHaveCSS('fill', rgb(neutral.light.node));
  await setMode(page, fixture, 'dark');
  await expect(node).toHaveCSS('fill', rgb(neutral.dark.node));
});

test('with the motion option, two pulses travel an animate edge half a lap apart', async ({
  page,
  fixture,
}) => {
  test.skip(!fixture.motion, 'this fixture leaves motion off');
  const errors = collectErrors(page);
  await page.goto('/motion/');
  await expectDiagramsRendered(page);
  const svg = page.locator('pre.mermaid > svg');
  const motion = `g.edge[data-id="e5"] > ${PULSE} > animateMotion`;
  await expect(svg.locator(PULSE)).toHaveCount(4);

  // The second pulse has no `begin` to start it late: its `keyPoints` start half way along.
  await freeze(svg, motion, 0.25);
  const [firstEarly, secondEarly] = await pulseCentres(svg, 'e5');
  await freeze(svg, motion, 0.75);
  const [firstLate, secondLate] = await pulseCentres(svg, 'e5');
  expect(distance(firstEarly!, firstLate!)).toBeGreaterThan(10);
  expect(distance(firstEarly!, secondLate!)).toBeLessThan(1);
  expect(distance(secondEarly!, firstLate!)).toBeLessThan(1);
  expect(errors).toEqual([]);
});

test('Enlarge opens the dialog, its close button closes it, and the icons are drawn', async ({
  page,
}) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  const figure = page.locator('.mermaid-figure').first();
  const enlarge = figure.locator('.mermaid-enlarge');
  // 1rem icons in the figure's buttons, 1.125rem in the dialog's.
  await expectIcon(enlarge, 16);
  await expectIcon(figure.locator('.mermaid-source-toggle'), 16);

  await enlarge.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('svg').first()).toBeVisible();
  const close = dialog.locator('.mermaid-lightbox-close');
  await expectIcon(close, 18);

  await close.click();
  await expect(dialog).toBeHidden();
});

test('the caption sits centred, 0.5rem under the diagram and below the figure', async ({
  page,
}) => {
  await page.goto('/flowchart/');
  await expectDiagramsRendered(page);
  const figure = page.locator('.mermaid-figure').first();
  await expect(figure).toHaveCSS('padding-bottom', '0px');
  const boxes = await figure.evaluate((element) => {
    const box = (target: Element) => {
      const { top, bottom, left, right } = target.getBoundingClientRect();
      return { top, bottom, centre: (left + right) / 2 };
    };
    const caption = element.nextElementSibling!;
    return {
      matches: caption.matches('p.mermaid-caption'),
      textAlign: getComputedStyle(caption).textAlign,
      figure: box(element),
      diagram: box(element.querySelector('pre.mermaid')!),
      caption: box(caption),
    };
  });
  expect(boxes).toMatchObject({ matches: true, textAlign: 'center' });
  expect(Math.round(boxes.caption.top - boxes.diagram.bottom)).toBe(8);
  expect(boxes.caption.top).toBeGreaterThanOrEqual(boxes.figure.bottom);
  expect(Math.abs(boxes.caption.centre - boxes.figure.centre)).toBeLessThanOrEqual(1);
});

test('a figure is styled by whether it has a caption and Enlarge', async ({ page }) => {
  await page.goto('/component/');
  await expectDiagramsRendered(page);
  const look = () =>
    page.evaluate(() => {
      const style = (selector: string) => getComputedStyle(document.querySelector(selector)!);
      const gap = (figure: Element) =>
        Math.round(
          figure.nextElementSibling!.getBoundingClientRect().top -
            figure.querySelector('pre.mermaid')!.getBoundingClientRect().bottom,
        );
      return {
        captioned: {
          paddingBottom: style('#flowchart .mermaid-figure').paddingBottom,
          cursor: style('#flowchart pre.mermaid').cursor,
          sourceMarginBottom: style('#flowchart .mermaid-source').marginBottom,
          captionGap: gap(document.querySelector('#flowchart .mermaid-figure')!),
        },
        noCaption: {
          paddingBottom: style('#no-caption .mermaid-figure').paddingBottom,
          sourceMarginBottom: style('#no-caption .mermaid-source').marginBottom,
        },
        noLightbox: { cursor: style('#no-lightbox pre.mermaid').cursor },
      };
    });

  expect(await look()).toEqual({
    captioned: {
      paddingBottom: '0px',
      cursor: 'zoom-in',
      sourceMarginBottom: '8px',
      captionGap: 8,
    },
    // mermaid-lightbox's gutter, 2.5rem, stays under a figure with no caption.
    noCaption: { paddingBottom: '40px', sourceMarginBottom: '0px' },
    noLightbox: { cursor: 'auto' },
  });
});

/** When the diagram is drawn: well after the page's `load` event, or as soon as it can be. */
type Timing = 'after' | 'around';

/**
 * Opens the flowchart page at a heading below its diagram, on a page long enough to scroll, and
 * draws the diagram once the page is there and `beforeDrawing` is done.
 *
 * `overflow-anchor: none` turns the browser's own scroll anchoring off: Firefox applies it only
 * some of the time after a load, and with it a run without the kit's correction could pass.
 */
async function openAtHeading(page: Page, timing: Timing, beforeDrawing?: () => Promise<void>) {
  let draw!: () => void;
  const drawing = new Promise<void>((resolve) => (draw = resolve));
  let held = 0;
  await page.route('**/flowchart/', async (route) => {
    const response = await route.fetch();
    let body = (await response.text())
      .replace(
        '</head>',
        `<style>
          * { overflow-anchor: none; }
          #below { scroll-margin-top: 80px; }
          .tall { height: 3000px; }
        </style></head>`,
      )
      .replace('</main>', '<h2 id="below">Below</h2><div class="tall"></div></main>');
    if (timing === 'after') {
      // Firefox and WebKit hold `load` back for imports that began before it, so to draw after it
      // the kit's own script (Astro's `page` script) has to start after it.
      body = body.replace(
        /<script type="module" src="([^"]*\/page\.[^"]*)"><\/script>/,
        (_, src) =>
          `<script>addEventListener('load', () => setTimeout(() => import('${src}'), 100));</script>`,
      );
    }
    await route.fulfill({ response, body });
  });
  // Mermaid's chunks wait too, as on a slow connection.
  await page.route(/\/dist\.[^/]*\.js$/, async (route) => {
    held++;
    await drawing;
    await route.continue();
  });
  await page.goto('/flowchart/#below', { waitUntil: timing === 'after' ? 'load' : 'commit' });
  // Firefox and WebKit wait for Mermaid before `load`, so with `around` this starts before the
  // whole page has arrived.
  await page.locator('#below').waitFor();
  const top = () =>
    page.evaluate(() => document.getElementById('below')!.getBoundingClientRect().top);
  const landing = await page.evaluate(
    () =>
      80 + (Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0),
  );
  /** How far the heading is from where a link to it lands, to the pixel. */
  const missedBy = async () => Math.round((await top()) - landing);
  await expect.poll(async () => Math.abs(await missedBy())).toBeLessThanOrEqual(1);
  await expect.poll(() => held, 'the drawing was held back').toBeGreaterThan(0);
  // From here on, a correction that follows the page's own scroll behaviour would be animated.
  await page.evaluate(() => (document.documentElement.style.scrollBehavior = 'smooth'));
  const height = () => page.locator('pre.mermaid').evaluate((pre) => pre.clientHeight);
  const source = await height();
  await expect(page.locator('pre.mermaid > svg')).toHaveCount(0);
  await beforeDrawing?.();
  draw();
  await expectDiagramsRendered(page);
  // Without a change of height there is nothing to correct.
  expect(Math.abs((await height()) - source)).toBeGreaterThan(20);
  return missedBy;
}

for (const timing of ['after', 'around'] as const) {
  test(`a page opened at a heading stays there when a diagram is drawn ${timing} its load`, async ({
    page,
  }) => {
    const missedBy = await openAtHeading(page, timing);
    await expect.poll(async () => Math.abs(await missedBy())).toBeLessThanOrEqual(1);

    // Only the first drawing is corrected. Not `setMode`: clicking the toggle scrolls to it.
    await page.evaluate(() => {
      scrollBy({ top: 200, behavior: 'instant' });
      document.documentElement.dataset.theme = 'dark';
    });
    await expect(page.locator('pre.mermaid > svg g.node rect').first()).toHaveCSS(
      'fill',
      rgb(neutral.dark.node),
    );
    expect(Math.abs((await missedBy()) + 200)).toBeLessThanOrEqual(1);
  });
}

test('drawing a diagram does not scroll a page the reader has scrolled', async ({ page }) => {
  let scrolledTo = 0;
  await openAtHeading(page, 'after', async () => {
    const landed = await page.evaluate(() => scrollY);
    await page.mouse.move(640, 400);
    await page.mouse.wheel(0, 40);
    // The wheel scrolls smoothly in some browsers: wait until it has stopped.
    await expect
      .poll(async () => {
        const last = scrolledTo;
        scrolledTo = await page.evaluate(() => scrollY);
        return scrolledTo !== landed && scrolledTo === last;
      })
      .toBe(true);
  });
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => scrollY)).toBe(scrolledTo);
});
