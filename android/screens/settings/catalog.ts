import { k, type Locale, type Translate } from '../../lib/i18n.ts';
import type { Route } from '../../lib/nav.tsx';
import type { Prefs } from '../../lib/prefs.ts';
import { DOWNLOADED, KINDS, type Kind } from './storage.ts';

/** What of the app decides which rows there are, and which are closed. */
export interface State {
  prefs: Prefs;
  isSignedIn: { mail: boolean; library: boolean };
  hasPeople: boolean;
  /** What the bar's features are called. */
  features: readonly string[];
}
/** Something on a page that a row opens: its title, and its section's where titles repeat (SettingsPageItems.kt). */
interface Item {
  title: string;
  section?: string;
}
interface Row {
  /** The names of the parts it is in, from the outside in. */
  place: readonly string[];
  title: string;
  /** The page it is on, if that is not the settings' own. */
  on?: Route;
  /** The page that it opens and what is on that. */
  opens?: Route;
  items?: readonly Item[];
  isClosed?: boolean;
}
export interface Result {
  path: readonly string[];
  /** The page to go to. Without one it is on the settings' own. */
  to?: Route;
  item: Item;
}

const plain = (...titles: string[]): Item[] => titles.map((title) => ({ title }));
const under = (section: string, ...titles: string[]): Item[] => titles.map((title) => ({ title, section }));

/** Every row of the settings, in the app's order (SettingsCatalog.kt), by the keys of their names. */
function rowsOf({ prefs, isSignedIn, hasPeople, features }: State, locale: Locale): Row[] {
  const [account, appearance, notifications, sync, language, other, about, pages] = [
    k('settings_section_account'), k('settings_section_appearance'), k('settings_section_notifications'), k('cloud_sync_title'), k('feature_category_language'), k('settings_section_other_settings'), k('settings_section_about'), k('settings_section_pages'),
  ];
  const root = (place: string, title: string, opens?: Route, items?: readonly Item[]): Row => ({ place: [place], title, opens, items });
  const on = (places: readonly string[], page: Route) => (title: string, opens?: Route, items?: readonly Item[], isClosed?: boolean): Row => ({ place: places, title, on: page, opens, items, isClosed });
  const kinds = (all: readonly Kind[]) => plain(...all.map((kind) => KINDS[kind].name));
  const switches = on([notifications, k('settings_notification_switches')], 'settings/switches');
  const others = on([other, other], 'settings/other');
  const [home, table, mail, library, browser, moodle] = [
    on([pages, k('feature_home')], 'settings/home'), on([pages, k('feature_class_table')], 'settings/class-table'), on([pages, k('feature_school_mail')], 'settings/mail'), on([pages, k('feature_library')], 'settings/library'),
    on([other, k('settings_page_browser')], 'settings/browser'), on([other, k('settings_page_moodle')], 'settings/moodle'),
  ];
  const [app, widgets, timing, storage, quiet] = [k('settings_display_size_app_section'), k('settings_display_size_widget_section'), k('live_activity_settings_section_timing'), k('settings_storage_title'), k('school_mail_quiet_hours')];
  const size = [k('settings_display_size_ui'), k('settings_display_size_text')];
  const live = [
    ...plain(k('live_activity_settings_enable'), k('live_activity_settings_section_display_scenarios'), k('live_activity_status_in_class'), k('live_activity_status_class_preparing'), k('home_section_upcoming_assignments'), k('live_activity_settings_section_sound'),
      k('live_activity_settings_sound_in_class'), k('live_activity_settings_sound_class_preparing'), k('live_activity_settings_sound_assignment'), k('live_activity_settings_section_lock_screen'), k('live_activity_settings_show_on_lock_screen'), timing),
    ...under(timing, k('live_activity_settings_assignment_warning'), k('live_activity_status_class_preparing')), ...plain(k('live_activity_settings_reset_defaults')),
  ];
  const reminders = plain(k('live_activity_settings_assignment_notification_header'), ...['48h', '24h', '16h', '8h', '4h', '2h', '1h', '30m', '15m', '10m', '5m'].map((one) => `assignment_reminder_offset_${one}`));
  const mails = [
    ...under(quiet, quiet, ...(prefs.mailQuiet ? [k('school_mail_quiet_hours_start'), k('school_mail_quiet_hours_end'), k('school_mail_quiet_hours_days')] : [])),
    ...plain(k('school_mail_filters'), k('school_mail_filter_preset_bulletin'), k('school_mail_filter_preset_moodle_submission'), k('school_mail_filter_custom'), k('school_mail_filter_add')),
  ];
  const nameSizes = plain(k('settings_font_size_preview_section'), k('settings_font_size_picker_section'), k('settings_font_size_reset_button'));
  const scenes = [k('haptic_scenario_tab_switch'), k('haptic_scenario_pull_to_refresh'), k('haptic_scenario_time_slider_tick'), k('haptic_scenario_tab_reorder'), k('haptic_scenario_class_table_long_press'), k('course_detail_copy_code'), k('haptic_scenario_flip_to_library')]
    .flatMap((scene) => under(scene, scene, k('vibration_settings_section_strength_pct'), k('vibration_settings_section_length_ms'), k('vibration_settings_revert')));
  return [
    root(account, k('settings_account_ntust_system')), root(account, k('settings_account_library_system')), root(account, k('school_mail_account_title')),
    root(appearance, k('settings_accent_color'), 'settings/accent', plain(k('color_name_wallpaper'), k('color_picker_presets_note'), k('color_name_blue'), k('color_name_purple'), k('color_name_pink'), k('color_name_red'), k('color_name_orange'), k('color_name_green'), k('color_name_cyan'), k('color_name_indigo'), k('settings_accent_gradient_custom'))),
    root(appearance, k('settings_accent_gradient_usage')), on([appearance, k('settings_accent_gradient_usage')], 'settings/gradient')(k('settings_accent_gradient_on_widgets')),
    root(appearance, k('settings_visual_preset_label')), root(appearance, k('settings_color_theme')),
    root(appearance, k('settings_display_size_title'), 'settings/display', [...plain(k('settings_font_size_preview_section'), app), ...under(app, ...size), ...plain(widgets), ...under(widgets, ...size), ...plain(k('feature_class_table'), k('settings_font_size_title'), k('settings_font_size_reset_button'))]),
    root(appearance, k('tab_editor_title'), 'settings/tabs', plain(k('tab_editor_reset_default'), k('tab_editor_section_current_tabs'), k('tab_editor_section_available_tabs'), ...features)),
    root(notifications, k('notification_permission_settings_nav_title'), 'settings/permissions', plain(k('live_activity_settings_section_system_permissions'), k('permission_notifications_name'), k('permission_exact_alarm_name'), k('permission_battery_optimization_name'), k('permission_promoted_notifications_name'))),
    root(notifications, k('settings_notification_switches')),
    switches(k('live_activity_channel_name'), 'settings/live', live), switches(k('settings_assignment_due_reminder'), 'settings/reminders', reminders), switches(k('bulletin_notifications_title')),
    switches(k('school_mail_settings_notifications'), 'settings/mail-notifications', mails, !isSignedIn.mail),
    root(sync, sync, 'settings/sync', plain(k('sync_essential_toggle'), k('sync_courses_toggle'), ...(prefs.sync.courses ? [k('sync_content_nav_label')] : []), k('settings_server_push_label'), k('sync_status_nav_label'), k('cloud_sync_device_id'), k('settings_learn_more_backend'), k('onboarding_privacy_policy_label'), k('onboarding_privacy_delete_account_label'))),
    root(language, k('settings_language'), 'settings/language', plain(k('settings_language_follow_system'))),
    root(other, k('settings_app_icon'), 'settings/icon', plain(k('settings_app_icon_default'), k('app_icon_name_tigerduck'), k('app_icon_name_naihu'), k('app_icon_name_tigerduck_christmas'))),
    root(other, storage, 'settings/storage', [...plain(k('settings_storage_total'), k('settings_downloaded_files_title')), ...kinds(DOWNLOADED), ...plain(k('settings_downloaded_files_delete_all'), k('feature_school_mail')), ...kinds(['mailCache', 'mailBodies']), ...plain(k('settings_browser_in_app')), ...kinds(['siteData'])]),
    root(other, other),
    others(k('settings_api_endpoint'), 'settings/endpoint', plain(k('settings_api_endpoint_effective_title'), k('settings_api_endpoint_change_title'), k('settings_api_endpoint_reset_action'))),
    others(k('vibration_settings_title'), 'settings/vibration', scenes), others(k('settings_screen_rotation')), others(k('settings_analytics_enabled')),
    root(about, k('settings_version')), root(about, k('settings_check_for_updates')), root(about, k('settings_whats_new')), root(about, k('settings_official_website')), root(about, k('settings_user_guide')),
    root(about, k('settings_about_others'), 'settings/about', plain(k('settings_feedback_bug_report'), k('settings_privacy_policy'), k('settings_delete_account'), k('settings_open_source_licenses'), k('settings_view_source_code'))),
    on([about, k('settings_about_others')], 'settings/about')(k('settings_check_server_status')),
    home(k('settings_invert_slider_direction')), home(k('settings_assignment_due_reminder'), 'settings/reminders', reminders), home(k('live_activity_channel_name'), 'settings/live', live),
    ...(hasPeople ? [table(k('class_table_list_title'), 'settings/people', plain(k('class_table_list_section_double_tap'), k('class_table_list_section_long_press'), k('class_table_list_section_other')))] : []),
    table(k('class_table_export')), table(k('settings_class_table_pin_today')), table(k('settings_class_table_show_classroom')), table(k('settings_class_table_outline_required')), table(k('settings_class_table_all_periods')), table(k('settings_class_table_show_withdrawn')),
    table(k('settings_font_size_title'), 'settings/course-size', nameSizes),
    ...(locale === 'en' ? [table(k('settings_use_english_course_abbreviation')), table(k('settings_use_english_classroom_abbreviation')), ...(prefs.shortRooms ? [table(k('settings_classroom_mandarin_display'))] : [])] : []),
    table(k('settings_reset_course_colors')), table(storage, 'settings/class-table', kinds(['tableImages'])),
    on([pages, k('feature_announcements')], 'settings/bulletins')(k('bulletin_push_settings_header')),
    mail(k('school_mail_settings_notifications'), 'settings/mail-notifications', mails, !isSignedIn.mail), mail(k('school_mail_settings_display_name')), mail(storage, 'settings/mail', kinds(['mailFiles', 'mailCache', 'mailBodies'])),
    library(k('settings_library_flip_to_show_qr')),
    browser(k('settings_link_opening_method')), browser(storage, 'settings/browser', kinds(['siteData'])),
    moodle(k('course_members_pin_myself')), moodle(storage, 'settings/moodle', kinds(['moodleFiles', 'moodleData'])),
  ];
}

/** As the app compares: without case, and full-width letters like half-width ones. */
const fold = (words: string) => words.normalize('NFKC').toLowerCase();
const holds = (names: readonly string[], words: readonly string[]) => words.every((word) => names.some((name) => fold(name).includes(word)));
/** Two parts of one name are said once. */
const said = (names: readonly string[]) => names.filter((name, i) => name !== names[i - 1]);

/** The rows that have all the words, each before what the page it opens holds of them (SettingsSearch.kt). */
export function search(query: string, state: State, locale: Locale, t: Translate): Result[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return rowsOf(state, locale).flatMap(({ place, title, on, opens, items = [], isClosed }) => {
    const path = said([...place, title].map((key) => t(key)));
    const found: Result[] = holds(path, words) ? [{ path, to: on, item: { title: t(title) } }] : [];
    if (isClosed) return found;
    return [...found, ...items.flatMap((item): Result[] => {
      const own = [item.section, item.title].flatMap((key) => (key ? t(key) : []));
      const whole = said([...path, ...own]);
      if (whole.length === path.length) return [];
      // A word that the row has too counts only when the item brings another one.
      const narrows = words.some((word) => !holds(path, [word]) && holds(own, [word]));
      return holds(own, words) || (holds(whole, words) && narrows) ? [{ path: whole, to: opens, item: { title: t(item.title), section: item.section && t(item.section) } }] : [];
    })];
  });
}
