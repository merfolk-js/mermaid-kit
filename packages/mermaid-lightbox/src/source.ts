import type { LightboxPanel, LightboxShown } from './lightbox';

/** The source panel's text. */
export interface SourcePanelText {
  /** Name of the button while the source is hidden. */
  show: string;
  /** Name of the button while the source shows. */
  hide: string;
  /** Heading of the panel, which also names it. */
  label: string;
}

/** SVG markup for the button's icon. */
export interface SourcePanelIcons {
  /** The button that shows and hides the source. */
  source?: string;
}

/** What `sourcePanel()` takes. */
export interface SourcePanelOptions {
  /** Show the button's name in the browser's tooltip, from `title`. Default `true`. */
  tooltips?: boolean;
  /** Replacement text, for example to translate it. */
  text?: Partial<SourcePanelText>;
  /**
   * SVG markup to use for the button's icon, in place of the library's own. It
   * goes into the page as it is, so it must be markup you trust, never user input.
   * An icon that is missing or empty stays as it was.
   */
  icons?: SourcePanelIcons;
}

const DEFAULT_TEXT: SourcePanelText = {
  show: 'Show source',
  hide: 'Hide source',
  label: 'Mermaid source',
};

/** The narrowest dialog panel, in rem, with room for the source beside the content. */
const BESIDE_FROM = 56;

/** On the dialog while the source shows, and while it is beside the content. See source.css. */
const OPEN_CLASS = 'mermaid-lightbox-source-open';
const BESIDE_CLASS = 'mermaid-lightbox-source-beside';

const PANEL_CLASS = 'mermaid-lightbox-source-panel';

/** How far below `minScale` a diagram may go to fit beside its source, as a share of it. */
const BESIDE_MIN = 0.5;

/** A page's own icon, and the button that has one. See style.css. */
const ICON_CLASS = 'mermaid-lightbox-icon';
const HAS_ICON_CLASS = 'mermaid-lightbox-has-icon';

/** Tells the panels of several dialogs apart, as `aria-controls` needs an ID. */
let count = 0;

/**
 * A copy of the code in the page's own source block, as its highlighter made it: the
 * `<pre>`, in empty copies of what is around it, as a highlighter's styles can depend on
 * those. Without the rest of the block, such as its copy button or a `<script>`.
 */
function copyCode(block: Element | undefined): Element | undefined {
  const pre = block?.querySelector('pre');
  if (!pre) return;
  let copy = pre.cloneNode(true) as Element;
  for (let el = pre.parentElement!; el !== block; el = el.parentElement!) {
    const around = el.cloneNode(false) as Element;
    around.append(copy);
    copy = around;
  }
  // The page has these IDs already, and it is the box around the copy that scrolls.
  for (const el of [copy, ...copy.querySelectorAll('*')]) {
    el.removeAttribute('id');
    el.removeAttribute('tabindex');
  }
  return copy;
}

/**
 * A diagram's Mermaid source in the enlarged view: pass `sourcePanel()` as the
 * `sourcePanel` option of `enhanceMermaid()`, and load `source.css` beside
 * `style.css`.
 */
export function sourcePanel(options: SourcePanelOptions = {}): LightboxPanel {
  const text = { ...DEFAULT_TEXT, ...options.text };
  const { tooltips = true, icons = {} } = options;

  return (dialog, refit) => {
    const doc = dialog.ownerDocument;
    const view = doc.defaultView ?? globalThis;
    const panel = dialog.querySelector<HTMLElement>('.mermaid-lightbox-panel')!;
    const closeButton = dialog.querySelector<HTMLElement>('.mermaid-lightbox-close')!;

    const create = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string) => {
      const el = doc.createElement(tag);
      if (className) el.className = className;
      return el;
    };
    const toggle = create('button', 'mermaid-lightbox-source-toggle');
    toggle.type = 'button';
    // The core's setIcon(), of which this file can import only the types.
    if (icons.source) {
      const icon = create('span', ICON_CLASS);
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = icons.source;
      toggle.classList.add(HAS_ICON_CLASS);
      toggle.append(icon);
    }

    const section = create('section', PANEL_CLASS);
    section.id = `${PANEL_CLASS}-${++count}`;
    toggle.setAttribute('aria-controls', section.id);
    const header = create('div', 'mermaid-lightbox-source-header');
    const label = create('span', '');
    label.id = `${section.id}-label`;
    label.textContent = text.label;
    section.setAttribute('aria-labelledby', label.id);
    header.append(label);
    const body = create('div', 'mermaid-lightbox-source-body');
    // So that the keyboard can scroll it.
    body.tabIndex = 0;
    section.append(header, body);

    let shown: LightboxShown | undefined;
    /** The limits the content came with. */
    let limits: LightboxShown['limits'] | undefined;
    /**
     * Put the source beside the content where there is room for it, or else over it, and
     * fit the content to the space it has. Beside the source that can take a smaller scale
     * than the content opens at, so that a wide diagram is not cut off.
     */
    const layOut = () => {
      const rem = parseFloat(view.getComputedStyle(doc.documentElement).fontSize);
      const beside = !section.hidden && panel.offsetWidth >= BESIDE_FROM * rem;
      dialog.classList.toggle(BESIDE_CLASS, beside);
      if (!shown || !limits) return;
      const moved = beside || shown.limits !== limits;
      shown.limits = limits;
      if (beside) {
        const { paddingLeft, paddingRight } = view.getComputedStyle(panel);
        const width = panel.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
        const { min, max } = limits;
        const fit = Math.max(min * BESIDE_MIN, width / shown.natural.width || 0);
        shown.limits = { min: Math.min(min, fit), max };
      }
      if (moved) refit();
    };
    // Fitting the content can change the panel's height, which would call this again
    // and again: only another width is a reason to measure.
    let width = -1;
    const refitIfMoved = () => {
      if (width === (width = panel.offsetWidth)) return;
      layOut();
    };
    const observer = new ResizeObserver(refitIfMoved);

    const setOpen = (open: boolean) => {
      section.hidden = !open;
      dialog.classList.toggle(OPEN_CLASS, open);
      const name = open ? text.hide : text.show;
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', name);
      if (tooltips) toggle.title = name;
      // The border box, as making room changes only what is inside it.
      if (open) observer.observe(panel, { box: 'border-box' });
      else observer.disconnect();
    };

    /** Back to closed, for an opening with `next`. The core fits the content itself. */
    const reset = (next?: LightboxShown) => {
      shown = undefined;
      setOpen(false);
      layOut();
      shown = next;
      limits = next?.limits;
      const source = next?.source ?? '';
      toggle.hidden = !source;
      const plain = create('pre', '');
      plain.append(create('code', ''));
      plain.firstElementChild!.textContent = source;
      body.replaceChildren(copyCode(next?.sourceBlock) ?? plain);
    };

    toggle.addEventListener('click', () => {
      setOpen(!!section.hidden);
      width = panel.offsetWidth;
      layOut();
    });
    // Another add-on's keys and zoom gestures would act on the content: keys pressed in
    // the source, and all of them while it covers the content. In the capture phase, as
    // the add-on listens on the dialog too. What the browser does with them still happens:
    // Escape closes, Tab moves, Enter presses. A plain wheel is let through to the page.
    const keepFromContent = (event: Event) => {
      const { type, target, ctrlKey, metaKey } = event as WheelEvent;
      if (section.hidden || (type === 'wheel' && !ctrlKey && !metaKey)) return;
      const covers = !dialog.classList.contains(BESIDE_CLASS);
      if (covers || (type === 'keydown' && section.contains(target as Node))) {
        event.stopPropagation();
      }
    };
    for (const type of ['keydown', 'wheel', 'gesturestart', 'gesturechange', 'gestureend']) {
      dialog.addEventListener(type, keepFromContent, { capture: true, passive: true });
    }

    // Selecting the source can end over the backdrop, where a click closes the dialog.
    let pressedHere = false;
    dialog.addEventListener(
      'pointerdown',
      (event) => {
        pressedHere = section.contains(event.target as Node);
      },
      true,
    );
    dialog.addEventListener(
      'click',
      (event) => {
        if (pressedHere && event.target === dialog) event.stopPropagation();
      },
      true,
    );
    dialog.addEventListener('close', () => {
      // Browsers fire `close` late, so it can land after the next opening.
      if (!dialog.open) reset();
    });

    // Focus still starts on the close button, although this one comes first.
    closeButton.setAttribute('autofocus', '');
    closeButton.before(toggle);
    closeButton.after(section);
    reset();

    return reset;
  };
}
