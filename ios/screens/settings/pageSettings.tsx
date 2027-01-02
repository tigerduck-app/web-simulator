import { useCallback, type ReactNode } from 'react';
import type { Feature } from '../../features';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { useSettings, type Settings } from '../../lib/settings';
import { TextField } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { Row, Section, ToggleRow, useJoined } from '../../ui/list';
import { NavStack, useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { useClassTables, useOwnCourses } from '../classtable/tables';
import { SettingsPage } from './parts';
import { StorageSection } from './StoragePage';

const ListPage = later(() => import('../classtable/ListPage').then((module) => module.ListPage));
const ExportPage = later(() => import('../classtable/ExportPage').then((module) => module.ExportPage));
export const CourseNameSizePage = later(() => import('./CourseNameSizePage').then((module) => module.CourseNameSizePage));

/** The app's PageSettings: the pages whose own settings a menu can open. */
export type SettingsOf = Extract<Feature, 'home' | 'classTable' | 'schoolMail'> | 'browser' | 'moodle';

export const PAGE_SETTINGS: Record<SettingsOf, { title: string; view: () => ReactNode }> = {
  home: { title: k('feature_home'), view: () => <HomeSettings /> },
  classTable: { title: k('feature_class_table'), view: () => <ClassTableSettings /> },
  schoolMail: { title: k('feature_school_mail'), view: () => <MailSettings /> },
  browser: { title: k('settings_page_browser'), view: () => <BrowserSettings /> },
  moodle: { title: k('settings_page_moodle'), view: () => <MoodleSettings /> },
};

export function PageSettingsPage({ page }: { page: SettingsOf }) {
  const { t } = useLocale();
  const { title, view } = PAGE_SETTINGS[page];
  return <SettingsPage title={t(title)}>{view()}</SettingsPage>;
}

/** Opens a page's settings from its menu: in the app a sheet with its own navigation and a Done button. */
export function usePageSettings(): (page: Feature | SettingsOf) => void {
  const { sheet } = useOverlays();
  return useCallback((page) => {
    if (page in PAGE_SETTINGS) sheet(<NavStack root={<PageSettingsPage page={page as SettingsOf} />} />);
  }, [sheet]);
}

type Switched = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];
function Switches({ rows, onChange }: { rows: readonly (readonly [Switched, string])[]; onChange?: (key: Switched, on: boolean) => void }) {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  return rows.map(([key, label]) => <ToggleRow key={key} label={t(label)} on={settings[key]} onChange={(on) => { set(key, on); onChange?.(key, on); }} />);
}

const HomeSettings = () => <Section><Switches rows={[['invertSlider', k('settings_invert_slider_direction')], ['assignmentScores', k('settings_show_assignment_scores')]]} /></Section>;

const TABLE_ROWS = [
  ['pinTodayCourses', k('settings_class_table_pin_today')],
  ['marksNow', k('settings_class_table_mark_now')],
  ['showClassroom', k('settings_class_table_show_classroom')],
  ['outlineRequiredCourses', k('settings_class_table_outline_required')],
  ['showAllPeriods', k('settings_class_table_all_periods')],
  ['showWithdrawnCourses', k('settings_class_table_show_withdrawn')],
] as const;
const MANDARIN = { original: k('settings_classroom_mandarin_display_original'), pinyin: k('settings_classroom_mandarin_display_pinyin'), translated: k('settings_classroom_mandarin_display_translated') };

function ClassTableSettings() {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const { settings } = useSettings();
  const { alert } = useOverlays();
  const nav = useNav();
  const courses = useOwnCourses();
  const { resetColors, relabel } = useClassTables();
  const nameSize = `${Math.round(settings.courseNameSize * 100)}%`;
  return (
    <>
      <Section>
        <Row title={t('class_table_list_title')} navigates onClick={() => nav.push(<ListPage />)} />
        <Row title={t('class_table_export')} navigates disabled={!courses.length} onClick={() => nav.push(<ExportPage />)} />
      </Section>
      <Section><Switches rows={TABLE_ROWS} /></Section>
      <Section footer={t('settings_font_size_summary')}>
        <Row title={t('settings_font_size_title')} value={<span className="digits">{nameSize}</span>} label={joined(t('settings_font_size_title'), nameSize)} navigates onClick={() => nav.push(<CourseNameSizePage />)} />
      </Section>
      {locale === 'en' ? (
        <Section header={t('settings_section_abbreviation')}>
          <Switches
            rows={[['englishCourseNames', k('settings_use_english_course_abbreviation')], ['englishClassroomNames', k('settings_use_english_classroom_abbreviation')]]}
            onChange={(key, on) => relabel(key === 'englishCourseNames' ? on : settings.englishCourseNames)}
          />
          {settings.englishClassroomNames ? (
            <Row title={t('settings_classroom_mandarin_display')} label={t('settings_classroom_mandarin_display')} value={t(MANDARIN[settings.mandarinClassroomNames])} navigates onClick={() => nav.push(<MandarinNamesPage />)} />
          ) : null}
        </Section>
      ) : null}
      <Section>
        <Row
          title={t('settings_reset_course_colors')}
          tint="accent"
          onClick={() => alert({
            title: t('settings_reset_course_colors_confirm_title'),
            message: t('settings_reset_course_colors_confirm_message'),
            buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_reset'), role: 'destructive', onSelect: resetColors }],
          })}
        />
      </Section>
    </>
  );
}

function MandarinNamesPage() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const { relabel } = useClassTables();
  const nav = useNav();
  return (
    <SettingsPage title={t('settings_classroom_mandarin_display')} back={t('feature_class_table')}>
      <Section>
        {(Object.keys(MANDARIN) as (keyof typeof MANDARIN)[]).map((value) => (
          <Row
            key={value}
            title={t(MANDARIN[value])}
            selected={value === settings.mandarinClassroomNames}
            trailing={value === settings.mandarinClassroomNames ? <Icon name={sf('checkmark', 'semibold')} size={17} style={{ color: 'var(--accent)' }} /> : null}
            onClick={() => {
              if (value !== settings.mandarinClassroomNames) relabel(settings.englishCourseNames);
              set('mandarinClassroomNames', value);
              nav.pop();
            }}
          />
        ))}
      </Section>
    </SettingsPage>
  );
}

/** The app takes the name from the mail that was sent. */
const FOUND_NAME = demo.mail?.messages?.find(({ folder }) => folder === 'sent')?.from.name;

function MailSettings() {
  const { t, locale } = useLocale();
  const { settings, set } = useSettings();
  const label = t('school_mail_settings_display_name');
  return (
    <>
      <Section header={label} footer={t('school_mail_settings_display_name_hint')}>
        <Row mark={label} disabled={!settings.mailSignedIn}><TextField disabled={!settings.mailSignedIn} value={settings.mailDisplayName ?? text(FOUND_NAME, locale)} onChange={(name) => set('mailDisplayName', name)} onSubmit={() => set('mailDisplayName', settings.mailDisplayName?.trim() ?? null)} placeholder={label} aria-label={label} enterKeyHint="done" /></Row>
      </Section>
      <StorageSection header={t('settings_storage_title')} kinds={['mailAttachments', 'mailCache', 'mail']} />
    </>
  );
}

const BARS = [['top', k('browser_address_bar_top')], ['bottom', k('browser_address_bar_bottom')]] as const;
function BrowserSettings() {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  return (
    <>
      <Section header={t('browser_address_bar')}>
        <Row mark={t('browser_address_bar')}>
          <span className="settings-phones">
            {BARS.map(([place, label]) => {
              const on = settings.addressBar === place;
              return (
                <Pressable key={place} press="fade" aria-label={t(label)} aria-pressed={on} onClick={() => set('addressBar', place)}>
                  <span className="settings-phone" data-place={place} data-on={on ? '' : undefined}>
                    <b />{[70, 90, 55, 80].map((width) => <i key={width} style={{ width: 0.74 * width }} />)}
                  </span>
                  <span>{t(label)}</span>
                  <Icon name={on ? sf('checkmark.circle.fill') : sf('circle')} size={20} style={{ color: on ? 'var(--accent)' : 'var(--label-3)' }} />
                </Pressable>
              );
            })}
          </span>
        </Row>
      </Section>
      <StorageSection header={t('settings_storage_title')} kinds={['browserDownloads', 'websiteData']} />
    </>
  );
}

function MoodleSettings() {
  const { t } = useLocale();
  const rows = [['pinMyself', k('course_members_pin_myself')], ['guessDepartments', k('course_members_show_guessed_departments')]] as const;
  return (
    <>
      <Section><Switches rows={rows} /></Section>
      <StorageSection header={t('settings_storage_title')} kinds={['moodleFiles', 'moodleData']} />
    </>
  );
}
