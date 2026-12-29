import { useEffect, useRef, type ReactNode } from 'react';
import { useLocale } from '../../lib/i18n';
import { phoneState } from '../../lib/phoneState';
import { useSettings } from '../../lib/settings';
import { Icon, sf } from '../../ui/Icon';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';

/** The app holds a mail this long before it sends it (MailSendHold). */
const HOLD_MS = 5000;

interface Held {
  until: number;
  /** The draft it came from, out of the list meanwhile. */
  draft?: number;
  /** Files it in Sent, which is all that sending does here. */
  deliver: () => void;
  /** The composer again, as it was. */
  composer: ReactNode;
}

const store = phoneState('SendHold', () => ({ held: null as Held | null, deliveries: 0 }));

/** Holds the mail just sent for five seconds, whichever page is open. A second one sends the first at once. */
export function SendHoldProvider({ children }: { children: ReactNode }) {
  return <store.Provider><Countdown />{children}</store.Provider>;
}

function Countdown() {
  const [{ held }, set] = store.useValue();
  const { settings } = useSettings();
  // One who signs out sends nothing more.
  useEffect(() => {
    if (!settings.mailSignedIn) set((all) => ({ ...all, held: null }));
  }, [settings.mailSignedIn, set]);
  useEffect(() => {
    if (!held) return;
    const timer = setTimeout(() => {
      held.deliver();
      set(({ deliveries }) => ({ held: null, deliveries: deliveries + 1 }));
    }, held.until - Date.now());
    return () => clearTimeout(timer);
  }, [held, set]);
  return null;
}

export function useSendHold() {
  const [{ held, deliveries }, set] = store.useValue();
  return {
    held,
    deliveries,
    hidden: held?.draft,
    hold: (mail: Omit<Held, 'until'>) => {
      held?.deliver();
      // Whoever asked for it before the time was up may still have it as held.
      let delivered = false;
      const deliver = () => {
        if (!delivered) mail.deliver();
        delivered = true;
      };
      set({ held: { ...mail, deliver, until: Date.now() + HOLD_MS }, deliveries: held ? deliveries + 1 : deliveries });
    },
    undo: () => set({ held: null, deliveries }),
  };
}

/** The app's MailSendHoldBar: a ring that empties, and the way back into the composer. */
export function HoldBar() {
  const { t } = useLocale();
  const { held, undo } = useSendHold();
  const overlays = useOverlays();
  const ring = useRef<SVGCircleElement>(null);
  useEffect(() => {
    if (!held) return;
    const left = Math.max(0, held.until - Date.now());
    const turn = ring.current!.animate({ strokeDashoffset: [1 - left / HOLD_MS, 1] }, { duration: left, fill: 'forwards' });
    return () => turn.cancel();
  }, [held]);
  return (
    <div className="hold-bar" data-shown={held ? '' : undefined} inert={!held}>
      <div className="hold-card card subheadline">
        <span className="hold-ring" aria-hidden="true">
          <svg viewBox="0 0 30 30"><circle cx="15" cy="15" r="15" /><circle ref={ring} cx="15" cy="15" r="15" pathLength="1" strokeDasharray="1 1" transform="rotate(-90 15 15)" /></svg>
          <Icon name={sf('paperplane.fill', 'semibold')} size={12} />
        </span>
        <span className="hold-text lines" role="status">{held ? t('school_mail_sending_hold') : null}</span>
        <Pressable
          className="hold-undo subheadline semibold"
          onClick={() => {
            undo();
            overlays.sheet(held!.composer);
          }}
        >
          {t('school_mail_undo_send')}
        </Pressable>
      </div>
    </div>
  );
}
