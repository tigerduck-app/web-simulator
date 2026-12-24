import { useRef, useState } from 'react';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { PullSearch, SearchField, usePullSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SideScroll } from '../../ui/SideScroll';
import { CATEGORIES, useBrowser } from '../browser/Browser';
import { NothingFound } from '../../ui/NothingFound';
import './informationsystem.css';

/** How high a section's header is. */
const HEADER = 40.33;

export default function InformationSystemScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const open = useBrowser();
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const { shown, onOffset } = usePullSearch(focused || query !== '');
  const pinned = useRef<HTMLDivElement>(null);
  /** The header that the next one pushes out fades with it. */
  const pin = () => {
    const glass = pinned.current;
    if (!glass) return;
    const { top: line, width } = glass.getBoundingClientRect();
    const all = [...glass.parentElement!.querySelectorAll<HTMLElement>('.services')];
    // A phone in a page can be drawn smaller.
    const drawn = width / glass.offsetWidth;
    glass.toggleAttribute('data-shown', all[0].getBoundingClientRect().top < line);
    for (const section of all) {
      const pushed = HEADER - (section.getBoundingClientRect().bottom - line) / drawn;
      (section.firstElementChild as HTMLElement).style.opacity = pushed > 0 && pushed < HEADER ? `${1 - pushed / HEADER}` : '';
    }
  };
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
    <Page title={t('feature_information_system')} hidesBack={embedded} onRefresh={refreshed} onOffset={(offset) => { onOffset(offset); pin(); }}>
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
        {sections.length ? <div ref={pinned} className="services-pinned" /> : null}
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
        )) : <NothingFound query={query} />}
      </PullSearch>
    </Page>
  );
}
