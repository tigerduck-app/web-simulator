import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { assignments, IgnoredAssignments, IgnoredCourses } from '../../lib/assignments';
import { clubOccurrences, useClubSubscriptions } from '../../lib/clubs';
import { text, type DemoCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { currentTerm, isAssessment, changedRoom, meetingsOn, roomFor, tint, type Meeting } from '../../lib/schedule';
import { useMouseScroll } from '../../lib/mouseScroll';
import { useSettings } from '../../lib/settings';
import { HolidayClasses } from '../calendar/holidayClasses';
import { hhmm, timeRange, useNow } from '../../lib/time';
import { HeaderMenu, SectionHeader } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { Icon, sf } from '../../ui/Icon';
import { useJoined } from '../../ui/list';
import { NavStack } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useOpenClub } from '../clubs/ClubSheet';
import { SubscribeSheet } from '../clubs/SubscribeSheet';
import { CourseName } from '../course/CourseName';
import { Clamped } from '../course/parts';
import { useOpenCourse } from '../course/CourseSheet';
import { usePageSettings } from '../settings/pageSettings';
import { AddCourseSheet } from './AddCourseSheet';
import { useClubMenu, useCourseMenu, usePersonDialogs } from './menus';
import { useCodes, useSwitcher } from './switcher';
import { coursesOf, mayRead, OWN_ID, penPalData, sameTerm, termLabel, termsUntil, useClassTables, useOwnCourses, useWithdrawnCourses } from './tables';
import { Timetable } from './Timetable';
import './classtable.css';

/** Where the bar ends and the page shows. */
const VISIBLE_TOP = 116;

/** The app's ClassTableView. */
export function ClassTableScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const now = useNow();
  const { settings } = useSettings();
  const { alert, menu, sheet } = useOverlays();
  const { people, person, term: picked, colors, ownNickname, pickTerm, reset } = useClassTables();
  const own = useOwnCourses(picked);
  const left = useWithdrawnCourses(picked);
  const subscriptions = useClubSubscriptions();
  const [marked] = IgnoredAssignments.useValue();
  const [ignored, setIgnored] = IgnoredCourses.useValue();
  const [attended] = HolidayClasses.useValue();
  const dialogs = usePersonDialogs();
  const { share } = useCodes();
  const switcher = useSwitcher('scan');
  const openCourse = useOpenCourse();
  const openClub = useOpenClub();
  const courseMenu = useCourseMenu();
  const clubMenu = useClubMenu();
  const openSettings = usePageSettings();
  const switcherButton = useRef<HTMLButtonElement>(null);

  const current = currentTerm(now);
  const term = person ? current : picked ?? current;
  const isCurrent = sameTerm(term, current);
  const penPal = penPalData(person?.id ?? null);
  const courses = useMemo(() => (person ? coursesOf(person.id, colors) : own), [person, colors, own]);
  const withdrawn = !person && settings.showWithdrawnCourses ? left : undefined;
  // Without their class table there is no term to pick.
  const hasTerm = !penPal || (penPal.courses?.length ?? 0) > 0;
  const clubs = useMemo(() => {
    if (!isCurrent) return [];
    if (!person) return clubOccurrences(subscriptions.ids, now, locale, subscriptions);
    const shared = penPal && mayRead(penPal, 'clubs') ? penPal.clubs ?? [] : [];
    return clubOccurrences(shared.map(({ id }) => id), now, locale, { color: (id) => shared.find((club) => club.id === id)?.colorHex ?? subscriptions.color(id), ignored: new Set() });
  }, [isCurrent, person, penPal, subscriptions, now, locale]);
  const due = useMemo(
    () => new Set(person
      ? (penPal && mayRead(penPal, 'assignments') ? penPal.assignments ?? [] : []).map(({ courseNo }) => courseNo)
      : assignments(locale).filter((one) => !one.submitted && !marked.has(one.id) && !ignored.has(one.courseNo)).map(({ courseNo }) => courseNo)),
    [person, penPal, locale, marked, ignored]
  );

  // Another table may have other rows; the first row in sight stays where it is.
  const scroller = useRef<HTMLDivElement>(null);
  const tops = useRef<{ shown: string | undefined; rows: Map<string, number> }>({ shown: undefined, rows: new Map() });
  useLayoutEffect(() => {
    const node = scroller.current!;
    const measure = () => new Map([...node.querySelectorAll<HTMLElement>('[data-period]')].map((row) => [row.dataset.period!, row.getBoundingClientRect().top]));
    const before = tops.current;
    const after = measure();
    if (before.shown !== person?.id && node.scrollTop > 0) {
      const kept = [...before.rows].filter(([id]) => after.has(id));
      const row = kept.find(([, top]) => top >= VISIBLE_TOP) ?? kept.at(-1);
      if (row) node.scrollTop += after.get(row[0])! - row[1];
    }
    tops.current = { shown: person?.id, rows: measure() };
    // A scroll moves the rows between two renders.
    const scrolled = () => (tops.current.rows = measure());
    node.addEventListener('scrollend', scrolled);
    return () => node.removeEventListener('scrollend', scrolled);
  });

  const credits = courses.reduce((sum, course) => sum + (course.credits ?? 0), 0);
  const owner = person?.name ?? (ownNickname || OWN_ID);
  const name = hasTerm ? `${owner} · ${t('class_table_total_credits_value', credits)}` : owner;
  const empty = !courses.length && !clubs.length && !withdrawn?.length;

  const confirmReset = () =>
    alert({
      title: t('class_table_reset_title_with_semester', termLabel(term)),
      message: t('class_table_reset_message'),
      buttons: [
        {
          label: t('action_reset'), role: 'destructive',
          onSelect: () => {
            reset(picked);
            setIgnored((all) => new Set([...all].filter((courseNo) => !own.some((course) => course.courseNo === courseNo))));
          },
        },
        { label: t('action_cancel'), role: 'cancel' },
      ],
    });
  // The files that the two exports hand to iOS's share sheet are iOS's own part.
  const exports = [
    { label: t('class_table_export_screenshot'), icon: sf('square.and.arrow.up'), disabled: !courses.length },
    { label: t('class_table_export_ics'), icon: sf('calendar'), disabled: !courses.length },
  ];
  const settingsItem = { label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('classTable') };
  const sections: MenuSection[] = person
    ? [
        { items: exports },
        {
          items: [
            { label: t('class_table_rename_title'), icon: sf('pencil'), onSelect: () => dialogs.rename(person) },
            settingsItem,
            person.isPenPal
              ? { label: t('pen_pal_end'), icon: sf('minus.circle'), destructive: true, onSelect: () => dialogs.end(person) }
              : { label: t('class_table_remove'), icon: sf('minus.circle'), destructive: true, onSelect: () => dialogs.remove(person) },
          ],
        },
      ]
    : [
        {
          items: [
            { label: t('add_course_title'), icon: sf('plus'), onSelect: () => sheet(<NavStack root={<AddCourseSheet />} expands={false} />, { detents: ['medium', 'large'], grabber: true, solid: true }) },
            { label: t('class_table_subscribe_clubs'), icon: sf('person.2'), disabled: !isCurrent, onSelect: () => sheet(<NavStack root={<SubscribeSheet />} />) },
          ],
        },
        { items: [{ label: t('class_table_share'), icon: sf('qrcode'), onSelect: share }] },
        { items: exports },
        { items: [settingsItem, { label: t('class_table_reset_title'), icon: sf('arrow.triangle.2.circlepath'), destructive: true, onSelect: confirmReset }] },
      ];

  return (
    <Page
      title={t('feature_class_table')}
      hidesBack={embedded}
      trailing={<HeaderMenu label={t('class_table_more_actions')} sections={sections} />}
      scrollRef={scroller}
      onRefresh={refreshed}
    >
      <div className="classtable">
        {settings.pinTodayCourses && isCurrent ? <Today courses={courses} now={now} due={due} onOpen={openCourse} /> : null}
        <div className="tt-bar">
          {/* Without a term it keeps its room. */}
          <Pressable
            className="tt-term"
            style={{ visibility: hasTerm ? undefined : 'hidden' }}
            aria-label={joined(t('class_table_semester_picker_label'), termLabel(term))}
            aria-haspopup="menu"
            onClick={(event) => menu(event.currentTarget, [{
              items: (person ? [current] : termsUntil(now)).map((one) => ({ label: termLabel(one), checked: sameTerm(one, term), onSelect: () => person || pickTerm(sameTerm(one, current) ? null : one) })),
            }])}
          >
            <span>{termLabel(term)}</span><Icon name={sf('chevron.up.chevron.down', 'regular', 'small')} size={17} />
          </Pressable>
          {people.length ? <Pressable ref={switcherButton} className="tt-switcher" aria-label={t('a11y_class_table_switch')} aria-description={person?.isPaused ? `${owner} · ${t('a11y_pen_pal_paused')}` : name} aria-haspopup="menu" onClick={() => menu(switcherButton.current!, switcher)}>
            {person?.isPaused
              ? <><span className="one-line">{`${owner} ·`}</span><Icon name={sf('pause.circle', 'regular', 'small')} size={17} /></>
              : <span className="one-line">{name}</span>}
            <Icon name={sf('chevron.up.chevron.down', 'regular', 'small')} size={17} />
          </Pressable> : <span className="tt-switcher secondary one-line">{name}</span>}
        </div>
        {empty ? (
          <div className="tt-none">
            <EmptyState icon={sf('book.closed')} title={t('home_time_slider_no_courses')} message={t('class_table_empty_message')} height={141} />
          </div>
        ) : (
          <Timetable
            courses={courses} withdrawn={withdrawn} clubs={clubs} term={term} now={now} due={due} ignored={person ? new Set() : ignored} attended={person ? undefined : attended}
            onCourse={openCourse} onClub={openClub}
            courseMenu={person ? undefined : courseMenu} clubMenu={person ? undefined : clubMenu}
          />
        )}
      </div>
    </Page>
  );
}

/** The app's TodayCourseCarousel, which stays on top when the student pins it: today's courses, one card each. */
function Today({ courses, now, due, onOpen }: { courses: DemoCourse[]; now: number; due: ReadonlySet<string>; onOpen: (course: DemoCourse, meeting: Meeting) => void }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const [first] = useState(now);
  const cards = useMemo(() => {
    const byCourse = new Map<string, Meeting[]>();
    for (const meeting of meetingsOn(courses, now, locale)) byCourse.set(meeting.course.courseNo, [...(byCourse.get(meeting.course.courseNo) ?? []), meeting]);
    // A card is of the classes that are held, and of cancelled ones only when there is no other.
    return [...byCourse.values()].map((meetings) => (meetings.every(({ cancelled }) => cancelled) ? meetings : meetings.filter(({ cancelled }) => !cancelled))).sort(([a], [b]) => a.start - b.start);
  }, [courses, now, locale]);
  const row = useRef<HTMLDivElement>(null);
  useMouseScroll(row, 'x');
  const ongoing = (meetings: Meeting[], at: number) => meetings.find((meeting) => !meeting.cancelled && meeting.start <= at && at < meeting.end);
  if (!cards.length) return null;
  return (
    <section className="today">
      <SectionHeader title={t('home_section_today_courses')} />
      <div
        className="today-row"
        // A class under way is scrolled to, with 36 pt of the card before it in sight.
        ref={(node) => {
          row.current = node;
          const index = cards.findIndex((meetings) => ongoing(meetings, first));
          if (node && !node.dataset.placed) node.scrollLeft = index > 0 ? 16 + index * (140 + 32 + 12) - 36 : 0;
          if (node) node.dataset.placed = '';
        }}
      >
        {cards.map((meetings) => {
          const meeting = ongoing(meetings, now) ?? meetings[0];
          const live = ongoing(meetings, now);
          const { cancelled, course } = meeting;
          // One under way is of that class alone, any other of all the course's today.
          const of = live ? [live] : meetings;
          const [start, end] = [of[0].start, Math.max(...of.map((one) => one.end))];
          const [from, to] = [hhmm(start), hhmm(end)];
          const opacity = live || now <= start ? undefined : now >= end ? 0.35 : 1 - ((now - start) / (end - start)) * 0.6;
          const moved = !cancelled && of.some(({ changes }) => changedRoom(changes, t) !== null);
          const rooms = of.flatMap((one) => (moved && changedRoom(one.changes, t)) || one.periods.map((period) => roomFor(course, one.weekday, period)));
          const room = cancelled ? t('course_card_cancelled') : [...new Set(rooms)].filter(Boolean).join(', ');
          const anew = !cancelled && of.some((one) => one.startsAnew || one.endsAnew);
          const exam = of.some(({ changes }) => isAssessment(changes));
          const isDue = due.has(course.courseNo);
          return (
            <Pressable
              key={course.courseNo}
              className={live ? 'card today-card today-now' : 'card today-card'}
              data-cancelled={cancelled ? '' : undefined}
              style={{ ['--tint' as string]: tint(meeting.color, 0.3), opacity }}
              aria-label={joined(text(course.name, locale), room, live && t('course_card_current_class'), t('a11y_time_range', from, to), isDue && t('a11y_class_table_cell_assignment_indicator'))}
              onClick={() => onOpen(course, meeting)}
            >
              {live && !exam
                ? <Clamped className="headline today-name">{text(course.name, locale)}</Clamped>
                : <span className={live ? 'headline lines today-name' : 'headline one-line'}><CourseName name={text(course.name, locale)} assessment={exam} /></span>}
              {moved ? <span className="caption changed-room"><Icon name={sf('arrow.left.arrow.right')} size={12} />{` ${room}`}</span> : room ? <span className={cancelled ? 'caption secondary semibold' : 'caption secondary'}>{room}</span> : null}
              <span className="today-space" />
              {live ? <span className="today-progress"><i style={{ width: `${((now - live.start) / (live.end - live.start)) * 100}%`, background: meeting.color }} /></span> : null}
              <span className={anew ? 'caption today-time today-anew' : 'caption secondary today-time'}>{anew ? <Icon name={sf('clock.fill')} size={11} /> : null}<span>{timeRange(from, to)}</span></span>
              {isDue ? <span className="today-badge"><Icon name={sf('book.fill')} size={14} /></span> : null}
            </Pressable>
          );
        })}
      </div>
    </section>
  );
}
