import { useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { useLocale } from '../lib/i18n';
import { icon, Icon } from './Icon';
import { Pressable } from './Pressable';
import { Text } from './Text';

/** The field that searches what is on the page, as it is typed. */
export function SearchField({ label, query, onQuery, onFocusChange, isFirst, isLong, hasNoClear, ref }: { /** Its words go as they came. */ hasNoClear?: boolean; /** It has the cursor from the start. */ isFirst?: boolean; /** What it asks for takes two lines. */ isLong?: boolean; label: string; query: string; onQuery: (query: string) => void; onFocusChange?: (hasFocus: boolean) => void; ref?: Ref<HTMLFormElement> }) {
  const { t } = useLocale();
  return (
    <form ref={ref} className={`search ${isLong ? 'long' : ''}`} role="search" onSubmit={(event) => { event.preventDefault(); (document.activeElement as HTMLElement).blur(); }}>
      <label>
        <Icon name={icon('Search')} />
        <input type="text" autoFocus={isFirst} enterKeyHint="search" autoComplete="off" spellCheck={false} aria-label={label} placeholder={isLong ? undefined : label} value={query} onChange={({ target }) => onQuery(target.value)} onFocus={() => onFocusChange?.(true)} onBlur={() => onFocusChange?.(false)} />
        {isLong && !query ? <Text of="body-large" className="search-label lines" hidden>{label}</Text> : null}
        {query && !hasNoClear ? <Pressable className="icon-button" aria-label={t('action_clear_text')} onClick={() => onQuery('')}><Icon name={icon('Cancel')} /></Pressable> : null}
      </label>
    </form>
  );
}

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
      <SearchField ref={field} label={t('action_search')} query={query} onQuery={onQuery} />
      <div className={`search-found ${className}`}>
        {hasNone ? <div className="empty"><Icon name={icon('SearchOff')} size={48} /><Text of="title-medium">{t('desktop_bulletins_no_matches')}</Text></div> : children}
      </div>
    </div>
  );
}
