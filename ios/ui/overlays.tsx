import { createContext, Fragment, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useMotionValue, useTransform, type MotionValue } from 'motion/react';
import { bare, morph, uncover } from './morph';
import { useLift } from './lift';
import { trapTab } from '../lib/focus';
import { UIKIT_SLOP, usePan, useSwallowNextClick } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { useLatest } from '../lib/latest';
import { useMouseScroll } from '../lib/mouseScroll';
import { animateTo, busy, prefersReducedMotion, rubberBand, spring } from '../lib/springs';
import { Icon, MenuIcon, sf, type Symbol } from './Icon';
import { setText } from './Lines';
import { Motion } from './Motion';
import { lastPress, Pressable } from './Pressable';
import './overlays.css';

const HEIGHT = 874;
/** A menu pours out of its button this long after the finger lifted, once the glass has sprung back. The app takes 105 ms or more, which feels stuck under a mouse. */
const LIFTED_MS = 40;
/** The page takes touches again this long after a menu began to close, while its glass still goes back. */
const SHUT_MS = 320;
/** The glass that goes back into each control. */
const goingBack = new WeakMap<Element, Element>();
/** A sheet comes from this far under the screen, and goes as far as this. */
const FROM_BELOW = 30;
const GONE = HEIGHT + 10.6;
/** A finger that comes down outside moves a sheet once it is this near to its edge. */
const REACHES = 10.6;
/** UIKit takes no touches while a sheet comes up. */
const PRESENTING_MS = 400;

/* ---------- What a page asks for ---------- */

/** A detent: UIKit's own two, or a height in points. */
export type Detent = 'medium' | 'large' | number;

export interface SheetOptions {
  detents?: Detent[];
  /** Covers the whole screen and cannot be dragged away. */
  full?: boolean;
  /** Shows the grabber on a sheet of one height too, or on none. */
  grabber?: boolean;
  /** A flick closes it from its full height too: the app's `flickClosesSheet`. */
  flicks?: boolean;
  /** Has a ground of its own, the app's `presentationBackground`: UIKit then draws it neither a rim nor a shadow. */
  solid?: boolean;
  onDismiss?: () => void;
}

export interface MenuItem {
  label: string;
  /** What VoiceOver says in its place. */
  spoken?: string;
  icon?: Symbol;
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  subtitle?: string;
  onSelect?: () => void;
  /** Its submenu, over the menu. */
  items?: MenuSection[];
  /** The symbol at the head of the submenu, semibold as its title. */
  openIcon?: Symbol;
}
export interface MenuSection {
  title?: string;
  /** SwiftUI's ControlGroup: small buttons side by side in one row, which leave the menu open. */
  controls?: { label: string; icon?: Symbol; text?: string; disabled?: boolean; onSelect: () => void }[];
  items: MenuItem[];
  /** Its items stand side by side as symbols, without their words. */
  icons?: boolean;
}

/** A page that a held element shows over its menu, in place of itself. A tap on it goes there. */
export interface Peek { page: ReactNode; open: () => void }

export interface AlertButton {
  label: string;
  role?: 'cancel' | 'destructive';
  disabled?: boolean;
  /** Closed while the alert's field has no text. */
  needsText?: boolean;
  /** Hears what is in the alert's field. */
  onSelect?: (text: string) => void;
}
export interface AlertOptions {
  title: string;
  /** A text field under the message, with its text at the start. The app asks for a link and for `ascii` capitals without the bar of words over the keyboard. */
  field?: { placeholder: string; value?: string; link?: boolean; ascii?: boolean };
  message?: ReactNode;
  buttons: AlertButton[];
}

/** A confirmation may have no title. */
export type DialogOptions = Omit<AlertOptions, 'title' | 'field'> & { title?: string };

type MenuSections = MenuSection[] | (() => MenuSection[]);
/** `picker`: the control stands at a row's end, and its menu covers it from that end. `held`: the finger is still
    on it, so the menu starts from it as large as the press has made it. `text`: the menu keeps to the outer edge of
    its control and to the half of the screen that has more room, as that of a header's button does too. `bottom`: a button of the bar at the end of the page, whose glass the menu covers. */
type MenuFrom = 'picker' | 'held' | 'back' | 'text' | 'bottom';
/** The held row of a plain list, which VoiceOver still finds at its place while the list's cell is lifted. */
type HeldRow = { label: string; box: DOMRect };
export interface Overlays {
  sheet: (content: ReactNode, options?: SheetOptions) => void;
  /** `sections` as a function is called on every render of the menu and may use hooks, for a menu that changes while open. */
  menu: (anchor: Element, sections: MenuSections, from?: MenuFrom) => void;
  /** The menu of a held element, which lifts off the page. `row`: the control in it that is held. Use `ContextMenu`. */
  contextMenu: (element: HTMLElement, sections: MenuSection[], peek?: Peek) => void;
  alert: (options: AlertOptions) => void;
  /** SwiftUI's `confirmationDialog`, which iOS 26 grows out of the control that asked. */
  dialog: (options: DialogOptions, anchor?: Element | null) => void;
  /** Another panel than a menu that comes out of a pressed control and draws itself: `usePopover` of `ui/Popover`. */
  popover: (anchor: Element, draw: (from: Poured, layer: LayerProps) => ReactNode) => void;
  /** The app's toast of the page or sheet that shows; another message takes the place of the one that is there. */
  toast: (message: string, edge?: ToastState['edge']) => void;
}

/** An element's place without the growth of a press. */
function atRest(element: Element): DOMRect {
  const box = element.getBoundingClientRect();
  // `offsetHeight` is a whole number, and a menu would stand a pixel off.
  const style = getComputedStyle(element);
  const [width, height] = [parseFloat(style.width) || box.width, parseFloat(style.height) || box.height];
  const swings = parseFloat(style.translate.split(' ')[1]) || 0;
  return new DOMRect(box.x + (box.width - width) / 2, box.y + (box.height - height) / 2 - swings, width, height);
}

/** Side by side in the bar, buttons share one glass, and a menu grows out of all of it. */
const control = (element: Element) => element.closest<HTMLElement>('.bar-glass') ?? (element as HTMLElement);

/** Shows an element again whose menu has closed over it, at once and not as after a press. */
function comesBack(source: Element) {
  if (!(source instanceof HTMLElement)) return;
  source.style.transition = 'none';
  source.removeAttribute('data-in-menu');
  void source.offsetWidth;
  source.style.transition = '';
}

const OverlaysContext = createContext<Overlays | null>(null);
export function useOverlays(): Overlays {
  const value = useContext(OverlaysContext);
  if (!value) throw new Error('useOverlays needs an OverlayHost above it');
  return value;
}

/** What a page can ask of the sheet around it; null outside one. */
export interface InSheet {
  dismiss: () => void;
  expand: () => void;
  isLargest: () => boolean;
  /** Gives the sheet other heights and moves it to the lowest. */
  resize: (detents: Detent[]) => void;
  /** While on, nothing but the sheet's own buttons closes it: `interactiveDismissDisabled`. */
  keep: (on: boolean) => void;
  /** Takes hold of the sheet, unless another finger has it. */
  grab: () => Held | null;
}
/** `cancelled`: the finger was taken away, which closes nothing. */
interface Held { move: (dy: number) => void; end: (velocity: number, cancelled?: boolean) => void }
const SheetContext = createContext<InSheet | null>(null);
export const useSheet = () => useContext(SheetContext);

/* ---------- The host ---------- */

/** `grew`: how much higher than its button a menu stands, for the press. `glass`: where the glass is that was still going back to the button. */
export interface Poured { source: HTMLElement; anchor: DOMRect; grew?: number; glass?: DOMRect }
interface MenuProps extends Poured { sections: MenuSections; lifts?: boolean; row?: HeldRow; peek?: Peek; from?: MenuFrom }
/** `asked`: the name of the button that asked, for a dialog without a title. */
type DialogProps = DialogOptions & { anchor: DOMRect | null; source?: HTMLElement; asked?: string };
type Shown =
  | { kind: 'sheet'; content: ReactNode; options: SheetOptions }
  | { kind: 'menu'; options: MenuProps }
  | { kind: 'popover'; options: Poured & { draw: Parameters<Overlays['popover']>[1] } }
  | { kind: 'alert'; options: AlertOptions }
  | { kind: 'dialog'; options: DialogProps };
type Layer = Shown & { key: number; opener: Element | null; free?: boolean };

/** Shows sheets, menus and alerts over the app, each over the ones before it. Only the topmost takes input. */
export function OverlayHost({ children }: { children: ReactNode }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const [toasts, setToasts] = useState<ToastState[]>([]);
  const nextKey = useRef(1);
  const opening = useRef(false);
  /** A sheet shows the toasts of what is in it, and scales them with it. */
  const top = layers.findLast((layer) => layer.kind === 'sheet');
  const sheeted = useLatest(top !== undefined);

  const api = useMemo<Overlays>(() => {
    const add = (layer: Shown) => {
      const focused = document.activeElement;
      // What a menu or an alert opens as it goes finds no focus, and gives it back to what opened that.
      const isLost = !focused || focused === document.body || focused.closest('[inert]') !== null;
      setLayers((list) => [...list, { ...layer, key: nextKey.current++, opener: (isLost && list.findLast(({ kind }) => kind !== 'sheet')?.opener) || focused }]);
    };
    const pour = (anchor: Element, layer: (from: Poured) => Shown) => {
      const source = control(anchor);
      // The menu stands where the glass under the finger was as that let go: half as much higher as the press had made it grow.
      const grew = prefersReducedMotion() ? 0 : (source.getBoundingClientRect().height - atRest(source).height) / 4;
      const open = () => {
        // Opened again before its glass is back, it goes on from there.
        const old = goingBack.get(source);
        const glass = old?.isConnected ? old.getBoundingClientRect() : undefined;
        if (glass) setLayers((list) => list.filter((layer) => !(layer.free && (layer.kind === 'menu' || layer.kind === 'popover') && layer.options.source === source)));
        add(layer({ source, anchor: atRest(source), grew, glass }));
      };
      const wait = lastPress.on && (lastPress.on.contains(anchor) || anchor.contains(lastPress.on)) && !prefersReducedMotion() ? lastPress.over + LIFTED_MS - performance.now() : 0;
      if (wait <= 0) return open();
      if (opening.current) return;
      opening.current = true;
      source.setAttribute('data-opening', '');
      // Until then its glass stays as large as the press had made it.
      source.style.setProperty('--opens', `${Math.max(0.24, grew / 4)}`);
      busy(1);
      setTimeout(() => {
        busy(-1);
        opening.current = false;
        source.removeAttribute('data-opening');
        // Its page may be gone, or on its way, by now.
        if (source.isConnected && !source.closest('[inert], .nav[data-moving]')) open();
      }, wait);
    };
    return {
      sheet: (content, options = {}) => add({ kind: 'sheet', content, options }),
      menu: (anchor, sections, from) => pour(anchor, (poured) => ({ kind: 'menu', options: { ...poured, sections, from } })),
      popover: (anchor, draw) => pour(anchor, (poured) => ({ kind: 'popover', options: { ...poured, draw } })),
      contextMenu: (element, sections, peek) => {
        // Of a cell's rows iOS keeps the last within reach.
        const row = element.offsetWidth > 370 ? [element, ...element.querySelectorAll<HTMLElement>('*')].findLast((part) => part.matches('button')) : undefined;
        add({ kind: 'menu', options: { source: element, anchor: atRest(element), sections, peek, lifts: true, row: row && { label: row.getAttribute('aria-label') ?? row.innerText, box: atRest(row) } } });
      },
      alert: (options) => add({ kind: 'alert', options }),
      dialog: (options, anchor) => {
        const source = anchor?.closest<HTMLElement>('.bar-glass') ?? undefined;
        add({ kind: 'dialog', options: { ...options, anchor: anchor ? atRest(source ?? anchor) : null, source, asked: anchor?.getAttribute('aria-label') ?? undefined } });
      },
      toast: (message, edge = 'bottom') => {
        const page = sheeted.current ? null : [...document.querySelectorAll('.tab-page:not([data-away]) > .nav > .nav-page')].at(-1) ?? null;
        setToasts((list) => {
          const there = list.find((one) => !one.leaving && one.page === page);
          return there ? list.map((one) => (one === there ? { ...one, message, edge, said: one.said + 1 } : one)) : [...list, { key: nextKey.current++, page, message, edge, said: 0, leaving: false }];
        });
      },
    };
  }, [sheeted]);

  const backTo = useRef<Element | null>(null);
  /** Takes a layer away; one that still `draws` only gives the page back. */
  const remove = useCallback((layer: Layer, draws = false) => {
    setLayers((list) => (draws ? list.map((other) => (other.key === layer.key ? { ...other, free: true } : other)) : list.filter((other) => other.key !== layer.key)));
    if (layer.kind === 'sheet') setToasts((list) => list.filter(({ page }) => page));
    if (!layer.free) backTo.current = layer.opener;
  }, []);
  // The page takes no focus before it is free again.
  useLayoutEffect(() => {
    const opener = backTo.current;
    backTo.current = null;
    if (!(opener instanceof HTMLElement)) return;
    // What was removed by its own menu leaves the focus to the sheet it was in.
    (opener.isConnected ? opener : [...document.querySelectorAll<HTMLElement>('.layer > .sheet')].at(-1))?.focus({ preventScroll: true });
  }, [layers]);

  const toastOf = ({ key, ...toast }: ToastState) => (
    <Toast
      key={key}
      {...toast}
      over={() => setToasts((list) => list.map((one) => (one.key === key ? { ...one, leaving: true } : one)))}
      gone={() => setToasts((list) => list.filter((one) => one.key !== key))}
    />
  );

  return (
    <OverlaysContext.Provider value={api}>
      <div className="stage" inert={layers.some((layer) => !layer.free)} data-under-sheet={layers.some((layer) => layer.kind === 'sheet') ? '' : undefined}>
        {children}
      </div>
      {layers.map((layer, index) => {
        const above = layers.slice(index + 1);
        const props = { gone: (draws?: boolean) => remove(layer, draws), inert: above.some((other) => !other.free) };
        if (layer.kind === 'sheet') return <Sheet key={layer.key} {...layer.options} {...props} covered={above.some((other) => other.kind === 'sheet')} content={layer.content} toasts={layer === top ? toasts.filter(({ page }) => !page).map(toastOf) : null} />;
        if (layer.kind === 'menu') return <Menu key={layer.key} {...props} {...layer.options} />;
        if (layer.kind === 'popover') return <Fragment key={layer.key}>{layer.options.draw(layer.options, props)}</Fragment>;
        if (layer.kind === 'alert') return <Alert key={layer.key} {...props} {...layer.options} />;
        return <Dialog key={layer.key} {...props} {...layer.options} />;
      })}
      {toasts.map((toast) => toast.page && createPortal(toastOf(toast), toast.page, String(toast.key)))}
    </OverlaysContext.Provider>
  );
}

export interface LayerProps {
  gone: (draws?: boolean) => void;
  inert: boolean;
}

/* ---------- Sheet ---------- */

const LARGE_TOP = 62;
/** The app's SheetFlick, in points a second and points. */
const FLICK_SPEED = 1200;
const FLICK_TRAVEL = 40;
/** Names that iOS gives, not the app. */
const SYSTEM = { zh: { grabber: '表單控點' }, en: { grabber: 'Sheet Grabber' } };
/** Below its full height a sheet floats this far inside the screen's edges, all of it drawn smaller to fit. */
const FLOAT = 8;
const SHRINK = (402 - 2 * FLOAT) / 402;
const SAFE_BOTTOM = 34;
const heightOf = (detent: Detent) => (detent === 'medium' ? 469.7 : detent === 'large' ? HEIGHT - LARGE_TOP : detent + SAFE_BOTTOM);
/** Over another sheet iOS makes a half-high one this much lower. */
const STACKED_LESS = 5.7;
/** A full one leaves this much of the sheet below in sight, which shrinks to 16 pt inside the screen's edges. */
const STACKED_LOWER = 10;
const PUSHED = (402 - 2 * 16) / 402;
/** How far each open sheet is pushed back by the one over it, from 0 to 1. */
const pushes = new WeakMap<Element, MotionValue<number>>();
/** A sheet too low for its corners stands further inside, as a capsule and without room for the home indicator.
    shortcut: seen at 58 pt, and not at 460; where iOS changes over is a guess, measure when a sheet between the two comes up. */
const LOW = 107;
const LOW_FLOAT = 28;
const LOW_SHRINK = (402 - 2 * LOW_FLOAT) / 402;
const isLow = (detent: Detent): detent is number => typeof detent === 'number' && detent < LOW;
const topOf = (detent: Detent, stacked: boolean) => isLow(detent) ? HEIGHT - LOW_FLOAT - detent * LOW_SHRINK : (detent === 'large' ? LARGE_TOP + (stacked ? STACKED_LOWER : 0) : HEIGHT - FLOAT - (heightOf(detent) - (stacked && detent === 'medium' ? STACKED_LESS : 0)) * SHRINK);

function Sheet({ content, toasts, covered, detents: first = ['large'], full, flicks, solid = flicks, grabber, onDismiss, gone, inert }: SheetOptions & LayerProps & { content: ReactNode; toasts: ReactNode; covered: boolean }) {
  const [detents, resize] = useState(first);
  const layer = useRef<HTMLDivElement>(null);
  const [below, setBelow] = useState<Element | null>(null);
  useLayoutEffect(() => {
    const sheets = [...layer.current!.parentElement!.querySelectorAll(':scope > .layer > .sheet')];
    const under = sheets[sheets.indexOf(panel.current!) - 1];
    if (under && !under.matches('.sheet-full')) setBelow(under);
  }, []);
  const stacked = below !== null;
  const tops = useMemo(() => (full ? [0] : detents.map((detent) => topOf(detent, stacked)).sort((a, b) => a - b)), [detents, full, stacked]);
  const opened = useRef(performance.now());
  const y = useMotionValue(HEIGHT + FROM_BELOW);
  const panel = useRef<HTMLDivElement>(null);
  const outside = useRef<HTMLDivElement>(null);
  const held = useRef<Held | null>(null);
  /** How far the finger had gone when the sheet began to follow it. */
  const begun = useRef(0);
  const { locale } = useLocale();
  const leaving = useRef(false);
  const resting = useRef(0);
  const kept = useRef(false);
  const left = useLatest({ gone, onDismiss });
  const largest = tops[0];
  const lowest = tops[tops.length - 1];
  const large = topOf('large', stacked);
  const floats = (top: number) => (largest === 0 ? 0 : Math.min(1, Math.max(0, (top - large) / 120)));
  const floating = useTransform(y, floats);
  const low = !full && detents.every(isLow);
  const [float, shrink] = low ? [LOW_FLOAT, LOW_SHRINK] : [FLOAT, SHRINK];
  const pushed = useMotionValue(0);
  const scale = useTransform([floating, pushed], ([f, p]: number[]) => (1 - f * (1 - shrink)) * (1 - p * (1 - PUSHED)));
  const height = useTransform(y, (v) => (HEIGHT - floats(v) * float - Math.min(v, lowest)) / (1 - floats(v) * (1 - shrink)));
  const radius = useTransform(floating, (f) => low ? `${LOW / 2}px` : [38.5, 38.5, f * 53.4, f * 53.4].map((r) => `calc(${r}px * var(--smooth))`).join(' '));
  const dim = useTransform(y, [lowest, HEIGHT], [1, 0]);
  useLayoutEffect(() => void pushes.set(panel.current!, pushed), [pushed]);
  // The sheet below goes back as this one comes to its full height, also under a finger.
  useLayoutEffect(() => {
    const push = below && !full ? pushes.get(below) : undefined;
    if (!push) return;
    const start = lowest === large ? HEIGHT : lowest;
    const follow = (at: number) => push.set(Math.min(1, Math.max(0, (start - at) / (start - large))));
    follow(y.get());
    const stop = y.on('change', follow);
    return () => {
      stop();
      push.set(0);
    };
  }, [below, full, large, lowest, y]);

  // iOS gives a sheet that has been at its full height no shadow again.
  const [beenLarge, setBeenLarge] = useState(false);
  useEffect(() => y.on('change', (at) => at <= large && setBeenLarge(true)), [y, large]);

  const settle = useCallback((to: number, velocity?: number) => {
    leaving.current = to === GONE;
    resting.current = to;
    void animateTo(y, to, { ...spring('sheet'), velocity });
  }, [y]);

  // Gone once it is out of sight, not when its spring rests.
  useEffect(() => {
    let over = false;
    return y.on('change', (at) => {
      if (over || !leaving.current || at < HEIGHT - 1) return;
      over = true;
      left.current.gone();
      left.current.onDismiss?.();
    });
  }, [y]);

  useLayoutEffect(() => {
    if (!leaving.current) settle(lowest);
  }, [settle, lowest]);
  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);

  const grab = useCallback((): Held | null => {
    if (held.current || leaving.current || full) return null;
    y.stop();
    const from = y.get();
    return (held.current = {
      move: (dy) => {
        if (leaving.current) return;
        const next = from + dy;
        y.set(next < largest ? largest - rubberBand(largest - next, HEIGHT) : kept.current && next > lowest ? lowest + rubberBand(next - lowest, HEIGHT) : next);
      },
      end: (velocity, cancelled = false) => {
        held.current = null;
        if (leaving.current) return;
        const thrown = y.get() + velocity * 0.18;
        // From its full height a sheet with another height goes no further than that, but for the app's own flick.
        const stays = cancelled || kept.current || (tops.length > 1 && from <= largest + 1);
        if (stays && !cancelled && !kept.current && flicks && velocity >= FLICK_SPEED && y.get() - from >= FLICK_TRAVEL && panel.current!.querySelectorAll('.nav-page').length === 1) return settle(GONE, velocity);
        settle((stays ? tops : [...tops, GONE]).reduce((best, stop) => (Math.abs(stop - thrown) < Math.abs(best - thrown) ? stop : best)), velocity);
      },
    });
  }, [flicks, full, largest, lowest, settle, tops, y]);
  /** By the sheet itself, or from outside it. */
  const byPanel = useRef<Held | null>(null);
  const byOutside = useRef<Held | null>(null);

  usePan(panel, {
    axis: 'y',
    slop: UIKIT_SLOP,
    canStart: (info) => !full && !(info.target instanceof Element && info.target.closest('[data-no-sheet-drag]')) &&
      (info.pointerType === 'mouse' || !(info.target instanceof Element && info.target.closest('.page-scroll'))),
    onStart: (info) => {
      byPanel.current = grab();
      if (byPanel.current) begun.current = info.dy;
    },
    onMove: (info) => byPanel.current?.move(info.dy - begun.current),
    onEnd: (info, cancelled) => byPanel.current?.end(cancelled ? 0 : info.vy, cancelled),
  });
  // A finger that comes from outside takes the sheet along from its edge.
  usePan(outside, {
    axis: 'y',
    slop: UIKIT_SLOP,
    onStart: () => void (byOutside.current = null),
    onMove: (info) => {
      const edge = panel.current!.getBoundingClientRect().top - REACHES - info.startY;
      if (!byOutside.current) {
        if (info.dy < edge) return;
        byOutside.current = grab();
        if (!byOutside.current) return;
        begun.current = edge;
      }
      byOutside.current.move(info.dy - begun.current);
    },
    onEnd: (info, cancelled) => byOutside.current?.end(cancelled ? 0 : info.vy, cancelled),
  });

  const api = useMemo<InSheet>(() => ({
    dismiss: () => settle(GONE),
    keep: (on) => void (kept.current = on),
    expand: () => {
      if (y.get() !== largest) settle(largest);
    },
    isLargest: () => Math.abs(y.get() - largest) < 1,
    resize,
    grab,
  }), [grab, largest, settle, y]);

  return (
    <div ref={layer} className="layer" inert={inert} data-under-sheet={covered ? '' : undefined}>
      {/* iOS dims only the sheet below, in its own shape. */}
      {below && !full ? createPortal(<Motion className="sheet-over-dim" live={{ opacity: dim }} />, below) : null}
      {full ? null : <Motion className={below ? 'sheet-dim sheet-dim-clear' : 'sheet-dim'} live={{ opacity: dim }} ref={outside} onClick={(event) => kept.current || event.timeStamp - opened.current < PRESENTING_MS || settle(GONE)} />}
      {/* Only a floating one throws a shadow. */}
      {full || beenLarge || solid ? null : <Motion className={low ? 'sheet-shadow sheet-low' : 'sheet-shadow'} live={{ y, scale, height, borderRadius: radius, opacity: floating }} />}
      <Motion
        ref={panel}
        className={full ? 'sheet sheet-full' : low ? 'sheet sheet-low' : 'sheet'}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        live={{ y, scale, height, borderRadius: full ? 0 : radius }}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          event.preventDefault();
          if (!kept.current) settle(GONE);
        }}
      >
        {grabber ?? tops.length > 1 ? (
          <button type="button" className="sheet-grabber" data-glass-skip="" aria-label={SYSTEM[locale].grabber} onClick={() => settle(tops[(tops.indexOf(resting.current) - 1 + tops.length) % tops.length])} />
        ) : null}
        <SheetContext.Provider value={api}>{content}</SheetContext.Provider>
        {toasts}
      </Motion>
    </div>
  );
}

/* ---------- Toast ---------- */

interface ToastState {
  key: number;
  /** What it lies on, and goes away with; null in a sheet. */
  page: Element | null;
  message: string;
  edge: 'top' | 'bottom';
  /** How often another message took its place. */
  said: number;
  leaving: boolean;
}

const TOAST_MS = 2500;
/** The room between the app's toast and the edge it moves in from. */
const TOAST_ROOM = { top: 8, bottom: 24 };

function Toast({ message, edge, said, leaving, over, gone }: Omit<ToastState, 'key'> & { over: () => void; gone: () => void }) {
  const shown = useMotionValue(0);
  const node = useRef<HTMLDivElement>(null);
  const y = useTransform(shown, (value) => (1 - value) * ((node.current?.offsetHeight ?? 0) + TOAST_ROOM[edge]) * (edge === 'top' ? -1 : 1));
  const end = useLatest({ over, gone });
  useEffect(() => {
    const timer = setTimeout(() => end.current.over(), TOAST_MS);
    return () => clearTimeout(timer);
  }, [said]);
  useLayoutEffect(() => {
    void animateTo(shown, leaving ? 0 : 1, spring('smooth')).then(() => leaving && end.current.gone());
  }, [leaving, shown]);
  return <Motion ref={node} className="toast card" role="status" data-edge={edge} live={{ y, opacity: shown }}>{setText(message)}</Motion>;
}

/* ---------- Menu ---------- */

export function useLeave(gone: LayerProps['gone']) {
  const [leaving, setLeaving] = useState(false);
  const after = useRef<(() => void) | undefined>(undefined);
  const over = useRef(false);
  // More than one animation may report the end.
  const done = useCallback((draws = false) => {
    if (over.current) return;
    over.current = !draws;
    // What it opens finds this layer's opener as long as the layer is there.
    after.current?.();
    after.current = undefined;
    gone(draws);
  }, [gone]);
  const leave = useCallback((then?: () => void) => {
    after.current = then;
    setLeaving(true);
  }, []);
  /** By a tap beside it, which taps nothing else: with reduced motion the page is free before the finger is up. */
  const swallow = useSwallowNextClick();
  const leaveBy = (event: ReactPointerEvent, then?: () => void) => {
    swallow(event.nativeEvent);
    leave(then);
  };
  // Without its animation nothing would say the layer has left.
  useEffect(() => {
    if (leaving && prefersReducedMotion()) done();
  }, [leaving, done]);
  return { leaving, leave, leaveBy, done };
}

/** Pours the control, or the `glass` that was still going back to it, into the panel when it has its place, and back when it leaves. `moves` is how a popover does, which every control of glass takes back into itself. */
export function usePour(source: Element | null, anchor: DOMRect | null, placed: boolean, leaving: boolean, done: (draws?: boolean) => void, glass?: DOMRect, moves?: typeof morph) {
  const shell = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const over = useLatest(done);
  useLayoutEffect(() => {
    if (!placed || !anchor) return;
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = content.current!.parentElement!;
    const isBare = source !== null && !source.matches('.glass, .press-glass');
    // What was chosen may have given the control another text.
    const box = leaving && source?.isConnected ? atRest(source) : anchor;
    const control = isBare ? bare(box) : box;
    const parts = { shell: shell.current!, content: content.current!, control, isBare, panel: new DOMRect(x, y, width, height), radius: Math.min(33, height / 2) };
    // A control fades after a press, but is gone at once when its menu comes.
    if (isBare) (source as HTMLElement).style.transition = 'none';
    source?.setAttribute('data-in-menu', '');
    let free: ReturnType<typeof setTimeout> | undefined;
    if (leaving) {
      if (source) goingBack.set(source, parts.shell);
      free = setTimeout(() => over.current(true), SHUT_MS);
      void (moves ?? morph)({ ...parts, button: moves || source?.matches('.press-glass') ? source : null }, 'close', () => {
        if (source) comesBack(source);
        if (isBare) uncover(source);
      }).then(() => over.current());
    } else void (moves ?? morph)({ ...parts, control: glass ?? control, button: source }, 'open');
    return () => {
      clearTimeout(free);
      if (!source) return;
      goingBack.delete(source);
      comesBack(source);
    };
  }, [placed, leaving, anchor, source, glass, moves]);
  return { shell, content };
}

/** A finger that opened a menu and stays down chooses the row it lifts on; without a move only a back button's menu, `atOnce`. */
function useSlideToChoose(panel: RefObject<HTMLElement | null>, atOnce: boolean) {
  useEffect(() => {
    const gone = new AbortController();
    const { signal } = gone;
    let over: HTMLElement | null = null;
    let pressedHere = false;
    const mark = (row: HTMLElement | null) => {
      if (row === over) return;
      over?.removeAttribute('data-over');
      over = row;
      over?.setAttribute('data-over', '');
    };
    const down = () => (pressedHere = true);
    let moved = !atOnce;
    const rowAt = (event: PointerEvent) => {
      const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.menu-row:not(:disabled)');
      return row && panel.current?.contains(row) ? row : null;
    };
    const move = (event: PointerEvent) => {
      if (pressedHere || !(event.buttons & 1)) return;
      moved = true;
      mark(rowAt(event));
    };
    // The page below must not take the same finger for a scroll.
    const keep = (event: TouchEvent) => {
      if (!pressedHere && event.cancelable) event.preventDefault();
    };
    const up = (event: PointerEvent) => {
      const row = event.type === 'pointerup' ? over ?? (moved ? null : rowAt(event)) : null;
      moved = true;
      mark(null);
      if (!pressedHere) row?.click();
    };
    addEventListener('pointerdown', down, { capture: true, signal });
    addEventListener('pointermove', move, { signal });
    addEventListener('touchmove', keep, { passive: false, signal });
    addEventListener('pointerup', up, { signal });
    addEventListener('pointercancel', up, { signal });
    return () => gone.abort();
  }, [panel, atOnce]);
}

/** A held element lifts to this much of its size, by no more points than `LIFT_MOST` on its longer side, or as far as the screen's edges let it: a list's whole row shrinks. */
const LIFT = 1.15;
const LIFT_MOST = 26;
/** 16 pt under the status bar. */
const LIFT_TOP = 78;
/** The page of a `Peek` is as wide as the screen and has six tenths of its height; UIKit draws it small enough for 16 pt beside it. */
const PEEK = { left: 16, width: 370, height: (HEIGHT * 0.6 * 370) / 402 };
/** Its menu stands this far under it, and ends here at the latest. */
const PEEK_GAP = 16;
const PEEK_END = 824.33;
/** iOS puts views on whole pixels, three to a point. */
const toPixel = (points: number) => Math.round(points * 3) / 3;
/** How long the picture of a side is that iOS lifts. It takes the side's end less its start, which in doubles can come out a hair under whole pixels, and then the last pixel is missing. */
const pictured = (start: number, side: number) => Math.floor((start + side - start) * 3) / 3;
/** Where the held element's picture stands over the dimmed page, around the element's middle. */
function grow(held: DOMRect): DOMRect {
  // WebKit keeps lengths in 64ths of a point, a little under the app's thirds.
  const [left, top, width, whole] = [held.left, held.top, held.width, held.height].map(toPixel);
  const height = pictured(top, whole);
  const by = Math.min(LIFT, 1 + LIFT_MOST / Math.max(width, height), 370 / width);
  const [wide, high] = [width, height].map((side) => Math.ceil(side * by * 3 - 0.05) / 3);
  // It stays 16 pt inside the screen.
  return new DOMRect(Math.min(386 - wide, Math.max(16, toPixel(left + width / 2 - wide / 2))), Math.max(LIFT_TOP, toPixel(top + whole / 2 - high / 2)), wide, high);
}

/** How close to the screen's sides a menu comes. */
const MENU_EDGE = 27;
/** How far past its held control a menu reaches. */
const HELD_REACH = 8;
/** Half the height of a list's picker, whose edge its menu shares. */
const PICKER = 17.2;
/** What a held element says in its style of how it is lifted, as in SwiftUI its content shape and tint do. */
const HELD_STYLES = ['--lift-corner', '--lift-blur', '--lift-shade', '--lift-layer', '--lift-card', '--menu-tint'];
const heldStyle = (element: Element): CSSProperties => {
  const style = getComputedStyle(element);
  return Object.fromEntries(HELD_STYLES.map((name) => [name, style.getPropertyValue(name)]).filter(([, value]) => value));
};

const hasChecks = (sections: MenuSection[]) => sections.some((section) => section.items.some((item) => item.checked !== undefined));

function MenuRows({ sections, choose }: { sections: MenuSection[]; choose: (item: MenuItem, row: HTMLElement) => void }) {
  return (
    <>
      {sections.map((section, index) => (
        <div
          key={index}
          role="group"
          aria-label={section.title}
          className={section.icons ? 'menu-section menu-icons' : 'menu-section'}
        >
          {section.title ? <div className="menu-title footnote">{section.title}</div> : null}
          {section.controls ? (
            <div className="menu-controls">
              {section.controls.map((control) => (
                <Pressable key={control.label} press="none" className="menu-control" role="menuitem" aria-label={control.label} disabled={control.disabled} onClick={control.onSelect}>
                  {control.icon ? <Icon name={control.icon} size={17} /> : null}
                  {control.icon ? <span className="caption">{control.label}</span> : control.text}
                </Pressable>
              ))}
            </div>
          ) : null}
          {section.items.map((item, at) => (
            <Pressable
              key={at}
              press="none"
              className={item.destructive ? 'menu-row menu-destructive' : 'menu-row'}
              aria-label={item.spoken ?? (section.icons ? item.label : undefined)}
              role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
              aria-checked={item.checked}
              aria-haspopup={item.items ? 'menu' : undefined}
              disabled={item.disabled}
              onClick={(event) => choose(item, event.currentTarget)}
            >
              {item.checked ? <Icon className="menu-check" name={sf('checkmark', 'semibold')} size={12} /> : null}
              {item.icon ? <MenuIcon name={item.icon} /> : null}
              {section.icons ? null : <span className="menu-label">
                <span>{setText(item.label)}</span>
                {item.subtitle ? <small>{item.subtitle}</small> : null}
              </span>}
              {item.items ? <Icon className="menu-more" name={sf('chevron.right', 'semibold')} size={12} /> : null}
            </Pressable>
          ))}
        </div>
      ))}
    </>
  );
}

/** What is left of a menu's size once it has drawn back behind its submenu. */
const DRAWN_BACK = 0.97;
/** A submenu stands this much higher than the row that opened it, and at least as much lower than the menu. */
const SUBMENU_GAP = 12;

/** How far down its menu a row is, also while the menu still comes back from behind a submenu. */
const downOf = (menu: HTMLElement, row: HTMLElement) => {
  const [outer, inner] = [menu, row].map((one) => one.getBoundingClientRect());
  return ((inner.top - outer.top) * menu.offsetHeight) / outer.height;
};

/** iOS lays a submenu over the row that opened it. `row`: how far down its menu that is. */
function Submenu({ item, row, under, leaving, back, choose }: { item: MenuItem; row: number; under: { left: number; top: number }; leaving: boolean; back: () => void; choose: (item: MenuItem) => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const sections = item.items!;
  // Unlike a menu it leaves no room for a mark that no row has now.
  const checks = sections.some((section) => section.items.some((one) => one.checked));
  useMouseScroll(content, 'y');
  useSlideToChoose(panel, false);
  useLayoutEffect(() => {
    setTop(Math.min(HEIGHT - 34 - panel.current!.offsetHeight, under.top + Math.max(SUBMENU_GAP, row * DRAWN_BACK - SUBMENU_GAP)));
    panel.current!.focus({ preventScroll: true });
  }, [under, row]);
  return (
    <div
      ref={panel}
      role="menu"
      aria-label={item.label}
      tabIndex={-1}
      className={checks ? 'menu menu-over menu-with-checks' : 'menu menu-over'}
      data-leaving={leaving ? '' : undefined}
      style={{ left: under.left, top }}
    >
      <div className="menu-glass glass" />
      <div ref={content} className="menu-content">
        <button type="button" className="menu-row menu-back" role="menuitem" onClick={back}>
          {item.icon ? <MenuIcon name={item.openIcon ?? item.icon} /> : null}
          <span className="menu-label"><span>{setText(item.label)}</span></span>
          <Icon className="menu-more" name={sf('chevron.right', 'semibold')} size={12} />
        </button>
        <MenuRows sections={sections} choose={choose} />
      </div>
    </div>
  );
}

function Menu({ source, anchor, sections: first, lifts, row, peek, from, grew = 0, glass, gone, inert }: LayerProps & MenuProps) {
  const { leaving, leave, leaveBy, done } = useLeave(gone);
  /** The item whose submenu is open, by its label, and how far down the menu its row is. */
  const [opened, setOpened] = useState<{ label: string; row: number }>();
  const panel = useRef<HTMLDivElement>(null);
  const [look] = useState(() => heldStyle(source));
  const [place, setPlace] = useState<{ left: number; top: number; peek?: DOMRect } | null>(null);
  const now = typeof first === 'function' ? first() : first;
  // It goes back as it was when something was chosen.
  const last = useRef(now);
  if (!leaving) last.current = now;
  const sections = last.current;
  const submenu = sections.flatMap((section) => section.items).find((item) => item.items && item.label === opened?.label);
  const single = sections.length === 1 && !sections[0].title && !sections[0].controls && sections[0].items.length === 1 && !sections[0].items[0].subtitle;

  useLayoutEffect(() => {
    const node = panel.current!;
    const [width, height] = [node.offsetWidth, node.offsetHeight];
    const middle = anchor.left + anchor.width / 2;
    // A sheet that floats inside the screen keeps its menus as far from its own edges.
    const margin = MENU_EDGE + Math.max(0, source.closest('.sheet')?.getBoundingClientRect().left ?? 0) + (from === 'bottom' ? 1 : 0);
    if (peek) {
      // `offsetHeight` is a whole number, and a row of symbols is not.
      const high = parseFloat(getComputedStyle(node).height);
      const wanted = Math.max(LIFT_TOP, anchor.top + anchor.height / 2 - PEEK.height / 2);
      const lowest = PEEK_END - high - PEEK_GAP - PEEK.height;
      const top = toPixel(Math.min(lowest, wanted));
      return setPlace({ left: (402 - width) / 2, top: top + PEEK.height + PEEK_GAP, peek: new DOMRect(PEEK.left, lowest < wanted ? top : top + 1 / 3, PEEK.width, PEEK.height) });
    }
    const grown = lifts ? grow(anchor) : anchor;
    // A narrow held element has the menu at its own edge, on the side it is nearer to.
    const beside = middle < 201 ? grown.left : grown.right - width;
    const left = from === 'held' ? Math.min(402 - MENU_EDGE, anchor.right + HELD_REACH) - width : lifts && anchor.width > 370 ? 16 : lifts && grown.width < width ? Math.min(402 - 16 - width, Math.max(16, beside)) : from === 'text' ? Math.min(402 - MENU_EDGE - width, Math.max(MENU_EDGE, beside)) : Math.min(402 - margin - width, Math.max(margin, middle - width / 2));
    // A bar's menu grows over its control; a held element's stands beside it, on the side with more room.
    const below = lifts || from === 'text' ? anchor.top + anchor.height / 2 < HEIGHT / 2 : anchor.top + height < HEIGHT - 40;
    const gap = lifts ? grown.height + 16 : from === 'held' ? -3.33 : -0.67 - grew;
    // Over a control it stands as much higher, whichever way it grows.
    const top = below ? grown.top + gap : grown.bottom - (lifts || (from && from !== 'text') ? gap : -gap) - height;
    if (from === 'picker') {
      const y = anchor.top + anchor.height / 2;
      const over = y > HEIGHT / 2;
      setPlace({ left: middle < 201 ? Math.round(anchor.left) : Math.round(anchor.right) - width, top: toPixel((over ? y + PICKER - height : y - PICKER) - 0.67) });
      return;
    }
    setPlace({
      left,
      // One row stands where the first of several does.
      top: Math.min(HEIGHT - (from === 'bottom' ? 28.67 : 34) - height, Math.max(61.33, lifts ? toPixel(top + (single ? 0.67 : 0)) : Math.ceil(top * 3 - 0.1) / 3) + (single && !lifts && from !== 'held' ? 1.33 : 0)),
    });
  }, [anchor, lifts, peek, from, grew, source, single]);
  const opener = useRef<HTMLElement>(null);
  // Before it has its place it is hidden, and takes no focus.
  useLayoutEffect(() => {
    if (place && !submenu) (opener.current ?? panel.current!).focus({ preventScroll: true });
  }, [place, submenu]);

  const { shell, content } = usePour(lifts ? null : source, lifts ? null : anchor, place !== null, leaving, done, glass);
  useMouseScroll(content, 'y');
  // The held element's copy above the dimmed page.
  const up = grow(anchor);
  const at = [toPixel(anchor.left), toPixel(anchor.top)];
  // The app's columns are sums of thirds, whose error a float has too.
  const [wide, high] = [pictured(Math.fround(at[0]), toPixel(anchor.width)), pictured(at[1], toPixel(anchor.height))];
  const [wider, higher] = [up.width / wide, up.height / high];
  // It lies where the element does, and grows from the point that brings its corner to its place.
  const [left, top] = wider === 1 ? [up.left, up.top] : at;
  const { dim, lifted } = useLift({ opens: !!lifts && place !== null, source, wider, higher, anchor, page: place?.peek, leaving, done }, panel, shell, content);
  useLayoutEffect(() => {
    if (!lifts) return;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.removeAttribute('data-pressed');
    Object.assign(copy.style, { scale: '', width: `${anchor.width}px`, height: `${anchor.height}px`, clipPath: wide < anchor.width || high < anchor.height ? `inset(0 ${anchor.width - wide}px ${anchor.height - high}px 0)` : '' });
    (peek ? lifted.current!.children[1] : lifted.current!).replaceChildren(copy);
  }, [lifts, peek, source, anchor, wide, high, lifted]);

  /** One of several choices takes effect while the menu goes back, as the app's. What opens something waits for that. */
  const choose = (item: MenuItem) => {
    if (lifts || item.checked === undefined) return leave(item.onSelect);
    item.onSelect?.();
    leave();
  };

  useSlideToChoose(panel, from === 'back');
  useLayoutEffect(() => {
    if (!lifts) return;
    source.setAttribute('data-in-menu', '');
    return () => comesBack(source);
  }, [lifts, source]);

  return (
    <div
      className="layer"
      style={look}
      inert={inert || leaving}
      onPointerDown={(event) => (event.target as Element).closest('.menu, .menu-peek') === null && leaveBy(event)}
      onKeyDown={(event) => {
        // The page over a menu is one of its stops.
        if (trapTab(event, event.currentTarget)) return;
        const rows = [...(event.currentTarget.querySelector('.menu-over') ?? panel.current!).querySelectorAll<HTMLElement>('button:not(:disabled)')];
        const at = rows.indexOf(document.activeElement as HTMLElement);
        if (event.key === 'ArrowDown') rows[(at + 1) % rows.length]?.focus();
        else if (event.key === 'ArrowUp') rows.at(Math.max(at, 0) - 1)?.focus();
        else if (event.key === 'Escape') submenu ? setOpened(undefined) : leave();
        else return;
        event.preventDefault();
      }}
    >
      {lifts ? (
        <>
          <div ref={dim} className="menu-dim menu-dim-lifts" data-leaving={leaving ? '' : undefined} />
          {peek ? (
            <div ref={lifted} className="menu-lifted menu-peek" style={{ left: PEEK.left, top: place?.peek?.y }}>
              <div className="menu-peek-page" aria-hidden="true" inert>{peek.page}</div>
              <div className="menu-peek-row" aria-hidden="true" inert />
              <button type="button" aria-label={source.closest('[aria-label]')?.getAttribute('aria-label') ?? undefined} onClick={() => leave(peek.open)} />
            </div>
          ) : <div
            ref={lifted}
            className="menu-lifted"
            style={{ left, top, width: wide, height: high, transformOrigin: wider === 1 ? undefined : `${(left - up.left) / (wider - 1)}px ${(top - up.top) / (higher - 1)}px` }}
            aria-hidden="true"
            inert
          />}
          {row ? <button type="button" tabIndex={-1} aria-label={row.label} style={{ position: 'absolute', left: row.box.left, top: row.box.top, width: row.box.width, height: row.box.height }} onClick={() => leave()} /> : null}
        </>
      ) : null}
      <div
        ref={panel}
        role="menu"
        tabIndex={-1}
        inert={submenu !== undefined}
        className={['menu', lifts && 'menu-beside', single && 'menu-of-one', hasChecks(sections) && 'menu-with-checks', submenu && !leaving && 'menu-under'].filter(Boolean).join(' ')}
        style={place ? { left: place.left, top: place.top, transformOrigin: lifts ? undefined : `${source.closest('.glass') ? anchor.left + anchor.width / 2 - place.left : 125}px 0`, scale: submenu && !leaving ? DRAWN_BACK : undefined } : { visibility: 'hidden' }}
      >
        <div ref={shell} className="menu-glass glass" />
        <div ref={content} className="menu-content">
          <MenuRows sections={sections} choose={(item, row) => {
            if (!item.items) return choose(item);
            opener.current = row;
            setOpened({ label: item.label, row: downOf(panel.current!, row) });
          }} />
        </div>
      </div>
      {submenu && place ? <Submenu item={submenu} row={opened!.row} under={place} leaving={leaving} back={() => setOpened(undefined)} choose={choose} /> : null}
    </div>
  );
}

/* ---------- Alert and confirmation dialog ---------- */

/** What iOS's keyboard covers, which an alert with a field stays above: Zhuyin's has its bar of words always. */
const KEYBOARD = { zh: 334, en: 328, link: 301 };

function Alert({ title, message, field, buttons, gone, inert }: AlertOptions & LayerProps) {
  const { locale } = useLocale();
  const { leaving, leave, done } = useLeave(gone);
  const [typed, setTyped] = useState(field?.value ?? '');
  const id = useId();
  const node = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    (input.current ?? node.current)?.focus({ preventScroll: true });
    input.current?.setSelectionRange(input.current.value.length, input.current.value.length);
  }, []);
  // As iOS: Cancel stands first of two in a row, and last of more.
  const cancel = buttons.find((button) => button.role === 'cancel');
  const others = buttons.filter((button) => button !== cancel);
  const ordered = !cancel ? others : buttons.length === 2 ? [cancel, ...others] : [...others, cancel];
  const isOpen = (button: AlertButton) => !button.disabled && !(button.needsText && !typed.trim());
  const keyboard = field && KEYBOARD[field.ascii || (locale === 'en' && field.link) ? 'link' : locale];
  return (
    <div className="layer" inert={inert || leaving}>
      <div className={leaving ? 'menu-dim menu-dim-leaving' : 'menu-dim'} />
      <div className="alert-place" style={keyboard ? { paddingBottom: keyboard } : undefined}>
        <div
          ref={node}
          className={leaving ? 'alert alert-leaving' : 'alert'}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={id}
          tabIndex={-1}
          onAnimationEnd={(event) => leaving && event.target === event.currentTarget && done()}
          onKeyDown={(event) => {
            if (trapTab(event, event.currentTarget)) return;
            const main = others.find((button) => button.role !== 'destructive');
            const chosen = event.key === 'Escape' ? cancel : event.key === 'Enter' && event.target === input.current && !event.nativeEvent.isComposing ? main : undefined;
            // The site around the phone has no part in it.
            if (event.key === 'Escape') event.preventDefault();
            if (!chosen || !isOpen(chosen)) return;
            event.preventDefault();
            leave(() => chosen.onSelect?.(typed));
          }}
        >
          <div className="menu-glass glass" />
          <h2 id={id} className={message ? 'headline' : 'alert-title'}>{setText(title)}</h2>
          {message ? <div className="alert-message">{typeof message === 'string' ? setText(message) : message}</div> : null}
          {field ? (
            <label className="alert-field">
              <input
                ref={input} type="text" inputMode={field.link ? 'url' : undefined} autoCapitalize={field.link ? 'none' : field.ascii ? 'characters' : undefined}
                autoComplete="off" autoCorrect="off" spellCheck={false}
                placeholder={field.placeholder} aria-label={field.placeholder} value={typed} onChange={(event) => setTyped(event.target.value)}
              />
            </label>
          ) : null}
          <div className={buttons.length === 2 ? 'alert-buttons alert-buttons-row' : 'alert-buttons'}>
            {ordered.map((button) => <AlertChoice key={button.label} {...button} disabled={!isOpen(button)} text={typed} leave={leave} />)}
          </div>
        </div>
      </div>
    </div>
  );
}

function AlertChoice({ label, role, disabled, onSelect, text = '', leave }: AlertButton & { text?: string; leave: (then?: () => void) => void }) {
  const look = role === 'destructive' ? ' alert-button-destructive' : '';
  return (
    <Pressable press="none" className={`alert-button${look}`} disabled={disabled} onClick={() => leave(() => onSelect?.(text))}>
      {setText(label)}
    </Pressable>
  );
}

const TAIL = 13;
/** Its glass is a little lower, where its sides would meet the panel. */
const TAIL_HIGH = 12.45;
/** How near its middle comes to the panel's side: the corner and half of the tail. */
const TAIL_IN = 50;
/** The tail's sides from the panel's edge over its point, facing up. */
const TAIL_LINE = 'M2 13C4.2 13 5.2 12.1 6.6 10.6L14.4 1.9C15.8 0.1 18.2 0.1 19.6 1.9L27.4 10.6C28.8 12.1 29.8 13 32 13';

/** How close to the screen's sides one comes; one that grows out of a bar stays further off. */
const EDGE = 16;
const BAR_EDGE = 28;

/** `tail`: where its point is, unless it has none. */
interface Placed { left: number; top: number; tail?: number; down?: boolean; from: DOMRect }

/** iOS's popover for a confirmation: it grows out of a bar's button as a menu does, points at another control that asked, or stands in the middle of a whole sheet that did. */
function Dialog({ title, message, buttons, anchor, source, asked, gone, inert }: LayerProps & DialogProps) {
  const { t } = useLocale();
  const { leaving, leave, leaveBy, done } = useLeave(gone);
  const id = useId();
  const node = useRef<HTMLDivElement>(null);
  const [placed, setPlaced] = useState<Placed | undefined>();
  useLayoutEffect(() => {
    const box = node.current!;
    // SwiftUI gives a text whole pixels.
    const [width, height] = [Math.ceil(parseFloat(getComputedStyle(box).width) * 3 - 0.01) / 3, box.offsetHeight];
    const middle = anchor ? anchor.left + anchor.width / 2 : 201;
    if (anchor && source) return setPlaced({ left: Math.min(402 - BAR_EDGE - width, Math.max(BAR_EDGE, middle - width / 2)), top: anchor.top, from: anchor });
    const left = Math.min(402 - EDGE - width, Math.max(EDGE, middle - width / 2));
    const reach = Math.min(TAIL_IN, width / 2);
    const tail = Math.min(width - reach, Math.max(reach, middle - left));
    // One that no control asked for stands at the bottom and points at the page.
    const down = anchor !== null && anchor.top - TAIL - height >= 62;
    // One of a whole sheet has no room beside it, and stands in its middle.
    const inside = anchor !== null && !down && anchor.bottom + TAIL + height > HEIGHT - 28;
    const top = !anchor ? HEIGHT - 28 - height : down ? anchor.top - TAIL - height : inside ? toPixel(anchor.top + (anchor.height - height) / 2 - 0.67) : anchor.bottom + TAIL;
    setPlaced({ left, top, tail: inside ? undefined : tail, down, from: anchor && !inside ? anchor : new DOMRect(left + tail - 1, inside ? top + height / 2 : top - TAIL, 2, 2) });
  }, [anchor, source]);
  // Hidden until it has its place, it would not take the focus before.
  useLayoutEffect(() => {
    if (placed) node.current!.focus({ preventScroll: true });
  }, [placed]);
  // A control outside a bar stays in sight, unlike one that becomes a menu.
  const { shell, content } = usePour(source ?? null, placed?.from ?? null, placed !== undefined, leaving, done);
  const choices = buttons.filter((button) => button.role !== 'cancel');
  const cancel = buttons.find((button) => button.role === 'cancel');
  return (
    <div className="layer" inert={inert || leaving} onPointerDown={(event) => event.target === event.currentTarget && leaveBy(event, () => cancel?.onSelect?.(''))}>
      <div
        ref={node}
        className={placed?.down ? 'menu dialog dialog-over' : 'menu dialog'}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={title ? id : undefined}
        aria-label={title ? undefined : asked}
        tabIndex={-1}
        style={placed ? { left: placed.left, top: placed.top } : { visibility: 'hidden' }}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          if (event.key !== 'Escape') return;
          event.preventDefault();
          leave(() => cancel?.onSelect?.(''));
        }}
      >
        <div ref={shell} className="menu-glass glass" style={{ ['--tail-x' as string]: placed?.tail ?? 0, ['--tail' as string]: placed?.tail === undefined ? 0 : placed.down ? -TAIL_HIGH : TAIL_HIGH }}>
          {placed?.tail !== undefined ? <div className="dialog-tail" style={{ left: placed.tail - 17, clipPath: `path('${TAIL_LINE}z')` }} /> : null}
        </div>
        <div ref={content} className="menu-content">
        {title ? <h2 id={id} className="headline lines">{setText(title)}</h2> : null}
        {message ? <div className="alert-message lines">{typeof message === 'string' ? setText(message) : message}</div> : null}
        <div className="alert-buttons">
          {choices.map((button) => <AlertChoice key={button.label} {...button} leave={leave} />)}
        </div>
        <button type="button" className="visually-hidden" onClick={() => leave(() => cancel?.onSelect?.(''))}>{cancel?.label ?? t('action_cancel')}</button>
        </div>
      </div>
    </div>
  );
}
