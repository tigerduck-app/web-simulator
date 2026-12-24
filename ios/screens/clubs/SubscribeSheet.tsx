import { useState } from 'react';
import { useClubSubscriptions } from '../../lib/clubs';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { BarSearch } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { List, Section } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { LinesSpan } from '../../ui/Lines';
import { NothingFound } from '../../ui/NothingFound';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { SwipeRow } from '../../ui/SwipeRow';
import { BarButton } from '../../ui/bar';
import { useClubColor } from '../classtable/menus';
import { useReorder } from '../classtable/useReorder';
import '../classtable/classtable.css';
import './clubs.css';

type Club = NonNullable<typeof demo.clubs>[number];

const words = (query: string) => query.trim().toLowerCase().split(/\s+/).filter(Boolean);

/** The app's ClubSubscribeSheet. */
export function SubscribeSheet() {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const [query, setQuery] = useState('');
  const { ids, set, move, color } = useClubSubscriptions();
  const recolor = useClubColor();
  const nameOf = (club: Club) => text(club.name, locale);
  const clubs = [...(demo.clubs ?? [])].sort((a, b) => (a.attribute ?? '').localeCompare(b.attribute ?? '', 'zh-Hant') || nameOf(a).localeCompare(nameOf(b), 'zh-Hant'));
  const subscribed = ids.flatMap((id) => clubs.find((club) => club.id === id) ?? []);
  const { list, row, handle } = useReorder((id, y, rows) => {
    const at = rows.filter(({ middle }) => middle < y).length;
    if (ids.indexOf(+id) !== at) move(+id, at);
  }, true);

  const matches = clubs.filter((club) => words(query).every((word) => [text(club.name, 'zh'), text(club.name, 'en')].some((name) => name.toLowerCase().includes(word))));
  const label = (club: Club) => (
    <span className="club-name">
      <LinesSpan>{nameOf(club)}</LinesSpan>
      {text(club.tagline ?? undefined, locale) ? <span className="subheadline secondary one-line">{text(club.tagline ?? undefined, locale)}</span> : null}
    </span>
  );
  const choice = (club: Club) => {
    const on = ids.includes(club.id);
    return (
      <Pressable key={club.id} press="none" className="list-row list-press" aria-pressed={on} aria-description={t(on ? k('class_table_club_unsubscribe_action') : k('class_table_club_subscribe_action'))} onClick={() => set(club.id, !on)}>
        {label(club)}
        <Icon className="list-tinted" name={on ? sf('checkmark.circle.fill') : sf('plus.circle')} size={17} />
      </Pressable>
    );
  };

  return (
    <Page
      title={t('class_table_subscribe_clubs')}
      heading="center"
      className="searched"
      leading={<BarButton label={t('action_close')} onClick={() => sheet?.dismiss()} />}
      overlay={<div className="sheet-search"><BarSearch value={query} prompt={t('class_table_club_search_prompt')} onChange={setQuery} /></div>}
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
                    <SwipeRow inList trailing={[{ label: t('class_table_club_unsubscribe_action'), icon: sf('minus.circle.fill'), color: 'var(--ios-red)', onSelect: () => set(club.id, false) }]}>
                      <div className="list-row club-own">
                        <Pressable aria-label={t('a11y_class_table_club_color', nameOf(club))} onClick={() => recolor(club.id, nameOf(club))}><i style={{ background: color(club.id) }} /></Pressable>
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
