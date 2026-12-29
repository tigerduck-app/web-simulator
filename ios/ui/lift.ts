import { useLayoutEffect, useRef } from 'react';
import { useMotionValue } from 'motion/react';
import { useLatest } from '../lib/latest';
import { animateTo, spring } from '../lib/springs';

/** A held element's menu comes out of it at this share of its size, and goes back to that. */
const COMES = 0.295;
const GOES = 0.271;

/** The page goes dim a frame after the element moves. */
const DIMS_MS = 17;

/** iOS lets the element rest as it turns back from where the spring carries it past its size. */
const RESTS = { restDelta: 0.0007, restSpeed: 0.012 };

const within = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The held element's menu when it is drawn at `size` of its width, read frame by frame from a recording of
 * the app's Home. It is lower than it is wide, and its middle comes from the element's.
 */
export function menuAt(size: number, height: number, away: [number, number]) {
  const high = size ** 1.5;
  const share = (1 - size) * (1.52 - 0.47 * size);
  const [x, y] = away.map((way) => way * share);
  return {
    glass: `translate(${x}px, ${y}px) scale(${size}, ${high})`,
    // Its rows stay at its top, and its lower edge cuts them.
    rows: `translate(${x}px, ${y + (height * (size - high)) / 2}px) scale(${size})`,
    cut: Math.max(0, height * (1 - high / size)),
    seen: { glass: within((size - 0.26) / 0.74), rows: within((size - 0.45) / 0.55) },
    blur: Math.max(0, (0.94 - size) * 6),
  };
}

/** How the held element's picture and the page over its menu take turns, when the box is `share` of its way: how opaque the one that goes is, and the one that comes. */
const turns = (share: number) => [within(1 - 1.8 * share), within(share)];

type HTMLElementRef = { readonly current: HTMLElement | null };

interface Lift {
  /** Whether the menu is a held element's, and has its place. */
  opens: boolean;
  source: HTMLElement;
  /** The held element's place, and how much larger it is drawn over the dimmed page: both its sides end on whole pixels. */
  anchor: DOMRect;
  wider: number;
  higher: number;
  /** Where the page over the menu lies that the held element becomes. */
  page?: DOMRect;
  leaving: boolean;
  done: () => void;
}

/** Takes a held element off the page and its menu out of it, and both back when it leaves. */
export function useLift({ opens, source, anchor, wider, higher, page, leaving, done }: Lift, panel: HTMLElementRef, glass: HTMLElementRef, rows: HTMLElementRef) {
  const dim = useRef<HTMLDivElement>(null);
  const lifted = useRef<HTMLDivElement>(null);
  const size = useMotionValue(COMES);
  const up = useMotionValue(0);
  const scale = useMotionValue(1);
  const grown = useMotionValue(0);
  const back = useRef(false);
  /** Whether the page goes back from its whole size: one that is still growing turns round as it is. */
  const whole = useRef(false);
  const over = useLatest(done);
  const bias = wider === 1 ? 1 : (higher - 1) / (wider - 1);

  useLayoutEffect(() => {
    if (!opens) return;
    const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = panel.current!;
    const away: [number, number] = [anchor.x + anchor.width / 2 - x - width / 2, anchor.y + anchor.height / 2 - y - height / 2];
    const draw = () => {
      const now = size.get();
      const { glass: shell, rows: text, cut, seen, blur } = menuAt(now, height, away);
      const rests = now === 1;
      glass.current!.style.transform = rests ? '' : shell;
      glass.current!.toggleAttribute('data-lifting', !rests);
      // An opacity on the glass itself would leave its blur nothing to blur.
      glass.current!.style.setProperty('--seen', rests ? '' : `${seen.glass}`);
      Object.assign(rows.current!.style, {
        transform: rests ? '' : text,
        opacity: rests ? '' : seen.rows,
        clipPath: rests ? '' : `inset(0 0 ${cut}px round 33px)`,
        filter: blur ? `blur(${blur}px)` : '',
      });
    };
    const shade = () => {
      dim.current!.style.opacity = `${up.get()}`;
      lifted.current!.style.setProperty('--up', `${within(up.get())}`);
      if (back.current && !page && up.get() <= 0) over.current();
    };
    const stretch = () => void (lifted.current!.style.scale = `${scale.get()} ${1 + (scale.get() - 1) * bias}`);
    const become = () => {
      const [share, from] = [grown.get(), scale.get()];
      const [wide, high] = [anchor.width * from, anchor.height * from];
      const between = (a: number, b: number) => a + (b - a) * share;
      const [left, top] = [between(anchor.x + (anchor.width - wide) / 2, page!.x), between(anchor.y + (anchor.height - high) / 2, page!.y)];
      // On the way back it has the element's height at once.
      const [width, tall] = [between(wide, page!.width), whole.current ? high : between(high, page!.height)];
      const [sheet, row] = lifted.current!.children as unknown as HTMLElement[];
      const seen = whole.current ? turns(1 - share) : turns(share).reverse();
      Object.assign(lifted.current!.style, { width: `${width}px`, height: `${tall}px`, transform: share === 1 ? '' : `translate(${left - page!.x}px, ${top - page!.y}px)` });
      // The page begins as large as the finger made the element, wider than the box, in whose middle it lies.
      const drawn = whole.current ? page!.width / 402 : between(from, page!.width / 402);
      Object.assign(sheet.style, { scale: `${drawn}`, translate: `${(width - 402 * drawn) / 2}px`, height: `${tall / drawn}px`, opacity: seen[0] });
      Object.assign(row.style, { scale: `${width / anchor.width}`, opacity: seen[1] });
    };
    const stops = [size.on('change', draw), up.on('change', shade), page ? grown.on('change', become) : scale.on('change', stretch)];
    draw();
    shade();
    if (page) become();
    else stretch();
    return () => stops.forEach((stop) => stop());
  }, [opens, anchor, bias, page, panel, glass, rows, size, up, scale, grown]);

  useLayoutEffect(() => {
    if (!opens) return;
    back.current = leaving;
    whole.current = leaving && grown.get() > 0.98;
    // It has not come yet, and nothing would tell that it is gone.
    if (leaving && up.get() <= 0) return over.current();
    // The finger that held it has made it grow.
    if (!leaving) scale.jump(Number(getComputedStyle(source).scale) || 1);
    // The page goes back into the element at its own size.
    else if (whole.current) scale.jump(1);
    else if (page) void animateTo(scale, 1, spring('peek'));
    void animateTo(size, leaving ? GOES : 1, spring(leaving ? 'menuBack' : 'menuOut'));
    void animateTo(up, leaving ? 0 : 1, leaving ? spring('lower') : { ...spring('dim'), delay: DIMS_MS });
    if (page) void animateTo(grown, leaving ? 0 : 1, { ...spring('peek'), onComplete: () => back.current && over.current() });
    else void animateTo(scale, leaving ? 1 : wider, leaving ? spring('lower') : { ...spring('lift'), ...RESTS });
  }, [opens, leaving, source, wider, page, size, up, scale, grown]);
  return { dim, lifted };
}
