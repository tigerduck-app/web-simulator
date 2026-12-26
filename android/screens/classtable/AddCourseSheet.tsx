import './sharing.css';
import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchList';
import { Sheet } from '../../ui/Sheet';
import { Spinner } from '../../ui/Spinner';
import { Text } from '../../ui/Text';

const SEARCH_MS = 600;

/** Looks for a course of the term to add (AddCourseSheet.kt). The school alone has the list, and the simulator asks nobody: each search ends as it does without a network. */
export function AddCourseSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [isTyping, setTyping] = useState(false);
  return <Sheet isOpen={isOpen} hasHalf isWhole={isTyping} onClose={onClose} className="low">{isOpen ? <Search onClose={onClose} onFocusChange={setTyping} /> : null}</Sheet>;
}

function Search({ onClose, onFocusChange }: { onClose: () => void; onFocusChange: (hasFocus: boolean) => void }) {
  const { t } = useLocale();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<'idle' | 'searching' | 'failed'>('idle');
  const words = query.trim();
  useEffect(() => {
    if (!words) return setState('idle');
    setState('searching');
    const timer = setTimeout(() => setState('failed'), SEARCH_MS);
    return () => clearTimeout(timer);
  }, [words]);
  return (
    <div className="clubs add-course">
      <div className="clubs-head">
        <Text of="title-medium-bold">{t('add_course_title')}</Text>
        <Pressable className="icon-button plain" aria-label={t('course_search_filters')}><Icon name={icon('outlined/FilterAlt')} /></Pressable>
        <Pressable className="text-button" onClick={onClose}><Text of="label-large">{t('action_close')}</Text></Pressable>
      </div>
      <SearchField label={t('add_course_placeholder')} query={query} onQuery={setQuery} onFocusChange={onFocusChange} isFirst isLong={query === ''} />
      {state === 'failed' ? <Text of="label-small" className="search-failed lines">{t('add_course_search_failed', t('error_network_unavailable'))}</Text> : (
        <div className="search-state faint">{state === 'searching' ? <><Spinner size={20} /><Text of="body-medium">{t('add_course_searching')}</Text></> : <Text of="body-medium">{t('add_course_placeholder')}</Text>}</div>
      )}
    </div>
  );
}
