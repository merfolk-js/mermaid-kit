import { cloneForLightbox } from './clone';
import { diagramLabel } from './labels';
import { type LightboxPanel, type LightboxZoom, createLightbox, isPointerClick } from './lightbox';
import { ICON_CLASS, type LightboxIcons, nameButton, setAttribute, setIcon } from './name';
import { MAX_SCALE, MIN_SCALE, OPEN_SCALE, naturalSize } from './scale';

/** The accessible names `enhanceMermaid()` gives its buttons and dialog. */
export interface EnhanceText {
  /** Accessible name of the dialog, given the diagram's label. */
  enlarged: (label: string) => string;
  /** Accessible name of the dialog's close button. */
  close: string;
  /** Accessible name of a diagram's Enlarge button, given the diagram's label. */
  enlarge: (label: string) => string;
  /** Accessible name of a diagram's source button, given the diagram's label. */
  source: (label: string) => string;
}

/** SVG markup for the icons of the buttons `enhanceMermaid()` adds. */
export interface EnhanceIcons extends LightboxIcons {
  /** The buttons that show a diagram's source. */
  source?: string;
}

/** What `enhanceMermaid()` takes. */
export interface EnhanceOptions {
  /**
   * Selects the elements Mermaid renders diagrams into.
   * @default '.mermaid'
   */
  selector?: string;
  /**
   * Where to look for diagrams.
   * @default document
   */
  root?: Document | Element;
  /**
   * Where a created Enlarge button goes. `'wrap'` puts the diagram and the
   * button in a new `.mermaid-figure` element. `'inside'` adds the button to
   * the diagram's own element and moves nothing, which is safer where a
   * framework owns the diagram's place in the page.
   * @default 'wrap'
   */
  placement?: 'wrap' | 'inside';
  /**
   * Names of events on `document` that close the dialog, such as a theme
   * change after which the copy would show the old colours.
   */
  closeOn?: readonly string[];
  /**
   * Open the dialog when the diagram itself is clicked, except on a link.
   * @default true
   */
  openOnDiagramClick?: boolean;
  /**
   * Watch for diagrams that are drawn, redrawn or replaced later, and for
   * buttons a framework removes when it re-renders.
   * @default true
   */
  observe?: boolean;
  /**
   * Smallest scale a diagram is shown at; one that needs to be smaller to fit
   * scrolls instead.
   * @default 0.75
   */
  minScale?: number;
  /**
   * Largest scale a diagram opens at, however much space there is. Mermaid
   * draws labels at 16px, so the default opens them at up to 20px. Give it
   * `maxScale`'s value to fill the space instead.
   * @default 1.25
   */
  openScale?: number;
  /**
   * Largest scale a diagram is fitted to the space at: when it opens, up to
   * `openScale`, and with zoom's Fit button.
   * @default 2
   */
  maxScale?: number;
  /**
   * Give each diagram a button that shows its Mermaid source under it. A
   * `data-mermaid-source="off"` or `"on"` attribute on a diagram or any
   * ancestor overrides this for the diagrams inside it. The source is the text
   * the element held before Mermaid drew it, or the diagram's
   * `data-mermaid-source-text` attribute; a diagram with neither gets no
   * button. A `.mermaid-source` element already in the diagram's figure, or
   * right after it, is shown instead of the text.
   * @default true
   */
  source?: boolean;
  /** Extra diagram labels, keyed by the SVG's exact `aria-roledescription`. */
  labels?: Record<string, string>;
  /** Replacement text for accessible names, for example to translate them. */
  text?: Partial<EnhanceText>;
  /**
   * Show the buttons' names in the browser's own tooltips, from `title`.
   * `false` adds none, for a page that shows its own: the buttons keep their
   * `aria-label`. `zoom()` and `sourcePanel()` have their own option.
   * @default true
   */
  tooltips?: boolean;
  /**
   * SVG markup to use for the buttons' icons, in place of the
   * library's own. It goes into the page as it is, so it must be markup you
   * trust, never user input. An icon that is missing or empty stays as it was.
   * A button that came with the page keeps its own. `zoom()` and
   * `sourcePanel()` have their own option.
   */
  icons?: EnhanceIcons;
  /** Lets the dialog zoom: `zoom()` from the `/zoom` entry. */
  zoom?: LightboxZoom;
  /**
   * Lets the dialog show a diagram's source: `sourcePanel()` from the `/source`
   * entry. `source: false` doesn't turn it off, so a page can have the source
   * only there; `data-mermaid-source="off"` does.
   */
  sourcePanel?: LightboxPanel;
}

/** What `enhanceMermaid()` returns. */
export interface LightboxHandle {
  /** The dialog element, for styling or tests. */
  readonly dialog: HTMLDialogElement;
  /** Look for diagrams again. Only needed with `observe: false`. */
  refresh(): void;
  /** Open the dialog for a diagram element that matches `selector`. */
  open(diagram: Element): void;
  /** Close the dialog, if it is open. */
  close(): void;
  /** Remove the dialog and everything this call added to the page. */
  destroy(): void;
}

const FIGURE_CLASS = 'mermaid-figure';
const HOST_CLASS = 'mermaid-lightbox-host';
const CLICKABLE_CLASS = 'mermaid-lightbox-clickable';
const BUTTON_CLASS = 'mermaid-enlarge';
const TOGGLE_CLASS = 'mermaid-source-toggle';
const SOURCE_CLASS = 'mermaid-source';
/** Turns the source button on or off for a diagram or everything inside an element. */
const SOURCE_ATTR = 'data-mermaid-source';
/** A diagram's source, for a page where Mermaid drew before this library could read it. */
const SOURCE_TEXT_ATTR = 'data-mermaid-source-text';
/** Set on a figure once its diagram is drawn; the stylesheet hides the button without it. */
const READY = 'data-mermaid-lightbox-ready';
/** Marks the elements this library created, so `destroy()` removes only those. */
const CREATED = 'data-mermaid-lightbox-created';
/** How long a scan waits for an animation frame before it runs anyway, as in a hidden tab. */
const HIDDEN_TAB_DELAY = 100;

/**
 * The call that looks after each figure. Two calls can find the same diagram;
 * the first to give it a button keeps it until that call is destroyed, so one
 * click opens one dialog and neither undoes what the other set up.
 */
const keepers = new WeakMap<Element, { live: boolean }>();

const DEFAULT_TEXT: EnhanceText = {
  enlarge: (label) => `Enlarge ${label}`,
  enlarged: (label) => `Enlarged ${label}`,
  close: 'Close enlarged diagram',
  source: (label) => `Show ${label} source`,
};

/** Source text as Mermaid reads it: no blank lines around it, no shared indentation. */
function dedent(text: string) {
  const lines = text
    .trimEnd()
    .replace(/^\s*\n/, '')
    .split('\n');
  const indent = Math.min(...lines.filter((line) => line.trim()).map((line) => line.search(/\S/)));
  return lines.map((line) => line.slice(indent)).join('\n');
}

/**
 * Give every rendered Mermaid diagram an Enlarge button that opens it in a
 * modal dialog. Call it once, after or before `mermaid.run()`.
 *
 * A diagram that already sits in a `.mermaid-figure` with a `.mermaid-enlarge`
 * button keeps that markup; the button's `data-label` names the diagram.
 */
export function enhanceMermaid(options: EnhanceOptions = {}): LightboxHandle {
  const {
    selector = '.mermaid',
    root = document,
    placement = 'wrap',
    closeOn = [],
    openOnDiagramClick = true,
    observe = true,
    minScale = MIN_SCALE,
    openScale = OPEN_SCALE,
    maxScale = MAX_SCALE,
    source = true,
    labels = {},
    tooltips = true,
    icons = {},
    zoom,
    sourcePanel,
  } = options;
  const text = { ...DEFAULT_TEXT, ...options.text };
  const doc = root.nodeType === Node.DOCUMENT_NODE ? (root as Document) : root.ownerDocument!;
  const me = { live: true };
  /** Whether another call looks after a figure. */
  const taken = (figure: Element | null) => {
    const keeper = figure && keepers.get(figure);
    return !!keeper && keeper !== me && keeper.live;
  };
  /** The elements this call created: the ones it may move or remove. */
  const made = new WeakSet<Element>();
  const mark = <T extends Element>(element: T) => {
    element.setAttribute(CREATED, '');
    made.add(element);
    return element;
  };
  const lightbox = createLightbox(
    doc,
    closeOn,
    text.close,
    tooltips,
    icons.close,
    zoom,
    sourcePanel,
  );

  /**
   * The first SVG in a diagram's element, finished or not. With `placement:
   * 'inside'` the element also holds the buttons, and their icons don't count.
   */
  const drawingIn = (diagram: Element) =>
    [...diagram.querySelectorAll('svg')].find((svg) => !svg.closest(`.${ICON_CLASS}`));

  /**
   * A diagram's SVG, once Mermaid has finished drawing it. Mermaid builds the
   * SVG inside the element, in a temporary `<div id="d…">`, and swaps in the
   * finished one at the end; a copy made before that is incomplete and has no
   * size.
   */
  const renderedSvg = (diagram: Element) => {
    const svg = drawingIn(diagram);
    const parent = svg?.parentElement;
    const drawing = parent !== diagram && !!svg?.id && parent?.id === `d${svg.id}`;
    return svg && !drawing ? svg : null;
  };

  /** The element that holds a diagram's Enlarge button, if it has one yet. */
  const figureOf = (diagram: Element): Element | null => {
    if (diagram.classList.contains(HOST_CLASS)) return diagram;
    const parent = diagram.parentElement;
    return parent?.classList.contains(FIGURE_CLASS) ? parent : null;
  };

  const buttonOf = (figure: Element, className = BUTTON_CLASS) =>
    [...figure.children].find((child): child is HTMLElement =>
      child.classList.contains(className),
    ) ?? null;

  /**
   * Each diagram's source. Mermaid replaces the text with the drawing and
   * keeps no copy, so it is read whenever a diagram holds no drawing.
   */
  const sources = new WeakMap<Element, string>();
  const capture = (diagram: Element) => {
    if (drawingIn(diagram)) return;
    // Not a comment, whose `textContent` is its text, nor a button beside the source, whose
    // icon can have a <title>.
    const nodes = [...diagram.childNodes].filter(
      (node) => !/^(BUTTON|#comment)$/.test(node.nodeName),
    );
    const code = dedent(nodes.map((node) => node.textContent).join(''));
    if (code) sources.set(diagram, code);
  };
  /** Each diagram's source panel. It outlives a redraw, so it stays open through one. */
  const panels = new WeakMap<Element, HTMLElement>();

  /** Whether a diagram's source is to be shown: the nearest attribute, or `otherwise`. */
  const sourceWanted = (diagram: Element, otherwise: boolean) => {
    const scope = diagram.closest(`[${SOURCE_ATTR}]`);
    return scope ? !/^(off|false)$/.test(scope.getAttribute(SOURCE_ATTR)!) : otherwise;
  };

  /**
   * A source block that came with the page: a `.mermaid-source` in the figure
   * or right after it. A site can build one with its own highlighting, which
   * the library can't do from text.
   */
  const givenPanel = (figure: Element) => {
    const next = figure.nextElementSibling;
    return (
      buttonOf(figure, SOURCE_CLASS) ??
      (next?.matches(`.${SOURCE_CLASS}:not([${CREATED}])`) ? (next as HTMLElement) : null)
    );
  };

  /**
   * A diagram's source as text: what the page names, what the library read, or
   * else the text of the page's own block. Of that, only the `<pre>` if it has
   * one, as a highlighter can put a language name or a button beside the code.
   */
  const sourceOf = (diagram: Element) => {
    const named = diagram.getAttribute(SOURCE_TEXT_ATTR);
    if (named !== null) return dedent(named);
    const figure = figureOf(diagram);
    const block = figure && givenPanel(figure);
    const code = (block?.querySelector('pre') ?? block)?.textContent;
    return sources.get(diagram) ?? (code ? dedent(code) : undefined);
  };

  const createFigure = (diagram: Element): Element => {
    if (placement === 'inside') {
      diagram.classList.add(HOST_CLASS);
      return diagram;
    }
    const figure = mark(doc.createElement('div'));
    figure.className = FIGURE_CLASS;
    diagram.before(figure);
    figure.append(diagram);
    return figure;
  };

  const createButton = (figure: Element, className = BUTTON_CLASS): HTMLElement => {
    const button = mark(doc.createElement('button'));
    button.type = 'button';
    button.className = className;
    if (className === BUTTON_CLASS) button.setAttribute('aria-haspopup', 'dialog');
    setIcon(button, className === BUTTON_CLASS ? icons.enlarge : icons.source);
    figure.append(button);
    return button;
  };

  /**
   * Add, update or remove a diagram's source button and the panel it shows.
   * The panel goes after the figure, so the buttons come before it in reading
   * order and Mermaid redrawing the diagram leaves it alone.
   */
  const syncSource = (diagram: Element, figure: Element, label: string) => {
    const given = givenPanel(figure);
    const code = given ? '' : sourceOf(diagram);
    let toggle = buttonOf(figure, TOGGLE_CLASS);
    let panel = panels.get(diagram);
    // The page's own block replaces one made here, and is never taken away.
    if (given && panel !== given) {
      panel?.remove();
      panel = given;
      panels.set(diagram, panel);
    }
    if (!sourceWanted(diagram, source) || !(given || code)) {
      toggle?.remove();
      if (!given) panel?.remove();
      else if (!given.hidden) given.hidden = true;
      return;
    }
    if (!given) {
      if (!panel) {
        panel = mark(doc.createElement('pre'));
        panel.className = SOURCE_CLASS;
        panel.hidden = true;
        panel.append(doc.createElement('code'));
        panels.set(diagram, panel);
      }
      if (figure.nextSibling !== panel) figure.after(panel);
      const holder = panel.firstChild!;
      if (holder.textContent !== code) holder.textContent = code!;
    }
    toggle ??= createButton(figure, TOGGLE_CLASS);
    nameButton(toggle, text.source(label), tooltips);
    setAttribute(toggle, 'aria-expanded', String(!panel!.hidden));
  };

  // Mermaid 13 gives the drawing's own <svg> the class `mermaid`, so a selector such as the
  // default `.mermaid` matches it too. Nothing inside an <svg> is a diagram to enhance.
  const inSvg = (element: Element) => !!element.closest('svg');
  const closestDiagram = (target: Element): Element | null => {
    let diagram = target.closest?.(selector) ?? null;
    while (diagram && inSvg(diagram)) {
      diagram = diagram.closest('svg')!.parentElement?.closest(selector) ?? null;
    }
    return diagram;
  };

  const scan = () => {
    cancelPending();
    const live = new Set<Element | undefined>();
    for (const diagram of root.querySelectorAll(selector)) {
      if (lightbox.element.contains(diagram) || diagram.classList.contains(SOURCE_CLASS)) continue;
      if (inSvg(diagram)) continue;
      capture(diagram);
      let figure = figureOf(diagram);
      if (taken(figure)) continue;
      live.add(panels.get(diagram));
      const svg = renderedSvg(diagram);
      if (!svg) {
        figure?.removeAttribute(READY);
        continue;
      }
      figure ??= createFigure(diagram);
      keepers.set(figure, me);
      const button = buttonOf(figure) ?? createButton(figure);
      // A button that came with the page may already say what the diagram is.
      const label =
        (!button.hasAttribute(CREATED) && button.dataset.label) || diagramLabel(svg, labels);
      setAttribute(button, 'data-label', label);
      nameButton(button, text.enlarge(label), tooltips);
      setAttribute(figure, READY, '');
      if (figure.classList.contains(CLICKABLE_CLASS) !== openOnDiagramClick) {
        figure.classList.toggle(CLICKABLE_CLASS, openOnDiagramClick);
      }
      syncSource(diagram, figure, label);
      live.add(panels.get(diagram));
    }
    // A source panel whose diagram has gone.
    for (const panel of root.querySelectorAll(`.${SOURCE_CLASS}[${CREATED}]`)) {
      if (made.has(panel) && !live.has(panel)) panel.remove();
    }
    // A wrapper whose diagram a framework has since replaced.
    for (const figure of root.querySelectorAll(`.${FIGURE_CLASS}[${CREATED}]`)) {
      if (made.has(figure) && !figure.querySelector(selector)) figure.remove();
    }
    // The scan has seen the page as it is now, its own changes included.
    observer?.takeRecords();
  };

  const open = (diagram: Element, clicked = false) => {
    const svg = renderedSvg(diagram);
    const natural = svg && naturalSize(svg);
    if (!natural) return;
    // A diagram drawn since the last scan has no button yet for focus to return to.
    if (pending !== null) scan();
    const figure = figureOf(diagram);
    const button = figure && buttonOf(figure);
    const label = button?.dataset.label ?? diagramLabel(svg!, labels);
    lightbox.open(
      {
        node: cloneForLightbox(svg!),
        natural,
        limits: { min: minScale, max: maxScale, open: openScale },
        source: sourceWanted(diagram, true) ? sourceOf(diagram) : undefined,
        sourceBlock: (figure && givenPanel(figure)) ?? undefined,
        name: text.enlarged(label),
        close: text.close,
      },
      button,
      clicked,
    );
  };

  // Event delegation, so it works whenever Mermaid draws or redraws a diagram.
  // The Enlarge button is the keyboard and touch route; clicking anywhere on
  // the diagram or in the space around it also opens it, except on links inside
  // the SVG.
  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    if (!target?.closest) return;
    const button = target.closest(`.${BUTTON_CLASS}, .${TOGGLE_CLASS}`);
    let diagram: Element | null = null;
    if (button) {
      const figure = button.parentElement;
      diagram = figure?.matches(selector) ? figure : (figure?.querySelector(selector) ?? null);
    } else if (openOnDiagramClick && !target.closest('a')) {
      diagram = closestDiagram(target);
      // The space above and below the diagram is the figure's own. Selecting the
      // source and letting go there is a click on the figure too, but not one to open.
      if (target.matches(`.${FIGURE_CLASS}`) && doc.getSelection()?.isCollapsed !== false) {
        diagram ??= target.querySelector(selector);
      }
    }
    if (!diagram || !root.contains(diagram) || lightbox.element.contains(diagram)) return;
    // A diagram drawn since the last scan belongs to no call yet.
    if (pending !== null) scan();
    if (taken(figureOf(diagram))) return;
    if (!button?.classList.contains(TOGGLE_CLASS)) return open(diagram, isPointerClick(event));
    const panel = panels.get(diagram);
    if (!panel) return;
    panel.hidden = !panel.hidden;
    button.setAttribute('aria-expanded', String(!panel.hidden));
    // Below a tall diagram the source can open out of sight. Scroll only as
    // far as it takes to show it: not at all when it's already in view.
    if (!panel.hidden) {
      const still = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      panel.scrollIntoView?.({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
    }
  };
  doc.addEventListener('click', onClick);

  /**
   * Whether a mutation could have undone what `scan()` set up. Besides added
   * and removed elements, that's a framework rewriting the `class` of a figure
   * or host, which drops the classes added here. Such a rewrite can be the only
   * change on the page, and it leaves the ready attribute alone.
   */
  const needsScan = (record: MutationRecord) => {
    const target = record.target as Element;
    // Opening the dialog changes the page too; there's nothing to find in it.
    if (lightbox.element.contains(target)) return false;
    if (record.type === 'attributes') return target.hasAttribute(READY);
    // A change inside a diagram or its figure: Mermaid drawing it, or a
    // framework replacing it or taking out its button.
    if (target.closest?.(diagramOrFigure)) return true;
    // Anywhere else, only a diagram arriving or leaving matters: one that
    // leaves may have a source panel beside it to take away.
    return [...record.addedNodes, ...record.removedNodes].some(
      (node) =>
        node.nodeType === Node.ELEMENT_NODE &&
        ((node as Element).matches(diagramOrFigure) ||
          !!(node as Element).querySelector(diagramOrFigure)),
    );
  };
  const diagramOrFigure = `${selector}, .${FIGURE_CLASS}`;

  // Mermaid draws in several steps and a busy page changes often, so scan at
  // most once a frame, after the changes so far. A hidden tab runs no frames,
  // so a timer stands in for one there.
  const view = doc.defaultView ?? globalThis;
  let pending: { frame: number; timer: ReturnType<typeof setTimeout> } | null = null;
  const cancelPending = () => {
    if (pending === null) return;
    view.cancelAnimationFrame(pending.frame);
    view.clearTimeout(pending.timer);
    pending = null;
  };
  const observer = observe
    ? new MutationObserver((records) => {
        // Read a new diagram's source now: Mermaid may have drawn over it by
        // the time the scan runs. Mermaid empties the element as soon as it's
        // asked to draw, so a diagram added and drawn at once only shows its
        // source as the text that was taken out of it.
        for (const { target, addedNodes, removedNodes } of records) {
          const diagram = closestDiagram(target as Element);
          const removed = [...removedNodes];
          if (diagram === target && removed.every((node) => node.nodeType === Node.TEXT_NODE)) {
            const code = dedent(removed.map((node) => node.nodeValue).join(''));
            if (code) sources.set(diagram, code);
          }
          if (diagram) capture(diagram);
          for (const node of addedNodes) {
            if (node.nodeType !== Node.ELEMENT_NODE) continue;
            if (inSvg(node as Element)) continue;
            if ((node as Element).matches(selector)) capture(node as Element);
            for (const found of (node as Element).querySelectorAll(selector)) {
              if (!inSvg(found)) capture(found);
            }
          }
        }
        if (pending === null && records.some(needsScan)) {
          pending = {
            frame: view.requestAnimationFrame(() => scan()),
            timer: view.setTimeout(() => scan(), HIDDEN_TAB_DELAY),
          };
        }
      })
    : null;
  const observed = root === doc ? doc.body : root;
  observer?.observe(observed, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });
  scan();

  return {
    dialog: lightbox.element,
    refresh: scan,
    open: (diagram) => open(diagram),
    close: lightbox.close,
    destroy() {
      observer?.disconnect();
      cancelPending();
      doc.removeEventListener('click', onClick);
      lightbox.destroy();
      for (const el of root.querySelectorAll(`[${CREATED}]`)) {
        if (!made.has(el)) continue;
        if (el.classList.contains(FIGURE_CLASS)) el.replaceWith(...el.childNodes);
        else el.remove();
      }
      for (const figure of root.querySelectorAll(`[${READY}]`)) {
        if (taken(figure)) continue;
        figure.removeAttribute(READY);
        figure.classList.remove(HOST_CLASS, CLICKABLE_CLASS);
      }
      me.live = false;
    },
  };
}
