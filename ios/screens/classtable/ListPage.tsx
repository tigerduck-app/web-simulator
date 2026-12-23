import { k, useLocale } from '../../lib/i18n';
import { BackButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { List, Section } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { usePersonDialogs } from './menus';
import { PenPalPage } from './PenPalPage';
import { OWN_ID, useClassTables, type Placement, type ShownPerson } from './tables';
import { useReorder } from './useReorder';
import './classtable.css';

const PLACES: [Placement, string][] = [
  ['rotation', k('class_table_list_section_double_tap')],
  ['longPress', k('class_table_list_section_long_press')],
  ['other', k('class_table_list_section_other')],
];

/** The app's ClassTableListView: whose class tables there are, and where the switcher lists each. */
export function ListPage() {
  const { t, locale } = useLocale();
  const { push, pop } = useNav();
  const { people, ownNickname, move } = useClassTables();
  const { rename, renameOwn, remove } = usePersonDialogs();
  const { list, row, handle } = useReorder((id, y, rows) => {
    const cards = [...list.current!.querySelectorAll<HTMLElement>('[data-place]')];
    // A place reaches from its header to the next one's.
    const place = (cards.findLast((card) => card.getBoundingClientRect().top <= y) ?? cards[0]).dataset.place as Placement;
    const person = people.find((one) => one.id === id);
    const there = people.filter((one) => one.placement === place && one.id !== id);
    const next = there.find((one) => y < (rows.find((other) => other.id === one.id)?.middle ?? 0));
    const after = people.filter((one) => one.placement === place);
    if (person?.placement === place && after[after.findIndex((one) => one.id === id) + 1]?.id === next?.id) return;
    move(id, place, next?.id);
  });
  const open = (person: ShownPerson) => push(<PenPalPage id={person.id} />);

  return (
    <Page title={t('class_table_list_title')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />}>
      <List>
        <div ref={list}>
          {PLACES.map(([place, title]) => (
            <div key={place} className="people-place" data-place={place}>
              <Section header={t(title)} className="row-cards">
                {place === 'rotation' ? <Pressable press="none" className="list-row list-press" onClick={renameOwn}>{ownNickname || OWN_ID}</Pressable> : null}
                {people.filter((person) => person.placement === place).map((person) => (
                  <div key={person.id} className="people-row" {...row(person.id)}>
                    <SwipeRow inList trailing={person.isPenPal ? [] : [{ label: t('class_table_remove'), icon: sf('minus.circle', 'medium'), color: 'var(--ios-red)', onSelect: () => remove(person) }]}>
                      <div className="people-line">
                        <Pressable
                          press="none"
                          className="list-row list-press"
                          onClick={(event) => (person.isPenPal && !isOnName(event) ? open(person) : rename(person))}
                        >
                          <span>{person.name}</span>
                        </Pressable>
                        {person.isPenPal ? (
                          <Pressable className="people-info" aria-label={locale === 'zh' ? '資訊' : 'Info'} onClick={() => open(person)}><Icon name={sf('info.circle')} size={17} /></Pressable>
                        ) : null}
                        <span className="people-handle" data-no-sheet-drag {...handle(person.id)}><i /></span>
                      </div>
                    </SwipeRow>
                  </div>
                ))}
              </Section>
            </div>
          ))}
        </div>
      </List>
    </Page>
  );
}

const NAME_SLOP = 8;
/** A pen pal's name takes a tap to be changed; the rest of the row opens what they may see. */
const isOnName = (event: { clientX: number; currentTarget: HTMLElement; detail: number }) =>
  event.detail > 0 && event.clientX <= event.currentTarget.firstElementChild!.getBoundingClientRect().right + NAME_SLOP;
