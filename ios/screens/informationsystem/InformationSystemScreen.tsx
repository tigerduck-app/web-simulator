import { useState } from 'react';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { PullSearch, SearchField, usePullSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SideScroll } from '../../ui/SideScroll';
import { CATEGORIES, useBrowser } from '../browser/Browser';
import { NothingFound } from '../classtable/NothingFound';
import './informationsystem.css';

export default function InformationSystemScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const open = useBrowser();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { shown, onOffset } = usePullSearch(focused || query !== '');
  const wanted = query.trim().toLowerCase();
  const sections = Object.entries(CATEGORIES)
    .filter(([id]) => !category || id === category)
    .map(([id, title]) => ({
      id,
      title,
      links: (demo.informationSystem ?? []).filter((link) => link.category === id && text(link.name, locale).toLowerCase().includes(wanted)),
    }))
    .filter(({ links }) => links.length);

  return (
    <Page title={t('feature_information_system')} hidesBack={embedded} onRefresh={refreshed} onOffset={onOffset}>
      <PullSearch
        shown={shown}
        field={<SearchField prompt={t('information_system_search_prompt')} value={query} onChange={setQuery} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />}
      >
        <div className="services-filter">
          <SideScroll>
            {[['', k('information_system_all_services')], ...Object.entries(CATEGORIES)].map(([id, title]) => (
              <Pressable key={id} className="chip subheadline" aria-pressed={id === category} onClick={() => setCategory(id === category ? '' : id)}>{t(title)}</Pressable>
            ))}
          </SideScroll>
        </div>
        {sections.length ? sections.map(({ id, title, links }) => (
          <section key={id} className="services">
            <h2 className="services-title headline">{t(title)}</h2>
            {links.map((link) => (
              <Pressable key={link.url} press="row" className="service" onClick={() => open(link.url, text(link.name, locale))}>
                <span className="body lines">{text(link.name, locale)}</span>
                <Icon name={sf('arrow.up.right', 'semibold')} size={13} />
              </Pressable>
            ))}
          </section>
        )) : <div className="services-none"><NothingFound query={query} /></div>}
      </PullSearch>
    </Page>
  );
}

/** The demo account's pages are always fresh; the app still takes a moment to say so. */
const refreshed = () => new Promise<void>((resolve) => setTimeout(resolve, 600));
