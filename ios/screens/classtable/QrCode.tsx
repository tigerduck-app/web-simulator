import { useMemo } from 'react';
import { qrCells } from './qr';

const MARGIN = 4;

/** A QR code on white, as Core Image makes it with the app's margin. */
export function QrCode({ text, level, label }: { text: string; level: 'M' | 'H'; label: string }) {
  const { side, path } = useMemo(() => {
    const cells = qrCells(text, level);
    const runs = cells.flatMap((row, y) => [...row.map(Number).join('').matchAll(/1+/g)].map(({ index, 0: run }) => `M${index + MARGIN} ${y + MARGIN}h${run.length}v1h-${run.length}z`));
    return { side: cells.length + MARGIN * 2, path: runs.join('') };
  }, [text, level]);
  return (
    <svg className="qr" viewBox={`0 0 ${side} ${side}`} shapeRendering="crispEdges" role="img" aria-label={label}>
      <path fill="#fff" d={`M0 0h${side}v${side}h-${side}z`} />
      <path fill="#000" d={path} />
    </svg>
  );
}
