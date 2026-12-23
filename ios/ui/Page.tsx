import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { useMotionValue, useTransform } from 'motion/react';
import { useLocale } from '../lib/i18n';
import { usePan } from '../lib/gesture';
import { animateTo, decay, prefersReducedMotion, rubberBand, spring } from '../lib/springs';
import { GlassCircle } from './controls';
import { sf } from './Icon';
import { Motion } from './Motion';
import { useNav } from './NavStack';
import { useSheet } from './overlays';

interface PageProps {
  title: string;
  /** `leading`: the app's `pageHeading`. `center`: UIKit's inline title. `none`: the page heads its content itself. */
  heading?: 'leading' | 'center' | 'none';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** The app hides the back button of a feature opened from More, and keeps the swipe. */
  hidesBack?: boolean;
  /** Floats over the page, placed by itself. */
  overlay?: ReactNode;
  onRefresh?: () => Promise<void>;
  scrollRef?: Ref<HTMLDivElement>;
  className?: string;
  children: ReactNode;
}

const REFRESH_AT = 92;
const REFRESH_REST = 60;
const HEIGHT = 874;

/** A page of a navigation stack: its bar, and content that scrolls under it with iOS's rubber band for a mouse too. */
export function Page({ title, heading = 'leading', leading, trailing, hidesBack, overlay, onRefresh, scrollRef, className, children }: PageProps) {
  const { t } = useLocale();
  const nav = useNav();
  const sheet = useSheet();
  const scroller = useRef<HTMLDivElement>(null);
  const scrollY = useMotionValue(0);
  const pull = useMotionValue(0);
  const edge = useTransform(scrollY, [0, 16], [0, 1]);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useRef(onRefresh);
  refresh.current = onRefresh;
  const running = useRef(false);

  const letGo = async () => {
    if (!refresh.current || running.current || pull.get() < REFRESH_AT) {
      void animateTo(pull, running.current ? REFRESH_REST : 0, spring('rubber'));
      return;
    }
    running.current = true;
    setRefreshing(true);
    void animateTo(pull, REFRESH_REST, spring('rubber'));
    await refresh.current();
    running.current = false;
    setRefreshing(false);
    void animateTo(pull, 0, spring('rubber'));
  };

  /** Puts an offset that may lie past either end onto the scroller and the pull. */
  const place = (offset: number) => {
    const node = scroller.current!;
    const max = node.scrollHeight - node.clientHeight;
    node.scrollTop = Math.min(max, Math.max(0, offset));
    if (offset < 0) pull.set((running.current ? REFRESH_REST : 0) + rubberBand(-offset, HEIGHT));
    else if (offset > max) pull.set(-rubberBand(offset - max, HEIGHT));
    else pull.set(running.current ? REFRESH_REST : 0);
  };

  // A mouse drags the page as a finger does; a finger scrolls it natively.
  const fling = useMotionValue(0);
  const from = useRef(0);
  usePan(scroller, {
    axis: 'y',
    pointerTypes: ['mouse', 'pen'],
    canStart: (info) => !sheet || (sheet.isLargest() && !(scroller.current!.scrollTop <= 0 && info.dy > 0)),
    onStart: () => {
      fling.stop();
      pull.stop();
      from.current = scroller.current!.scrollTop - Math.max(0, pull.get());
    },
    onMove: (info) => place(from.current - info.dy),
    onEnd: (info) => {
      const node = scroller.current!;
      if (Math.abs(pull.get()) > 0.5) {
        void letGo();
        return;
      }
      if (prefersReducedMotion() || Math.abs(info.vy) < 60) return;
      fling.set(node.scrollTop);
      decay(fling, {
        velocity: -info.vy, power: 0.5, timeConstant: 500, min: 0, max: node.scrollHeight - node.clientHeight,
        bounceStiffness: 320, bounceDamping: 36, restDelta: 0.5,
      });
    },
  });
  useEffect(() => fling.on('change', place), [fling]);

  // At the top, a finger's pull refreshes the page or moves the sheet it is in.
  useEffect(() => {
    const node = scroller.current!;
    let startY: number | null = null;
    let pulling = false;
    let last = { y: 0, t: 0, v: 0 };
    const start = (event: TouchEvent) => {
      fling.stop();
      startY = node.scrollTop <= 0 ? event.touches[0].clientY : null;
      pulling = false;
      last = { y: event.touches[0].clientY, t: event.timeStamp, v: 0 };
    };
    const move = (event: TouchEvent) => {
      if (startY === null || (!refresh.current && !sheet)) return;
      const y = event.touches[0].clientY;
      const dy = y - startY;
      if (!pulling) {
        const moves = dy > 2 || (dy < -2 && sheet && !sheet.isLargest());
        if (!moves || node.scrollTop > 0) {
          if (dy < -2) startY = null;
          return;
        }
        pulling = true;
        sheet?.drag.start();
      }
      if (event.cancelable) event.preventDefault();
      if (event.timeStamp > last.t) last = { y, t: event.timeStamp, v: ((y - last.y) / (event.timeStamp - last.t)) * 1000 };
      if (sheet) sheet.drag.move(dy);
      else pull.set(rubberBand(Math.max(0, dy), HEIGHT));
    };
    const end = () => {
      if (pulling) {
        if (sheet) sheet.drag.end(last.v);
        else void letGo();
      }
      startY = null;
      pulling = false;
    };
    node.addEventListener('touchstart', start, { passive: true });
    node.addEventListener('touchmove', move, { passive: false });
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', move);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
    };
  }, [sheet]);

  const back = !leading && nav.depth > 0 && !hidesBack;
  return (
    <div className={className ? `page ${className}` : 'page'}>
      <div
        ref={(node) => {
          scroller.current = node;
          if (typeof scrollRef === 'function') scrollRef(node);
          else if (scrollRef) scrollRef.current = node;
        }}
        className="page-scroll"
        onScroll={(event) => scrollY.set(event.currentTarget.scrollTop)}
      >
        {onRefresh ? <Spinner pull={pull} spinning={refreshing} /> : null}
        <Motion className="page-content" live={{ y: pull }}>
          {children}
        </Motion>
      </div>
      <Motion className="page-edge" live={{ opacity: edge }} />
      <div className="page-bar">
        {leading}
        {back ? <GlassCircle icon={sf('chevron.backward', 'medium')} label={t('action_back')} onClick={nav.pop} /> : null}
        {heading === 'leading' ? <h1 className="page-heading title-2 bold one-line">{title}</h1> : null}
        {heading === 'center' ? <h1 className="page-title one-line">{title}</h1> : null}
        <span className="page-bar-space" />
        {trailing ? <div className="page-tools">{trailing}</div> : null}
      </div>
      {overlay}
    </div>
  );
}

function Spinner({ pull, spinning }: { pull: ReturnType<typeof useMotionValue<number>>; spinning: boolean }) {
  const opacity = useTransform(pull, [16, REFRESH_AT * 0.7], [0, 1]);
  const y = useTransform(pull, (p) => Math.max(0, p / 2 - 20));
  return (
    <Motion className="refresh" live={{ opacity, y }} data-spinning={spinning ? '' : undefined} aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <i key={i} style={{ transform: `rotate(${i * 45}deg)`, opacity: 1 - i * 0.1 }} />
      ))}
    </Motion>
  );
}
