import { useMemo, useRef } from 'react';
import { assignments, IgnoredAssignments, IgnoredCourses } from '../../lib/assignments';
import { clubOccurrences, useClubSubscriptions } from '../../lib/clubs';
import { useLocale } from '../../lib/i18n';
import { currentTerm } from '../../lib/schedule';
import { useSettings } from '../../lib/settings';
import { useNow } from '../../lib/time';
import { BackButton } from '../../ui/bar';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { Shrunk } from '../../ui/Shrunk';
import { ZoomButtons } from '../../ui/ZoomButtons';
import { HolidayClasses } from '../calendar/holidayClasses';
import { sameTerm, useClassTables, useOwnCourses, useWithdrawnCourses } from '../classtable/tables';
import { Timetable } from '../classtable/Timetable';
import { useArrival } from './jump';
import '../classtable/classtable.css';
import './settings.css';

/** The app's PageZoom.courseName. */
const SIZES = Array.from({ length: 31 }, (_, step) => 50 + 5 * step);

/** The app's FontSizePage: the class table itself under the buttons that size its names. */
export function CourseNameSizePage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const nav = useNav();
  const zoom = useRef<HTMLDivElement>(null);
  useArrival(zoom);
  const size = t('settings_font_size_picker_section');
  return (
    <Page
      title={t('settings_font_size_title')}
      heading="center"
      leading={<BackButton label={t('feature_class_table')} onClick={nav.pop} />}
      overlay={
        <div ref={zoom} className="settings-size-zoom">
          <ZoomButtons
            className="bar-glass glass" role="group" aria-label={size} data-mark={size}
            percent={Math.round(settings.courseNameSize * 100)} steps={SIZES}
            smaller={t('text_size_smaller')} larger={t('text_size_larger')} reset={t('settings_font_size_reset_button')}
            onChange={(percent) => set('courseNameSize', percent / 100)}
          />
        </div>
      }
    >
      <div className="settings-size-table" inert aria-hidden="true"><OwnTable /></div>
    </Page>
  );
}

const ignore = () => {};

/** The student's own table, whoever's the class table page shows, or a few cells without one. */
function OwnTable() {
  const { locale } = useLocale();
  const now = useNow();
  const { settings } = useSettings();
  const { term: picked } = useClassTables();
  const courses = useOwnCourses(picked);
  const left = useWithdrawnCourses(picked);
  const subscriptions = useClubSubscriptions();
  const [marked] = IgnoredAssignments.useValue();
  const [ignored] = IgnoredCourses.useValue();
  const [attended] = HolidayClasses.useValue();
  const current = currentTerm(now);
  const term = picked ?? current;
  const isCurrent = sameTerm(term, current);
  const withdrawn = settings.showWithdrawnCourses ? left : undefined;
  const clubs = useMemo(() => (isCurrent ? clubOccurrences(subscriptions.ids, now, locale, subscriptions) : []), [isCurrent, subscriptions, now, locale]);
  const due = useMemo(
    () => new Set(assignments(locale).filter((one) => !one.submitted && !marked.has(one.id) && !ignored.has(one.courseNo)).map(({ courseNo }) => courseNo)),
    [locale, marked, ignored]
  );
  if (!courses.length && !clubs.length && !withdrawn?.length) return <Preview />;
  return <Timetable courses={courses} withdrawn={withdrawn} clubs={clubs} term={term} now={now} due={due} ignored={ignored} attended={attended} onCourse={ignore} onClub={ignore} />;
}

/** The app's ClassCardPreview. */
function Preview() {
  const { t } = useLocale();
  const { settings } = useSettings();
  const scale = settings.courseNameSize;
  // The app draws the preview's names at 8 pt times 1.54 times the size.
  const name = (title: string, color: string) => <span style={{ background: color, fontSize: 12.32 * scale }}><Shrunk className="medium" least={0.7} lines={2} height={48} plain fits={scale}>{title}</Shrunk></span>;
  return (
    <span className="settings-size-preview">
      {name(t('settings_font_size_preview_course_name'), 'rgb(from var(--accent) r g b / 0.35)')}
      <span>
        {name(t('settings_font_size_preview_course_name_alt_1'), 'rgb(from var(--green) r g b / 0.4)')}
        {name(t('settings_font_size_preview_course_name_alt_2'), 'rgb(from var(--ios-orange) r g b / 0.4)')}
      </span>
    </span>
  );
}
