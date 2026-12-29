import { useEffect, useRef, useState } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { BarSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { List, Row, Section, ToggleRow } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useSheet } from '../../ui/overlays';
import { LinesSpan } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import { Segmented } from '../../ui/controls';
import { BackButton, BarButton } from '../../ui/bar';
import { busySlots, PeriodsPage } from './PeriodsPage';
import { NothingFound } from '../../ui/NothingFound';
import { Spinner } from '../../ui/Spinner';
import { useOwnCourses } from './tables';
import './classtable.css';

const LEVELS = [
  { value: 'all', label: k('course_search_level_all') },
  { value: 'undergraduate', label: k('course_search_level_undergraduate') },
  { value: 'graduate', label: k('course_search_level_graduate') },
] as const;
type Level = (typeof LEVELS)[number]['value'];

const DEFAULTS = {
  hideConflicts: false,
  level: 'all' as Level,
  periods: new Set<string>() as ReadonlySet<string>,
  generalOnly: false,
  englishTaught: false,
  intensiveOnly: false,
  excludeAlliance: false,
};
type Filters = typeof DEFAULTS;
type Switch = 'generalOnly' | 'englishTaught' | 'intensiveOnly' | 'excludeAlliance';
const isDefault = ({ periods, ...rest }: Filters) => !periods.size && Object.entries(rest).every(([name, value]) => DEFAULTS[name as keyof typeof rest] === value);

const SEARCH_MS = 400;

/**
 * The app's AddCourseSheet as the demo account has it: the courses of the term come from the
 * backend, which the demo account does not reach, so every search ends in the app's own error.
 * The sheet asks for them as it opens, and once more when Enter tries a failed search again.
 */
export function AddCourseSheet() {
  const { t } = useLocale();
  const { push } = useNav();
  const sheet = useSheet();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>(DEFAULTS);
  const [tries, setTries] = useState(0);
  const [loading, setLoading] = useState(true);
  const filtered = !isDefault(filters);
  // The filters alone search too.
  const searches = filtered || query.trim() !== '';
  useEffect(() => {
    setLoading(true);
    const timer = setTimeout(() => setLoading(false), SEARCH_MS);
    return () => clearTimeout(timer);
  }, [tries]);

  // iOS's keyboard lifts the sheet from its half height, and lets it down again.
  const lifted = useRef(false);
  const lift = () => {
    if (!sheet || sheet.isLargest()) return;
    lifted.current = true;
    sheet.resize(['large']);
  };
  const letDown = () => {
    if (lifted.current) sheet?.resize(['medium', 'large']);
    lifted.current = false;
  };

  return (
    // A tap beside the field leaves it the keyboard.
    <div className="keeps-focus" onFocus={(event) => event.target instanceof HTMLInputElement && lift()} onBlur={(event) => event.target instanceof HTMLInputElement && letDown()} onMouseDown={(event) => !(event.target instanceof HTMLInputElement) && event.preventDefault()}>
      <Page
        title={t('add_course_title')}
        heading="center"
        leading={<BarButton label={t('action_close')} onClick={() => sheet?.dismiss()} />}
        trailing={
          <BarButton
            label={t('course_search_filters')}
            icon={sf('line.3.horizontal.decrease', 'medium', 'large')}
            prominent={filtered}
            selected={filtered}
            onClick={() => {
              // Under another page the field lets go without a word.
              (document.activeElement as HTMLElement | null)?.blur();
              push(<FiltersPage start={filters} onChange={setFilters} />);
            }}
          />
        }
        search={<BarSearch value={query} prompt={t('add_course_placeholder')} autoFocus keepsFocus onChange={setQuery} onSubmit={() => searches && !loading && setTries((count) => count + 1)} />}
      >
        {!searches ? <NothingFound title={t('add_course_placeholder')} /> : (
          <List>
            <Section>
              {loading ? (
                <div className="list-row searching"><Spinner />{t('add_course_searching')}</div>
              ) : (
                <div className="list-row search-failed caption"><Icon name={sf('xmark.circle')} size={12} /><LinesSpan>{t('add_course_search_failed', t('common_auto_sign_in_failed'))}</LinesSpan></div>
              )}
            </Section>
          </List>
        )}
      </Page>
    </div>
  );
}

const SWITCHES: [Switch, string][] = [
  ['generalOnly', k('course_search_general_only')],
  ['englishTaught', k('course_search_english_taught')],
  ['intensiveOnly', k('course_search_intensive')],
  ['excludeAlliance', k('course_search_exclude_alliance')],
];

function FiltersPage({ start, onChange }: { start: Filters; onChange: (filters: Filters) => void }) {
  const { t } = useLocale();
  const { push, pop } = useNav();
  const busy = busySlots(useOwnCourses());
  const [filters, setFilters] = useState(start);
  const change = (next: Partial<Filters>) => {
    const all = { ...filters, ...next };
    setFilters(all);
    onChange(all);
  };
  const { periods } = filters;
  return (
    <Page title={t('course_search_filters')} heading="center" leading={<BackButton label={t('add_course_title')} onClick={pop} />} trailing={<BarButton label={t('course_search_reset_filters')} disabled={isDefault(filters)} onClick={() => change(DEFAULTS)} />}>
      <List>
        <Section>
          <ToggleRow label={t('course_search_hide_conflicts')} on={filters.hideConflicts} onChange={(hideConflicts) => change({ hideConflicts })} />
        </Section>
        <Section>
          <Row title={t('course_search_department')} value={t('course_search_any')} navigates onClick={() => push(<AnyPage title={t('course_search_department')} searches />)} />
          <Row className="level-row">
            <span className="list-texts">{t('course_search_level')}</span>
            <Segmented value={filters.level} options={LEVELS.map(({ value, label }) => ({ value, label: t(label) }))} onChange={(level) => change({ level })} label={t('course_search_level')} />
          </Row>
          <Row title={t('course_search_dimension')} label={t('course_search_dimension')} value={t('course_search_any')} navigates onClick={() => push(<AnyPage title={t('course_search_dimension')} />)} />
          <Row
            title={t('course_search_periods')}
            value={periods.size ? t('course_search_periods_count', periods.size) : t('course_search_any')}
            navigates
            onClick={() => push(<PeriodsPage start={periods} busy={busy} onChange={(picked) => change({ periods: picked })} />)}
          />
        </Section>
        <Section>
          {SWITCHES.map(([name, label]) => <ToggleRow key={name} label={t(label)} on={filters[name]} onChange={(on) => change({ [name]: on })} />)}
        </Section>
      </List>
    </Page>
  );
}

/** A page of choices that the school's catalog fills; without it there is only the first. */
function AnyPage({ title, searches }: { title: string; searches?: boolean }) {
  const { t } = useLocale();
  const { pop } = useNav();
  const [query, setQuery] = useState('');
  return (
    <Page title={title} heading="center" leading={<BackButton label={t('course_search_filters')} onClick={pop} />} search={searches ? <BarSearch value={query} prompt={t('action_search')} onChange={setQuery} /> : undefined}>
      <List>
        {query.trim() ? null : (
          <Section>
            <Row title={t('course_search_any')} selected onClick={pop} trailing={<Icon name={sf('checkmark', searches ? 'regular' : 'semibold')} size={17} className={searches ? 'list-tinted' : 'list-tinted picked-check'} />} />
          </Section>
        )}
      </List>
    </Page>
  );
}
