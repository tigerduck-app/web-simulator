/** Material's wheel of what takes a while (CircularProgressIndicator). */
export function Spinner({ size = 40, label }: { size?: number; label?: string }) {
  return <i className="spinner" role="progressbar" aria-label={label} style={{ '--size': `${size}px`, '--thick': size > 30 ? '4px' : '2px' } as React.CSSProperties} />;
}
