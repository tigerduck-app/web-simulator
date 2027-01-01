import catalog from '../../../demo/licenses.json';
import { useLocale } from '../../lib/i18n';
import { Lines, LinesSpan } from '../../ui/Lines';
import { Row, Section } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { LinkRow, SettingsPage } from './parts';
import { reflow } from './reflow';

type Package = (typeof catalog.packages)[number];

export default function LicensesPage() {
  const { t } = useLocale();
  const nav = useNav();
  const row = (entry: Package) => <Row key={entry.identity} title={entry.name} subtitle={entry.license} navigates onClick={() => nav.push(<PackagePage entry={entry} />)} />;
  return (
    <SettingsPage title={t('settings_open_source_licenses')} back={t('settings_about_others')}>
      <Section>
        <Row title={t('app_name')} subtitle={catalog.app.license} navigates onClick={() => nav.push(<AppLicensePage />)} />
        {catalog.packages.filter((entry) => entry.firstParty).map(row)}
      </Section>
      <Section header={t('settings_licenses_section_third_party')}>{catalog.packages.filter((entry) => !entry.firstParty).map(row)}</Section>
    </SettingsPage>
  );
}

function AppLicensePage() {
  const { t } = useLocale();
  return (
    <SettingsPage title={t('app_name')} back={t('settings_open_source_licenses')}>
      <Section><LinkRow title={t('settings_view_source_code')} /></Section>
      <Section header={catalog.app.license}><LicenseText file="LICENSE" text={catalog.app.text} /></Section>
    </SettingsPage>
  );
}

function PackagePage({ entry }: { entry: Package }) {
  const { t } = useLocale();
  return (
    <SettingsPage title={entry.name} back={t('settings_open_source_licenses')}>
      <Section>
        {entry.version || entry.note || entry.copyright.length ? (
          <Row>
            <span className="settings-stack callout">
              {entry.version ? <span className="settings-second">{entry.version}</span> : null}
              {entry.note ? <LinesSpan>{entry.note}</LinesSpan> : null}
              {entry.copyright.map((line) => <LinesSpan key={line}>{line}</LinesSpan>)}
            </span>
          </Row>
        ) : null}
        {entry.url ? <LinkRow title={t('settings_licenses_website')} /> : null}
      </Section>
      {entry.texts.map(({ file, text }) => <Section key={file} header={file}><LicenseText file={file} text={text} /></Section>)}
    </SettingsPage>
  );
}

/** Of a licence, the paragraphs whose lines break as in iOS. shortcut: the first page only, as ios/lines.json comes with the app; more once it is split. */
const SET = 24;

function LicenseText({ file, text }: { file: string; text: string }) {
  if (file.toLowerCase().endsWith('.md')) return <Row><p className="settings-markdown">{reflow(text)}</p></Row>;
  return <Row><div className="settings-license footnote lines">{reflow(text).split('\n').map((line, i) => (line && i < SET ? <Lines key={i}>{line}</Lines> : <p key={i}>{line}</p>))}</div></Row>;
}
