import { useLayoutEffect, useRef, type HTMLAttributes, type Ref } from 'react';
import type { MotionValue } from 'motion/react';

type Live = number | string | MotionValue<number> | MotionValue<string>;
const STYLES = ['x', 'y', 'scale', 'opacity', 'width', 'height', 'top', 'left', 'borderRadius', 'transformOrigin', 'filter'] as const;
type Styles = Partial<Record<(typeof STYLES)[number], Live>>;

const isLive = (value: Live | undefined): value is MotionValue => typeof value === 'object';
const read = (value: Live) => (isLive(value) ? value.get() : value);
const px = (value: number | string) => (typeof value === 'number' ? `${value}px` : value);

/** A div whose style follows motion values without rendering again. */
export function Motion({ live, ref, ...props }: Omit<HTMLAttributes<HTMLDivElement>, 'style'> & { live: Styles; ref?: Ref<HTMLDivElement> }) {
  const element = useRef<HTMLDivElement | null>(null);
  const latest = useRef(live);
  latest.current = live;
  const paint = () => {
    const styles = latest.current;
    const node = element.current;
    if (!node) return;
    const { x, y, scale, opacity, ...rest } = styles;
    if (x !== undefined || y !== undefined || scale !== undefined) {
      const moved = `translate3d(${px(read(x ?? 0))}, ${px(read(y ?? 0))}, 0)`;
      const size = read(scale ?? 1);
      // At rest there is no transform, so text sits on whole pixels.
      node.style.transform = moved === 'translate3d(0px, 0px, 0)' && size === 1 ? '' : size === 1 ? moved : `${moved} scale(${size})`;
    }
    if (opacity !== undefined) node.style.opacity = String(read(opacity));
    for (const [name, value] of Object.entries(rest)) node.style[name as 'width'] = px(read(value!));
  };
  useLayoutEffect(paint);
  useLayoutEffect(() => {
    const stops = Object.values(live).filter(isLive).map((value) => value.on('change', paint));
    return () => stops.forEach((stop) => stop());
    // One slot per style, so that a style which starts or stops to move is noticed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, STYLES.map((name) => (isLive(live[name]) ? live[name] : undefined)));
  return (
    <div
      {...props}
      ref={(node) => {
        element.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
    />
  );
}
