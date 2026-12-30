import type { LightboxShown, LightboxZoom } from './lightbox';
import {
  type ZoomRange,
  atFit,
  canZoom,
  clampScale,
  openingScale,
  stepScale,
  toggleScale,
  zoomRange,
} from './zoom-scale';

/** The zoom buttons' accessible names, and what a screen reader hears. */
export interface ZoomText {
  /** Accessible name of the group of buttons. */
  group: string;
  /** Name of the button that zooms in. */
  zoomIn: string;
  /** Name of the button that zooms out. */
  zoomOut: string;
  /** Name of the button that fits the content in the dialog again. */
  fit: string;
  /** What a screen reader hears after a zoom: the scale as a percentage of the natural size. */
  level: (percent: number) => string;
}

/** SVG markup for the buttons' icons. */
export interface ZoomIcons {
  /** The button that zooms in. */
  zoomIn?: string;
  /** The button that zooms out. */
  zoomOut?: string;
  /** The button that fits the content in the dialog again. */
  fit?: string;
}

/** What `zoom()` takes. */
export interface ZoomOptions {
  /**
   * The largest scale the reader can zoom to. The default is 4, and 1 for an image,
   * which blurs past its own size.
   */
  max?: number;
  /** Show the buttons' names in the browser's tooltips, from `title`. Default `true`. */
  tooltips?: boolean;
  /** Replacement text, for example to translate it. */
  text?: Partial<ZoomText>;
  /**
   * SVG markup to use for the buttons' icons, in place of the library's own. It
   * goes into the page as it is, so it must be markup you trust, never user input.
   * An icon that is missing or empty stays as it was.
   */
  icons?: ZoomIcons;
}

const DEFAULT_TEXT: ZoomText = {
  group: 'Zoom',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit to view',
  level: (percent) => `${percent}%`,
};

const DEFAULT_MAX = 4;

/** How long a button or key press takes to reach its scale, in milliseconds. */
const GLIDE = 180;

/** A pause this long means the zoom has settled, so a run of presses is announced once. */
const SETTLE = 400;

/** Scales this close look the same, so there is nothing to glide between. */
const SAME_SCALE = 0.0005;

/** How far an arrow key scrolls, in pixels, and a page key, as a fraction of the view. */
const LINE = 40;
const PAGE = 0.9;

/** The most one wheel event counts for. A mouse wheel sends far more than a trackpad pinch. */
const WHEEL_MOST = 30;

/** Further than this, in pixels, a press of the mouse is a drag and not a click. */
const DRAG_SLOP = 4;

/** What counts as a tap, and as two of them, in milliseconds and pixels. */
const TAP_TIME = 300;
const TAP_SLOP = 12;
const DOUBLE_TAP_TIME = 320;
const DOUBLE_TAP_SLOP = 40;

/** A finger that lifts this soon after a pinch is the end of it, not a tap. */
const AFTER_PINCH = 400;

/** Some browsers follow a double-tap with a `dblclick`, which comes within this time. */
const AFTER_DOUBLE_TAP = 500;

/** The slide that shows there is more: when it starts, how long it takes and how far it goes. */
const NUDGE_DELAY = 650;
const NUDGE = 900;
const NUDGE_DISTANCE = 48;

/** The least time between two pulses. The animation itself is shorter. */
const PULSE_EVERY = 1500;

const PULSE_CLASS = 'mermaid-lightbox-zoom-pulse';
const PANNABLE_CLASS = 'mermaid-lightbox-pannable';
const PANNING_CLASS = 'mermaid-lightbox-panning';

/** A page's own icon, and the button that has one. See style.css. */
const ICON_CLASS = 'mermaid-lightbox-icon';
const HAS_ICON_CLASS = 'mermaid-lightbox-has-icon';

/** The height that the buttons take from the content, which zoom.css pads it by. */
const SPACE_PROPERTY = '--mermaid-lightbox-zoom-space';

/** How far the caption is from the bottom of the space, for an image that doesn't fill it. */
const LIFT_PROPERTY = '--mermaid-lightbox-zoom-lift';

/** What scales with its width and height. A larger box alone leaves other content's text as it was. */
const SCALES_WITH_BOX = /^(svg|img|canvas|video)$/i;

/** A point of the content, as fractions of its width and height. */
interface Anchor {
  fx: number;
  fy: number;
}

/** What a pinch started from. `distance` is between the fingers; a Safari gesture starts at 1. */
interface Pinch {
  distance: number;
  scale: number;
  anchor: Anchor | null;
}

/** Where and when a pointer went down or a tap landed. In a drag, where it was last. */
interface Press {
  id: number;
  x: number;
  y: number;
  time: number;
}

/** Safari's trackpad pinch, which TypeScript's DOM types leave out. */
type GestureEvent = MouseEvent & { scale: number };

const distanceTo = (event: PointerEvent, from: Press) =>
  Math.hypot(event.clientX - from.x, event.clientY - from.y);

/**
 * Zoom for the enlarged view: pass `zoom()` as the `zoom` option of
 * `enhanceMermaid()`, `enhanceImages()` or `enhanceLightbox()`, and load
 * `zoom.css` beside `style.css`.
 */
export function zoom(options: ZoomOptions = {}): LightboxZoom {
  const text = { ...DEFAULT_TEXT, ...options.text };
  const { tooltips = true, icons = {} } = options;

  return (dialog) => {
    const doc = dialog.ownerDocument;
    const view = doc.defaultView ?? globalThis;
    const panel = dialog.querySelector<HTMLElement>('.mermaid-lightbox-panel')!;
    const inner = dialog.querySelector<HTMLElement>('.mermaid-lightbox-inner')!;
    // With no frame the buttons are beside the close button, and only the caption is below.
    const bare = dialog.classList.contains('mermaid-lightbox-bare');

    // What is open, and what the reader has done to it. `scale` is the scale on
    // screen; `goal` is the one being glided to, and the same when nothing glides.
    let shown: LightboxShown | null = null;
    let range: ZoomRange | null = null;
    // The scale the core works out.
    let coreScale = 0;
    let scale = 0;
    let goal = 0;
    let zoomed = false;

    // What the reader's hands are doing. `dragged` is whether the click that
    // ends a drag is still to come.
    let press: Press | null = null;
    let dragging = false;
    let dragged = false;
    let lastTap: Press | null = null;
    let doubleTapTime = -Infinity;
    let pinch: Pinch | null = null;
    let pinchEndTime = -Infinity;
    let gesture: Pinch | null = null;

    let cancelGlide: (() => void) | undefined;
    let cancelNudge: (() => void) | undefined;
    let cuesFrame = 0;
    let levelTimer: ReturnType<typeof setTimeout> | undefined;
    let nudgeTimer: ReturnType<typeof setTimeout> | undefined;
    let pulseTimer: ReturnType<typeof setTimeout> | undefined;

    const addButton = (
      part: string,
      name: string,
      svg: string | undefined,
      onPress: () => void,
    ) => {
      const button = doc.createElement('button');
      button.type = 'button';
      button.className = `mermaid-lightbox-zoom-${part}`;
      button.setAttribute('aria-label', name);
      if (tooltips) button.title = name;
      // The core's setIcon(), of which this file can import only the types.
      if (svg) {
        const icon = doc.createElement('span');
        icon.className = ICON_CLASS;
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = svg;
        button.classList.add(HAS_ICON_CLASS);
        button.append(icon);
      }
      button.addEventListener('click', () => {
        if (button.getAttribute('aria-disabled') !== 'true') onPress();
      });
      group.append(button);
      return button;
    };

    const canZoomNow = () => range !== null && canZoom(range);

    /** Dim a button without `disabled`, which would drop its focus and the keys with it. */
    const dim = (button: HTMLElement, dimmed: boolean) => {
      if (dimmed) button.setAttribute('aria-disabled', 'true');
      else button.removeAttribute('aria-disabled');
    };

    const showButtons = () => {
      const zoomable = canZoomNow();
      dialog.classList.toggle('mermaid-lightbox-zoomable', zoomable);
      group.hidden = !zoomable;
    };

    const updateButtons = () => {
      if (!range) return;
      dim(outButton, goal <= range.floor);
      dim(fitButton, atFit(goal, range));
      dim(inButton, goal >= range.ceiling);
    };

    const announceSoon = () => {
      view.clearTimeout(levelTimer);
      levelTimer = view.setTimeout(() => {
        level.textContent = text.level(Math.round(scale * 100));
      }, SETTLE);
    };

    const prefersStill = () => view.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    /** Call `draw` each frame with how far through it is, up to 1. Returns how to stop. */
    const animate = (duration: number, draw: (progress: number) => void) => {
      // From the first frame, as another document's frames count from another time.
      let start: number | undefined;
      const step = (now: number) => {
        start ??= now;
        const progress = Math.min(1, (now - start) / duration);
        draw(progress);
        if (progress < 1) frame = view.requestAnimationFrame(step);
      };
      let frame = view.requestAnimationFrame(step);
      return () => view.cancelAnimationFrame(frame);
    };

    const stopGlide = () => cancelGlide?.();

    const stopNudge = () => {
      view.clearTimeout(nudgeTimer);
      cancelNudge?.();
    };

    const endPulse = () => {
      view.clearTimeout(pulseTimer);
      group.classList.remove(PULSE_CLASS);
    };

    const endPress = () => {
      press = null;
      if (!dragging) return;
      dragging = false;
      dragged = true;
      inner.classList.remove(PANNING_CLASS);
    };

    /** Back to how it is before anything opens. */
    const reset = () => {
      stopGlide();
      stopNudge();
      endPulse();
      endPress();
      view.cancelAnimationFrame(cuesFrame);
      view.clearTimeout(levelTimer);
      level.textContent = '';
      shown?.node.style.removeProperty('zoom');
      shown = range = lastTap = pinch = gesture = null;
      zoomed = dragged = false;
    };

    /** How far the content can scroll each way. */
    const roomAcross = () => inner.scrollWidth - inner.clientWidth;
    const roomDown = () => inner.scrollHeight - inner.clientHeight;

    const canScroll = () => roomAcross() > 1 || roomDown() > 1;

    /** The sides with more of the content beyond them. */
    const sidesWithMore = () => {
      // The top border, as a scrollbar is never on that side to be counted in.
      const borders = 2 * inner.clientTop;
      const hasScrollbars =
        inner.offsetWidth - inner.clientWidth - borders > 1 ||
        inner.offsetHeight - inner.clientHeight - borders > 1;
      // Scrollbars that take up space already show that there is more.
      if (!shown || hasScrollbars) return [];
      // From the boxes, as `scrollLeft` counts the other way in right-to-left pages.
      const box = shown.node.getBoundingClientRect();
      const seen = inner.getBoundingClientRect();
      return [
        ...(['left', 'top'] as const).filter((side) => box[side] < seen[side] - 1),
        ...(['right', 'bottom'] as const).filter((side) => box[side] > seen[side] + 1),
      ];
    };

    /** Set the cursor and the edge fades for where the content is scrolled to. */
    const updateCues = () => {
      const zoomable = canZoomNow();
      inner.classList.toggle(PANNABLE_CLASS, zoomable && canScroll());
      const more = zoomable ? sidesWithMore().join(' ') : '';
      if (more) inner.dataset.more = more;
      else delete inner.dataset.more;
    };

    /** Slide the content a little way and back, to show that it goes on. */
    const nudge = () => {
      const across = roomAcross() > 1;
      const room = across ? roomAcross() : roomDown();
      if (prefersStill() || !canZoomNow() || room <= 1) return;
      const rightToLeft = across && view.getComputedStyle(inner).direction === 'rtl';
      const distance = Math.min(NUDGE_DISTANCE, room) * (rightToLeft ? -1 : 1);
      cancelNudge = animate(NUDGE, (progress) => {
        inner[across ? 'scrollLeft' : 'scrollTop'] = distance * Math.sin(progress * Math.PI);
      });
    };

    /** Draw the eye to the buttons. The class stays on until the next pulse is allowed. */
    const pulse = () => {
      if (group.classList.contains(PULSE_CLASS)) return;
      group.classList.add(PULSE_CLASS);
      pulseTimer = view.setTimeout(endPulse, PULSE_EVERY);
    };

    /** The space that the view keeps at the ends of the content, clear of the buttons. */
    const spaceAtEnds = () => {
      const style = view.getComputedStyle(inner);
      const [top, bottom, left, right] = [
        style.paddingTop,
        style.paddingBottom,
        style.paddingLeft,
        style.paddingRight,
      ].map((value) => parseFloat(value) || 0) as [number, number, number, number];
      return { top, across: left + right, down: top + bottom };
    };

    /** Client (x, y), or the middle of what is clear of the buttons for whichever isn't given. */
    const viewPoint = (x?: number, y?: number) => {
      const box = inner.getBoundingClientRect();
      const { top, down } = spaceAtEnds();
      return { x: x ?? box.left + box.width / 2, y: y ?? box.top + top + (box.height - down) / 2 };
    };

    /** The point of the content at client (x, y); null when it has no layout. */
    const anchorAt = (x?: number, y?: number): Anchor | null => {
      const box = shown?.node.getBoundingClientRect();
      if (!box?.width || !box.height) return null;
      const point = viewPoint(x, y);
      return { fx: (point.x - box.left) / box.width, fy: (point.y - box.top) / box.height };
    };

    /** Size the content for `scale`. Returns the scale for the core to size it at. */
    const resize = ({ node, natural }: LightboxShown) => {
      const { style } = node;
      const sizedByBox = SCALES_WITH_BOX.test(node.tagName);
      const boxScale = sizedByBox ? scale : coreScale;
      style.width = `${natural.width * boxScale}px`;
      style.height = `${natural.height * boxScale}px`;
      if (sizedByBox) return scale;

      style.removeProperty('zoom');
      let factor = scale / coreScale;
      if (factor !== 1) style.setProperty('zoom', `${factor}`);
      // Small text is wider than its share, so a table could end up past the
      // edge of a view it should fit. Each try gets closer.
      const { across, down } = spaceAtEnds();
      const mostWidth = Math.max(natural.width * scale, inner.clientWidth - across);
      const mostHeight = Math.max(natural.height * scale, inner.clientHeight - down);
      let last = '';
      for (let tries = 0; factor < 1 && tries < 4; tries++) {
        const { width, height } = node.getBoundingClientRect();
        // A try that changed nothing means that no further one will.
        if (last === `${width} ${height}`) break;
        last = `${width} ${height}`;
        const over = Math.max(width / mostWidth, height / mostHeight);
        if (over <= 1.001) break;
        factor /= over;
        style.setProperty('zoom', `${factor}`);
      }
      return coreScale;
    };

    /** Show the content at `next`, scrolled so that `anchor` is at client (x, y). */
    const apply = (next: number, anchor: Anchor | null, x?: number, y?: number) => {
      if (!shown) return;
      if (next !== scale) announceSoon();
      scale = next;
      resize(shown);
      if (anchor) {
        const box = shown.node.getBoundingClientRect();
        const point = viewPoint(x, y);
        inner.scrollLeft += box.left + anchor.fx * box.width - point.x;
        inner.scrollTop += box.top + anchor.fy * box.height - point.y;
      }
      updateCues();
    };

    /**
     * Zoom to `target`, keeping the point at client (x, y), or the middle of the
     * view, where it is. `anchor` is the point of the content to put there
     * instead. Every zoom goes through here.
     */
    const zoomTo = (
      target: number,
      x?: number,
      y?: number,
      glide = false,
      anchor: Anchor | null = anchorAt(x, y),
    ) => {
      // A pinch that starts from no distance has no scale to go to.
      if (!range || !canZoomNow() || !Number.isFinite(target)) return;
      stopGlide();
      const from = scale;
      const next = clampScale(target, range);
      if (next !== goal) zoomed = true;
      goal = next;
      updateButtons();

      // The glide multiplies, so it can't start from 0.
      if (!glide || prefersStill() || from <= 0 || Math.abs(from - next) < SAME_SCALE) {
        apply(next, anchor, x, y);
        return;
      }
      cancelGlide = animate(GLIDE, (progress) => {
        const eased = 1 - (1 - progress) ** 3;
        // The end is set as it is, so rounding can't leave it a hair off.
        apply(progress < 1 ? from * (next / from) ** eased : next, anchor, x, y);
      });
    };

    // From the goal, so two quick presses make two steps.
    const stepTo = (direction: 1 | -1) => {
      if (range) zoomTo(stepScale(goal, direction, range), undefined, undefined, true);
    };
    const zoomIn = () => stepTo(1);
    const zoomOut = () => stepTo(-1);
    const zoomToFit = () => {
      if (range) zoomTo(range.fit, undefined, undefined, true);
    };

    /** Scroll as far as `key` asks for. Returns whether there was room to. */
    const scrollByKey = (key: string) => {
      const page = inner.clientHeight * PAGE;
      const end = inner.scrollHeight;
      const by = {
        ArrowLeft: [-LINE, 0],
        ArrowRight: [LINE, 0],
        ArrowUp: [0, -LINE],
        ArrowDown: [0, LINE],
        PageUp: [0, -page],
        PageDown: [0, page],
        Home: [0, -end],
        End: [0, end],
      }[key];
      if (!by || !canScroll()) return false;
      // The rest of a glide would scroll it back.
      if (scale !== goal) zoomTo(goal);
      const { scrollLeft, scrollTop } = inner;
      // The page's own style can't make this one smooth.
      inner.scrollBy({ left: by[0]!, top: by[1]!, behavior: 'instant' });
      return inner.scrollLeft !== scrollLeft || inner.scrollTop !== scrollTop;
    };

    /** Whether a key pressed on `el` types into it or changes its value. */
    const takesTyping = (el: HTMLElement) =>
      el.isContentEditable || el.closest('input, select, textarea') !== null;

    const onKey = (event: KeyboardEvent) => {
      // With a modifier these are the browser's own zoom.
      if (event.ctrlKey || event.metaKey || event.altKey || !canZoomNow()) return;
      // The enlarged content can be a copy of anything, form controls included.
      if (takesTyping(event.target as HTMLElement)) return;
      if (event.key === '+' || event.key === '=') zoomIn();
      else if (event.key === '-') zoomOut();
      else if (event.key === '0') zoomToFit();
      else if (!scrollByKey(event.key)) return;
      event.preventDefault();
    };

    /** Listen on `target`, but only act while the content can be zoomed. */
    const on = <E extends Event>(
      target: HTMLElement,
      type: string,
      handle: (event: E) => void,
      options?: AddEventListenerOptions,
    ) =>
      target.addEventListener(
        type,
        (event) => {
          if (canZoomNow()) handle(event as E);
        },
        options,
      );

    const onWheel = (event: WheelEvent) => {
      const { deltaX, deltaY, clientX, clientY } = event;
      // A trackpad pinch arrives as a wheel with Ctrl held.
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        const delta = Math.min(WHEEL_MOST, Math.max(-WHEEL_MOST, deltaY));
        zoomTo(goal * Math.exp(-delta / 100), clientX, clientY);
        return;
      }
      if (!inner.contains(event.target as Node)) return;
      const across = event.shiftKey || Math.abs(deltaX) > Math.abs(deltaY);
      if ((across ? roomAcross() : roomDown()) <= 1) pulse();
    };

    const toggleAt = ({ clientX, clientY }: MouseEvent) => {
      if (range) zoomTo(toggleScale(goal, range), clientX, clientY, true);
    };

    const pressFrom = (event: PointerEvent): Press => ({
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
    });

    const isOnScrollbar = (event: PointerEvent) => {
      const box = inner.getBoundingClientRect();
      const x = event.clientX - box.left - inner.clientLeft;
      const y = event.clientY - box.top - inner.clientTop;
      return x < 0 || y < 0 || x >= inner.clientWidth || y >= inner.clientHeight;
    };

    const onPointerDown = (event: PointerEvent) => {
      endPress();
      if (event.button !== 0 || isOnScrollbar(event)) return;
      // In a field a drag selects the text, and a double-tap a word of it.
      if (!takesTyping(event.target as HTMLElement)) press = pressFrom(event);
    };

    const onPointerMove = (event: PointerEvent) => {
      // A finger scrolls without help.
      if (press?.id !== event.pointerId || event.pointerType !== 'mouse') return;
      // Released where this element didn't hear of it.
      if (!(event.buttons & 1)) {
        endPress();
        return;
      }
      if (!dragging) {
        // With nowhere to move to, it is still a click, however shaky.
        if (distanceTo(event, press) <= DRAG_SLOP || !canScroll()) return;
        dragging = true;
        inner.setPointerCapture(event.pointerId);
        inner.classList.add(PANNING_CLASS);
        // A glide would pull the content back, so it ends where it has got to.
        stopGlide();
        goal = scale;
        updateButtons();
      }
      // From the last move, as a wheel or a key can scroll or zoom it in between.
      inner.scrollLeft += press.x - event.clientX;
      inner.scrollTop += press.y - event.clientY;
      press.x = event.clientX;
      press.y = event.clientY;
    };

    const onPointerUp = (event: PointerEvent) => {
      const down = press;
      endPress();
      if (event.pointerType !== 'touch' || down?.id !== event.pointerId) return;
      const now = event.timeStamp;
      if (pinch || now - pinchEndTime < AFTER_PINCH) return;
      if (now - down.time >= TAP_TIME || distanceTo(event, down) >= TAP_SLOP) return;
      if (
        lastTap &&
        now - lastTap.time < DOUBLE_TAP_TIME &&
        distanceTo(event, lastTap) < DOUBLE_TAP_SLOP
      ) {
        lastTap = null;
        doubleTapTime = now;
        toggleAt(event);
      } else {
        lastTap = pressFrom(event);
      }
    };

    const onDoubleClick = (event: MouseEvent) => {
      if (event.timeStamp - doubleTapTime < AFTER_DOUBLE_TAP) return;
      if (!takesTyping(event.target as HTMLElement)) toggleAt(event);
    };

    const startPinch = (distance: number, x: number, y: number): Pinch => ({
      distance,
      scale,
      anchor: anchorAt(x, y),
    });
    const movePinch = (from: Pinch, distance: number, x: number, y: number) =>
      zoomTo((from.scale * distance) / from.distance, x, y, false, from.anchor);

    /** The distance between two fingers and the point between them; null for any other number. */
    const twoFingers = ({ touches }: TouchEvent) => {
      const a = touches[0];
      const b = touches[1];
      if (!a || !b || touches.length > 2) return null;
      return [
        Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        (a.clientX + b.clientX) / 2,
        (a.clientY + b.clientY) / 2,
      ] as const;
    };

    // For fingers put down and lifted, so a pinch starts afresh when a third one goes.
    const onFingers = (event: TouchEvent) => {
      const fingers = twoFingers(event);
      if (pinch && !fingers) pinchEndTime = event.timeStamp;
      pinch = fingers && startPinch(...fingers);
    };

    const onTouchMove = (event: TouchEvent) => {
      const fingers = twoFingers(event);
      if (!pinch || !fingers) return;
      if (event.cancelable) event.preventDefault();
      movePinch(pinch, ...fingers);
    };

    // An iPhone sends these for two fingers as well, which the touches already handle.
    const onGesture = (event: GestureEvent) => {
      event.preventDefault();
      const { type, clientX, clientY } = event;
      if (pinch || type === 'gestureend') gesture = null;
      else if (type === 'gesturestart') gesture = startPinch(1, clientX, clientY);
      else if (gesture) movePinch(gesture, event.scale, clientX, clientY);
    };

    const group = doc.createElement('div');
    group.className = 'mermaid-lightbox-zoom';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', text.group);
    group.hidden = true;
    const outButton = addButton('out', text.zoomOut, icons.zoomOut, zoomOut);
    const fitButton = addButton('fit', text.fit, icons.fit, zoomToFit);
    const inButton = addButton('in', text.zoomIn, icons.zoomIn, zoomIn);
    const level = doc.createElement('span');
    level.className = 'mermaid-lightbox-zoom-level';
    level.setAttribute('aria-live', 'polite');
    group.append(level);
    inner.after(group);

    // On the dialog, as a pinch over the buttons or the backdrop would zoom the page.
    on(dialog, 'wheel', onWheel, { passive: false });
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) on(dialog, type, onGesture);
    on(inner, 'scroll', updateCues);
    on(inner, 'dragstart', (event) => event.preventDefault());
    on(inner, 'pointerdown', onPointerDown);
    on(inner, 'pointermove', onPointerMove);
    on(inner, 'pointerup', onPointerUp);
    on(inner, 'pointercancel', endPress);
    on(inner, 'dblclick', onDoubleClick);
    for (const type of ['touchstart', 'touchend', 'touchcancel']) {
      on(inner, type, onFingers, { passive: true });
    }
    on(inner, 'touchmove', onTouchMove, { passive: false });

    // The reader has started, so there is nothing left to show them, and no
    // click is still to come from the drag before.
    const onInput = () => {
      stopNudge();
      dragged = false;
    };
    for (const type of ['wheel', 'pointerdown', 'touchstart', 'gesturestart', 'keydown']) {
      dialog.addEventListener(type, onInput, { capture: true, passive: true });
    }
    // On the dialog, as a drag can end over the backdrop, where a click closes it.
    dialog.addEventListener(
      'click',
      (event) => {
        if (dragged) {
          event.preventDefault();
          event.stopPropagation();
        }
        onInput();
      },
      true,
    );
    dialog.addEventListener('keydown', onKey);
    dialog.addEventListener('close', () => {
      // Browsers fire `close` late, so it can land after the next opening.
      if (dialog.open) return;
      reset();
      showButtons();
      updateCues();
    });

    /** The height from the top of the buttons down, by the layout, as they may be rising in. */
    const buttonsHeight = () => Math.max(0, panel.clientHeight - group.offsetTop);

    /** The caption's height, with the gap above it. The core has taken it off already. */
    const captionHeight = () => {
      const caption = panel.querySelector<HTMLElement>('.mermaid-lightbox-caption');
      const gap = parseFloat(view.getComputedStyle(panel).rowGap) || 0;
      return caption ? caption.offsetHeight + gap : 0;
    };

    return (content, available, given) => {
      stopGlide();
      // The core passes a new object each time it opens, and the same one on a resize.
      if (content !== shown) {
        reset();
        shown = content;
        nudgeTimer = view.setTimeout(nudge, NUDGE_DELAY);
      }
      const { node, natural, limits } = content;
      const cap = options.max ?? (node.tagName === 'IMG' ? 1 : DEFAULT_MAX);
      const fitted = zoomed && range !== null && atFit(goal, range);
      let opening = given;
      coreScale = given;
      // Without standardised CSS zoom, HTML can't be zoomed or measured reliably.
      const scalable = SCALES_WITH_BOX.test(node.tagName) || 'currentCSSZoom' in node;
      range = scalable ? zoomRange(natural, available, limits, opening, cap) : null;
      showButtons();
      if (canZoomNow()) {
        const space = bare ? captionHeight() : buttonsHeight();
        inner.style.setProperty(SPACE_PROPERTY, `${space}px`);
        const height = bare ? available.height : available.height - space;
        const clear = { width: available.width, height };
        opening = openingScale(natural, clear, limits, given);
        range = zoomRange(natural, clear, limits, opening, cap);
        // The view fills the screen, so the caption comes up to the image it is about.
        const lift = Math.max(0, (height - natural.height * range.home) / 2);
        if (bare) panel.style.setProperty(LIFT_PROPERTY, `${lift}px`);
      } else {
        zoomed = false;
        endPress();
        // The end of either would go unheard.
        pinch = gesture = null;
      }
      // Once the reader has zoomed it is their scale, or fit if that is what they chose.
      if (!zoomed || !range) goal = opening;
      else goal = fitted ? range.fit : clampScale(goal, range);
      if (zoomed && goal !== scale) announceSoon();
      scale = goal;
      updateButtons();
      // The core gives the content its size once this returns.
      view.cancelAnimationFrame(cuesFrame);
      cuesFrame = view.requestAnimationFrame(updateCues);
      return resize(content);
    };
  };
}
