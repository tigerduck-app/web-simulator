import { useEffect, useRef, useState } from 'react';
import type { ClubOccurrence } from '../../lib/clubs';
import { useLocale } from '../../lib/i18n';
import { hhmm } from '../../lib/time';
import { useOverlays } from '../../ui/overlays';
import { NavStack } from '../../ui/NavStack';
import { Lines, setText, useWrap } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import './clubs.css';

/** Opens the sheet of a club's activity. */
export function useOpenClub(): (club: ClubOccurrence) => void {
  const { sheet } = useOverlays();
  return (club) => sheet(<NavStack root={<ClubSheet club={club} />} />, { detents: ['medium', 'large'], flicks: true });
}

/** The app's ClubActivityDetailSheet. */
function ClubSheet({ club }: { club: ClubOccurrence }) {
  const { t } = useLocale();
  const kind = { 社課或會議: t('class_table_club_activity_type_meeting'), 活動: t('class_table_club_activity_type_event') }[club.type ?? ''] ?? club.type ?? '';
  return (
    <Page title={club.clubName} heading="none" className="club-sheet">
      <h1 ref={useWrap<HTMLHeadingElement>(club.clubName)} className="title-1 bold lines">{setText(club.clubName, undefined, true)}</h1>
      {club.name ? <p className="club-activity secondary">{club.name}</p> : null}
      <i className="club-bar" style={{ background: club.color }} />
      <div className="club-cards">
        <Place label={t('class_table_club_location_label')} place={club.location} />
        <div className="card club-fact">
          <span className="caption secondary">{t('class_table_club_time_label')}</span>
          <Fitted text={`${hhmm(club.start)}–${hhmm(club.end)}`} label={t('a11y_time_range', hhmm(club.start), hhmm(club.end))} />
        </div>
      </div>
      <p className="club-kind"><span className="secondary">{t('class_table_club_activity_type_label')}</span><span>{kind}</span></p>
      {club.content ? <Lines className="club-content">{club.content}</Lines> : null}
    </Page>
  );
}

const HOLD_MS = 450;

/** The app's LocationCard: a tap or a hold copies the place. */
function Place({ label, place }: { label: string; place: string }) {
  const { t } = useLocale();
  const { toast } = useOverlays();
  const [held, setHeld] = useState(false);
  const timer = useRef(0);
  const copied = useRef(false);
  const copy = () => {
    copied.current = true;
    // A page that embeds the simulator may not let it use the clipboard.
    void navigator.clipboard?.writeText(place).catch(() => {});
    toast(t('class_table_location_copied'));
  };
  const release = () => {
    clearTimeout(timer.current);
    setHeld(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button" className="card club-fact" data-held={held ? '' : undefined} aria-label={`${label}, ${place}`} aria-description={t('class_table_copy_location')}
      onPointerDown={() => {
        copied.current = false;
        setHeld(true);
        timer.current = window.setTimeout(copy, HOLD_MS);
      }}
      onPointerUp={release} onPointerCancel={release} onPointerLeave={release}
      onClick={() => !copied.current && copy()}
    >
      <span className="caption secondary">{label}</span>
      <Fitted text={place} />
    </button>
  );
}

/** One line that shrinks to half its size before it is cut. */
function Fitted({ text, label }: { text: string; label?: string }) {
  const line = useRef<HTMLSpanElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const { offsetWidth, parentElement } = line.current!;
    const room = parentElement!.clientWidth;
    setScale(Math.max(0.5, Math.min(1, room / offsetWidth)));
  }, [text]);
  return (
    <span className="club-value" aria-label={label} role={label ? 'img' : undefined}>
      <span ref={line} style={{ scale: `${scale}` }}>{text}</span>
    </span>
  );
}
