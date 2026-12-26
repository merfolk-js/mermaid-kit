/** Shows a button's `aria-label` in a chip. See tooltip.css. */
const TIP_CLASS = 'mermaid-lightbox-tip';
/** Keeps the chip closed while its button has focus. */
const QUIET_CLASS = `${TIP_CLASS}-quiet`;

/** Holds a page's own icon, in place of the stylesheet's. */
export const ICON_CLASS = 'mermaid-lightbox-icon';
/** Switches off the stylesheet's icon on the button that has one. */
const HAS_ICON_CLASS = 'mermaid-lightbox-has-icon';

/** The icons of the buttons that every kind of content has, as SVG markup. */
export interface LightboxIcons {
  /** The Enlarge buttons. */
  enlarge?: string;
  /** The dialog's close button. */
  close?: string;
}

/** Set an attribute only if that changes it, so that a scan of a settled page writes nothing. */
export const setAttribute = (el: Element, name: string, value: string) => {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value);
};

/**
 * Name an icon button for assistive technology, and for everyone else with a
 * tooltip: the library's chip, or `title`. Never both, or two would show.
 */
export const nameButton = (button: Element, name: string, tooltips: boolean) => {
  setAttribute(button, 'aria-label', name);
  if (button.classList.contains(TIP_CLASS) !== tooltips) button.classList.toggle(TIP_CLASS);
  if (tooltips) button.removeAttribute('title');
  else setAttribute(button, 'title', name);
};

/**
 * Keep a chip closed until its button is next focused, for focus that a script
 * is about to move there. Every browser can take that for the keyboard's, such as
 * after a click on the diagram itself, and would leave the chip over the content.
 */
export const quietTip = (button: Element) => {
  const { classList } = button;
  if (!classList.contains(TIP_CLASS)) return;
  classList.add(QUIET_CLASS);
  button.addEventListener('blur', () => classList.remove(QUIET_CLASS), { once: true });
};

/**
 * Give a button this library created the page's own icon. The markup is the page
 * author's, so it is trusted. It is hidden from assistive technology, as the
 * button's name says what it does.
 */
export const setIcon = (button: Element, svg?: string) => {
  if (!svg) return;
  const icon = button.ownerDocument.createElement('span');
  icon.className = ICON_CLASS;
  icon.setAttribute('aria-hidden', 'true');
  icon.innerHTML = svg;
  button.classList.add(HAS_ICON_CLASS);
  button.append(icon);
};

/** Take the chip off a button that stays on the page. */
export const removeTip = (button: Element) => button.classList.remove(TIP_CLASS, QUIET_CLASS);
