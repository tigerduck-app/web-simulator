import { FEATURES } from '../../features';
import { k, type Locale, type Translate } from '../../lib/i18n';
import type { Settings } from '../../lib/settings';
import type { StorageKind } from './storage';
import { STORAGE_SECTIONS, storageTitle } from './StoragePage';
import { addable } from './TabEditor';

/** The pages a search result leads to, the app's SettingsDestination. */
export type Destination =
  | 'home' | 'classTable' | 'schoolMail' | 'library' | 'browser' | 'moodle' | 'accentUsage' | 'aboutOthers'
  | 'permissions' | 'liveActivity' | 'reminders' | 'mailNotifications' | 'sync' | 'syncContent' | 'appIcon' | 'endpoint' | 'storage' | 'tabEditor' | 'nameSize';

/** The row or the part of a page that a result points at: its title, and its section's where titles repeat. */
export interface Mark {
  title: string;
  section?: string;
}
export interface Result {
  path: string[];
  route: Destination[];
  mark: Mark;
}
interface Item extends Mark {
  opens?: Destination;
}
interface Entry {
  place: string[];
  label: string;
  route: Destination[];
  items?: Destination;
  closed?: boolean;
}

/** Every row of the settings in the app's order, and what there is on the pages they open. */
function catalog(t: Translate, locale: Locale, settings: Settings): { entries: Entry[]; items: (page: Destination) => Item[] } {
  const own = (...keys: string[]): Item[] => keys.map((key) => ({ title: t(key) }));
  const under = (section: string, ...keys: string[]): Item[] => keys.map((key) => ({ title: t(key), section: t(section) }));
  const kinds = (...list: StorageKind[]) => own(...list.map(storageTitle));
  const root = (section: string, label: string, items?: Destination, closed?: boolean): Entry => ({ place: [t(section)], label: t(label), route: [], items, closed });
  const on = (section: string, page: string, route: Destination) => (label: string, items?: Destination): Entry => ({ place: [t(section), t(page)], label: t(label), route: [route], items });

  const [account, appearance, notifications, pages, other, about] = [
    k('settings_section_account'), k('settings_section_appearance'), k('settings_section_notifications'), k('settings_section_pages'), k('settings_section_other_settings'), k('settings_section_about'),
  ];
  const usage = on(appearance, k('settings_accent_gradient_usage'), 'accentUsage');
  const table = on(pages, k('feature_class_table'), 'classTable');
  const mail = on(pages, k('feature_school_mail'), 'schoolMail');
  const browser = on(other, k('settings_page_browser'), 'browser');
  const moodle = on(other, k('settings_page_moodle'), 'moodle');
  const others = on(about, k('settings_about_others'), 'aboutOthers');
  const sync = k('cloud_sync_title');

  const entries: Entry[] = [
    root(account, k('settings_account_ntust_system')), root(account, k('settings_account_library_system')), root(account, k('school_mail_account_title')),
    root(appearance, k('settings_accent_color')), usage(k('settings_accent_gradient_on_widgets')), usage(k('settings_accent_gradient_on_live_activities')),
    root(appearance, k('settings_visual_preset_label')), root(appearance, k('settings_color_theme')), root(appearance, k('tab_editor_title'), 'tabEditor'),
    root(notifications, k('notification_permission_settings_nav_title'), 'permissions'),
    root(notifications, k('live_activity_settings_nav_title'), 'liveActivity', !settings.tigerSync),
    root(notifications, k('settings_assignment_due_reminder'), 'reminders', !settings.tigerSync),
    root(notifications, k('bulletin_notifications_title')),
    root(notifications, k('school_mail_settings_notifications'), 'mailNotifications', !settings.mailSignedIn),
    root(notifications, k('moodle_notification_settings_title')),
    on(pages, k('feature_home'), 'home')(k('settings_invert_slider_direction')),
    table(k('class_table_list_title')), table(k('class_table_export')), table(k('settings_class_table_pin_today')), table(k('settings_class_table_show_classroom')),
    table(k('settings_class_table_outline_required')), table(k('settings_class_table_all_periods')), table(k('settings_font_size_title'), 'nameSize'),
    ...(locale === 'en' ? [table(k('settings_use_english_course_abbreviation')), table(k('settings_use_english_classroom_abbreviation'))] : []),
    ...(locale === 'en' && settings.englishClassroomNames ? [table(k('settings_classroom_mandarin_display'))] : []),
    table(k('settings_reset_course_colors')),
    mail(k('school_mail_settings_display_name')), mail(k('settings_storage_title'), 'schoolMail'),
    root(sync, sync, 'sync'), root(k('feature_category_language'), k('settings_language')),
    root(other, k('settings_app_icon'), 'appIcon'), root(other, k('settings_api_endpoint'), 'endpoint'), root(other, k('settings_storage_title'), 'storage'),
    browser(k('browser_address_bar')), browser(k('settings_storage_title'), 'browser'),
    moodle(k('course_members_pin_myself')), moodle(k('settings_storage_title'), 'moodle'),
    root(about, k('settings_version')), root(about, k('settings_check_for_updates')), root(about, k('settings_whats_new')), root(about, k('settings_official_website')), root(about, k('settings_about_others')),
    others(k('settings_check_server_status')), others(k('settings_feedback_bug_report')), others(k('settings_privacy_policy')), others(k('settings_delete_account')),
    others(k('settings_open_source_licenses')), others(k('settings_view_source_code')),
  ];

  const items = (page: Destination): Item[] => {
    switch (page) {
      case 'schoolMail': return kinds('mailAttachments', 'mailCache', 'mail');
      case 'browser': return kinds('browserDownloads', 'websiteData');
      case 'moodle': return kinds('moodleFiles', 'moodleData');
      case 'permissions': return own(k('permission_notifications_name'), k('live_activity_settings_nav_title'));
      case 'liveActivity': return [
        ...own(k('live_activity_settings_enable_toggle')),
        ...under(k('live_activity_settings_section_display_scenarios'), k('live_activity_status_in_class'), k('live_activity_status_class_preparing'), k('live_activity_status_assignment_short')),
        ...under(k('live_activity_settings_section_timing'), k('live_activity_settings_assignment_warning'), k('live_activity_status_class_preparing')),
        ...own(k('live_activity_settings_reset_defaults')),
      ];
      case 'reminders': return own(
        k('assignment_reminder_offset_48h'), k('assignment_reminder_offset_24h'), k('assignment_reminder_offset_16h'), k('assignment_reminder_offset_8h'), k('assignment_reminder_offset_4h'),
        k('assignment_reminder_offset_2h'), k('assignment_reminder_offset_1h'), k('assignment_reminder_offset_30m'), k('assignment_reminder_offset_15m'), k('assignment_reminder_offset_10m'), k('assignment_reminder_offset_5m')
      );
      case 'mailNotifications': return [
        ...own(k('school_mail_quiet_hours')),
        ...(settings.quietHours.on ? under(k('school_mail_quiet_hours'), k('school_mail_quiet_hours_start'), k('school_mail_quiet_hours_end'), k('school_mail_quiet_hours_days')) : []),
        ...under(k('school_mail_filters'), k('school_mail_filter_preset_bulletin'), k('school_mail_filter_preset_moodle_submission')),
        ...under(k('school_mail_filter_custom'), k('school_mail_filter_add')),
      ];
      case 'sync': return [
        ...own(k('sync_essential_toggle'), k('sync_courses_toggle')),
        { title: t('sync_content_nav_label'), opens: 'syncContent' },
        ...own(k('settings_server_push_label')),
        ...under(k('sync_status_nav_label'), k('sync_status_device_registered'), k('cloud_sync_device_id')),
        ...own(k('settings_learn_more_backend'), k('onboarding_privacy_policy_label'), k('onboarding_privacy_delete_account_label')),
      ];
      case 'syncContent': {
        const dimmed = own(k('sync_content_assignment_reminders'), k('sync_content_live_activity'));
        if (!settings.tigerSync) return dimmed;
        return [...own(k('cloud_sync_assignments')), ...dimmed, ...own(k('sync_content_class_table_all'), k('cloud_sync_course_colours'), k('cloud_sync_custom_course_names'))];
      }
      case 'appIcon': return own(k('settings_app_icon_default'), k('app_icon_name_tigerduck'), k('app_icon_name_naihu'), k('app_icon_name_tigerduck_christmas'));
      case 'endpoint': return own(k('settings_api_endpoint_effective_title'), k('settings_api_endpoint_change_title'));
      case 'storage': return [...own(k('settings_storage_total')), ...STORAGE_SECTIONS.flatMap(({ title, kinds }) => under(title, ...kinds.map(storageTitle)))];
      case 'tabEditor': return [
        ...own(...settings.tabs.map((id) => FEATURES[id].title)),
        ...under(k('tab_editor_section_available_tabs'), ...addable(settings.tabs).map((id) => FEATURES[id].title)),
        ...own(k('tab_editor_reset_default')),
      ];
      case 'nameSize': return own(k('settings_font_size_preview_section'), k('settings_font_size_picker_section'), k('settings_font_size_reset_button'));
      default: return [];
    }
  };
  return { entries, items };
}

/** As the app compares: without case, and full-width letters like half-width ones. */
const fold = (text: string) => text.normalize('NFKC').toLowerCase();
const contain = (names: string[], words: string[]) => words.every((word) => names.some((name) => fold(name).includes(word)));
const said = (names: string[]) => names.filter((name, i) => name !== names[i - 1]);

/** The app's SettingsSearch: rows first, each followed by what its page holds. */
export function search(query: string, t: Translate, locale: Locale, settings: Settings): Result[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const { entries, items } = catalog(t, locale, settings);
  const inside = (page: Destination, after: string[], route: Destination[]): Result[] =>
    items(page).flatMap((item) => {
      const own = [item.section, item.title].filter((name) => name !== undefined);
      const path = said([...after, ...own]);
      // A word that the row above has too counts only when the item itself brings another one.
      const narrows = words.some((word) => !contain(after, [word]) && contain(own, [word]));
      const found = path.length > after.length && (contain(own, words) || (contain(path, words) && narrows));
      return [
        ...(found ? [{ path, route, mark: { title: item.title, section: item.section } }] : []),
        ...(item.opens ? inside(item.opens, path, [...route, item.opens]) : []),
      ];
    });
  return entries.flatMap(({ place, label, route, items: page, closed }) => {
    const path = said([...place, label]);
    return [
      ...(contain(path, words) ? [{ path, route, mark: { title: label, section: place.length === 1 ? place[0] : undefined } }] : []),
      ...(page && !closed ? inside(page, path, route.at(-1) === page ? route : [...route, page]) : []),
    ];
  });
}
