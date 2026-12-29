import { k, useLocale } from '../../lib/i18n';
import { BackButton } from '../../ui/bar';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { List, Section } from '../../ui/list';
import { setText } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { NothingFound } from '../../ui/NothingFound';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { usePersonDialogs } from './menus';
import { PenPalPage, SHARED } from './PenPalPage';
import { useClassTables, type Shared } from './tables';
import './classtable.css';

const SYMBOLS: Record<Shared, Symbol> = {
  classTable: sf('calendar.day.timeline.left'),
  clubs: sf('person.3.fill'),
  assignments: sf('doc.text'),
};

/** The app's PenPalListView: the pen pals, and what each may see of the student. */
export function PenPalListPage() {
  const { t, locale } = useLocale();
  const { push, pop } = useNav();
  const { rename, end } = usePersonDialogs();
  const compare = new Intl.Collator(locale === 'zh' ? 'zh-Hant-TW' : 'en-US', { numeric: true }).compare;
  const people = useClassTables().people.filter((person) => person.allows).sort((a, b) => compare(a.name, b.name));
  return (
    <Page title={t('pen_pal_list_title')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />} className={people.length ? undefined : 'page-empty'}>
      {people.length ? (
        <List>
          <Section className="row-cards">
            {people.map((person) => (
              <div key={person.id} className="people-row">
                <SwipeRow inList fullSwipe={false} trailing={[{ label: t('pen_pal_end'), icon: sf('minus.circle', 'medium'), color: 'var(--ios-red)', onSelect: () => end(person) }]}>
                  <div className="list-row pen-pal">
                    <Pressable
                      aria-label={person.name}
                      aria-description={[t('pen_pal_allow_section'), ...SHARED.filter(([shared]) => person.allows![shared]).map(([, label]) => t(label))].join(', ')}
                      onClick={() => push(<PenPalPage id={person.id} from={k('pen_pal_list_title')} />)}
                    >
                      {SHARED.map(([shared]) => <span key={shared} style={{ color: person.allows![shared] ? 'var(--accent)' : 'var(--gray-3)' }}><Icon name={SYMBOLS[shared]} size={17} /></span>)}
                    </Pressable>
                    <Pressable aria-description={t('class_table_rename_title')} onClick={() => rename(person)}><span className="lines">{setText(person.name)}</span></Pressable>
                  </div>
                </SwipeRow>
              </div>
            ))}
          </Section>
        </List>
      ) : <NothingFound title={t('pen_pal_list_empty')} icon={sf('person.2')} />}
    </Page>
  );
}
