import { useEffect, useMemo, useRef } from 'react';
import { isInSession } from '../../lib/academicCalendar';
import { assignments, IgnoredAssignments, IgnoredCourses, type Assignment } from '../../lib/assignments';
import { clubOccurrences, useClubSubscriptions } from '../../lib/clubs';
import { k, useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { SNAPPY, useListMotion } from '../../lib/listMotion';
import { withMark } from '../../lib/phoneState';
import { useSettings } from '../../lib/settings';
import { dateTime, hhmm, spokenShortDate, startOfTaipeiDay, taipei, useNow } from '../../lib/time';
import { ContextMenu } from '../../ui/ContextMenu';
import { Disclosure, HeaderIcon, HeaderMenu, SectionHeader, Segmented } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { sf } from '../../ui/Icon';
import { LinesSpan, setLine } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Ribbon, type Standing } from '../../ui/Ribbon';
import { SwipeRow } from '../../ui/SwipeRow';
import { useCourseName } from '../classtable/tables';
import { useOpenClub } from '../clubs/ClubSheet';
import { useOpenCourse } from '../course/CourseSheet';
import { moodlePage, reportedGrade, spokenGrade, type Grade } from '../course/moodle';
import { useInbox } from '../inbox/items';
import { usePageSettings } from '../settings/pageSettings';
import { HomeEditPage, Shortcuts, useHomeEdit } from './HomeEdit';
import { HomeFilter, titleOf, useHomeLayout, type Filter } from './layout';
import { TimeSlider } from './TimeSlider';
import './home.css';

const InboxScreen = later(() => import('../inbox/InboxScreen').then((module) => module.default));
const Browser = later(() => import('../browser/Browser').then((module) => module.Browser));
const AssignmentPage = later(() => import('../course/AssignmentPage').then((module) => module.AssignmentPage));

const TOGGLES = [
  ['invertSlider', k('settings_invert_slider_direction'), sf('arrow.left.arrow.right')],
  ['assignmentReminders', k('settings_assignment_due_reminder'), sf('bell')],
  ['liveActivity', k('live_activity_settings_nav_title'), sf('platter.filled.top.iphone')],
] as const;

/** A row's swipe action, which its menu lists too. */
const IGNORE = { label: k('assignment_ignore'), icon: sf('eye.slash') };
const UNIGNORE = { label: k('assignment_ignore_undo'), icon: sf('eye') };

const FILTERS = { incomplete: k('assignment_filter_incomplete'), all: k('assignment_filter_all'), ignored: k('assignment_filter_ignored') };
const NONE = { incomplete: k('home_assignments_none_incomplete'), all: k('home_assignments_none'), ignored: k('home_assignments_no_ignored') };

function greeting(now: number): string {
  const { hour } = taipei(now);
  return hour >= 5 && hour < 12 ? k('greeting_morning') : hour >= 12 && hour < 18 ? k('greeting_afternoon') : k('greeting_evening');
}

export function HomeScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const [chosen, setFilter] = HomeFilter.useValue();
  const [marked, setMarked] = IgnoredAssignments.useValue();
  const { settings, set } = useSettings();
  const openClub = useOpenClub();
  const openCourse = useOpenCourse();
  const { sheet } = useOverlays();
  const nav = useNav();
  const openSettings = usePageSettings();
  const { hasUnread } = useInbox();
  const layout = useHomeLayout().sections;
  const clubs = useClubSubscriptions();
  // Between two terms the time machine shows only while an activity is ahead.
  const quiet = !isInSession(startOfTaipeiDay(now)) && clubOccurrences(clubs.ids, now, locale, clubs).every(({ ignored }) => ignored);
  const sections = quiet ? layout.filter(({ type }) => type !== 'todayCourses') : layout;
  const { editing, turn, root } = useHomeEdit();
  const [ignored, setIgnored] = IgnoredCourses.useValue();
  const all = useMemo(() => assignments(locale), [locale]);
  const grades = useMemo(() => new Map(all.map((item) => [item.id, reportedGrade(item, locale)])), [all, locale]);

  // What is submitted is not ignored, whatever was said before.
  const isIgnored = (item: Assignment) => !item.submitted && (marked.has(item.id) || ignored.has(item.courseNo));
  const filters: Filter[] = all.some(isIgnored) ? ['incomplete', 'all', 'ignored'] : ['incomplete', 'all'];
  const filter = filters.includes(chosen) ? chosen : 'all';
  useEffect(() => setFilter(filter), [filter, setFilter]);
  const list = useRef<HTMLDivElement>(null);
  const wanted = all.filter((item) => filter === 'all' || (filter === 'ignored' ? isIgnored(item) : !item.submitted && !isIgnored(item)));
  // But for what is left to do, what is due comes first, the soonest on top, then what is past, the latest on top.
  const shown = filter === 'incomplete' ? wanted : [...wanted.filter((item) => item.due >= now), ...wanted.filter((item) => item.due < now).sort((a, b) => b.due - a.due)];
  useListMotion(list, shown.map(({ id }) => id).join(), 'data-item', SNAPPY);
  // Neither a submitted assignment nor one that its course ignores takes a mark.
  const rowActions = (item: Assignment) => {
    if (item.submitted || ignored.has(item.courseNo)) return [];
    const action = marked.has(item.id) ? UNIGNORE : IGNORE;
    return [{ ...action, label: t(action.label), color: 'var(--gray)', onSelect: () => setMarked((ids) => withMark(ids, item.id, !ids.has(item.id))) }];
  };
  const rowMenu = (item: Assignment): MenuSection[] => {
    const byCourse = ignored.has(item.courseNo);
    const ignoreCourse = () => setIgnored((courses) => withMark(courses, item.courseNo, !courses.has(item.courseNo)));
    return [
      {
        items: [
          ...rowActions(item).map(({ label, icon, onSelect }) => ({ label, icon, onSelect })),
          ...(item.moodle ? [{ label: t('action_open_in_moodle'), icon: sf('arrow.up.right.square'), onSelect: () => sheet(<Browser url={moodlePage(`/mod/assign/view.php?id=${item.moodle!.cmid}`)} />, { full: true }) }] : []),
        ],
      },
      {
        items: [
          byCourse
            ? { label: t('assignment_ignore_course_undo'), icon: sf('eye'), onSelect: ignoreCourse }
            : { label: t('assignment_ignore_course'), icon: sf('eye.slash'), onSelect: ignoreCourse },
        ],
      },
    ].filter(({ items }) => items.length);
  };

  if (editing) return <HomeEditPage title={t(greeting(now))} hidesBack={embedded} sections={layout} root={root} onDone={() => turn(false)} />;
  return (
    <Page
      title={t(greeting(now))}
      name={t('feature_home')}
      hidesBack={embedded}
      onRefresh={refreshed}
      scrollRef={root}
      headingWidth={embedded ? 134 : 182}
      trailing={
        <>
          <HeaderIcon icon={sf('bell', 'medium', 'large')} label={t('inbox_title')} dot={hasUnread ? t('inbox_unread_label') : undefined} onClick={() => nav.push(<InboxScreen />)} />
          <HeaderMenu
            label={t('home_more_actions')}
            sections={[
              { items: [{ label: t('home_edit'), icon: sf('pencil'), onSelect: () => turn(true) }] },
              { items: TOGGLES.map(([key, label, icon]) => {
                const closed = key !== 'invertSlider';
                return { label: t(label), icon, checked: settings[key], disabled: closed, subtitle: closed ? t('settings_gate_tigersync') : undefined, onSelect: () => set(key, !settings[key]) };
              }) },
              { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('home') }] },
            ]}
          />
        </>
      }
    >
      <div ref={list} className="home-list">
      {sections.map((section) => (
        <div key={section.id} data-section={section.id} data-item={section.id} className="home-section">
          {section.type === 'todayCourses' ? (
            <TimeSlider
              now={now}
              onOpen={(item) => {
                if ('clubId' in item) openClub(item);
                else openCourse(item.course, item);
              }}
            />
          ) : section.type === 'upcomingAssignments' ? (
            <>
            <SectionHeader title={titleOf(section, t)} />
            <div className="home-filter">
              <Segmented
                value={filter}
                onChange={setFilter}
                options={filters.map((value) => ({ value, label: t(FILTERS[value]) }))}
              />
            </div>
            {shown.map((item, i) => (
              <SwipeRow key={item.id} item={item.id} className="home-row" trailing={rowActions(item)}>
                <ContextMenu sections={() => rowMenu(item)}>
                  <AssignmentRow item={item} first={!i} last={i === shown.length - 1} now={now} ignored={isIgnored(item)} grade={grades.get(item.id)} onClick={() => nav.push(<AssignmentPage assignment={item} from={t('feature_home')} />)} />
                </ContextMenu>
              </SwipeRow>
            ))}
            {shown.length ? null : <div className="home-none"><EmptyState icon={sf('checkmark.circle')} title={t('home_assignments_all_good')} message={t(NONE[filter])} height={167.67} /></div>}
            </>
          ) : (
            <><SectionHeader title={titleOf(section, t)} /><Shortcuts section={section} /></>
          )}
        </div>
      ))}
      </div>
    </Page>
  );
}

/** The app's `relativeTimeString`: days from three on, then hours, then minutes, rounded down. */
export function relative(t: ReturnType<typeof useLocale>['t'], ms: number): string {
  const suffix = t('assignment_time_suffix_later');
  const minutes = Math.floor(ms / 60_000);
  if (minutes > 3 * 1440) return t('assignment_time_days_with_suffix', Math.floor(minutes / 1440), suffix);
  if (minutes >= 60) return t('assignment_time_hours_with_suffix', Math.floor(minutes / 60), suffix);
  return t('assignment_time_minutes_with_suffix', Math.max(1, minutes), suffix);
}

const STATUS: Record<Standing, string> = {
  submitted: k('assignment_status_submitted'),
  submittedLate: k('assignment_status_submitted_late'),
  overdue: k('assignment_status_overdue'),
  ignored: k('assignment_filter_ignored'),
};

/** What is not done, or ignored, shows a score in the green of what is. */
const SCORE: Partial<Record<Standing, string>> = { submittedLate: 'var(--tint-orange)', overdue: 'var(--red-text)' };

function AssignmentRow({ item, first, last, now, ignored, grade, onClick }: { item: Assignment; first: boolean; last: boolean; now: number; ignored: boolean; grade?: Grade; onClick: () => void }) {
  const { t, locale } = useLocale();
  const { settings } = useSettings();
  const courseName = useCourseName(item);
  const past = item.due <= now;
  const score = settings.assignmentScores ? grade : undefined;
  const late = item.submittedAt !== null && item.submittedAt > item.due;
  const status: Standing | undefined = item.submitted ? (late ? 'submittedLate' : 'submitted') : ignored ? 'ignored' : past ? 'overdue' : undefined;
  const left = past ? '' : relative(t, item.due - now);
  const spoken = [
    item.title, courseName, left, `${spokenShortDate(item.due, locale, now)} ${hhmm(item.due)}`, status && t(STATUS[status]),
    status === 'ignored' && past && t('assignment_status_overdue'), grade && t('assignment_status_graded'), score && spokenGrade(score, t),
  ];
  return (
    <Pressable press="card" className="home-assignment card" data-first={first || undefined} data-last={last || undefined} aria-label={spoken.filter(Boolean).join(', ')} onClick={onClick}>
      <span className="home-line">
        {/* Another style leaves the name another width, and its lines are measured once. */}
        <LinesSpan key={settings.visualPreset} className="home-name" style={{ color: ignored ? 'var(--text-2)' : undefined }}>{item.title}</LinesSpan>
        {left ? <span className="caption">{left}</span> : <i />}
      </span>
      <span className="home-line caption secondary">
        <span className="one-line">{setLine(courseName)}</span>
        {score ? <span className="home-score bold digits" style={{ color: (status && SCORE[status]) ?? 'var(--tint-green)' }}>{setLine(score.grade!)}</span> : null}
        <span>{dateTime(item.due, now)}</span>
      </span>
      {settings.visualPreset === 'iosInspired' ? <Disclosure /> : null}
      <Ribbon status={status} graded={grade !== undefined} />
    </Pressable>
  );
}
