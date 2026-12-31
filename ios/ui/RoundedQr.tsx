import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { roundedCode } from '../screens/classtable/qr';
import './roundedqr.css';

/** The white around the code, as a share of the code's side. */
const MARGIN = 0.127;
/** The app draws the card this many pixels wide, whatever its size on the screen. */
const DRAWN = 1024;
/** The app's HDRQRCodeImage shows the card so much brighter than white. All a screen shot keeps of it is that white eats into the black's soft edges. */
const BRIGHTNESS = 5;

interface Picture { width: number; height: number; light: Float32Array }

/** A picture in another size, each pixel mixed from the four around its place. In whole numbers the brightness would show the steps. */
function stretched({ width, height, light }: Picture, wide: number, high: number): Picture {
  const between = (at: number, from: number, to: number) => {
    const place = Math.min(from - 1, Math.max(0, ((at + 0.5) * from) / to - 0.5));
    const first = Math.floor(place);
    return [first, Math.min(from - 1, first + 1), place - first] as const;
  };
  // First across and then down: twice two are fewer than four.
  const across = new Float32Array(wide * height);
  for (let x = 0; x < wide; x += 1) {
    const [left, right, share] = between(x, width, wide);
    for (let y = 0; y < height; y += 1) across[y * wide + x] = light[y * width + left] * (1 - share) + light[y * width + right] * share;
  }
  const out = new Float32Array(wide * high);
  for (let y = 0; y < high; y += 1) {
    const [top, bottom, share] = between(y, height, high);
    for (let x = 0; x < wide; x += 1) out[y * wide + x] = across[top * wide + x] * (1 - share) + across[bottom * wide + x] * share;
  }
  return { width: wide, height: high, light: out };
}

/** A pixel's value for light that may be brighter than white. */
const shown = (light: number) => (light >= 1 ? 255 : light <= 0 ? 0 : light <= 0.0031308 ? light * 3294.6 : 269.025 * light ** (1 / 2.4) - 14.025);

/** The app's RoundedQRCode on its white card, as wide as its place. `emptyMiddle` is the share of the code's side left out for `children`. */
export function RoundedQr({ cells, label, emptyMiddle, className, children }: { cells: readonly (readonly boolean[])[]; label: string; emptyMiddle?: number; className?: string; children?: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const side = DRAWN / (1 + 2 * MARGIN);
    const { fill, rings, unit } = roundedCode(cells, side, emptyMiddle);
    const card = document.createElement('canvas');
    card.width = card.height = DRAWN;
    const draw = card.getContext('2d', { willReadFrequently: true })!;
    draw.fillStyle = '#fff';
    draw.fillRect(0, 0, DRAWN, DRAWN);
    draw.translate(side * MARGIN, side * MARGIN);
    draw.fillStyle = '#000';
    draw.fill(new Path2D(fill));
    draw.lineWidth = unit;
    draw.stroke(new Path2D(rings));
    const { data } = draw.getImageData(0, 0, DRAWN, DRAWN);
    const light = new Float32Array(DRAWN * DRAWN);
    for (let i = 0; i < light.length; i += 1) light[i] = (data[i * 4] / 255) * BRIGHTNESS;

    const node = canvas.current!;
    const box = getComputedStyle(node.parentElement!);
    const [width, height] = [box.width, box.height].map((length) => parseFloat(length) * devicePixelRatio);
    // Metal gives the app a picture of whole pixels, the rest cut off, and iOS stretches that to its place.
    const drawn = stretched({ width: DRAWN, height: DRAWN, light }, Math.trunc(width), Math.trunc(height));
    const placed = stretched(drawn, Math.round(width), Math.round(height));
    node.width = placed.width;
    // A browser may lay a canvas on whole points only: what is over the picture's end stays clear.
    node.height = Math.round(node.offsetHeight * devicePixelRatio);
    const pixels = new ImageData(placed.width, placed.height);
    for (let i = 0; i < placed.light.length; i += 1) {
      pixels.data[i * 4] = pixels.data[i * 4 + 1] = pixels.data[i * 4 + 2] = shown(placed.light[i]);
      pixels.data[i * 4 + 3] = 255;
    }
    node.getContext('2d')!.putImageData(pixels, 0, 0);
  }, [cells, emptyMiddle]);
  return <div className={className ? `rounded-qr ${className}` : 'rounded-qr'} role="img" aria-label={label}><canvas ref={canvas} aria-hidden="true" />{children}</div>;
}
