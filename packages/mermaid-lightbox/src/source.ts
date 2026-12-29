import type { LightboxPanel } from './lightbox';

/** The source panel's text. */
export interface SourcePanelText {
  /** Name of the button while the source is hidden. */
  show: string;
  /** Name of the button while the source shows. */
  hide: string;
  /** Heading of the panel, which also names it. */
  label: string;
  /** Text of the copy button. */
  copy: string;
  /** What the copy button says for a moment after it has copied, and a screen reader hears. */
  copied: string;
  /** Shown when the browser won't copy, with the source selected. `keys` is Ctrl+C or ⌘C. */
  copyHint: (keys: string) => string;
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
  copy: 'Copy',
  copied: 'Copied',
  copyHint: (keys) => `Press ${keys} to copy`,
};

/** The narrowest dialog panel, in rem, with room for the source beside the content. */
const BESIDE_FROM = 56;

/** How long the copy button says that it has copied, in milliseconds. */
const COPIED_TIME = 1500;

/** On the dialog while the source shows, and while it is beside the content. See source.css. */
const OPEN_CLASS = 'mermaid-lightbox-source-open';
const BESIDE_CLASS = 'mermaid-lightbox-source-beside';

const PANEL_CLASS = 'mermaid-lightbox-source-panel';
/** On the status while there is something in it to see, and not only to hear. */
const HINT_CLASS = 'mermaid-lightbox-source-hint';

/** A page's own icon, and the button that has one. See style.css. */
const ICON_CLASS = 'mermaid-lightbox-icon';
const HAS_ICON_CLASS = 'mermaid-lightbox-has-icon';

/** Tells the panels of several dialogs apart, as `aria-controls` needs an ID. */
let count = 0;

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
    const createButton = (className: string) => {
      const button = create('button', className);
      button.type = 'button';
      return button;
    };

    const toggle = createButton('mermaid-lightbox-source-toggle');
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
    const status = create('span', 'mermaid-lightbox-source-status');
    status.setAttribute('aria-live', 'polite');
    const copyButton = createButton('mermaid-lightbox-source-copy');
    header.append(label, status, copyButton);
    const pre = create('pre', '');
    // So that the keyboard can scroll it.
    pre.tabIndex = 0;
    const code = create('code', '');
    pre.append(code);
    section.append(header, pre);

    // Counts the presses of the copy button and what ends them, so that a copy
    // the browser is slow to finish says nothing in a later opening.
    let attempt = 0;
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;

    const resetCopy = () => {
      attempt++;
      view.clearTimeout(copiedTimer);
      copyButton.textContent = text.copy;
      status.textContent = '';
      status.classList.remove(HINT_CLASS);
    };

    const copy = async () => {
      resetCopy();
      const current = attempt;
      let copied = true;
      try {
        // There is no `clipboard` on a page without HTTPS, and it can refuse.
        await view.navigator.clipboard.writeText(code.textContent);
      } catch {
        copied = false;
      }
      if (current !== attempt) return;
      if (copied) {
        copyButton.textContent = status.textContent = text.copied;
        copiedTimer = view.setTimeout(resetCopy, COPIED_TIME);
        return;
      }
      view.getSelection()?.selectAllChildren(code);
      const apple = /Mac|iP(hone|ad|od)/.test(view.navigator.platform);
      status.textContent = text.copyHint(apple ? '⌘C' : 'Ctrl+C');
      status.classList.add(HINT_CLASS);
    };

    const inner = dialog.querySelector<HTMLElement>('.mermaid-lightbox-inner');
    /** Whether the content is wider than its space, so that part of it is out of sight. */
    const clipped = () => !!inner && inner.scrollWidth > inner.clientWidth + 1;
    /** Put the source beside the content or over it, and fit the content to the space it has. */
    const setBeside = (beside: boolean, fit = true) => {
      if (dialog.classList.contains(BESIDE_CLASS) === beside) return;
      dialog.classList.toggle(BESIDE_CLASS);
      if (fit) refit();
    };
    /**
     * Put the source beside the content if there is room for both. Content only gets
     * so small, so beside the source it can be cut off where on its own it was whole:
     * then the source goes over it.
     */
    const layOut = (fit = true) => {
      const rem = parseFloat(view.getComputedStyle(doc.documentElement).fontSize);
      if (section.hidden || panel.offsetWidth < BESIDE_FROM * rem) return setBeside(false, fit);
      setBeside(false);
      const whole = !clipped();
      setBeside(true);
      if (whole && clipped()) setBeside(false);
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
      resetCopy();
      // The border box, as making room changes only what is inside it.
      if (open) observer.observe(panel, { box: 'border-box' });
      else observer.disconnect();
    };

    /** Back to closed, for an opening with this source. The core fits the content itself. */
    const reset = (source = '') => {
      setOpen(false);
      layOut(false);
      toggle.hidden = !source;
      code.textContent = source;
    };

    toggle.addEventListener('click', () => {
      setOpen(!!section.hidden);
      width = panel.offsetWidth;
      layOut();
    });
    copyButton.addEventListener('click', () => void copy());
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

    return ({ source }) => reset(source);
  };
}
