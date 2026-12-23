import { useLayoutEffect, useMemo, useRef } from 'react';
import { qrCells } from './qr';

const MARGIN = 4;
const MODULE = 24;

/** A QR code on white, as Core Image makes it with the app's margin. */
export function QrCode({ text, level, label }: { text: string; level: 'M' | 'H'; label: string }) {
  const cells = useMemo(() => qrCells(text, level), [text, level]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = cells.length + MARGIN * 2;
  useLayoutEffect(() => {
    const pen = canvas.current!.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, side * MODULE, side * MODULE);
    pen.fillStyle = '#000';
    cells.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect((x + MARGIN) * MODULE, (y + MARGIN) * MODULE, MODULE, MODULE)));
  }, [cells, side]);
  return <canvas ref={canvas} className="qr" width={side * MODULE} height={side * MODULE} role="img" aria-label={label} />;
}
