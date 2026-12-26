import catalog from '../../demo/licenses.json';
import { useLocale } from '../../lib/i18n';
import { useLink } from '../../lib/link';
import { useNav, usePlace } from '../../lib/nav';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, LinkRow, Title } from '../../ui/settings';
import { Text } from '../../ui/Text';

interface Entry {
  title: string;
  names: string[];
  artifacts: string[];
  holders: string[];
  website?: string;
  note?: string;
  isOwn?: boolean;
  /** By their numbers in the catalog. */
  texts: number[];
  links: [name: string, url: string][];
}
const { app, phone, watch, texts } = catalog as unknown as { app: string; phone: Entry[]; watch: Entry[]; texts: [name: string, text: string][] };
const APP = 'GNU Affero General Public License v3.0';

/** What the app is made of (OpenSourceLicensesScreen.kt), on the phone and on the watch, and the license of one of them. */
export function LicensePages() {
  const { route, of = '' } = usePlace();
  if (route === 'settings/licenses') return <List />;
  if (of === 'app') return <App />;
  const [list, at] = of.split(' ');
  return <Details entry={(list === 'phone' ? phone : watch)[Number(at)]} />;
}

function List() {
  const { t } = useLocale();
  const { push } = useNav();
  const row = (title: string, names: string, of: string) => (
    <Pressable key={of} className="repo" onClick={() => push('settings/license', of)}>
      <span><Text of="body-medium" className="cut">{title}</Text><Text of="body-small" className="faint two-lines">{names}</Text></span>
      <Icon name={icon('ChevronRight')} size={18} className="settings-chevron" />
    </Pressable>
  );
  const rows = (list: Entry[], name: string, isOwn = false) => list.flatMap((entry, i) => (Boolean(entry.isOwn) === isOwn ? row(entry.title, entry.names.join(', '), `${name} ${i}`) : []));
  return (
    <PushedPage title={t('settings_open_source_licenses')} isOneLine>
      <div className="settings">
        <Card className="repos">{row(t('app_name'), APP, 'app')}{rows(phone, 'phone', true)}</Card>
        <Title>{t('settings_licenses_section_third_party')}</Title>
        <Card className="repos">{rows(phone, 'phone')}</Card>
        <Title>{t('settings_licenses_section_wear')}</Title>
        <Card className="repos">{rows(watch, 'watch')}</Card>
      </div>
    </PushedPage>
  );
}

const Words = ({ title, children }: { title: string; children: string }) => <><div className="license-name"><Title>{title}</Title></div><Card className="license">{children.split('\n\n').map((part, i) => <p key={i} className="text body-small">{part}</p>)}</Card></>;

function App() {
  const { t } = useLocale();
  const open = useLink();
  return (
    <PushedPage title={t('app_name')} isOneLine>
      <div className="settings">
        <Card><LinkRow label={t('settings_view_source_code')} onOpen={() => open('https://github.com/tigerduck-app/tigerduck-app-android')} /></Card>
        <Words title={APP}>{app}</Words>
      </div>
    </PushedPage>
  );
}

function Details({ entry: { title, artifacts, holders, website, note, texts: own, links } }: { entry: Entry }) {
  const { t } = useLocale();
  const open = useLink();
  return (
    <PushedPage title={title} isOneLine>
      <div className="settings">
        <Card className="license">
          {note ? <Text of="body-medium" className="lines">{note}</Text> : null}
          {holders.length ? <Text of="body-medium" className="lines">{holders.join(', ')}</Text> : null}
          {artifacts.map((one) => <p key={one} className="text body-small faint">{one}</p>)}
        </Card>
        {website ? <Card><LinkRow label={t('settings_licenses_website')} onOpen={() => open(website)} /></Card> : null}
        {links.map(([name, url]) => <Card key={name}><LinkRow label={name} onOpen={() => open(url)} /></Card>)}
        {own.map((at) => <Words key={at} title={texts[at][0]}>{texts[at][1]}</Words>)}
      </div>
    </PushedPage>
  );
}
