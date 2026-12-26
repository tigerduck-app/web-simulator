import './information.css';
import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../../lib/link';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchList';
import { Text } from '../../ui/Text';
import { CATEGORIES, servicesOf, type Category, type Service } from './links';

/** The school's information system (InformationSystemScreen.kt): its services by category, each a page of the web. */
export function InformationScreen() {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>();
  const found = servicesOf(query, category, locale);
  const groups = category ? [{ id: category, name: '' }] : CATEGORIES;
  const rows = found.map((service, i) => ({ service, key: i }));
  return (
    <div className={`pushed information ${locale === 'zh' && !query ? 'han' : ''}`}>
      <header className="top-bar"><Text of="title-large" className="page-title">{t('feature_information_system')}</Text></header>
      <main className="page">
        <SearchField label={t('information_system_search_prompt')} query={query} onQuery={setQuery} />
        <div className="chips" role="radiogroup">
          <Chip label={t('information_system_all_services')} isOn={!category} onPick={() => setCategory(undefined)} />
          {CATEGORIES.map(({ id, name }) => <Chip key={id} label={t(name)} isOn={category === id} onPick={() => setCategory(category === id ? undefined : id)} />)}
        </div>
        {found.length ? (
          <div className="services">
            {groups.map(({ id, name }) => {
              const own = rows.filter(({ service }) => service.category === id);
              return own.length ? <section key={id}>{name ? <Text of="label-small" className="services-name">{t(name)}</Text> : null}{own.map(({ service, key }) => <Row key={key} service={service} />)}</section> : null;
            })}
          </div>
        ) : <div className="empty"><Icon name={icon('Search')} size={48} /><Text of="title-medium">{t('information_system_search_empty')}</Text></div>}
      </main>
    </div>
  );
}

function Chip({ label, isOn, onPick }: { label: string; isOn: boolean; onPick: () => void }) {
  return <Pressable className="chip" role="radio" aria-checked={isOn} onClick={onPick}><span><Text of="label-large">{label}</Text></span></Pressable>;
}

function Row({ service: { name, url } }: { service: Service }) {
  const { open } = useBrowser();
  return <Pressable className="service" onClick={() => open(url)}><Text of="body-medium" className="lines">{name}</Text><Icon name={icon('automirrored/filled/OpenInNew')} /></Pressable>;
}
