import { useEffect, useMemo, useRef } from 'react';
import { qrCells } from './qr';

const MARGIN = 4;

/** A QR code on white, as Core Image makes it with the app's margin. */
export function QrCode({ text, level, label }: { text: string; level: 'M' | 'H'; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const cells = useMemo(() => qrCells(text, level), [text, level]);
  const side = cells.length + MARGIN * 2;

  useEffect(() => {
    const pen = canvas.current!.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = '#000';
    cells.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect(x + MARGIN, y + MARGIN, 1, 1)));
  }, [cells, side]);

  return <canvas ref={canvas} className="qr" width={side} height={side} role="img" aria-label={label} />;
}
