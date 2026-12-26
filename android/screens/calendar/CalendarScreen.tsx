import { useMemo, useRef, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { clock, dayOf, midnightOf, MINUTE_MS, useNow } from '../../lib/time';
import { icon, Icon } from '../../ui/Icon';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useTables } from '../classtable/state';
import { eventsOf, SOURCES, type CalendarEvent } from './events';
import { Month, type Turns } from './Month';

/** The calendar (CalendarScreen.kt): a month, and what is on the day picked in it. */
export function CalendarScreen() {
  const { t, locale } = useLocale();
  const now = useNow(MINUTE_MS);
  const today = dayOf(now);
  const events = useMemo(() => eventsOf(now), [today]);
  const [picked, setPicked] = useState(today);
  const turns = useRef<Turns>(null);
  const shown = events.filter(({ at }) => dayOf(at) === picked);
  const title = new Intl.DateTimeFormat(locale === 'zh' ? 'zh-TW' : 'en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Taipei' }).format(midnightOf(picked));
  return (
    <TabPage
      title={t('feature_calendar')} className="calendar"
      actions={<Pressable className="now-chip" onClick={() => { setPicked(today); turns.current!.show(today); }}><span><Text of="label-medium">{t('calendar_today')}</Text></span></Pressable>}
    >
      <Month ref={turns} today={today} picked={picked} events={events} onPick={setPicked} />
      <hr />
      <Text of="title-medium" className="section-title">{picked === today ? `${title} ${t('calendar_date_today_suffix').trim()}` : title}</Text>
      {shown.length ? shown.map((event) => <Row key={event.id} event={event} />) : <Text of="body-large" className="no-events faint">{t('calendar_no_events_on_day')}</Text>}
    </TabPage>
  );
}

/** An event. A deadline opens its assignment, if that is of a course on the class table (openableAssignmentIds). */
function Row({ event: { id, title, at, source, isWholeDay, courseNo } }: { event: CalendarEvent }) {
  const { t } = useLocale();
  const { push } = useNav();
  const { own } = useTables();
  const { name, color } = SOURCES[source];
  const opens = courseNo !== undefined && (!own.length || own.some((course) => course.courseNo === courseNo));
  const words = (
    <>
      <i style={{ background: color }} />
      <span><Text of="body-medium" className="lines">{title}</Text><span style={{ color }}><Text of="label-small">{t(name)}</Text></span></span>
      {isWholeDay ? null : <Text of="label-small" className="faint">{clock(at)}</Text>}
      {opens ? <Icon name={icon('ChevronRight')} /> : null}
    </>
  );
  return opens ? <Pressable className="event" onClick={() => push('assignment', id)}>{words}</Pressable> : <div className="event">{words}</div>;
}
