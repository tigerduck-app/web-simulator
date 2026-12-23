import { lazy, useEffect } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { sf } from '../../ui/Icon';
import { Row, Section } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { LinkRow, SettingsPage } from './parts';

/** The licences' texts are long: they load once the row that opens them shows. */
const loadLicenses = () => import('./LicensePages');
const LicensesPage = lazy(loadLicenses);

/** Core Text puts a little room around a slash between Chinese words, which CSS does not. */
const spaced = (text: string) => text.split(/(?<=\p{Script=Han})(\/)(?=\p{Script=Han})/u).map((part, i) => (part === '/' ? <span key={i} className="settings-slash">/</span> : part));

export function AboutOthersPage() {
  const { t } = useLocale();
  const nav = useNav();
  useEffect(() => void loadLicenses(), []);
  return (
    <SettingsPage title={t('settings_about_others')}>
      <Section>
        <LinkRow title={t('settings_check_server_status')} />
        <LinkRow title={spaced(t('settings_feedback_bug_report'))} label={t('settings_feedback_bug_report')} />
        <LinkRow title={t('settings_privacy_policy')} />
        <LinkRow title={t('settings_delete_account')} />
        <Row title={t('settings_open_source_licenses')} navigates onClick={() => nav.push(<LicensesPage />)} />
        <Row title={t('settings_view_source_code')} navigates onClick={() => nav.push(<SourceCodePage />)} />
      </Section>
    </SettingsPage>
  );
}

const REPOSITORIES = [
  ['tigerduck-app', k('source_code_picker_repo_apple_description')],
  ['tigerduck-app-android', k('source_code_picker_repo_android_description')],
  ['app-translation', k('source_code_picker_repo_translation_description')],
  ['name-abbr', k('source_code_picker_repo_name_abbr_description')],
  ['tigerduck-web', k('source_code_picker_repo_web_description')],
] as const;

function SourceCodePage() {
  const { t } = useLocale();
  const arrow = sf('arrow.up.right');
  return (
    <SettingsPage title={t('settings_view_source_code')} back={t('settings_about_others')}>
      <Section>
        <LinkRow title="tigerduck-app" subtitle={t('source_code_picker_org_description')} arrow={arrow} />
      </Section>
      <Section header={t('source_code_picker_section_repositories')}>
        {REPOSITORIES.map(([slug, description], index) => (
          <LinkRow key={slug} title={slug} subtitle={t(description)} badge={index === 0 ? t('source_code_picker_current_app_badge') : undefined} arrow={arrow} />
        ))}
      </Section>
    </SettingsPage>
  );
}
