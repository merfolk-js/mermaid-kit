import { enhanceWith } from './content';
import type { ContentLightboxHandle } from './content';
import type { LightboxZoom } from './lightbox';
import type { LightboxIcons } from './name';
import type { Size } from './scale';

/** The accessible names `enhanceImages()` gives its buttons and dialog. */
export interface ImageText {
  /** Accessible name of an image's Enlarge button, given its alt text. */
  enlarge: (alt: string) => string;
  /** Accessible name of the dialog, given the image's alt text. */
  enlarged: (alt: string) => string;
  /** Accessible name of the dialog's close button. */
  close: string;
}

/** What `enhanceImages()` takes. */
export interface ImageOptions {
  /**
   * Selects the images to enlarge. Images inside a link or a Mermaid diagram,
   * and in either dialog, are skipped, and so is any image under a `data-mermaid-lightbox="off"` attribute, unless a nearer
   * one says `"on"`.
   * @default 'img'
   */
  selector?: string;
  /**
   * Where to look for images.
   * @default document
   */
  root?: Document | Element;
  /** Names of events on `document` that close the dialog. */
  closeOn?: readonly string[];
  /**
   * Open the dialog when the image itself is clicked.
   * @default true
   */
  openOnImageClick?: boolean;
  /**
   * Watch for images added later.
   * @default true
   */
  observe?: boolean;
  /**
   * Smallest scale an image is shown at; one that needs to be smaller to fit
   * scrolls instead. The default always fits it.
   * @default 0
   */
  minScale?: number;
  /**
   * Largest scale an image is shown at. Above 1 it would blur.
   * @default 1
   */
  maxScale?: number;
  /**
   * Put the image in a panel, as a diagram is. Without one there is only the
   * image, on a backdrop in the page's background color. It grows out of its
   * place on the page, and a click anywhere takes it back; with `zoom`, a click
   * anywhere but on the image.
   * @default false
   */
  frame?: boolean;
  /**
   * What to say under the enlarged image, given the one on the page: text, or an
   * element whose content is copied, links and all. Nothing, or an empty string,
   * shows no caption. The default is the `<figcaption>` of the `<figure>` it is in.
   */
  caption?: (img: HTMLImageElement) => string | Element | null | undefined;
  /** Replacement text for accessible names, for example to translate them. */
  text?: Partial<ImageText>;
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

/** What `enhanceImages()` returns. */
export type ImageLightboxHandle = ContentLightboxHandle<HTMLImageElement>;

const DEFAULT_TEXT: ImageText = {
  enlarge: (alt) => (alt ? `Enlarge image: ${alt}` : 'Enlarge image'),
  enlarged: (alt) => (alt ? `Enlarged image: ${alt}` : 'Enlarged image'),
  close: 'Close enlarged image',
};

/**
 * An image's full size. A responsive image's natural size is only that of the
 * candidate the browser picked for the page, so take the widest its `srcset`
 * offers. Null until the image has loaded.
 */
function fullSize(img: HTMLImageElement): Size | null {
  const { naturalWidth, naturalHeight } = img;
  if (!naturalWidth || !naturalHeight) return null;
  const widths = [...img.srcset.matchAll(/\s(\d+)w/g)].map((match) => Number(match[1]));
  const width = Math.max(naturalWidth, ...widths);
  return { width, height: (width * naturalHeight) / naturalWidth };
}

/** A new image showing the widest candidate, not the one sized for the page. */
function copyImage(img: HTMLImageElement) {
  const copy = img.ownerDocument.createElement('img');
  copy.alt = img.alt;
  if (img.srcset) {
    copy.srcset = img.srcset;
    copy.sizes = `${fullSize(img)!.width}px`;
  }
  // With the first frame, as it takes the place of the one on the page.
  copy.decoding = 'sync';
  copy.src = img.currentSrc || img.src;
  return copy;
}

const figcaption = (img: HTMLImageElement) => img.closest('figure')?.querySelector('figcaption');

/**
 * Give every image that matches `selector` an Enlarge button that opens it in
 * the same modal dialog `enhanceMermaid()` uses. Nothing happens to images
 * until this is called. It is `enhanceLightbox()` with settings for images.
 */
export function enhanceImages(options: ImageOptions = {}): ImageLightboxHandle {
  const {
    selector = 'img',
    openOnImageClick = true,
    minScale = 0,
    maxScale = 1,
    frame = false,
    caption = figcaption,
  } = options;
  return enhanceWith<HTMLImageElement>(
    {
      ...options,
      selector,
      openOnClick: openOnImageClick,
      minScale,
      maxScale,
      copy: copyImage,
      size: fullSize,
      label: (img) => img.alt,
      text: { ...DEFAULT_TEXT, ...options.text },
    },
    {
      wrapClass: 'mermaid-lightbox-image',
      // Not an image in a link, whose click already goes somewhere, nor one
      // drawn into a diagram's labels.
      skip: 'a, svg',
      accept: (el) => el.tagName === 'IMG',
      bare: !frame,
      caption: (el) => caption(el as HTMLImageElement),
    },
  );
}
