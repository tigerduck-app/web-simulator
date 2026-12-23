import { useMemo, useState } from 'react';
import { AssignmentMarks, assignments, IgnoredCourses, type Assignment, type Mark } from '../../lib/assignments';
import { k, useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { hhmm, monthDay, taipei, useNow } from '../../lib/time';
import { HeaderMenu, SectionHeader, Segmented } from '../../ui/controls';
import { sf } from '../../ui/Icon';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow, type SwipeAction } from '../../ui/SwipeRow';
import { TimeSlider } from './TimeSlider';
import './home.css';

const TOGGLES = [
  ['invertSlider', k('settings_invert_slider_direction')],
  ['assignmentReminders', k('settings_assignment_due_reminder')],
  ['liveActivity', k('live_activity_settings_nav_title')],
] as const;

type Filter = 'incomplete' | 'all' | 'ignored';

function greeting(now: number): string {
  const { hour } = taipei(now);
  return hour >= 5 && hour < 12 ? k('greeting_morning') : hour >= 12 && hour < 18 ? k('greeting_afternoon') : k('greeting_evening');
}

export function HomeScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const [filter, setFilter] = useState<Filter>('incomplete');
  const [marks, setMarks] = AssignmentMarks.useValue();
  const { settings, set } = useSettings();
  const [ignored] = IgnoredCourses.useValue();
  const all = useMemo(() => assignments(locale), [locale]);

  const isIgnored = (item: Assignment) => marks.get(item.id) === 'ignored' || ignored.has(item.courseNo);
  const shown = all.filter((item) =>
    filter === 'incomplete' ? !item.submitted && !marks.has(item.id) && !isIgnored(item) : filter === 'all' ? !isIgnored(item) || item.submitted : isIgnored(item)
  );
  const mark = (item: Assignment, next?: Mark) =>
    setMarks((list) => {
      const changed = new Map(list);
      if (next) changed.set(item.id, next);
      else changed.delete(item.id);
      return changed;
    });
  const actions = (item: Assignment): { leading: SwipeAction[]; trailing: SwipeAction[] } => {
    if (item.submitted || ignored.has(item.courseNo)) return { leading: [], trailing: [] };
    const now = marks.get(item.id);
    return {
      leading: [
        now === 'done'
          ? { label: t('assignment_mark_complete_undo'), icon: sf('arrow.uturn.backward', 'semibold'), color: 'var(--gray)', onSelect: () => mark(item) }
          : { label: t('assignment_mark_complete'), icon: sf('checkmark.circle', 'semibold'), color: 'var(--green)', onSelect: () => mark(item, 'done') },
      ],
      trailing: [
        now === 'ignored'
          ? { label: t('assignment_ignore_undo'), icon: sf('eye', 'semibold'), color: 'var(--gray)', onSelect: () => mark(item) }
          : { label: t('assignment_ignore'), icon: sf('eye.slash', 'semibold'), color: 'var(--gray)', onSelect: () => mark(item, 'ignored') },
      ],
    };
  };

  return (
    <Page
      title={t(greeting(now))}
      hidesBack={embedded}
      trailing={
        <HeaderMenu
          label={t('home_more_actions')}
          sections={[
            { items: [{ label: t('home_edit'), icon: sf('pencil') }] },
            { items: TOGGLES.map(([key, label]) => {
              const closed = key !== 'invertSlider' && !settings.tigerSync;
              return { label: t(label), checked: settings[key], disabled: closed, subtitle: closed ? t('settings_gate_tigersync') : undefined, onSelect: () => set(key, !settings[key]) };
            }) },
            { items: [{ label: t('action_settings'), icon: sf('gearshape') }] },
          ]}
        />
      }
    >
      <TimeSlider now={now} onOpen={() => {}} />
      <SectionHeader title={t('live_activity_status_assignment_short')} />
      <div className="home-filter">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'incomplete', label: t('assignment_filter_incomplete') },
            { value: 'all', label: t('assignment_filter_all') },
          ]}
        />
      </div>
      {shown.map((item) => (
        <SwipeRow key={item.id} className="home-row" {...actions(item)}>
          <AssignmentRow item={item} now={now} mark={marks.get(item.id)} />
        </SwipeRow>
      ))}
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

function AssignmentRow({ item, now, mark }: { item: Assignment; now: number; mark?: Mark }) {
  const { t } = useLocale();
  const star = mark ? '*' : '';
  const absolute = `${monthDay(item.due)} ${hhmm(item.due)}`;
  const color = item.submitted || mark === 'done' ? 'var(--green)' : mark === 'ignored' ? 'var(--text-2)' : item.due <= now ? 'var(--red-text)' : 'var(--text)';
  const times = item.due > now ? [relative(t, item.due - now), absolute] : [absolute];
  const bold = item.submitted || item.due <= now;
  return (
    <Pressable press="card" className="home-assignment card" aria-label={[item.title, item.courseName, ...times].join(', ')}>
      <span className="home-line">
        <span className="home-name lines" style={{ color: mark === 'ignored' ? 'var(--text-2)' : undefined }}>{item.title}</span>
        <span className="caption" style={{ color, fontWeight: bold ? 700 : 400 }}>{times[0]}{star}</span>
      </span>
      <span className="home-line caption secondary">
        <span className="one-line">{item.courseName}</span>
        <span>{times[1]}{times[1] ? star : ''}</span>
      </span>
    </Pressable>
  );
}
