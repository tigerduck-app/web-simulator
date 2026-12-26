import './sharing.css';
import { useEffect, useRef, useState } from 'react';
import demo from '../../demo/demo.json';
import { text, type DemoText } from '../../lib/demo';
import { useFinger } from '../../lib/gesture';
import { k, useLocale } from '../../lib/i18n';
import { useNav, usePlace } from '../../lib/nav';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { useLift } from '../../ui/lift';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Card, Gap, Title, ToggleRow } from '../../ui/settings';
import { useSwipe } from '../../ui/swipe';
import { Text } from '../../ui/Text';
import { keyOf, linesOf, placedBy, stepped, type Line } from './people';
import { PersonNameDialog, RemoveDialog } from './PersonDialogs';
import { useTables, type Placement, type Shared } from './state';
import type { Owner } from './table';

const HEADS: Record<Placement, string> = { rotation: k('class_table_list_section_double_tap'), menu: k('class_table_list_section_long_press'), other: k('class_table_list_section_other') };

/** Whose class tables the phone keeps, and where each is found (ClassTableListScreen.kt). Dragged by its handle, one goes to another place. */
export function PeoplePage() {
  const { t } = useLocale();
  const { people, place } = useTables();
  const [renamed, setRenamed] = useState<Owner>();
  const [removed, setRemoved] = useState<Exclude<Owner, 'own'>>();
  /** The rows as a drag has them, until it lets go. */
  const [moved, setMoved] = useState<Line[]>();
  const lines = moved ?? linesOf(people);
  const now = useRef(lines);
  now.current = lines;
  const rows = useRef(new Map<string, HTMLElement>());
  return (
    <PushedPage title={t('class_table_list_title')}>
      <div className="people">
        {lines.map((line, i) => {
          const key = keyOf(line);
          if (line.kind === 'head') return <div key={key} ref={(node) => void (node ? rows.current.set(key, node) : rows.current.delete(key))} className="people-head"><Title>{t(HEADS[line.placement])}</Title></div>;
          if (line.kind === 'own') return <OwnRow key={key} onOpen={() => setRenamed('own')} />;
          return (
            <PersonRow
              key={key} id={line.id} node={(node) => void (node ? rows.current.set(key, node) : rows.current.delete(key))} isLast={lines[i + 1]?.kind !== 'person'} onRename={() => setRenamed(line.id)} onRemove={() => setRemoved(line.id)}
              onStep={(step, off) => {
                const at = now.current.findIndex((one) => keyOf(one) === key);
                const past = now.current[at + step];
                const height = past ? rows.current.get(keyOf(past))?.offsetHeight ?? 0 : 0;
                const next = off > height / 2 ? stepped(now.current, at, step) : undefined;
                if (!next) return 0;
                now.current = next;
                setMoved(next);
                return height;
              }}
              onDrop={(isCancelled) => {
                if (!isCancelled) place(placedBy(now.current));
                setMoved(undefined);
              }}
            />
          );
        })}
      </div>
      <PersonNameDialog who={renamed} onClose={() => setRenamed(undefined)} />
      <RemoveDialog who={removed} onClose={() => setRemoved(undefined)} />
    </PushedPage>
  );
}

function OwnRow({ onOpen }: { onOpen: () => void }) {
  const { ownName } = useTables();
  return <Pressable className="person" onClick={onOpen}><Text of="body-large" className="cut">{ownName}</Text></Pressable>;
}

function PersonRow({ id, node, onRename, onRemove, onStep, onDrop }: { id: Exclude<Owner, 'own'>; node: (node: HTMLElement | null) => void; isLast: boolean; onRename: () => void; onRemove: () => void; onStep: (step: 1 | -1, off: number) => number; onDrop: (isCancelled: boolean) => void }) {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { people } = useTables();
  const name = text(people.find((one) => one.id === id)?.name, locale);
  const { lifted, onPointerDown } = useLift({ onStep, onEnd: onDrop });
  const isPal = id === 'penPal';
  // A swipe takes a class table away, but only who is a pen pal can end that, on their page.
  const { row, drag } = useSwipe({ onLeft: isPal ? undefined : onRemove });
  const { handlers, spent } = useFinger({ drag: isPal ? undefined : drag });
  const words = useRef<HTMLSpanElement>(null);
  const settings = () => push('settings/pen-pal');
  return (
    <div ref={node} className="person-place" data-lifted={lifted === undefined ? undefined : ''} style={lifted === undefined ? undefined : { transform: `translateY(${lifted}px)` }}>
      {isPal ? null : <span className="person-under" aria-hidden="true"><Icon name={icon('Delete')} /></span>}
      <div ref={row} className="person-row">
        <Pressable
          className="person" aria-label={isPal ? `${name}, ${t('a11y_pen_pal_settings')}` : undefined} {...handlers}
          // On a pen pal's name it is the name that is changed, and beside it what they may see.
          onClick={(event) => { if (!spent.current) (isPal && event.clientX > words.current!.getBoundingClientRect().right + 8 ? settings : onRename)(); }}
        >
          <span ref={words}><Text of="body-large" className="cut">{name}</Text></span>
        </Pressable>
        {isPal ? <Pressable className="icon-button accent" aria-label={t('a11y_pen_pal_settings')} onClick={settings}><Icon name={icon('outlined/Info')} /></Pressable> : null}
        <span className="person-handle" onPointerDown={onPointerDown}><Icon name={icon('DragHandle')} /></span>
      </div>
    </div>
  );
}

const PAL = demo.penPal as unknown as { studentId: string; name: DemoText; assignments: { id: number; courseNo: string; title: DemoText; due: string; description: DemoText }[] };
const SHARED: readonly [Shared, string][] = [['classTable', k('pen_pal_switch_live')], ['clubs', k('pen_pal_switch_clubs')], ['assignments', k('pen_pal_switch_assignments')]];

/** What a pen pal may see of the student, and the end of it (PenPalSwitchesScreen.kt). */
export function PenPalPage() {
  const { t, locale } = useLocale();
  const { pop } = useNav();
  const { isTop } = usePlace();
  const { people, allowed, allow, removePerson } = useTables();
  const [isEnding, setEnding] = useState(false);
  const person = people.find(({ id }) => id === 'penPal');
  const name = useRef('');
  if (person) name.current = text(person.name, locale);
  // Nothing is left to show of one who is gone.
  useEffect(() => {
    if (!person && isTop) pop();
  }, [person, isTop]);
  return (
    <PushedPage title={name.current}>
      <div className="settings">
        <div className="pal"><Text of="title-large">{text(PAL.name, locale)}</Text><Text of="body-medium" className="faint">{PAL.studentId}</Text></div>
        <Title isLarge>{t('pen_pal_allow_section')}</Title>
        <Card className="unlined">{SHARED.map(([id, label]) => <ToggleRow key={id} label={t(label)} isOn={allowed[id]} onToggle={() => allow(id)} />)}</Card>
        <Gap high={16} />
        <Card><Pressable className="end-row" onClick={() => setEnding(true)}><Text of="body-medium">{t('pen_pal_end')}</Text></Pressable></Card>
        <Dialog
          isOpen={isEnding} title={t('pen_pal_end_confirm', name.current)} message={t('pen_pal_end_message')} dismiss={t('action_cancel')} onDismiss={() => setEnding(false)}
          confirm={{ label: t('action_remove'), isRisky: true, onConfirm: () => { setEnding(false); removePerson('penPal'); } }}
        />
      </div>
    </PushedPage>
  );
}
