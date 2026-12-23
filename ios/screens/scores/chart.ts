export interface Spot {
  x: number;
  y: number;
}

/** Swift Charts' `.monotone` line, the curve d3 calls monotoneX: it never overshoots its points. */
export function monotone(points: Spot[]): string {
  const { length } = points;
  if (length < 2) return '';
  const slope = (i: number) => (points[i + 1].y - points[i].y) / (points[i + 1].x - points[i].x);
  const inner = (i: number) => {
    const [h0, h1] = [points[i].x - points[i - 1].x, points[i + 1].x - points[i].x];
    const [s0, s1] = [slope(i - 1), slope(i)];
    const p = (s0 * h1 + s1 * h0) / (h0 + h1);
    return (Math.sign(s0) + Math.sign(s1)) * Math.min(Math.abs(s0), Math.abs(s1), Math.abs(p) / 2) || 0;
  };
  const tangents = points.map((_, i) => (i > 0 && i < length - 1 ? inner(i) : 0));
  if (length === 2) tangents.fill(slope(0));
  else {
    tangents[0] = (3 * slope(0) - tangents[1]) / 2;
    tangents[length - 1] = (3 * slope(length - 2) - tangents[length - 2]) / 2;
  }
  return points.slice(1).reduce((path, to, i) => {
    const from = points[i];
    const third = (to.x - from.x) / 3;
    return `${path}C${from.x + third},${from.y + third * tangents[i]},${to.x - third},${to.y - third * tangents[i + 1]},${to.x},${to.y}`;
  }, `M${points[0].x},${points[0].y}`);
}

/** Round values inside a range, about five of them, as a chart's axis marks. */
export function ticks(low: number, high: number): number[] {
  const rough = (high - low) / 5;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= rough)!;
  const first = Math.ceil(low / step - 1e-9);
  return Array.from({ length: Math.floor(high / step + 1e-9) - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)));
}
