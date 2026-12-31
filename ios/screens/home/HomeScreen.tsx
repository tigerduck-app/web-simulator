import { useEffect, useMemo, useRef, useState } from 'react';
import { isInSession } from '../../lib/academicCalendar';
import { assignments, IgnoredAssignments, IgnoredCourses, type Assignment } from '../../lib/assignments';
import { clubOccurrences, useClubSubscriptions } from '../../lib/clubs';
import { k, useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { SNAPPY, useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { dateTime, hhmm, spokenShortDate, startOfTaipeiDay, taipei, useNow } from '../../lib/time';
import { ContextMenu } from '../../ui/ContextMenu';
import { Disclosure, HeaderIcon, HeaderMenu, SectionHeader, Segmented } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { sf } from '../../ui/Icon';
import { LinesSpan, setLine } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import type { MenuSection } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { useCourseName } from '../classtable/tables';
import { useOpenClub } from '../clubs/ClubSheet';
import { useOpenCourse } from '../course/CourseSheet';
import { useInbox } from '../inbox/items';
import { usePageSettings } from '../settings/pageSettings';
import { HomeEditPage, Shortcuts, useHomeEdit } from './HomeEdit';
import { HomeFilter, titleOf, useHomeLayout, type Filter } from './layout';
import { TimeSlider } from './TimeSlider';
import './home.css';

const InboxScreen = later(() => import('../inbox/InboxScreen').then((module) => module.default));
const AssignmentPage = later(() => import('../course/AssignmentPage').then((module) => module.AssignmentPage));

const TOGGLES = [
  ['invertSlider', k('settings_invert_slider_direction'), sf('arrow.left.arrow.right')],
  ['assignmentReminders', k('settings_assignment_due_reminder'), sf('bell')],
  ['liveActivity', k('live_activity_settings_nav_title'), sf('platter.filled.top.iphone')],
] as const;

/** A row's swipe action, which its menu lists too. iOS fills the symbols of swipe actions. */
const IGNORE = { label: k('assignment_ignore'), icon: sf('eye.slash.fill'), menuIcon: sf('eye.slash') };
const UNIGNORE = { label: k('assignment_ignore_undo'), icon: sf('eye.fill'), menuIcon: sf('eye') };

const FILTERS = { incomplete: k('assignment_filter_incomplete'), all: k('assignment_filter_all'), ignored: k('assignment_filter_ignored') };
const NONE = { incomplete: k('home_assignments_none_incomplete'), all: k('home_assignments_none'), ignored: k('home_assignments_no_ignored') };

/** The set without the key it had, or with the one it had not. */
function toggled(set: ReadonlySet<string>, key: string): ReadonlySet<string> {
  const changed = new Set(set);
  if (!changed.delete(key)) changed.add(key);
  return changed;
}

function greeting(now: number): string {
  const { hour } = taipei(now);
  return hour >= 5 && hour < 12 ? k('greeting_morning') : hour >= 12 && hour < 18 ? k('greeting_afternoon') : k('greeting_evening');
}

export function HomeScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const [chosen, setFilter] = HomeFilter.useValue();
  const [opened, setOpened] = useState(0);
  const [marked, setMarked] = IgnoredAssignments.useValue();
  const { settings, set } = useSettings();
  const openClub = useOpenClub();
  const openCourse = useOpenCourse();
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

  // What is submitted is not ignored, whatever was said before.
  const isIgnored = (item: Assignment) => !item.submitted && (marked.has(item.id) || ignored.has(item.courseNo));
  const filters: Filter[] = all.some(isIgnored) ? ['incomplete', 'all', 'ignored'] : ['incomplete', 'all'];
  const filter = filters.includes(chosen) ? chosen : 'all';
  useEffect(() => setFilter(filter), [filter, setFilter]);
  const list = useRef<HTMLDivElement>(null);
  // With all of them shown, what is due comes first, the soonest on top, then what is past, the latest on top.
  const shown = filter === 'all'
    ? [...all.filter((item) => item.due > now), ...all.filter((item) => item.due <= now).sort((a, b) => b.due - a.due)]
    : all.filter((item) => (filter === 'ignored' ? isIgnored(item) : !item.submitted && !isIgnored(item)));
  useListMotion(list, shown.map(({ id }) => id).join(), 'data-item', SNAPPY);
  // Neither a submitted assignment nor one that its course ignores takes a mark.
  const rowActions = (item: Assignment) => {
    if (item.submitted || ignored.has(item.courseNo)) return [];
    const action = marked.has(item.id) ? UNIGNORE : IGNORE;
    return [{ ...action, label: t(action.label), color: 'var(--gray)', onSelect: () => setMarked((ids) => toggled(ids, item.id)) }];
  };
  const rowMenu = (item: Assignment): MenuSection[] => {
    const byCourse = ignored.has(item.courseNo);
    const ignoreCourse = () => setIgnored((courses) => toggled(courses, item.courseNo));
    return [
      { items: rowActions(item).map(({ label, menuIcon, onSelect }) => ({ label, icon: menuIcon, onSelect })) },
      {
        items: [
          byCourse
            ? { label: t('assignment_ignore_course_undo'), icon: sf('eye'), onSelect: ignoreCourse }
            : { label: t('assignment_ignore_course'), icon: sf('eye.slash'), onSelect: ignoreCourse },
        ],
      },
    ].filter(({ items }) => items.length);
  };

  if (editing) return <HomeEditPage title={t(greeting(now))} hidesBack={embedded} sections={sections} root={root} onDone={() => turn(false)} />;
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
              opened={opened}
              onOpen={(item) => {
                setOpened(opened + 1);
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
                  <AssignmentRow item={item} first={!i} last={i === shown.length - 1} now={now} ignored={isIgnored(item)} onClick={() => {
                    setOpened(opened + 1);
                    nav.push(<AssignmentPage assignment={item} from={t('feature_home')} />);
                  }} />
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

function AssignmentRow({ item, first, last, now, ignored, onClick }: { item: Assignment; first: boolean; last: boolean; now: number; ignored: boolean; onClick: () => void }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const { settings } = useSettings();
  const courseName = useCourseName(item);
  const star = ignored ? '*' : '';
  const past = item.due <= now;
  const absolute = dateTime(item.due, now);
  const spoken = `${spokenShortDate(item.due, locale, now)} ${hhmm(item.due)}`;
  const color = item.submitted ? 'var(--tint-green)' : ignored ? 'var(--text-2)' : past ? 'var(--red-text)' : 'var(--text)';
  const status = item.submitted
    ? t('assignment_status_submitted')
    : ignored
      ? [t('assignment_filter_ignored'), past && t('assignment_status_overdue')].filter(Boolean).join(', ')
      : past
        ? t('assignment_status_overdue')
        : '';
  // Another style leaves the name another width, and its lines are measured once.
  const title = <LinesSpan key={settings.visualPreset} className="home-name" style={{ color: ignored ? 'var(--text-2)' : undefined }}>{item.title}</LinesSpan>;
  const opens = settings.visualPreset === 'iosInspired' ? <Disclosure /> : null;
  const row = { 'data-first': first || undefined, 'data-last': last || undefined, onClick };
  // One time stands beside both lines; two go one to each.
  if (past) {
    return (
      <Pressable press="card" className="home-assignment home-single card" {...row} aria-label={joined(item.title, courseName, `${spoken}, ${status}`)}>
        <span>
          {title}
          <span className="caption secondary one-line">{setLine(courseName)}</span>
        </span>
        <span className="caption" style={{ color }}>{absolute}{star}</span>
        {opens}
      </Pressable>
    );
  }
  const left = relative(t, item.due - now);
  return (
    <Pressable press="card" className="home-assignment card" {...row} aria-label={[item.title, courseName, left, spoken, status].filter(Boolean).join(', ')}>
      <span className="home-line">
        {title}
        <span className="caption" style={{ color }}>{left}{star}</span>
      </span>
      <span className="home-line caption secondary">
        <span className="one-line">{setLine(courseName)}</span>
        <span>{absolute}{star}</span>
      </span>
      {opens}
    </Pressable>
  );
}
