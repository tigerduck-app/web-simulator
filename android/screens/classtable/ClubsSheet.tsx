import './sharing.css';
import { useRef, useState } from 'react';
import { CLUBS, darkOf, text } from '../../lib/demo';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { icon, Icon } from '../../ui/Icon';
import { useLift } from '../../ui/lift';
import { Pressable } from '../../ui/Pressable';
import { SearchField } from '../../ui/SearchList';
import { Sheet } from '../../ui/Sheet';
import { useSwipe } from '../../ui/swipe';
import { Text } from '../../ui/Text';
import { ColorPick } from './ColorSheet';
import { useTables } from './state';
import { colorOfClub } from './table';

type Club = (typeof CLUBS)[number];

/** The clubs whose activities the class table shows (ClubSubscribeSheet). */
export function ClubsSheet({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { clubs, setClubs } = useTables();
  const [query, setQuery] = useState('');
  const [painted, setPainted] = useState<Club>();
  const [isTyping, setTyping] = useState(false);
  const words = query.trim().toLowerCase();
  const all = CLUBS.toSorted((a, b) => text(a.name, locale).localeCompare(text(b.name, locale), locale === 'zh' ? 'zh-Hant' : 'en'));
  const found = all.filter(({ name }) => (typeof name === 'string' ? [name] : [name.zh ?? '', name.en ?? '']).some((one) => one.toLowerCase().includes(words)));
  const isIn = (id: number) => clubs.ids.includes(id);
  const leave = (id: number) => setClubs((all) => ({ ...all, ids: all.ids.filter((one) => one !== id) }));
  const row = (club: Club) => (
    <Pressable key={club.id} className="club-row" aria-pressed={isIn(club.id)} aria-description={isIn(club.id) ? t('class_table_club_unsubscribe_action') : t('class_table_club_subscribe_action')} onClick={() => (isIn(club.id) ? leave(club.id) : setClubs((all) => ({ ...all, ids: [...all.ids, club.id] })))}>
      <Text of="body-large" className="lines">{text(club.name, locale)}</Text><Icon name={isIn(club.id) ? icon('CheckCircle') : icon('AddCircleOutline')} />
    </Pressable>
  );
  return (
    <>
      <Sheet isOpen={isOpen} hasHalf isWhole={isTyping} onClose={onClose} className="low">
        <div className="clubs">
          <div className="clubs-head"><Text of="title-medium-bold">{t('class_table_subscribe_clubs')}</Text><Pressable className="text-button" onClick={onClose}><Text of="label-large">{t('action_close')}</Text></Pressable></div>
          <SearchField label={t('class_table_club_search_prompt')} query={query} onQuery={setQuery} onFocusChange={setTyping} />
          {words ? found.map(row) : <>
            {clubs.ids.length ? <Text of="label-large" className="clubs-part faint">{t('class_table_club_section_subscribed')}</Text> : null}
            {clubs.ids.map((id) => <Followed key={id} club={CLUBS.find((one) => one.id === id)!} onLeave={() => leave(id)} onPaint={() => setPainted(CLUBS.find((one) => one.id === id))} />)}
            <Text of="label-large" className="clubs-part faint">{t('class_table_club_section_all')}</Text>
            {all.map(row)}
          </>}
        </div>
      </Sheet>
      <ColorPick
        isOpen={painted !== undefined} title={t('class_table_club_color_picker_title')} name={text(painted?.name, locale)} color={painted ? colorOfClub(painted.id, clubs) : ''} swatch={(at) => t('a11y_class_table_club_color_swatch', at)} custom={t('class_table_club_color_custom_label')} taken={[]}
        onApply={(color) => { if (painted) setClubs((all) => ({ ...all, colors: { ...all.colors, [painted.id]: color } })); setPainted(undefined); }} onClose={() => setPainted(undefined)}
      />
    </>
  );
}

/** A club that the student follows. A swipe to the left ends that, and its handle, once held, takes it past the others. */
function Followed({ club, onLeave, onPaint }: { club: Club; onLeave: () => void; onPaint: () => void }) {
  const { t, locale } = useLocale();
  const { clubs, setClubs } = useTables();
  const place = useRef<HTMLDivElement>(null);
  const name = text(club.name, locale);
  const { row, drag } = useSwipe({ onLeft: onLeave });
  const { handlers } = useFinger({ drag });
  const { lifted, onPointerDown } = useLift({
    afterHold: true,
    onStep: (step, off) => {
      const height = place.current!.offsetHeight;
      const at = clubs.ids.indexOf(club.id);
      if (off <= height / 2 || clubs.ids[at + step] === undefined) return 0;
      setClubs((all) => ({ ...all, ids: all.ids.toSpliced(at, 1).toSpliced(at + step, 0, club.id) }));
      return height;
    },
  });
  const color = colorOfClub(club.id, clubs);
  return (
    <div ref={place} className="club-place" data-lifted={lifted === undefined ? undefined : ''} style={lifted === undefined ? undefined : { transform: `translateY(${lifted}px)` }}>
      <span className="club-under" aria-hidden="true"><Icon name={icon('RemoveCircleOutline')} size={26} /></span>
      <div ref={row} className="club-followed" {...handlers}>
        <Pressable className="club-square" aria-label={t('a11y_class_table_club_color', name)} onClick={onPaint}><i style={{ '--color': color, '--dark': darkOf(color) } as React.CSSProperties} /></Pressable>
        <Text of="body-large" className="lines">{name}</Text>
        <span className="club-handle" onPointerDown={onPointerDown}><Icon name={icon('DragHandle')} /></span>
      </div>
    </div>
  );
}
