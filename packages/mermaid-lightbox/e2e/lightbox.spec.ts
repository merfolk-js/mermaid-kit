import {
  FLOWCHART,
  WIDE_FLOWCHART,
  addDiagrams,
  dialog,
  enhance,
  expect,
  expectCleanCopy,
  openHarness,
  test,
} from './helpers';

test.beforeEach(async ({ page, mermaidMajor }) => {
  await openHarness(page, mermaidMajor);
});

test.describe('opening and closing', () => {
  test.beforeEach(async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page);
  });

  test('opens a modal dialog named after the diagram, from a labelled button', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Enlarge flowchart' });
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Enlarged flowchart' })).toBeVisible();
    expect(await dialog(page).evaluate((el) => el.matches(':modal'))).toBe(true);
    await expectCleanCopy(page);
  });

  test('keeps focus inside the dialog and returns it to the button on Escape', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Enlarge flowchart' });
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    const focusInside = () =>
      dialog(page).evaluate(
        (el) => el === document.activeElement || el.contains(document.activeElement),
      );
    expect(await focusInside()).toBe(true);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    expect(await focusInside()).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    await expect(button).toBeFocused();
    await expect(page.locator('.mermaid-lightbox-inner svg')).toHaveCount(0);
  });

  test('closes from the close button and from the backdrop', async ({ page }) => {
    const button = page.getByRole('button', { name: 'Enlarge flowchart' });
    await button.click();
    await page.getByRole('button', { name: 'Close enlarged diagram' }).click();
    await expect(dialog(page)).toBeHidden();

    await button.click();
    await page.locator('.mermaid-lightbox-panel').click({ position: { x: 4, y: 4 } });
    await expect(dialog(page)).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog(page)).toBeHidden();
  });

  test('opens when the diagram is clicked', async ({ page }) => {
    await page.locator('pre.mermaid svg').click({ position: { x: 3, y: 3 } });
    await expect(dialog(page)).toBeVisible();
  });

  test('shows the diagram again when reopened straight after closing', async ({ page }) => {
    // The `close` event is asynchronous, so it can arrive after the reopen.
    await page.evaluate(() => {
      const button = document.querySelector<HTMLElement>('.mermaid-enlarge')!;
      const lightbox = document.querySelector<HTMLDialogElement>('dialog.mermaid-lightbox')!;
      button.click();
      lightbox.close();
      button.click();
    });
    await page.waitForTimeout(100);
    await expect(dialog(page)).toBeVisible();
    await expect(page.locator('.mermaid-lightbox-inner svg')).toHaveCount(1);
    await expectCleanCopy(page);
  });

  test('stops the page scrolling behind the dialog', async ({ page }) => {
    const overflow = () =>
      page.evaluate(() => getComputedStyle(document.documentElement).overflowY);
    expect(await overflow()).toBe('visible');
    await page.locator('.mermaid-enlarge').click();
    expect(await overflow()).toBe('hidden');
    await page.keyboard.press('Escape');
    await expect(dialog(page)).toBeHidden();
    expect(await overflow()).toBe('visible');
  });

  test('closes on an event named in closeOn', async ({ page }) => {
    await page.evaluate(() =>
      (window as unknown as { lightbox: { destroy(): void } }).lightbox.destroy(),
    );
    await enhance(page, { closeOn: ['theme-change'] });
    await page.locator('.mermaid-enlarge').click();
    await expect(dialog(page)).toBeVisible();
    await page.evaluate(() => document.dispatchEvent(new CustomEvent('theme-change')));
    await expect(dialog(page)).toBeHidden();
  });
});

test.describe('the enlarged copy', () => {
  test('looks like the original: ID-scoped styles and arrowheads still apply', async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    const styles = await page.evaluate(() => {
      const read = (root: Element) => {
        const node = getComputedStyle(root.querySelector('.node :is(rect, polygon, path)')!);
        const edge = root.querySelector<SVGPathElement>('.edgePaths path, path.flowchart-link')!;
        const edgeStyle = getComputedStyle(edge);
        return {
          nodeFill: node.fill,
          nodeStroke: node.stroke,
          edgeStroke: edgeStyle.stroke,
          // Mermaid 13 draws an arrowhead as its own `path.marker`, not as a `marker-end`.
          hasArrowhead: edgeStyle.markerEnd !== 'none' || !!root.querySelector('path.marker'),
          font: getComputedStyle(root).fontFamily,
        };
      };
      return {
        original: read(document.querySelector('pre.mermaid svg')!),
        copy: read(document.querySelector('.mermaid-lightbox-inner svg')!),
      };
    });
    expect(styles.copy).toEqual(styles.original);
    expect(styles.original.hasArrowhead).toBe(true);
    // Mermaid's own style, not a browser default.
    expect(styles.original.nodeFill).not.toBe('rgb(0, 0, 0)');
  });

  for (const [how, selector] of [
    ['the diagram', 'pre.mermaid svg'],
    ['the Enlarge button', '.mermaid-enlarge'],
  ] as const) {
    test(`a click on ${how} focuses the close button without showing it as the keyboard's`, async ({
      page,
    }) => {
      await addDiagrams(page, ['flowchart LR\n  A --> B']);
      await enhance(page);
      // What a page's own tooltip would go by.
      await page.evaluate(() => {
        document.addEventListener(
          'focus',
          ({ target }) => {
            const el = target as Element;
            if (el.matches('.mermaid-lightbox-close:focus-visible')) el.id = 'flashed';
          },
          true,
        );
      });
      const close = page.locator('.mermaid-lightbox-close');
      await page.locator(selector).first().click();
      await expect(close).toBeFocused();
      expect(await close.evaluate((el) => [el.matches(':focus-visible'), el.id])).toEqual([
        false,
        '',
      ]);
    });
  }

  for (const where of ['above', 'below'] as const) {
    test(`a click in the space ${where} the diagram opens it`, async ({ page }) => {
      await addDiagrams(page, ['flowchart LR\n  A --> B']);
      await enhance(page);
      const figure = page.locator('.mermaid-figure');
      const { width, height } = (await figure.boundingBox())!;
      const position = { x: width / 3, y: where === 'above' ? 8 : height - 8 };
      await expect(figure).toHaveCSS('cursor', 'zoom-in');
      await figure.click({ position });
      await expect(dialog(page)).toBeVisible();
    });
  }

  test('selecting the source and letting go beside it does not open the diagram', async ({
    page,
  }) => {
    await addDiagrams(
      page,
      ['flowchart LR\n  A --> B'],
      `<div class="mermaid-figure"><pre class="mermaid"></pre>
        <div class="mermaid-source"><pre>flowchart LR</pre></div></div>`,
    );
    await enhance(page);
    const source = page.locator('.mermaid-source');
    if (!(await source.isVisible())) await page.locator('.mermaid-source-toggle').click();
    await expect(source).toHaveCSS('cursor', 'auto');
    const box = (await source.locator('pre').first().boundingBox())!;
    await page.mouse.move(box.x + 60, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 5, box.y - 5, { steps: 5 });
    await page.mouse.move(box.x + 5, box.y - 12, { steps: 3 });
    await page.mouse.up();
    expect(await page.evaluate(() => String(getSelection()))).not.toBe('');
    await expect(dialog(page)).toBeHidden();
  });

  test('Enter on the Enlarge button shows where the focus went', async ({ page }) => {
    await addDiagrams(page, ['flowchart LR\n  A --> B']);
    await enhance(page);
    await page.locator('.mermaid-enlarge').focus();
    await page.keyboard.press('Enter');
    const close = page.locator('.mermaid-lightbox-close');
    await expect(close).toBeFocused();
    expect(await close.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
  });

  test('enlarges a small diagram to labels of 20px, not to the size of the screen', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await addDiagrams(page, ['flowchart LR\n  A --> B']);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    const sizes = await page.evaluate(() => {
      const original = document.querySelector('pre.mermaid svg')!;
      const copy = document.querySelector('.mermaid-lightbox-inner svg')!;
      const [, , width] = original.getAttribute('viewBox')!.split(' ').map(Number);
      return {
        natural: width!,
        original: original.getBoundingClientRect().width,
        copy: copy.getBoundingClientRect(),
      };
    });
    expect(sizes.copy.width).toBeGreaterThan(sizes.original);
    expect(sizes.copy.width).toBeCloseTo(sizes.natural * 1.25, 0);
    expect(sizes.copy.left).toBeGreaterThanOrEqual(0);
    expect(sizes.copy.right).toBeLessThanOrEqual(1600);
    expect(sizes.copy.bottom).toBeLessThanOrEqual(1000);
  });

  test('shrinks a diagram that is a little too big, so it fits without scrolling', async ({
    page,
  }) => {
    await addDiagrams(page, [WIDE_FLOWCHART.replace('LR', 'TD')]);
    await enhance(page);
    const natural = await page
      .locator('pre.mermaid > svg')
      .evaluate((svg) => Number(svg.getAttribute('viewBox')!.split(' ')[3]));
    // Room for the diagram at about 0.85 of its natural height.
    await page.setViewportSize({ width: 1280, height: Math.round(natural * 0.85) + 110 });
    await page.locator('.mermaid-enlarge').click();
    const measured = await page.locator('.mermaid-lightbox-inner').evaluate((el) => ({
      x: el.scrollWidth - el.clientWidth,
      y: el.scrollHeight - el.clientHeight,
      height: el.querySelector('svg')!.getBoundingClientRect().height,
    }));
    expect(measured.x).toBeLessThanOrEqual(1);
    expect(measured.y).toBeLessThanOrEqual(1);
    expect(measured.height).toBeLessThan(natural);
    expect(measured.height).toBeGreaterThan(natural * 0.75);
  });

  test('keeps the close button clear of the diagram, evenly spaced from the corner', async ({
    page,
    mermaidMajor,
  }) => {
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await openHarness(page, mermaidMajor);
      await addDiagrams(page, [WIDE_FLOWCHART]);
      await enhance(page);
      await page.locator('.mermaid-enlarge').click();
      const box = await page.evaluate(() => {
        const rect = (selector: string) =>
          document.querySelector(selector)!.getBoundingClientRect();
        const panel = rect('.mermaid-lightbox-panel');
        const close = rect('.mermaid-lightbox-close');
        return {
          top: close.top - panel.top,
          right: panel.right - close.right,
          closeBottom: close.bottom,
          diagramTop: rect('.mermaid-lightbox-inner').top,
        };
      });
      expect(box.right).toBeCloseTo(box.top, 0);
      expect(box.diagramTop).toBeGreaterThanOrEqual(box.closeBottom);
    }
  });

  test('resizes with the window', async ({ page }) => {
    await page.setViewportSize({ width: 1600, height: 1000 });
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    const width = () =>
      page
        .locator('.mermaid-lightbox-inner svg')
        .evaluate((el) => el.getBoundingClientRect().width);
    const before = await width();
    await page.setViewportSize({ width: 700, height: 1000 });
    await expect.poll(width).toBeLessThan(before);
    expect(await width()).toBeLessThanOrEqual(700);
  });

  test('on a phone, fills the screen and scrolls a wide diagram at a readable size', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await addDiagrams(page, [WIDE_FLOWCHART]);
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    const measured = await page.evaluate(() => {
      const panel = document.querySelector('.mermaid-lightbox-panel')!.getBoundingClientRect();
      const inner = document.querySelector('.mermaid-lightbox-inner')!;
      const copy = inner.querySelector('svg')!;
      const [, , natural] = copy.getAttribute('viewBox')!.split(' ').map(Number);
      return {
        panel: { width: panel.width, height: panel.height },
        overflow: inner.scrollWidth - inner.clientWidth,
        scrollLeft: inner.scrollLeft,
        scale: copy.getBoundingClientRect().width / natural!,
      };
    });
    expect(measured.panel).toEqual({ width: 390, height: 800 });
    expect(measured.overflow).toBeGreaterThan(100);
    expect(measured.scrollLeft).toBe(0);
    expect(measured.scale).toBeCloseTo(0.75, 2);
  });
});

test.describe('finding diagrams', () => {
  test('works when called before Mermaid has drawn anything', async ({ page }) => {
    await enhance(page);
    await expect(page.locator('.mermaid-enlarge')).toHaveCount(0);
    await addDiagrams(page, [FLOWCHART, 'pie\n  "a" : 1\n  "b" : 2']);
    await expect(page.getByRole('button', { name: 'Enlarge flowchart' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Enlarge pie chart' })).toBeVisible();
    await expect(page.locator('.mermaid-figure')).toHaveCount(2);
  });

  test('offers a diagram only once Mermaid has finished drawing it', async ({ page }) => {
    await enhance(page);
    // Watch every change Mermaid makes while it draws, and note any moment the
    // button was on offer for an SVG that had no size yet.
    await page.evaluate(() => {
      const early: string[] = [];
      (window as unknown as { early: string[] }).early = early;
      new MutationObserver(() => {
        for (const figure of document.querySelectorAll('[data-mermaid-lightbox-ready]')) {
          const svg = figure.querySelector('svg');
          if (!svg?.getAttribute('viewBox')) early.push(figure.innerHTML.slice(0, 80));
        }
        // A click on a diagram that is still being drawn must not open it.
        const drawing = document.querySelector<SVGElement>('pre.mermaid div[id^="d"] > svg');
        if (drawing) {
          drawing.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          if (document.querySelector('dialog[open]')) early.push('opened while drawing');
        }
      }).observe(document.getElementById('main')!, {
        childList: true,
        subtree: true,
        attributes: true,
      });
    });
    await addDiagrams(page, [WIDE_FLOWCHART, FLOWCHART, 'sequenceDiagram\n  A->>B: hello']);
    await expect(page.locator('.mermaid-enlarge')).toHaveCount(3);
    expect(await page.evaluate(() => (window as unknown as { early: string[] }).early)).toEqual([]);
  });

  test('puts the button back when a re-render removes it', async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page);
    await page.evaluate(() => {
      // What a framework does when it re-renders a list of diagrams.
      const main = document.getElementById('main')!;
      main.innerHTML = main.innerHTML.replace(/<button[^>]*><\/button>/, '');
    });
    await expect(page.locator('.mermaid-enlarge')).toHaveCount(1);
    await page.locator('.mermaid-enlarge').click();
    await expect(dialog(page)).toBeVisible();
    await expectCleanCopy(page);
  });

  test("with placement 'inside', survives Mermaid redrawing the diagram", async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    await enhance(page, { placement: 'inside' });
    await expect(page.locator('pre.mermaid > .mermaid-enlarge')).toHaveCount(1);
    await expect(page.locator('.mermaid-figure')).toHaveCount(0);
    await page.evaluate(async () => {
      const pre = document.querySelector('pre.mermaid')!;
      pre.removeAttribute('data-processed');
      pre.textContent = 'sequenceDiagram\n  A->>B: hello';
      await (window as unknown as { mermaid: { run(o: object): Promise<void> } }).mermaid.run({
        nodes: [pre],
      });
    });
    const button = page.getByRole('button', { name: 'Enlarge sequence diagram' });
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Enlarged sequence diagram' })).toBeVisible();
    await expect(page.locator('.mermaid-lightbox-inner .mermaid-enlarge')).toHaveCount(0);
    await expectCleanCopy(page);
  });

  test('uses a figure and button that are already in the page', async ({ page }) => {
    await enhance(page, { selector: 'pre.mermaid' });
    await page.evaluate(() => {
      document.getElementById('main')!.innerHTML = `<div class="mermaid-figure">
        <pre class="mermaid">flowchart LR\n  A --> B</pre>
        <button type="button" class="mermaid-enlarge" aria-haspopup="dialog" data-label="topology map" aria-label="Enlarge topology map"></button>
      </div>`;
    });
    const button = page.locator('.mermaid-enlarge');
    // Nothing to enlarge yet, so the button is hidden.
    await expect(button).toBeHidden();
    await page.evaluate(() =>
      (window as unknown as { mermaid: { run(): Promise<void> } }).mermaid.run(),
    );
    await expect(button).toBeVisible();
    await expect(button).toHaveCount(1);
    await expect(page.locator('.mermaid-figure')).toHaveCount(1);
    await button.click();
    await expect(page.getByRole('dialog', { name: 'Enlarged topology map' })).toBeVisible();
  });

  test('destroy() puts the page back as it was', async ({ page }) => {
    await addDiagrams(page, [FLOWCHART]);
    const before = await page.locator('#main').innerHTML();
    await enhance(page);
    await page.locator('.mermaid-enlarge').click();
    await page.evaluate(() =>
      (window as unknown as { lightbox: { destroy(): void } }).lightbox.destroy(),
    );
    await expect(page.locator('dialog')).toHaveCount(0);
    expect(await page.locator('#main').innerHTML()).toBe(before);
    await page.locator('pre.mermaid svg').click({ position: { x: 3, y: 3 } });
    await expect(page.locator('dialog')).toHaveCount(0);
  });
});
