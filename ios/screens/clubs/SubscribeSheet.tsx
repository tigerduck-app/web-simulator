import { useMemo, useState } from 'react';
import { useClubSubscriptions } from '../../lib/clubs';
import { demo, text, type DemoClub } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { tagOf } from '../../lib/time';
import { BarSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { List, Section, useJoined } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { LinesSpan, setLine } from '../../ui/Lines';
import { NothingFound } from '../../ui/NothingFound';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { BarButton } from '../../ui/bar';
import { useClubColor } from '../classtable/menus';
import { useReorder } from '../../lib/reorder';
import KEYWORDS from '../../../demo/club-keywords.json';
import { listed, matching } from './search';
import '../classtable/classtable.css';
import './clubs.css';

/** The app's ClubSubscribeSheet. */
export function SubscribeSheet() {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const [query, setQuery] = useState('');
  const { ids, set, move, color } = useClubSubscriptions();
  const recolor = useClubColor();
  const joined = useJoined();
  const nameOf = (club: DemoClub) => text(club.name, locale);
  const clubs = useMemo(() => listed(demo.clubs ?? [], nameOf, tagOf(locale)), [locale]);
  const subscribed = ids.flatMap((id) => clubs.find((club) => club.id === id) ?? []);
  const { list, row, handle } = useReorder((id, y, rows) => {
    const at = rows.filter(({ middle }) => middle < y).length;
    if (ids.indexOf(+id) !== at) move(+id, at);
  }, true);

  const matches = matching(query, clubs, KEYWORDS);
  const label = (club: DemoClub) => (
    <span className="club-name">
      <LinesSpan>{nameOf(club)}</LinesSpan>
      {text(club.tagline ?? undefined, locale) ? <span className="subheadline secondary one-line">{setLine(text(club.tagline ?? undefined, locale))}</span> : null}
    </span>
  );
  const choice = (club: DemoClub) => {
    const on = ids.includes(club.id);
    return (
      <Pressable key={club.id} press="none" className="list-row list-press" aria-label={joined(nameOf(club), text(club.tagline ?? undefined, locale))} aria-pressed={on} aria-description={t(on ? k('class_table_club_unsubscribe_action') : k('class_table_club_subscribe_action'))} onClick={() => set(club.id, !on)}>
        {label(club)}
        <Icon className="list-tinted" name={on ? sf('checkmark.circle.fill') : sf('plus.circle')} size={17} />
      </Pressable>
    );
  };

  return (
    <Page
      title={t('class_table_subscribe_clubs')}
      heading="center"
      leading={<BarButton label={t('action_close')} onClick={() => sheet?.dismiss()} />}
      search={<BarSearch value={query} prompt={t('action_search')} onChange={setQuery} />}
    >
      {query.trim() ? (
        matches.length ? <List><Section>{matches.map(choice)}</Section></List> : <NothingFound query={query.trim()} />
      ) : (
        <List>
          {subscribed.length ? (
            <Section header={t('class_table_club_section_subscribed')} className="row-cards">
              <div ref={list}>
                {subscribed.map((club) => (
                  <div key={club.id} className="people-row" {...row(String(club.id))} {...handle(String(club.id))}>
                    <SwipeRow inList tall={Boolean(text(club.tagline ?? undefined, locale))} trailing={[{ label: t('class_table_club_unsubscribe_action'), icon: sf('minus.circle.fill'), color: 'var(--ios-red)', onSelect: () => set(club.id, false) }]}>
                      <div className="list-row club-own">
                        <Pressable className="touch-area" aria-label={t('a11y_class_table_club_color', nameOf(club))} onClick={() => recolor(club.id, nameOf(club))}><i style={{ background: color(club.id) }} /></Pressable>
                        {label(club)}
                        <Icon className="secondary" name={sf('line.3.horizontal')} size={17} />
                      </div>
                    </SwipeRow>
                  </div>
                ))}
              </div>
            </Section>
          ) : null}
          <Section header={t('class_table_club_section_all')}>{clubs.map(choice)}</Section>
        </List>
      )}
    </Page>
  );
}
