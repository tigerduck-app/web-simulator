import { useLayoutEffect, useRef } from 'react';

/** One line of text that shrinks to `least` of its size before it is cut: SwiftUI's `minimumScaleFactor`. `fits` changes with whatever changes its room. */
export function Shrunk({ children, least, fits, className }: { children: string; least: number; fits?: unknown; className?: string }) {
  const node = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const text = node.current!;
    const range = document.createRange();
    range.selectNodeContents(text);
    const fitsAt = (scale: number) => {
      text.style.fontSize = scale === 1 ? '' : `${scale}em`;
      return range.getBoundingClientRect().width <= text.getBoundingClientRect().width + 0.05;
    };
    if (fitsAt(1)) return;
    let [scale, over] = [least, 1];
    // As near as SwiftUI looks for it.
    while (over - scale > 1 / 32) {
      const middle = (scale + over) / 2;
      if (fitsAt(middle)) scale = middle;
      else over = middle;
    }
    fitsAt(scale);
  }, [children, least, fits]);
  return <span ref={node} className={className ? `one-line ${className}` : 'one-line'}>{children}</span>;
}
