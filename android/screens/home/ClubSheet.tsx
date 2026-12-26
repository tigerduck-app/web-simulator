import { copy } from '../../lib/copy';
import { darkOf } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { clock } from '../../lib/time';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';

/** What it shows: a block of the time machine, or of the class table. */
export interface ClubItem {
  title: string;
  color: string;
  start: number;
  end: number;
  club?: { name: string; location: string };
}

/** A club's activity (ClubActivityDetailSheet): whose and what it is, where, when, and of what kind. */
export function ClubSheet({ item, onClose }: { item?: ClubItem; onClose: () => void }) {
  const { t } = useLocale();
  return (
    <Sheet isOpen={item !== undefined} onClose={onClose}>
      {item?.club ? (
        <div className="club">
          <Text of="headline-small">{item.club.name}</Text>
          <Text of="title-medium" className="club-activity">{item.title}</Text>
          <i className="club-color" style={{ '--color': item.color, '--dark': darkOf(item.color) } as React.CSSProperties} />
          <div className="club-cards">
            <Pressable className="club-card" onClick={() => copy(item.club!.location)}><Text of="label-medium">{t('class_table_club_location_label')}</Text><Text of="title-medium">{item.club.location}</Text></Pressable>
            <div className="club-card"><Text of="label-medium">{t('class_table_club_time_label')}</Text><Text of="title-medium">{`${clock(item.start)} - ${clock(item.end)}`}</Text></div>
          </div>
          <div className="club-kind"><Text of="body-medium">{t('class_table_club_activity_type_label')}</Text><Text of="body-medium">{t('class_table_club_activity_type_meeting')}</Text></div>
        </div>
      ) : null}
    </Sheet>
  );
}
