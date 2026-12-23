import { hhmm, useNow } from '../lib/time';

/** iOS 27's status bar with full bars and a full battery. The frame around the page draws the island. */
export function StatusBar() {
  const now = useNow();
  return (
    <div className="status" aria-hidden="true">
      <span className="status-time">{hhmm(now)}</span>
      <svg className="status-icons" width="87" height="16" viewBox="276 24 87 16" fill="currentColor">
        <path d="M277.12 34.82a1.65 1.65 0 0 1 3.3 0V38a1.65 1.65 0 0 1-3.3 0zM282.78 32.65a1.65 1.65 0 0 1 3.3 0V38a1.65 1.65 0 0 1-3.3 0zM288.45 30.15a1.65 1.65 0 0 1 3.3 0V38a1.65 1.65 0 0 1-3.3 0zM294.12 27.67a1.65 1.65 0 0 1 3.3 0V38a1.65 1.65 0 0 1-3.3 0z" />
        <g fill="none" stroke="currentColor" strokeLinecap="round">
          <path strokeWidth="2.68" d="M307.2 29.93a12.02 12.02 0 0 1 16.3 0" />
          <path strokeWidth="2.64" d="M310.6 33.6a7.03 7.03 0 0 1 9.5 0" />
        </g>
        <path stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" d="M313.4 36.9q1.95-1.35 3.9 0l-1.95 1.63z" />
        <rect x="333" y="25.33" width="26.33" height="13.67" rx="4.33" />
        <path d="M360 29.65a2.56 2.56 0 0 1 0 5.04z" />
      </svg>
    </div>
  );
}

/** The bar at the foot of the screen that iOS draws over every app. */
export const HomeIndicator = () => <div className="home-indicator" aria-hidden="true" />;
