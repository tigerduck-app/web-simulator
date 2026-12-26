import './settings.css';
import type { ComponentType } from 'react';
import { usePlace } from '../../lib/nav';
import { BulletinSettings } from '../bulletins/BulletinPages';
import { AccentPage } from './AccentPages';
import { PenPalPage, PeoplePage } from '../classtable/PeoplePages';
import { HomeSettings } from './HomeSettings';
import { IconPage } from './IconPage';
import { LivePage, PermissionsPage, RemindersPage } from './LivePages';
import { MailNotifications } from './MailNotifications';
import { AboutPage, EndpointPage, GradientPage, LanguagePage, OtherPage, SourcePage, SwitchesPage, SyncContentPage, SyncPage, VibrationPage } from './MorePages';
import { BrowserSettings, ClassTableSettings, LibrarySettings, MailSettings, MoodleSettings } from './PageSettings';
import { SettingsScreen } from './SettingsScreen';
import { CourseSizePage, DisplayPage } from './SizePages';
import { StoragePage } from './StoragePage';
import { TabEditor } from './TabEditor';

const PAGES: Record<string, ComponentType> = {
  settings: SettingsScreen, 'settings/accent': AccentPage, 'settings/gradient': GradientPage, 'settings/display': DisplayPage, 'settings/course-size': CourseSizePage, 'settings/tabs': TabEditor,
  'settings/permissions': PermissionsPage, 'settings/switches': SwitchesPage, 'settings/live': LivePage, 'settings/reminders': RemindersPage, 'settings/bulletins': BulletinSettings, 'settings/mail-notifications': MailNotifications,
  'settings/home': HomeSettings, 'settings/class-table': ClassTableSettings, 'settings/mail': MailSettings, 'settings/library': LibrarySettings, 'settings/browser': BrowserSettings, 'settings/moodle': MoodleSettings,
  'settings/sync': SyncPage, 'settings/sync-content': SyncContentPage, 'settings/language': LanguagePage, 'settings/icon': IconPage, 'settings/storage': StoragePage, 'settings/other': OtherPage, 'settings/endpoint': EndpointPage, 'settings/vibration': VibrationPage,
  'settings/people': PeoplePage, 'settings/pen-pal': PenPalPage, 'settings/about': AboutPage, 'settings/source': SourcePage,
};

/** The page of the settings that a route names. */
export function SettingsPages() {
  const Page = PAGES[usePlace().route];
  return Page ? <Page /> : null;
}
