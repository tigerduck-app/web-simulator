import { useMemo } from 'react';
import { qrCells } from './qr';

const MARGIN = 4;

/** A QR code on white, as Core Image makes it with the app's margin: a pixel for each module. */
export function QrCode({ text, level, label }: { text: string; level: 'M' | 'H'; label: string }) {
  const picture = useMemo(() => {
    const cells = qrCells(text, level);
    const side = cells.length + MARGIN * 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, side, side);
    pen.fillStyle = '#000';
    cells.forEach((row, y) => row.forEach((dark, x) => dark && pen.fillRect(x + MARGIN, y + MARGIN, 1, 1)));
    return canvas.toDataURL();
  }, [text, level]);
  return <div className="qr"><img src={picture} alt={label} /></div>;
}
