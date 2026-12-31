import { useLayoutEffect, useRef } from 'react';

/** One line of text that shrinks to `least` of its size before it is cut: SwiftUI's `minimumScaleFactor`. `fits` changes with whatever changes its room. */
export function Shrunk({ children, least, fits, className }: { children: string; least: number; fits?: unknown; className?: string }) {
  const node = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const line = node.current!;
    const text = line.firstElementChild as HTMLElement;
    const letters = text.firstChild as Text;
    letters.data = children;
    const room = parseFloat(getComputedStyle(line).width);
    const zoom = line.getBoundingClientRect().width / room || 1;
    // The app counts whole points, but not where a box hugs its text. A browser's boxes end on 64ths.
    const fitsAt = (scale: number) => {
      line.style.fontSize = scale === 1 ? '' : `${scale}em`;
      const width = text.getBoundingClientRect().width / zoom - 0.02;
      return (scale === 1 ? width : Math.ceil(width)) <= room + 0.02;
    };
    if (fitsAt(1)) return;
    let [scale, over] = [least, 1];
    // As SwiftUI looks for it, found from its answers to 2000 rooms.
    while (over - scale > 0.01) {
      const middle = (scale + over) / 2;
      if (fitsAt(middle)) scale = middle;
      else over = middle;
    }
    // Cut between two letters, with no space before the dots.
    const all = [...children];
    for (let end = all.length - 1; !fitsAt(scale) && end > 0; end -= 1) letters.data = `${all.slice(0, end).join('').trimEnd()}…`;
  }, [children, least, fits]);
  // It sets its own dots: the browser would cut a text that is wider by the 64th allowed above.
  return <span ref={node} className={className ? `one-line ${className}` : 'one-line'} style={{ textOverflow: 'clip' }}><span>{children}</span></span>;
}
