import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { morph } from './morph';
import { trapTab } from '../lib/focus';
import { usePan } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { animateTo, prefersReducedMotion, rubberBand, spring } from '../lib/springs';
import { Icon, sf, type Symbol } from './Icon';
import { Motion } from './Motion';
import { Pressable } from './Pressable';
import './overlays.css';

const HEIGHT = 874;

/* ---------- What a page asks for ---------- */

/** A detent: UIKit's own two, or a height in points. */
export type Detent = 'medium' | 'large' | number;

export interface SheetOptions {
  detents?: Detent[];
  /** Covers the whole screen and cannot be dragged away. */
  full?: boolean;
  /** Shows the grabber on a sheet of one height too. */
  grabber?: boolean;
  onDismiss?: () => void;
}

export interface MenuItem {
  label: string;
  icon?: Symbol;
  checked?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  subtitle?: string;
  onSelect?: () => void;
  /** Opens in place of the menu. */
  items?: MenuSection[];
}
export interface MenuSection {
  title?: string;
  /** SwiftUI's ControlGroup: small buttons side by side in one row, which leave the menu open. */
  controls?: { label: string; icon?: Symbol; text?: string; disabled?: boolean; onSelect: () => void }[];
  items: MenuItem[];
}

export interface AlertButton {
  label: string;
  role?: 'cancel' | 'destructive';
  /** Drawn as the main one. */
  primary?: boolean;
  disabled?: boolean;
  /** Closed while the alert's field has no text. */
  needsText?: boolean;
  /** Hears what is in the alert's field. */
  onSelect?: (text: string) => void;
}
export interface AlertOptions {
  title: string;
  /** A text field under the message, with its text at the start. */
  field?: { placeholder: string; value?: string };
  message?: ReactNode;
  buttons: AlertButton[];
  /** Fields and the like, between the message and the buttons. */
  content?: ReactNode;
}

type MenuSections = MenuSection[] | (() => MenuSection[]);
export interface Overlays {
  sheet: (content: ReactNode, options?: SheetOptions) => void;
  /** `sections` as a function is called on every render of the menu and may use hooks, for a menu that changes while open. */
  menu: (anchor: Element, sections: MenuSections) => void;
  /** The menu of a held element, which lifts off the page. Use `ContextMenu`. */
  contextMenu: (element: HTMLElement, sections: MenuSection[]) => void;
  alert: (options: AlertOptions) => void;
  /** SwiftUI's `confirmationDialog`, which iOS 26 grows out of the control that asked. */
  dialog: (options: AlertOptions, anchor?: Element | null) => void;
  toast: (message: string, icon?: Symbol) => void;
}

/** An element's place without the growth of a press. */
function atRest(element: Element): DOMRect {
  const box = element.getBoundingClientRect();
  const { offsetWidth: width, offsetHeight: height } = element as HTMLElement;
  return new DOMRect(box.x + (box.width - width) / 2, box.y + (box.height - height) / 2, width, height);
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
  drag: { start: () => void; move: (dy: number) => void; end: (velocity: number) => void };
}
const SheetContext = createContext<InSheet | null>(null);
export const useSheet = () => useContext(SheetContext);

/* ---------- The host ---------- */

type Layer = { key: number; opener: Element | null } & (
  | { kind: 'sheet'; content: ReactNode; options: SheetOptions }
  | { kind: 'menu'; source: HTMLElement; anchor: DOMRect; sections: MenuSections; lifts?: boolean }
  | { kind: 'alert'; options: AlertOptions }
  | { kind: 'dialog'; options: AlertOptions; anchor: DOMRect | null }
);

/** Shows sheets, menus and alerts over the app, each over the ones before it. Only the topmost takes input. */
export function OverlayHost({ children }: { children: ReactNode }) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const [toast, setToast] = useState<{ key: number; message: string; icon?: Symbol } | null>(null);
  const nextKey = useRef(1);

  const api = useMemo<Overlays>(() => {
    const add = (layer: Record<string, unknown>) =>
      setLayers((list) => [...list, { ...layer, key: nextKey.current++, opener: document.activeElement } as Layer]);
    return {
      sheet: (content, options = {}) => add({ kind: 'sheet', content, options }),
      menu: (anchor, sections) => add({ kind: 'menu', source: anchor, anchor: atRest(anchor), sections }),
      contextMenu: (element, sections) => add({ kind: 'menu', source: element, anchor: atRest(element), sections, lifts: true }),
      alert: (options) => add({ kind: 'alert', options }),
      dialog: (options, anchor) => add({ kind: 'dialog', options, anchor: anchor?.getBoundingClientRect() ?? null }),
      toast: (message, icon) => setToast({ key: nextKey.current++, message, icon }),
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast((now) => (now === toast ? null : now)), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const remove = useCallback((layer: Layer) => {
    setLayers((list) => list.filter((other) => other.key !== layer.key));
    requestAnimationFrame(() => {
      if (layer.opener instanceof HTMLElement && layer.opener.isConnected) layer.opener.focus({ preventScroll: true });
    });
  }, []);

  return (
    <OverlaysContext.Provider value={api}>
      <div className="stage" inert={layers.length > 0}>
        {children}
      </div>
      {layers.map((layer, index) => {
        const props = { gone: () => remove(layer), inert: index < layers.length - 1 };
        if (layer.kind === 'sheet') return <Sheet key={layer.key} {...layer.options} {...props} content={layer.content} />;
        if (layer.kind === 'menu') return <Menu key={layer.key} {...props} source={layer.source} anchor={layer.anchor} sections={layer.sections} lifts={layer.lifts} />;
        if (layer.kind === 'alert') return <Alert key={layer.key} {...props} {...layer.options} />;
        return <Dialog key={layer.key} {...props} {...layer.options} anchor={layer.anchor} />;
      })}
      {toast ? (
        <div key={toast.key} className="toast glass subheadline medium" role="status">
          {toast.icon ? <Icon name={toast.icon} size={15} /> : null}
          {toast.message}
        </div>
      ) : null}
    </OverlaysContext.Provider>
  );
}

interface LayerProps {
  gone: () => void;
  inert: boolean;
}

/* ---------- Sheet ---------- */

const LARGE_TOP = 62;
const FLOAT = 8;
const topOf = (detent: Detent) => (detent === 'large' ? LARGE_TOP : detent === 'medium' ? HEIGHT / 2 : HEIGHT - detent);

function Sheet({ content, detents: first = ['large'], full, grabber, onDismiss, gone, inert }: SheetOptions & LayerProps & { content: ReactNode }) {
  const [detents, resize] = useState(first);
  const tops = useMemo(() => (full ? [0] : detents.map(topOf).sort((a, b) => a - b)), [detents, full]);
  const y = useMotionValue(HEIGHT);
  const panel = useRef<HTMLDivElement>(null);
  const from = useRef(0);
  const leaving = useRef(false);
  const kept = useRef(false);
  const left = useRef({ gone, onDismiss });
  left.current = { gone, onDismiss };
  const largest = tops[0];
  const lowest = tops[tops.length - 1];
  // A sheet below its full height floats inside the screen's edges.
  const floating = useTransform(y, (v) => (largest === 0 ? 0 : Math.min(1, Math.max(0, (v - LARGE_TOP) / 120))));
  const inset = useTransform(floating, (f) => f * FLOAT);
  const width = useTransform(inset, (i) => 402 - i * 2);
  const height = useTransform(y, (v) => HEIGHT - Math.min(v, tops[tops.length - 1]) - inset.get());
  const radius = useTransform(floating, (f) => `${38 + f * 4}px ${38 + f * 4}px ${f * 54}px ${f * 54}px`);
  const dim = useTransform(y, [tops[tops.length - 1], HEIGHT], [1, 0]);

  const settle = useCallback((to: number, velocity = 0) => {
    leaving.current = to === HEIGHT;
    void animateTo(y, to, {
      ...spring('sheet'),
      velocity,
      onComplete: () => {
        if (to !== HEIGHT) return;
        left.current.gone();
        left.current.onDismiss?.();
      },
    });
  }, [y]);

  useLayoutEffect(() => {
    if (!leaving.current) settle(lowest);
  }, [settle, lowest]);
  useLayoutEffect(() => panel.current?.focus({ preventScroll: true }), []);

  const drag = useMemo(() => ({
    start: () => {
      y.stop();
      from.current = y.get();
    },
    move: (dy: number) => {
      if (leaving.current || full) return;
      const next = from.current + dy;
      y.set(next < largest ? largest - rubberBand(largest - next, HEIGHT) : kept.current && next > lowest ? lowest + rubberBand(next - lowest, HEIGHT) : next);
    },
    end: (velocity: number) => {
      if (leaving.current || full) return;
      const thrown = y.get() + velocity * 0.18;
      settle((kept.current ? tops : [...tops, HEIGHT]).reduce((best, stop) => (Math.abs(stop - thrown) < Math.abs(best - thrown) ? stop : best)), velocity);
    },
  }), [full, largest, lowest, settle, tops, y]);

  usePan(panel, {
    axis: 'y',
    canStart: (info) => !full && !(info.target instanceof Element && info.target.closest('[data-no-sheet-drag]')) &&
      (info.pointerType === 'mouse' || !(info.target instanceof Element && info.target.closest('.page-scroll'))),
    onStart: drag.start,
    onMove: (info) => drag.move(info.dy),
    onEnd: (info) => drag.end(info.vy),
  });

  const api = useMemo<InSheet>(() => ({
    dismiss: () => settle(HEIGHT),
    keep: (on) => void (kept.current = on),
    expand: () => {
      if (y.get() !== largest) settle(largest);
    },
    isLargest: () => Math.abs(y.get() - largest) < 1,
    resize,
    drag,
  }), [drag, largest, settle, y]);

  return (
    <div className="layer" inert={inert}>
      {full ? null : <Motion className="sheet-dim" live={{ opacity: dim }} onClick={() => kept.current || settle(HEIGHT)} />}
      <Motion
        ref={panel}
        className={full ? 'sheet sheet-full' : 'sheet'}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        live={{ y, left: inset, width, height, borderRadius: full ? 0 : radius }}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          if (event.key !== 'Escape' || event.defaultPrevented) return;
          event.preventDefault();
          if (!kept.current) settle(HEIGHT);
        }}
      >
        {grabber || tops.length > 1 ? <div className="sheet-grabber" /> : null}
        <SheetContext.Provider value={api}>{content}</SheetContext.Provider>
      </Motion>
    </div>
  );
}

/* ---------- Menu ---------- */

function useLeave(gone: () => void) {
  const [leaving, setLeaving] = useState(false);
  const after = useRef<(() => void) | undefined>(undefined);
  const over = useRef(false);
  // More than one animation may report the end.
  const done = useCallback(() => {
    if (over.current) return;
    over.current = true;
    gone();
    after.current?.();
  }, [gone]);
  const leave = useCallback((then?: () => void) => {
    after.current = then;
    setLeaving(true);
  }, []);
  // Without its animation nothing would say the layer has left.
  useEffect(() => {
    if (leaving && prefersReducedMotion()) done();
  }, [leaving, done]);
  return { leaving, leave, done };
}

/** Pours the control into the panel when it has its place, and back when it leaves. */
function usePour(source: Element | null, anchor: DOMRect | null, placed: boolean, leaving: boolean, done: () => void) {
  const shell = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const over = useRef(done);
  over.current = done;
  useLayoutEffect(() => {
    if (!placed || !anchor || !source) return;
    const control = source as HTMLElement;
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = content.current!.parentElement!;
    const parts = { shell: shell.current!, content: content.current!, control: anchor, panel: new DOMRect(x, y, width, height), radius: 33 };
    control.setAttribute('data-in-menu', '');
    if (leaving) void morph(parts, 'close', () => control.removeAttribute('data-in-menu')).then(() => over.current());
    else void morph(parts, 'open');
    return () => control.removeAttribute('data-in-menu');
  }, [placed, leaving, anchor, source]);
  return { shell, content };
}

/** A finger that opened a menu and stays down chooses the row it lifts on. */
function useSlideToChoose(panel: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let over: HTMLElement | null = null;
    let pressedHere = false;
    const mark = (row: HTMLElement | null) => {
      if (row === over) return;
      over?.removeAttribute('data-over');
      over = row;
      over?.setAttribute('data-over', '');
    };
    const down = () => (pressedHere = true);
    const move = (event: PointerEvent) => {
      if (pressedHere || !(event.buttons & 1)) return;
      const row = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.menu-row:not(:disabled)');
      mark(row && panel.current?.contains(row) ? row : null);
    };
    const up = () => {
      const row = over;
      mark(null);
      if (!pressedHere) row?.click();
      pressedHere = false;
    };
    addEventListener('pointerdown', down, true);
    addEventListener('pointermove', move);
    addEventListener('pointerup', up);
    addEventListener('pointercancel', up);
    return () => {
      removeEventListener('pointerdown', down, true);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', up);
      removeEventListener('pointercancel', up);
    };
  }, [panel]);
}

/** How close to the screen's sides a menu comes. */
const MENU_EDGE = 27;

function Menu({ source, anchor, sections: first, lifts, gone, inert }: LayerProps & { source: HTMLElement; anchor: DOMRect; sections: MenuSections; lifts?: boolean }) {
  const { leaving, leave, done } = useLeave(gone);
  /** The submenus gone into, by their items' labels. */
  const [path, setPath] = useState<string[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ left: number; top: number; origin: string } | null>(null);
  const label = path[path.length - 1];
  const sections = path.reduce(
    (list, name) => list.flatMap((section) => section.items).find((item) => item.label === name)?.items ?? list,
    typeof first === 'function' ? first() : first
  );
  const checks = sections.some((section) => section.items.some((item) => item.checked !== undefined));

  useLayoutEffect(() => {
    const node = panel.current!;
    const [width, height] = [node.offsetWidth, node.offsetHeight];
    const middle = anchor.left + anchor.width / 2;
    const left = Math.min(402 - MENU_EDGE - width, Math.max(MENU_EDGE, middle - width / 2));
    // A bar's menu grows over its control; a held element's stands beside it, on the side with more room.
    const below = lifts ? anchor.top + anchor.height / 2 < HEIGHT / 2 : anchor.top + height < HEIGHT - 40;
    const gap = lifts ? anchor.height + 16 : -1;
    const top = below ? anchor.top + gap : anchor.bottom - gap - height;
    setPlace({
      left,
      top: Math.min(HEIGHT - 34 - height, Math.max(62, top)),
      origin: `${middle - left}px ${lifts ? (below ? 0 : height) : below ? anchor.height / 2 : height - anchor.height / 2}px`,
    });
    node.focus({ preventScroll: true });
  }, [anchor, path, lifts]);

  // The held element's copy above the dimmed page.
  const lifted = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!lifts) return;
    const copy = source.cloneNode(true) as HTMLElement;
    copy.removeAttribute('data-pressed');
    lifted.current!.replaceChildren(copy);
  }, [lifts, source]);

  const { shell, content } = usePour(lifts ? null : source, anchor, place !== null, leaving, done);
  useSlideToChoose(panel);
  // Under reduced motion `useLeave` ends it; a held element's copy goes back by its own animation.
  useLayoutEffect(() => {
    if (!lifts) return;
    source.setAttribute('data-in-menu', '');
    return () => source.removeAttribute('data-in-menu');
  }, [lifts, source]);

  return (
    <div className="layer" inert={inert || leaving} onPointerDown={(event) => (event.target as Element).closest('.menu') === null && leave()}>
      {lifts ? (
        <>
          <div className={leaving ? 'menu-dim menu-dim-leaving' : 'menu-dim'} />
          <div
            ref={lifted}
            className={leaving ? 'menu-lifted menu-lifted-leaving' : 'menu-lifted'}
            style={{ left: anchor.left, top: anchor.top, width: anchor.width, height: anchor.height }}
            aria-hidden="true"
            inert
          />
        </>
      ) : null}
      <div
        ref={panel}
        role="menu"
        tabIndex={-1}
        className={['menu', lifts && 'menu-beside', checks && 'menu-with-checks', lifts && leaving && 'menu-leaving'].filter(Boolean).join(' ')}
        style={place ? { left: place.left, top: place.top, transformOrigin: place.origin } : { visibility: 'hidden' }}
        onAnimationEnd={(event) => lifts && leaving && event.target === event.currentTarget && done()}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled)')];
          const at = rows.indexOf(document.activeElement as HTMLElement);
          if (event.key === 'ArrowDown') rows[(at + 1) % rows.length]?.focus();
          else if (event.key === 'ArrowUp') rows[(at - 1 + rows.length) % rows.length]?.focus();
          else if (event.key === 'Escape') leave();
          else return;
          event.preventDefault();
        }}
      >
        <div ref={shell} className="menu-glass glass" />
        <div ref={content} className="menu-content">
        {label ? (
          <button type="button" className="menu-row menu-back" role="menuitem" onClick={() => setPath((list) => list.slice(0, -1))}>
            <Icon name={sf('chevron.down', 'semibold')} size={12} />
            <span>{label}</span>
          </button>
        ) : null}
        {sections.map((section, index) => (
          <div
            key={index}
            role="group"
            aria-label={section.title}
            className="menu-section"
          >
            {section.title ? <div className="menu-title footnote">{section.title}</div> : null}
            {section.controls ? (
              <div className="menu-controls">
                {section.controls.map((control) => (
                  <Pressable key={control.label} press="none" className="menu-row menu-control" role="menuitem" aria-label={control.label} disabled={control.disabled} onClick={control.onSelect}>
                    {control.icon ? <Icon name={control.icon} size={17} /> : control.text}
                  </Pressable>
                ))}
              </div>
            ) : null}
            {section.items.map((item) => (
              <Pressable
                key={item.label}
                press="none"
                className={item.destructive ? 'menu-row menu-destructive' : 'menu-row'}
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                aria-haspopup={item.items ? 'menu' : undefined}
                disabled={item.disabled}
                onClick={() => (item.items ? setPath((list) => [...list, item.label]) : leave(item.onSelect))}
              >
                {item.checked ? <Icon className="menu-check" name={sf('checkmark', 'semibold')} size={12} /> : null}
                {item.icon ? <span className="menu-icon"><Icon name={item.icon} size={17} /></span> : null}
                <span className="menu-label">
                  <span>{item.label}</span>
                  {item.subtitle ? <small>{item.subtitle}</small> : null}
                </span>
                {item.items ? <Icon name={sf('chevron.right', 'semibold')} size={13} /> : null}
              </Pressable>
            ))}
          </div>
        ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- Alert and confirmation dialog ---------- */

function Alert({ title, message, field, buttons, content, gone, inert }: AlertOptions & LayerProps) {
  const { leaving, leave, done } = useLeave(gone);
  const [text, setText] = useState(field?.value ?? '');
  const id = useId();
  const node = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => node.current?.focus({ preventScroll: true }), []);
  return (
    <div className={leaving ? 'layer alert-layer layer-leaving' : 'layer alert-layer'} inert={inert || leaving}>
      <div
        ref={node}
        className="alert"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        onAnimationEnd={(event) => leaving && event.target === event.currentTarget && done()}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          const cancel = buttons.find((button) => button.role === 'cancel');
          if (event.key !== 'Escape' || !cancel) return;
          event.preventDefault();
          leave(() => cancel.onSelect?.(text));
        }}
      >
        <h2 id={id} className="headline">{title}</h2>
        {message ? <div className="alert-message">{message}</div> : null}
        {field ? (
          <input
            className="alert-field" type="text" autoFocus autoComplete="off" autoCorrect="off" spellCheck={false}
            placeholder={field.placeholder} value={text} onChange={(event) => setText(event.target.value)}
          />
        ) : null}
        {content}
        <div className={buttons.length === 2 ? 'alert-buttons alert-buttons-row' : 'alert-buttons'}>
          {buttons.map((button) => <AlertChoice key={button.label} {...button} text={text} leave={leave} />)}
        </div>
      </div>
    </div>
  );
}

function AlertChoice({ label, role, primary, disabled, needsText, onSelect, text = '', leave }: AlertButton & { text?: string; leave: (then?: () => void) => void }) {
  const look = role === 'destructive' ? ' alert-button-destructive' : primary ? ' alert-button-primary' : '';
  return (
    <Pressable press="none" className={`alert-button${look}`} disabled={disabled || (needsText && !text.trim())} onClick={() => leave(() => onSelect?.(text))}>
      {label}
    </Pressable>
  );
}

function Dialog({ title, message, buttons, anchor, gone, inert }: AlertOptions & LayerProps & { anchor: DOMRect | null }) {
  const { t } = useLocale();
  const { leaving, leave, done } = useLeave(gone);
  const id = useId();
  const node = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<{ left: number; top: number; transformOrigin: string } | undefined>();
  useLayoutEffect(() => {
    const box = node.current!;
    box.focus({ preventScroll: true });
    const [width, height] = [box.offsetWidth, box.offsetHeight];
    const middle = anchor ? anchor.left + anchor.width / 2 : 201;
    const left = Math.min(402 - 16 - width, Math.max(16, middle - width / 2));
    const above = anchor ? anchor.top - height - 8 >= 62 : true;
    const top = !anchor ? HEIGHT - 34 - height : above ? anchor.top - height - 8 : anchor.bottom + 8;
    setStyle({ left, top, transformOrigin: `${middle - left}px ${above ? height : 0}px` });
  }, [anchor]);
  const choices = buttons.filter((button) => button.role !== 'cancel');
  const cancel = buttons.find((button) => button.role === 'cancel');
  return (
    <div className="layer" inert={inert || leaving} onPointerDown={(event) => event.target === event.currentTarget && leave(() => cancel?.onSelect?.(''))}>
      <div
        ref={node}
        className={leaving ? 'menu dialog menu-leaving' : 'menu dialog'}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        style={style ?? { visibility: 'hidden' }}
        onAnimationEnd={(event) => leaving && event.target === event.currentTarget && done()}
        onKeyDown={(event) => {
          if (trapTab(event, event.currentTarget)) return;
          if (event.key !== 'Escape') return;
          event.preventDefault();
          leave(() => cancel?.onSelect?.(''));
        }}
      >
        <h2 id={id} className="headline">{title}</h2>
        {message ? <div className="alert-message">{message}</div> : null}
        <div className="alert-buttons">
          {choices.map((button) => <AlertChoice key={button.label} {...button} leave={leave} />)}
        </div>
        <button type="button" className="visually-hidden" onClick={() => leave(() => cancel?.onSelect?.(''))}>{cancel?.label ?? t('action_cancel')}</button>
      </div>
    </div>
  );
}
