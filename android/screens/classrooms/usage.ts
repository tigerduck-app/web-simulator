import demo from '../../demo/demo.json' with { type: 'json' };
import { comingDay, text, type Course, type DemoText } from '../../lib/demo.ts';
import type { Locale } from '../../lib/i18n.ts';
import { ORDER } from '../../lib/periods.ts';
import { weekdayOf } from '../../lib/time.ts';
import { lessonsOf, roomOf } from '../classtable/table.ts';
import type { Room, Slot, Stop } from './rooms.ts';

const { rooms, classes } = demo.emptyClassroom as unknown as { rooms: Record<string, Record<string, string>>; classes: { name: DemoText; teacher: DemoText }[] };
/** What the room site calls the buildings that the app has no name for. */
export const SITE_NAMES = demo.emptyClassroom.buildings as Record<string, string>;

/** The demo account's rooms on a day, as DemoClassrooms reads their patterns. The app has no calendar in the demo account, so only a weekend has none. */
export function roomsOn(day: number, locale: Locale): Room[] {
  const weekday = weekdayOf(day);
  if (weekday > 5) return [];
  return Object.entries(rooms).flatMap(([room, week]) => {
    const marks = week[weekday] ?? week['*'];
    if (marks === undefined) return [];
    const slots = ORDER.map((_, period): Slot => {
      const taught = classes[Number(marks[period]) - 1];
      return marks[period] === 'b' ? 'booked' : taught ? { name: text(taught.name, locale), teacher: text(taught.teacher, locale) } : 'free';
    });
    return [{ room, slots }];
  }).sort((a, b) => (a.room < b.room ? -1 : 1));
}

/** The student's own classes of a day, one stop for each room of a class (ClassStop). */
export function stopsOn(courses: readonly Course[], day: number, today: number): Stop[] {
  const weekday = weekdayOf(day);
  // The school changes the coming one alone.
  const isChanged = comingDay(weekday, today) === day;
  return courses.flatMap((course) => lessonsOf(course, '')).filter((lesson) => lesson.weekday === weekday && lesson.periods.length > 0).flatMap(({ course, periods, room, moved }) => {
    const stops: Stop[] = [];
    for (const period of periods) {
      const index = ORDER.indexOf(period);
      const at = isChanged && moved && room ? room : roomOf(course, weekday, [period]);
      const last = stops.at(-1);
      if (last?.room === at) last.last = index;
      else stops.push({ room: at, first: index, last: index });
    }
    return stops;
  }).sort((a, b) => a.first - b.first);
}
