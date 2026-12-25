import { useLayoutEffect, useRef } from 'react';
import { qrCells } from './qr';

const MARGIN = 4;

/**
 * A QR code on white, as Core Image makes it with the app's margin: a pixel for each module.
 * In a sheet that is drawn smaller, WebKit keeps only what WebGL drew as sharp as iOS keeps an image.
 */
export function QrCode({ text, level, label }: { text: string; level: 'M' | 'H'; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const cells = qrCells(text, level);
    const side = cells.length + MARGIN * 2;
    const node = canvas.current!;
    node.width = node.height = side;
    const gl = node.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    const pen = gl ? null : node.getContext('2d')!;
    const fill = (shade: number, x: number, y: number, size: number) => {
      if (pen) {
        pen.fillStyle = shade ? '#fff' : '#000';
        return pen.fillRect(x, y, size, size);
      }
      gl!.scissor(x, side - y - size, size, size);
      gl!.clearColor(shade, shade, shade, 1);
      gl!.clear(gl!.COLOR_BUFFER_BIT);
    };
    gl?.enable(gl.SCISSOR_TEST);
    fill(1, 0, 0, side);
    cells.forEach((row, y) => row.forEach((dark, x) => dark && fill(0, x + MARGIN, y + MARGIN, 1)));
  }, [text, level]);
  return <div className="qr"><canvas ref={canvas} role="img" aria-label={label} /></div>;
}
