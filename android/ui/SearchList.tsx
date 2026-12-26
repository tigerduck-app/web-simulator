import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocale } from '../lib/i18n';
import { icon, Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** A list with a field to search it over its top, out of sight until the list is pulled down (MaterialsSearchDrawer, MembersList). */
export function SearchList({ query, onQuery, hasNone, className = '', children }: { query: string; onQuery: (query: string) => void; hasNone: boolean; className?: string; children: ReactNode }) {
  const { t } = useLocale();
  const room = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => void (room.current!.scrollTop = field.current!.offsetHeight), []);
  const last = useRef(query);
  // Another search begins at the top of what it finds.
  useLayoutEffect(() => {
    if (last.current !== query) room.current!.scrollTop = 0;
    last.current = query;
  }, [query]);
  return (
    <div ref={room} className="search-list">
      <form ref={field} className="search" role="search" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement).blur(); }}>
        <label>
          <Icon name={icon('Search')} />
          <input type="text" enterKeyHint="search" autoComplete="off" spellCheck={false} aria-label={t('action_search')} placeholder={t('action_search')} value={query} onChange={({ target }) => onQuery(target.value)} />
          {query ? <Pressable className="icon-button" aria-label={t('action_clear_text')} onClick={() => onQuery('')}><Icon name={icon('Cancel')} /></Pressable> : null}
        </label>
      </form>
      <div className={`search-found ${className}`}>
        {hasNone ? <div className="empty"><Icon name={icon('SearchOff')} size={48} /><Text of="title-medium">{t('desktop_bulletins_no_matches')}</Text></div> : children}
      </div>
    </div>
  );
}
