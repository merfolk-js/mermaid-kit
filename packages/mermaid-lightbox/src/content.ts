import { copyWithUniqueIds } from './clone';
import { type LightboxZoom, createLightbox, isPointerClick } from './lightbox';
import { ICON_CLASS, type LightboxIcons, nameButton, setIcon } from './name';
import type { Size } from './scale';

/** The accessible names `enhanceLightbox()` gives its buttons and dialog. */
export interface ContentText {
  /** Accessible name of an element's Enlarge button, given its label. */
  enlarge: (label: string) => string;
  /** Accessible name of the dialog, given the element's label. */
  enlarged: (label: string) => string;
  /** Accessible name of the dialog's close button. */
  close: string;
}

/** What `enhanceLightbox()` takes. */
export interface ContentOptions<T extends Element = Element> {
  /**
   * Selects the elements to enlarge. Anything inside a Mermaid diagram or in
   * a lightbox dialog is skipped, and so is any element under a
   * `data-mermaid-lightbox="off"` attribute, unless a nearer one says `"on"`.
   */
  selector: string;
  /**
   * Where to look for elements.
   * @default document
   */
  root?: Document | Element;
  /** Names of events on `document` that close the dialog. */
  closeOn?: readonly string[];
  /**
   * Open the dialog when the element itself is clicked.
   * @default true
   */
  openOnClick?: boolean;
  /**
   * Watch for elements added later.
   * @default true
   */
  observe?: boolean;
  /**
   * Smallest scale the copy is shown at; one that needs to be smaller to fit
   * scrolls instead. The default keeps text at its own size.
   * @default 1
   */
  minScale?: number;
  /**
   * Largest scale the copy is shown at.
   * @default 1
   */
  maxScale?: number;
  /**
   * Builds what the dialog shows. It must return a new node, never the
   * element itself. The default is a deep copy with its IDs renamed.
   */
  copy?: (el: T) => HTMLElement | SVGElement;
  /**
   * The size of the element at a scale of 1, or null to not open it yet. The
   * default is its whole width and height, including any part that scrolls.
   */
  size?: (el: T) => Size | null;
  /**
   * The element's name, passed to `text`. The default is its `aria-label`,
   * then its `title`.
   */
  label?: (el: T) => string;
  /** Replacement text for accessible names, for example to translate them. */
  text?: Partial<ContentText>;
  /**
   * Show the buttons' names in the browser's own tooltips, from `title`.
   * `false` adds none, for a page that shows its own: the buttons keep their
   * `aria-label`. `zoom()` has its own option for its buttons.
   * @default true
   */
  tooltips?: boolean;
  /**
   * SVG markup to use for the buttons' icons, in place of the
   * library's own. It goes into the page as it is, so it must be markup you
   * trust, never user input. An icon that is missing or empty stays as it was.
   * A button that came with the page keeps its own. `zoom()` has its own
   * option for its buttons.
   */
  icons?: LightboxIcons;
  /** Lets the dialog zoom: `zoom()` from the `/zoom` entry. */
  zoom?: LightboxZoom;
}

/** What `enhanceLightbox()` returns. */
export interface ContentLightboxHandle<T extends Element = Element> {
  /** The dialog element, for styling or tests. */
  readonly dialog: HTMLDialogElement;
  /** Look for elements again, such as after changing a `data-mermaid-lightbox` attribute. */
  refresh(): void;
  /** Open the dialog for an element. */
  open(el: T): void;
  /** Close the dialog, if it is open. */
  close(): void;
  /** Remove the dialog and everything this call added to the page. */
  destroy(): void;
}

/** What a preset such as `enhanceImages()` adds to the options. */
interface Preset {
  /** Whether a matched element can be enlarged at all. */
  accept?: (el: Element) => boolean;
  /** Extra class on each wrapper. */
  wrapClass?: string;
  /** Elements that are skipped, beyond the diagrams and dialogs. */
  skip?: string;
  /** Show the copy with no panel around it. */
  bare?: boolean;
  /** What to say under the copy. */
  caption?: (el: Element) => string | Element | null | undefined;
}

const WRAP_CLASS = 'mermaid-lightbox-item';
const CLICKABLE_CLASS = 'mermaid-lightbox-clickable';
const BUTTON_CLASS = 'mermaid-enlarge';
/** Turns enlarging on or off for an element or everything inside one. */
const ATTR = 'data-mermaid-lightbox';
/** Marks a wrapper as added by a call, and says which one. */
const CREATED = 'data-mermaid-lightbox-created';
const HIDDEN_TAB_DELAY = 100;
/** Never enlarged on their own: diagrams have their own dialog, and icons are the buttons'. */
const SKIP = `.mermaid, .mermaid-figure, .mermaid-lightbox-host, .mermaid-lightbox, .${ICON_CLASS}`;

const DEFAULT_TEXT: ContentText = {
  enlarge: (label) => (label ? `Enlarge: ${label}` : 'Enlarge'),
  enlarged: (label) => (label ? `Enlarged: ${label}` : 'Enlarged view'),
  close: 'Close enlarged view',
};

const defaultLabel = (el: Element) =>
  el.getAttribute('aria-label') || el.getAttribute('title') || '';

/** Its border box, widened to include any content that scrolls. */
function defaultSize(el: Element): Size | null {
  const { width, height } = el.getBoundingClientRect();
  const extra = (scroll: number, client: number) => Math.max(0, scroll - client);
  const size = {
    width: width + extra(el.scrollWidth, el.clientWidth),
    height: height + extra(el.scrollHeight, el.clientHeight),
  };
  return size.width && size.height ? size : null;
}

function defaultCopy(el: Element): HTMLElement | SVGElement {
  const copy = copyWithUniqueIds(el) as HTMLElement | SVGElement;
  // The measured size is the border box, so set it as one.
  copy.style.boxSizing = 'border-box';
  return copy;
}

let calls = 0;

/**
 * Give every element that matches `selector` an Enlarge button that opens a
 * copy of it in a modal dialog. Nothing happens until this is called.
 */
export function enhanceLightbox<T extends Element = Element>(
  options: ContentOptions<T>,
): ContentLightboxHandle<T> {
  return enhanceWith(options, {});
}

/** `enhanceLightbox()`, with what a preset adds. */
export function enhanceWith<T extends Element>(
  options: ContentOptions<T>,
  preset: Preset,
): ContentLightboxHandle<T> {
  const {
    selector,
    root = document,
    closeOn = [],
    openOnClick = true,
    observe = true,
    minScale = 1,
    maxScale = 1,
    copy = defaultCopy,
    size = defaultSize,
    label = defaultLabel,
    tooltips = true,
    icons = {},
    zoom,
  } = options;
  const text = { ...DEFAULT_TEXT, ...options.text };
  const skip = preset.skip ? `${SKIP}, ${preset.skip}` : SKIP;
  const owner = String(++calls);
  const doc = root.nodeType === Node.DOCUMENT_NODE ? (root as Document) : root.ownerDocument!;
  const lightbox = createLightbox(
    doc,
    closeOn,
    text.close,
    tooltips,
    icons.close,
    zoom,
    undefined,
    preset.bare,
  );

  // A <picture> chooses its image's source, so it is wrapped whole.
  const targetOf = (el: Element) =>
    el.parentElement?.tagName === 'PICTURE' ? el.parentElement : el;
  const isWrap = (el: Element | null): el is HTMLElement => !!el?.classList.contains(WRAP_CLASS);
  const wrapOf = (el: Element) => {
    const parent = targetOf(el).parentElement;
    return isWrap(parent) ? parent : null;
  };
  /** Ours, or one that came with the page. */
  const mine = (wrap: Element) => (wrap.getAttribute(CREATED) ?? owner) === owner;
  const itemOf = (wrap: Element) => {
    const first = wrap.firstElementChild;
    return (first?.tagName === 'PICTURE' ? first.querySelector('img') : first) as T | null;
  };
  const buttonOf = (wrap: Element | null) =>
    wrap &&
    [...wrap.children].find((child): child is HTMLElement =>
      child.classList.contains(BUTTON_CLASS),
    );

  const wanted = (el: Element) => {
    if (preset.accept?.(el) === false || el.closest(skip)) return false;
    const scope = el.closest(`[${ATTR}]`);
    return !scope || !/^(off|false)$/.test(scope.getAttribute(ATTR)!);
  };

  const unwrap = (wrap: Element) => {
    buttonOf(wrap)?.remove();
    wrap.replaceWith(...wrap.childNodes);
  };

  const scan = () => {
    cancelPending();
    for (const el of root.querySelectorAll<T>(selector)) {
      let wrap = wrapOf(el);
      if (wrap && !mine(wrap)) continue;
      if (!wanted(el)) {
        if (wrap?.hasAttribute(CREATED)) unwrap(wrap);
        continue;
      }
      if (!wrap) {
        const target = targetOf(el);
        wrap = doc.createElement('span');
        wrap.className = preset.wrapClass ? `${WRAP_CLASS} ${preset.wrapClass}` : WRAP_CLASS;
        wrap.setAttribute(CREATED, owner);
        target.before(wrap);
        wrap.append(target);
      }
      let button = buttonOf(wrap);
      if (!button) {
        button = doc.createElement('button');
        button.setAttribute('type', 'button');
        button.className = BUTTON_CLASS;
        button.setAttribute('aria-haspopup', 'dialog');
        setIcon(button, icons.enlarge);
        wrap.append(button);
      }
      nameButton(button, text.enlarge(label(el)), tooltips);
      wrap.classList.toggle(CLICKABLE_CLASS, openOnClick);
    }
    // A wrapper whose element has gone.
    for (const wrap of root.querySelectorAll(`.${WRAP_CLASS}[${CREATED}="${owner}"]`)) {
      if (!itemOf(wrap)) wrap.remove();
    }
    observer?.takeRecords();
  };

  const open = (el: T, clicked = false) => {
    const natural = size(el);
    if (!natural) return;
    lightbox.open(
      {
        node: copy(el),
        natural,
        limits: { min: minScale, max: maxScale },
        name: text.enlarged(label(el)),
        close: text.close,
        caption: preset.caption?.(el),
        origin: el as unknown as HTMLElement,
      },
      buttonOf(wrapOf(el)) ?? null,
      clicked,
    );
  };

  const onClick = (event: Event) => {
    const target = event.target as Element | null;
    if (!target?.closest) return;
    const button = target.closest(`.${WRAP_CLASS} > .${BUTTON_CLASS}`);
    // A click on a link or control inside the element does its own thing.
    const wrap = button
      ? button.parentElement
      : openOnClick && !target.closest('a, button, input, select, textarea, summary, label')
        ? target.closest(`.${CLICKABLE_CLASS}`)
        : null;
    if (!wrap || !mine(wrap) || !root.contains(wrap)) return;
    const el = itemOf(wrap);
    if (el?.matches(selector)) open(el, isPointerClick(event));
  };
  doc.addEventListener('click', onClick);

  // Scan at most once a frame; a hidden tab runs no frames, so a timer stands in.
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
        const changed = records.some(
          ({ target, addedNodes, removedNodes }) =>
            !lightbox.element.contains(target) &&
            [...addedNodes, ...removedNodes].some((node) => node.nodeType === Node.ELEMENT_NODE),
        );
        if (changed && pending === null) {
          pending = {
            frame: view.requestAnimationFrame(() => scan()),
            timer: view.setTimeout(() => scan(), HIDDEN_TAB_DELAY),
          };
        }
      })
    : null;
  observer?.observe(root === doc ? doc.body : root, { childList: true, subtree: true });
  scan();

  return {
    dialog: lightbox.element,
    refresh: scan,
    open: (el) => open(el),
    close: lightbox.close,
    destroy() {
      observer?.disconnect();
      cancelPending();
      doc.removeEventListener('click', onClick);
      lightbox.destroy();
      for (const wrap of root.querySelectorAll(`.${WRAP_CLASS}[${CREATED}="${owner}"]`)) {
        unwrap(wrap);
      }
    },
  };
}
