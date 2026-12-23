import { useLocale } from '../../lib/i18n';
import { PERIODS } from '../../lib/schedule';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { setText } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { timesOf } from './EmptyClassroomsScreen';
import type { Room } from './rooms';

/** A room's whole day: free and booked in the lane, classes by name. */
export function RoomSheet({ room, place, day, period, ended, current }: { room: Room; place: string; day: string; period: number; ended: number; current: number | null }) {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const laneOf = (index: number) => (typeof room.slots[index] === 'string' ? room.slots[index] : undefined);
  return (
    <Page title={room.room} heading="none">
      <div className="room-day">
        <div className="room-day-top">
          <div>
            <h1 className="large-title bold digits">{room.room}</h1>
            <span className="room-day-place subheadline"><Icon name={sf('building.2')} size={15} />{setText(`${place} · ${day}`)}</span>
          </div>
          <Pressable className="room-day-close" aria-label={t('action_close')} onClick={sheet.dismiss}><Icon name={sf('xmark', 'semibold')} size={17} /></Pressable>
        </div>
        <div className="card room-day-rows">
          {PERIODS.map(({ id }, index) => {
            const slot = room.slots[index];
            const lane = laneOf(index);
            const use = slot === 'free' ? t('empty_classroom_free') : slot === 'booked' ? t('empty_classroom_booked') : [slot.name, slot.teacher].filter(Boolean).join(', ');
            return (
              <div
                key={id}
                className="room-hour"
                role="img"
                aria-label={[t('a11y_empty_classroom_period', id), timesOf(index), use].join(', ')}
                data-on={index === period ? '' : undefined}
                data-ended={index < ended ? '' : undefined}
              >
                <span className="room-hour-id subheadline bold">{id}</span>
                <span className="room-hour-time caption digits">{timesOf(index)}</span>
                <i className="room-lane" data-use={lane} data-opens={lane && laneOf(index - 1) !== lane ? '' : undefined} data-closes={lane && laneOf(index + 1) !== lane ? '' : undefined} />
                {slot === 'booked' ? <span className="room-booked subheadline">{use}</span> : slot === 'free' ? null : (
                  <span className="room-class"><span className="subheadline one-line">{slot.name}</span><span className="footnote">{slot.teacher}</span></span>
                )}
                {index === current ? <i className="room-now" /> : null}
              </div>
            );
          })}
        </div>
        <div className="room-legend caption">
          <span><i data-use="free" />{t('empty_classroom_free')}</span>
          <span><i data-use="booked" />{t('empty_classroom_booked')}</span>
        </div>
      </div>
    </Page>
  );
}
