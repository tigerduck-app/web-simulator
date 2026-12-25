import { useEffect, useRef, useState } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { prefersReducedMotion } from '../../lib/springs';
import { TextField } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { matchesIn, type Mode } from './find';

const PAUSE_MS = 250;
const LEAVES_MS = 350;
const MODES: Record<Mode, string> = { plain: k('browser_find_plain'), regex: k('browser_find_regex') };

/** Find in page: the query, and what of the page's texts it matches. */
export function useFind(texts: string[]) {
  const [active, setActive] = useState(false);
  /** The bar is still on its way out. */
  const [leaves, setLeaves] = useState(false);
  useEffect(() => {
    if (!leaves) return;
    const timer = setTimeout(() => setLeaves(false), LEAVES_MS);
    return () => clearTimeout(timer);
  }, [leaves]);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<Mode>('plain');
  const [searched, setSearched] = useState({ query: '', mode });
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearched({ query, mode });
      setIndex(0);
    }, PAUSE_MS);
    return () => clearTimeout(timer);
  }, [query, mode]);
  const matches = active ? matchesIn(texts, searched.query, searched.mode) : [];
  const step = (by: number) => matches.length && setIndex((index + by + matches.length) % matches.length);
  return {
    texts, active, leaves, query, setQuery, mode, setMode, matches, index, step,
    start: () => {
      setQuery('');
      setSearched({ query: '', mode });
      setLeaves(false);
      setActive(true);
    },
    end: () => {
      setLeaves(!prefersReducedMotion());
      setActive(false);
    },
  };
}

export function FindBar({ find, leaves }: { find: ReturnType<typeof useFind>; leaves: boolean }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current!.focus({ preventScroll: true }), []);
  const found = find.matches.length;
  return (
    <div className="find-bar" inert={leaves} data-leaving={leaves ? '' : undefined}>
      <Pressable press="glass" className="find-close glass" aria-label={t('browser_find_done')} onClick={find.end}><Icon name={sf('xmark', 'bold')} size={16} /></Pressable>
      <div className="find-field glass">
        <Pressable
          className="find-mode"
          aria-label={t(MODES[find.mode])}
          aria-haspopup="menu"
          onClick={(event) => menu(event.currentTarget, [{ items: (['plain', 'regex'] as const).map((mode) => ({ label: t(MODES[mode]), checked: mode === find.mode, onSelect: () => find.setMode(mode) })) }])}
        >
          <Icon name={sf('magnifyingglass', 'semibold')} size={16} />
          <Icon name={sf('chevron.down', 'bold')} size={9} />
        </Pressable>
        <TextField ref={field} value={find.query} onChange={find.setQuery} placeholder={t('browser_find_field')} aria-label={t('browser_find_field')} enterKeyHint="search" onSubmit={() => find.step(1)} />
        <span className="find-count subheadline digits">{found ? `${find.index + 1}/${found}` : find.query ? t('browser_find_none') : ''}</span>
      </div>
      <div className="find-steps glass">
        <Pressable aria-label={t('browser_find_previous')} disabled={!found} onClick={() => find.step(-1)}><Icon name={sf('chevron.up', 'semibold')} size={17} /></Pressable>
        <i />
        <Pressable aria-label={t('browser_find_next')} disabled={!found} onClick={() => find.step(1)}><Icon name={sf('chevron.down', 'semibold')} size={17} /></Pressable>
      </div>
    </div>
  );
}
