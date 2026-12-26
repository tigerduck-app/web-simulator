import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { codeOf, hexOfHsv, hsvOf, type Hsv } from '../lib/color';
import { follow } from '../lib/gesture';
import { useLocale } from '../lib/i18n';
import { TextField } from './TextField';

/** Tells where on an element a finger is, in shares of it, from when it comes down until it lifts. */
function usePlaceOn(onPlace: (x: number, y: number) => void) {
  const latest = useRef(onPlace);
  latest.current = onPlace;
  const drop = useRef(() => {});
  useEffect(() => () => drop.current(), []);
  return (event: PointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary) return;
    // What it lies on would scroll or close under the finger.
    event.stopPropagation();
    const element = event.currentTarget;
    const at = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      const share = (value: number) => Math.min(1, Math.max(0, value));
      latest.current(share((clientX - left) / width), share((clientY - top) / height));
    };
    at(event);
    drop.current();
    drop.current = follow(event.pointerId, element, { onMove: at, onEnd: () => {} });
  };
}

const KEYS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 };

/** Any color (SatValSquare, HueSlider, ColorCodeField): how full and how bright it is on a square, its hue under that, and its code. */
export function ColorPicker({ color, onColor }: { color: string; onColor: (hex: string) => void }) {
  const { t } = useLocale();
  // A gray has no hue of its own, and keeps the one it was made of.
  const [hsv, setHsv] = useState<Hsv>(() => hsvOf(color));
  const [typed, setTyped] = useState(color);
  const own = useRef(color);
  useEffect(() => {
    if (own.current === color) return;
    own.current = color;
    setHsv(hsvOf(color));
    setTyped(color);
  }, [color]);
  const move = (change: Partial<Hsv>) => {
    const next = { ...hsv, ...change };
    setHsv(next);
    own.current = hexOfHsv(next);
    setTyped(own.current);
    onColor(own.current);
  };
  const { hue, sat, value } = hsv;
  const onSquare = usePlaceOn((x, y) => move({ sat: x, value: 1 - y }));
  const onHue = usePlaceOn((x) => move({ hue: x * 360 }));
  const adjust = (name: keyof Hsv, most: number) => ({
    role: 'slider', tabIndex: 0, 'aria-valuemin': 0, 'aria-valuemax': most === 1 ? 100 : 360, 'aria-valuenow': Math.round(hsv[name] * (most === 1 ? 100 : 1)), 'aria-valuetext': most === 1 ? `${Math.round(hsv[name] * 100)}%` : `${Math.round(hsv[name])}°`,
    onKeyDown: (event: KeyboardEvent) => {
      const way = KEYS[event.key];
      if (!way) return;
      event.preventDefault();
      move({ [name]: Math.min(most, Math.max(0, hsv[name] + (way * most) / 20)) });
    },
  });
  return (
    <div className="picker">
      <div className="picker-square" style={{ '--hue': `hsl(${hue} 100% 50%)` } as React.CSSProperties} onPointerDown={onSquare}>
        <i className="picker-ring" style={{ left: `${sat * 100}%`, top: `${(1 - value) * 100}%` }} />
        <div {...adjust('sat', 1)} aria-label={t('a11y_color_picker_saturation')} />
        <div {...adjust('value', 1)} aria-label={t('a11y_color_picker_brightness')} />
      </div>
      <div className="picker-hue" onPointerDown={onHue} {...adjust('hue', 360)} aria-label={t('a11y_color_picker_hue')}><i className="picker-ring" style={{ left: `${(hue / 360) * 100}%` }} /></div>
      <TextField
        label={t('color_picker_hex_code')} value={typed}
        onChange={(words) => {
          setTyped(words.slice(0, 7));
          const hex = codeOf(words.slice(0, 7));
          if (!hex) return;
          own.current = hex;
          setHsv(hsvOf(hex));
          onColor(hex);
        }}
      />
    </div>
  );
}
