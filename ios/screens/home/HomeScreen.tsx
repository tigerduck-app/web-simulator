import { lazy, useEffect, useMemo, useRef, useState } from 'react';
import { isInSession } from '../../lib/academicCalendar';
import { AssignmentMarks, assignments, IgnoredCourses, type Assignment, type Mark } from '../../lib/assignments';
import { clubOccurrences, useClubSubscriptions } from '../../lib/clubs';
import { k, useLocale } from '../../lib/i18n';
import { SNAPPY, useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { hhmm, monthDay, startOfTaipeiDay, taipei, useNow } from '../../lib/time';
import { ContextMenu } from '../../ui/ContextMenu';
import { HeaderMenu, SectionHeader, Segmented } from '../../ui/controls';
import { EmptyState } from '../../ui/EmptyState';
import { sf } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import type { MenuSection } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { useCourseName } from '../classtable/tables';
import { useOpenClub } from '../clubs/ClubSheet';
import { useOpenCourse } from '../course/CourseSheet';
import { usePageSettings } from '../settings/pageSettings';
import { HomeEditPage, Shortcuts, useHomeEdit } from './HomeEdit';
import { HomeFilter, titleOf, useHomeLayout, type Filter } from './layout';
import { TimeSlider } from './TimeSlider';
import './home.css';

const AssignmentPage = lazy(async () => ({ default: (await import('../course/AssignmentPage')).AssignmentPage }));

const TOGGLES = [
  ['invertSlider', k('settings_invert_slider_direction')],
  ['assignmentReminders', k('settings_assignment_due_reminder')],
  ['liveActivity', k('live_activity_settings_nav_title')],
] as const;

/** A row's swipe actions, which its menu lists too. iOS fills the symbols of swipe actions. */
const ACTIONS = {
  done: { label: k('assignment_mark_complete'), icon: sf('checkmark.circle.fill'), menuIcon: sf('checkmark.circle'), color: 'var(--green)' },
  undone: { label: k('assignment_mark_complete_undo'), icon: sf('arrow.uturn.backward'), menuIcon: sf('arrow.uturn.backward'), color: 'var(--gray)' },
  ignore: { label: k('assignment_ignore'), icon: sf('eye.slash.fill'), menuIcon: sf('eye.slash'), color: 'var(--gray)' },
  unignore: { label: k('assignment_ignore_undo'), icon: sf('eye.fill'), menuIcon: sf('eye'), color: 'var(--gray)' },
};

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
  const [opened, setOpened] = useState(0);
  const [marks, setMarks] = AssignmentMarks.useValue();
  const { settings, set } = useSettings();
  const openClub = useOpenClub();
  const openCourse = useOpenCourse();
  const nav = useNav();
  const openSettings = usePageSettings();
  const layout = useHomeLayout().sections;
  const clubs = useClubSubscriptions();
  // Between two terms the time machine shows only while an activity is ahead.
  const quiet = !isInSession(startOfTaipeiDay(now)) && clubOccurrences(clubs.ids, now, locale, clubs).every(({ ignored }) => ignored);
  const sections = quiet ? layout.filter(({ type }) => type !== 'todayCourses') : layout;
  const { editing, turn, root } = useHomeEdit();
  const [ignored, setIgnored] = IgnoredCourses.useValue();
  const all = useMemo(() => assignments(locale), [locale]);

  const isIgnored = (item: Assignment) => marks.get(item.id) === 'ignored' || ignored.has(item.courseNo);
  const filters: Filter[] = all.some(isIgnored) ? ['incomplete', 'all', 'ignored'] : ['incomplete', 'all'];
  const filter = filters.includes(chosen) ? chosen : 'all';
  useEffect(() => setFilter(filter), [filter, setFilter]);
  const list = useRef<HTMLDivElement>(null);
  // What is due comes first, the soonest on top, then what is past, the latest on top.
  const ordered = [...all.filter((item) => item.due > now), ...all.filter((item) => item.due <= now).reverse()];
  const shown = ordered.filter((item) =>
    filter === 'incomplete' ? !item.submitted && !marks.has(item.id) && !isIgnored(item) : filter === 'all' || isIgnored(item)
  );
  useListMotion(list, shown.map(({ id }) => id).join(), 'data-item', SNAPPY);
  const mark = (item: Assignment, next?: Mark) =>
    setMarks((list) => {
      const changed = new Map(list);
      if (next) changed.set(item.id, next);
      else changed.delete(item.id);
      return changed;
    });
  // Neither a submitted assignment nor one that its course ignores takes a mark.
  const rowActions = (item: Assignment) => {
    if (item.submitted || ignored.has(item.courseNo)) return { leading: [], trailing: [] };
    const now = marks.get(item.id);
    const action = (name: keyof typeof ACTIONS, next?: Mark) => ({ ...ACTIONS[name], label: t(ACTIONS[name].label), onSelect: () => mark(item, next) });
    return {
      leading: [now === 'done' ? action('undone') : action('done', 'done')],
      trailing: [now === 'ignored' ? action('unignore') : action('ignore', 'ignored')],
    };
  };
  const rowMenu = (item: Assignment): MenuSection[] => {
    const { leading, trailing } = rowActions(item);
    const byCourse = ignored.has(item.courseNo);
    const ignoreCourse = () =>
      setIgnored((courses) => {
        const changed = new Set(courses);
        if (byCourse) changed.delete(item.courseNo);
        else changed.add(item.courseNo);
        return changed;
      });
    return [
      { items: [...leading, ...trailing].map(({ label, menuIcon, onSelect }) => ({ label, icon: menuIcon, onSelect })) },
      {
        items: [
          byCourse
            ? { label: t('assignment_ignore_course_undo'), icon: sf('eye'), onSelect: ignoreCourse }
            : { label: t('assignment_ignore_course'), icon: sf('eye.slash'), destructive: true, onSelect: ignoreCourse },
        ],
      },
    ].filter(({ items }) => items.length);
  };

  if (editing) return <HomeEditPage title={t(greeting(now))} hidesBack={embedded} sections={sections} root={root} onDone={() => turn(false)} />;
  return (
    <Page
      title={t(greeting(now))}
      hidesBack={embedded}
      onRefresh={refreshed}
      scrollRef={root}
      trailing={
        <HeaderMenu
          label={t('home_more_actions')}
          sections={[
            { items: [{ label: t('home_edit'), icon: sf('pencil'), onSelect: () => turn(true) }] },
            { items: TOGGLES.map(([key, label]) => {
              const closed = key !== 'invertSlider';
              return { label: t(label), checked: settings[key], disabled: closed, subtitle: closed ? t('settings_gate_tigersync') : undefined, onSelect: () => set(key, !settings[key]) };
            }) },
            { items: [{ label: t('action_settings'), icon: sf('gearshape'), onSelect: () => openSettings('home') }] },
          ]}
        />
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
            {shown.map((item) => (
              <SwipeRow key={item.id} item={item.id} className="home-row" {...rowActions(item)}>
                <ContextMenu sections={() => rowMenu(item)}>
                  <AssignmentRow item={item} now={now} mark={marks.get(item.id)} onClick={() => {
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
function relative(t: ReturnType<typeof useLocale>['t'], ms: number): string {
  const suffix = t('assignment_time_suffix_later');
  const minutes = Math.floor(ms / 60_000);
  if (minutes > 3 * 1440) return t('assignment_time_days_with_suffix', Math.floor(minutes / 1440), suffix);
  if (minutes >= 60) return t('assignment_time_hours_with_suffix', Math.floor(minutes / 60), suffix);
  return t('assignment_time_minutes_with_suffix', Math.max(1, minutes), suffix);
}

function AssignmentRow({ item, now, mark, onClick }: { item: Assignment; now: number; mark?: Mark; onClick: () => void }) {
  const { t, locale } = useLocale();
  const courseName = useCourseName(item);
  const star = mark ? '*' : '';
  const past = item.due <= now;
  const absolute = `${monthDay(item.due)} ${hhmm(item.due)}`;
  const color = item.submitted || mark === 'done' ? 'var(--green)' : mark === 'ignored' ? 'var(--text-2)' : past ? 'var(--badge-red)' : 'var(--text)';
  const status = item.submitted
    ? t('assignment_status_submitted')
    : mark === 'done'
      ? t('assignment_mark_complete')
      : mark === 'ignored'
        ? t('assignment_filter_ignored')
        : past
          ? t('assignment_status_overdue')
          : '';
  const title = <LinesSpan className="home-name" style={{ color: mark === 'ignored' ? 'var(--text-2)' : undefined }}>{item.title}</LinesSpan>;
  // One time stands beside both lines; two go one to each.
  if (past) {
    return (
      <Pressable press="card" className="home-assignment home-single card" onClick={onClick} aria-label={[item.title, courseName, `${absolute}, ${status}`].join(locale === 'zh' ? '、' : ', ')}>
        <span>
          {title}
          <span className="caption secondary one-line">{courseName}</span>
        </span>
        <span className="caption" style={{ color }}>{absolute}{star}</span>
      </Pressable>
    );
  }
  const left = relative(t, item.due - now);
  return (
    <Pressable press="card" className="home-assignment card" onClick={onClick} aria-label={[item.title, courseName, left, absolute, status].filter(Boolean).join(', ')}>
      <span className="home-line">
        {title}
        <span className="caption" style={{ color }}>{left}{star}</span>
      </span>
      <span className="home-line caption secondary">
        <span className="one-line">{courseName}</span>
        <span>{absolute}{star}</span>
      </span>
    </Pressable>
  );
}
