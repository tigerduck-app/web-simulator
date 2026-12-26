import { useLocale } from '../../lib/i18n';
import { ORDER } from '../../lib/periods';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import type { Room, Slot } from './rooms';
import { timesOf, useJoined } from './texts';

const laneOf = (slot: Slot | undefined) => (typeof slot === 'string' ? `is-${slot}` : undefined);

/** A room's whole day, on its sheet (RoomDaySheet). Periods in a row that are free, or booked, share a lane. */
export function RoomDay({ room: { room, slots }, place, day, period, ended, current, onClose }: { room: Room; place: string; day: string; period: number; ended: number; current?: number; onClose: () => void }) {
  const { t } = useLocale();
  const join = useJoined();
  return (
    <div className="room-day">
      <div className="room-head">
        <div>
          <Text of="headline-large">{room}</Text>
          <span className="room-place"><Icon name={icon('Business')} size={16} /><Text of="body-medium">{`${place} · ${day}`}</Text></span>
        </div>
        <Pressable className="icon-button" aria-label={t('action_close')} onClick={onClose}><Icon name={icon('Close')} /></Pressable>
      </div>
      <div className="box room-periods" role="list">
        {ORDER.map((id, i) => {
          const slot = slots[i];
          const lane = laneOf(slot);
          const use = slot === 'free' ? t('empty_classroom_free') : slot === 'booked' ? t('empty_classroom_booked') : join(slot.name, slot.teacher);
          return (
            <div key={id} role="listitem" aria-current={i === period ? 'true' : undefined} aria-label={join(t('a11y_empty_classroom_period', id), timesOf(i), use)} className={`room-period ${i === period ? 'chosen' : ''}`}>
              <div className={i < ended ? 'over' : ''}>
                <Text of="title-small-bold" className="room-id">{id}</Text>
                <Text of="body-small" className="room-times">{timesOf(i)}</Text>
                <i className={`lane ${lane ?? ''} ${laneOf(slots[i - 1]) === lane ? '' : 'first'} ${laneOf(slots[i + 1]) === lane ? '' : 'last'}`} />
                {slot === 'booked' ? <Text of="body-medium" className="booked-words">{use}</Text> : typeof slot === 'object' ? <span className="taught"><Text of="body-medium" className="cut">{slot.name}</Text>{slot.teacher ? <Text of="body-small" className="cut faint">{slot.teacher}</Text> : null}</span> : null}
              </div>
              {i === current ? <i className="room-now" /> : null}
            </div>
          );
        })}
      </div>
      <div className="legend">
        <span><i className="is-free" /><Text of="label-medium">{t('empty_classroom_free')}</Text></span>
        <span><i className="is-booked" /><Text of="label-medium">{t('empty_classroom_booked')}</Text></span>
      </div>
    </div>
  );
}
