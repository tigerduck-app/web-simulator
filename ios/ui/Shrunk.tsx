import { useLayoutEffect, useRef, useState } from 'react';
import { fit, type Fit } from '../lib/fit';
import { drawn, styleOf, widthsOf } from './Lines';

interface ShrunkProps {
  children: string;
  /** The share of its size that it may shrink to. */
  least?: number;
  /** A title of 20 pt or more, as in `setLine`. */
  big?: boolean;
  className?: string;
}

/** One line of text that shrinks before it is cut: SwiftUI's `minimumScaleFactor` and `lineLimit(1)`. `fits` changes with whatever changes its room. */
export const Shrunk = ({ fits, ...line }: ShrunkProps & { fits?: unknown }) => <Line key={`${line.children} ${fits}`} {...line} />;

function Line({ children: text, least, big, className = '' }: ShrunkProps) {
  const node = useRef<HTMLSpanElement>(null);
  const [set, setSet] = useState<Fit>();
  useLayoutEffect(() => {
    const line = node.current!;
    const letters = line.firstElementChild!;
    const { width, fontSize, fontWeight, fontFamily, fontVariantNumeric } = getComputedStyle(line);
    // A browser's boxes end on 64ths, iOS's on pixels.
    const box = parseFloat(width);
    const pixels = Math.round(box * 3) / 3;
    const room = Math.abs(pixels - box) <= 1 / 64 ? pixels : box;
    const zoom = line.getBoundingClientRect().width / box || 1;
    // A box that hugs its line has room for it, whichever of iOS and the browser sets it a hair wider.
    if (letters.getBoundingClientRect().width / zoom <= box + 0.02) return;
    let measure = widthsOf(fontWeight, fontFamily);
    const probe = document.createElement('span');
    if (fontVariantNumeric !== 'normal') {
      // A canvas knows no figures of one width.
      line.append(probe);
      measure = (part, size) => {
        probe.textContent = part;
        probe.style.fontSize = `${size}px`;
        return probe.getBoundingClientRect().width / zoom;
      };
    }
    setSet(fit(text, { lines: 1, least, room, size: parseFloat(fontSize), weight: styleOf(fontWeight), styled: false, measure }));
    probe.remove();
  }, []);
  return <span ref={node} className={`one-line ${className}`} style={{ display: 'block', fontSize: set?.size, lineHeight: 'var(--line-height)', textOverflow: 'clip' }}><span>{drawn(text, [], set?.end, undefined, big)}</span></span>;
}
