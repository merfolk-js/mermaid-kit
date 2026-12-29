import { nameButton, setIcon } from './name';
import { type ScaleLimits, type Size, lightboxScale } from './scale';

/** What the dialog is showing, as an add-on sees it. */
export interface LightboxShown {
  /** The element to show: a copy, never the one on the page. */
  node: HTMLElement | SVGElement;
  /** Its size at a scale of 1. */
  natural: Size;
  /** The smallest and largest scale the dialog opens it at. */
  limits: ScaleLimits;
  /** A diagram's Mermaid source, if it is known and the page doesn't hide it. */
  source?: string | undefined;
  /** The page's own block with that source, which can have its highlighting. */
  sourceBlock?: Element | undefined;
}

/**
 * An add-on to the enlarged view, such as `zoom()` from the `/zoom` entry.
 * Called once with the dialog; returns a function the dialog calls each time
 * it sizes its content, which returns the scale to show it at.
 */
export type LightboxZoom = (
  dialog: HTMLDialogElement,
) => (shown: LightboxShown, available: Size, scale: number) => number;

/**
 * An add-on that puts a panel beside the content, such as `sourcePanel()` from
 * the `/source` entry. Called once with the dialog, and with a function that
 * fits the content again, for when the add-on has changed the space around it.
 * Returns a function the dialog calls just before each opening.
 */
export type LightboxPanel = (
  dialog: HTMLDialogElement,
  refit: () => void,
) => (shown: LightboxShown) => void;

/** What the dialog shows, and how to name and size it. */
interface LightboxContent extends LightboxShown {
  /** Accessible name of the dialog. */
  name: string;
  /** Accessible name of the close button. */
  close: string;
}

export interface Lightbox {
  readonly element: HTMLDialogElement;
  /**
   * Show `content`. Focus returns to `opener` when the dialog closes. `clicked` is
   * whether a click of the pointer opened it, for the focus not to show.
   */
  open(content: LightboxContent, opener: HTMLElement | null, clicked?: boolean): void;
  close(): void;
  /** Close the dialog, remove it from the page and stop listening for events. */
  destroy(): void;
}

/** Whether a pointer made this click. A key's click has a `detail` of 0. */
export const isPointerClick = (event: Event) => (event as MouseEvent).detail > 0;

const px = (value: string) => parseFloat(value) || 0;

/** Width and height inside an element's padding. */
function contentBox(el: HTMLElement) {
  const style = getComputedStyle(el);
  return {
    width: el.clientWidth - px(style.paddingLeft) - px(style.paddingRight),
    height: el.clientHeight - px(style.paddingTop) - px(style.paddingBottom),
  };
}

/**
 * Build the enlarged-view dialog and add it to the page.
 *
 * It is a native <dialog> opened with showModal(): the browser keeps focus
 * inside it, makes the rest of the page inert and closes it on Escape.
 */
export function createLightbox(
  doc: Document,
  closeOn: readonly string[],
  closeName: string,
  tooltips: boolean,
  closeIcon?: string,
  zoom?: LightboxZoom,
  sourcePanel?: LightboxPanel,
): Lightbox {
  const dialog = doc.createElement('dialog');
  dialog.className = 'mermaid-lightbox';
  const panel = doc.createElement('div');
  panel.className = 'mermaid-lightbox-panel';
  const closeButton = doc.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'mermaid-lightbox-close';
  nameButton(closeButton, closeName, tooltips);
  setIcon(closeButton, closeIcon);
  const inner = doc.createElement('div');
  inner.className = 'mermaid-lightbox-inner';
  panel.append(closeButton, inner);
  dialog.append(panel);
  doc.body.append(dialog);
  // An add-on relies on the `mermaid-lightbox-panel`, `-inner` and `-close` class names,
  // and on a new `shown` object for each opening, by which it tells them apart.
  const zoomed = zoom?.(dialog);

  // The control that opened the dialog; focus returns to it on close.
  let opener: HTMLElement | null = null;
  let shown: LightboxContent | null = null;
  // Whether the opener shows its focus on close: not for a reader who opened or closed the
  // dialog with the pointer, unless they tabbed since. Undefined leaves it to the browser.
  let showFocus: boolean | undefined;

  /**
   * Size the content to fill the space the dialog allows, within its scale
   * limits. The panel shrinks to fit the diagram, so measure the dialog and
   * subtract what the panel adds around the diagram: its padding, the close
   * button's row and the gap below it.
   */
  const size = () => {
    if (!shown) return;
    const { node, natural, limits } = shown;
    const box = contentBox(dialog);
    const panelStyle = getComputedStyle(panel);
    const available = {
      width: box.width - px(panelStyle.paddingLeft) - px(panelStyle.paddingRight),
      height:
        box.height -
        px(panelStyle.paddingTop) -
        px(panelStyle.paddingBottom) -
        closeButton.offsetHeight -
        px(panelStyle.rowGap),
    };
    const fit = lightboxScale(natural, available, limits);
    const scale = zoomed ? zoomed(shown, available, fit) : fit;
    node.style.width = `${natural.width * scale}px`;
    node.style.height = `${natural.height * scale}px`;
    node.style.maxWidth = 'none';
  };

  const prepare = sourcePanel?.(dialog, size);

  const close = () => {
    if (dialog.open) dialog.close();
  };

  // Escape, the close button and the backdrop all end here. Browsers fire
  // `close` asynchronously, so skip a late one that lands after a reopen.
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    inner.replaceChildren();
    shown = null;
    const returnTarget = opener;
    opener = null;
    if (!returnTarget) return;
    // Left to itself, a browser takes this focus for the keyboard's after Escape, and
    // leaves the button filled until the reader clicks elsewhere.
    // It may already have put the focus back: focusing a focused element changes
    // nothing, so let go of it first.
    if (showFocus === undefined) return returnTarget.focus();
    returnTarget.blur();
    returnTarget.focus({ focusVisible: showFocus });
  });

  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Tab') showFocus = true;
  });

  const closeByClick = (event: MouseEvent) => {
    if (isPointerClick(event)) showFocus = false;
    close();
  };
  closeButton.addEventListener('click', closeByClick);

  // A click on the dialog itself is a click on the backdrop around the panel.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeByClick(event);
  });

  const onResize = () => {
    if (dialog.open) size();
  };
  const view = doc.defaultView;
  view?.addEventListener('resize', onResize);
  for (const name of closeOn) doc.addEventListener(name, close);

  return {
    element: dialog,
    open(content, from, clicked = false) {
      if (dialog.open) return;
      opener = from;
      showFocus = clicked ? false : undefined;
      shown = content;
      inner.replaceChildren(content.node);
      dialog.setAttribute('aria-label', content.name);
      nameButton(closeButton, content.close, tooltips);
      prepare?.(content);
      // A click on a diagram focuses nothing, so a browser takes the focus that comes next
      // for the keyboard's and shows it. So let the dialog have that one, by giving it
      // nothing else to focus, and then focus the button without showing it.
      panel.inert = clicked;
      dialog.showModal();
      panel.inert = false;
      if (clicked) closeButton.focus({ focusVisible: false });
      size();
      inner.scrollTo?.(0, 0);
    },
    close,
    destroy() {
      opener = null;
      close();
      view?.removeEventListener('resize', onResize);
      for (const name of closeOn) doc.removeEventListener(name, close);
      dialog.remove();
    },
  };
}
