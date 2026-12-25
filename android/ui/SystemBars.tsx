import { barClock, MINUTE_MS, useNow } from '../lib/time';
import { Text } from './Text';

/** Android's own, over whatever the app shows: the status bar with full bars and a full battery, and the gesture bar. */
export function SystemBars() {
  const now = useNow(MINUTE_MS);
  return (
    <>
      <div className="status" aria-hidden="true">
        <Text of="clock" className="status-time">{barClock(now)}</Text>
        <svg className="status-icons" width="76" height="24" viewBox="310 0 76 24" fill="currentColor">
          <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M313.5 9.48a11.44 11.44 0 0 1 13.6 0" />
            <path d="M316.55 12.67a6.84 6.84 0 0 1 7.5 0" />
          </g>
          <circle cx="320.3" cy="16.46" r="1.46" />
          <rect x="334.33" y="13" width="2.67" height="5" rx="1.33" />
          <rect x="339" y="10.4" width="2.67" height="7.6" rx="1.33" />
          <rect x="343.83" y="8" width="2.67" height="10" rx="1.33" />
          <rect x="348.67" y="6" width="2.67" height="12" rx="1.33" />
          <rect x="357.33" y="5.33" width="24" height="13" rx="4" />
          <path d="M382.33 9h.67a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1h-.67z" />
        </svg>
      </div>
      <i className="gesture-bar" aria-hidden="true" />
    </>
  );
}
