import { hhmm, useNow } from '../lib/time';

/** The status bar and nothing to press: the frame around the page draws the island. */
export function StatusBar() {
  const now = useNow();
  return (
    <div className="status" aria-hidden="true">
      <span className="status-time">{hhmm(now)}</span>
      <svg className="status-icons" width="78" height="14" viewBox="0 0 78 14" fill="currentColor">
        <rect x="0" y="8" width="3.2" height="4.3" rx="1" /><rect x="5" y="5.8" width="3.2" height="6.5" rx="1" /><rect x="10" y="3.2" width="3.2" height="9.1" rx="1" /><rect x="15" y="0.6" width="3.2" height="11.7" rx="1" />
        <path d="M33.6 2.6c2.4 0 4.6.9 6.2 2.4.1.1.3.1.4 0l1.2-1.2c.2-.2.2-.4 0-.5A11.4 11.4 0 0 0 25.800 3.300c-.2.100-.2.300 0 .5L27 5c.1.100.3.100.4 0a9 9 0 0 1 6.200-2.400zm0 4c1.300 0 2.500.5 3.400 1.300.1.100.3.100.4 0l1.200-1.200c.2-.200.2-.400 0-.5a7.300 7.300 0 0 0-10 0c-.2.100-.2.300 0 .5l1.200 1.200c.1.100.3.100.4 0a5 5 0 0 1 3.400-1.300zm2.300 2.700c.2-.200.2-.400 0-.5a3.600 3.600 0 0 0-4.600 0c-.2.100-.2.300 0 .5l2 2.100c.2.200.400.200.600 0z" />
        <rect x="50.500" y="0.900" width="23" height="11.500" rx="3.600" fill="none" stroke="currentColor" opacity="0.350" /><rect x="52" y="2.400" width="20" height="8.500" rx="2.300" /><path d="M75 4.600v4.200c.9-.400 1.400-1.200 1.400-2.100s-.5-1.700-1.400-2.100z" opacity="0.4" />
      </svg>
    </div>
  );
}
