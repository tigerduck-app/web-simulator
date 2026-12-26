import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FEATURES, type Feature } from '../../lib/features';
import { track, useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { moved, slotAt, TITLES, type Section } from './sections';
import { useHome } from './state';

const GAP = 12;

/** A section's title, which one of the student's own has from them. */
export function useSectionTitle() {
  const { t } = useLocale();
  return ({ kind, title }: Section) => title ?? t(TITLES[kind]);
}

/** A section of shortcuts (ShortcutGrid): cards in two columns, or the way to add the first. */
export function Shortcuts({ section, onAdd }: { section: Section; onAdd: () => void }) {
  const title = useSectionTitle();
  return (
    <section className="shortcuts">
      <Text of="title-medium" className="section-title">{title(section)}</Text>
      <ShortcutGrid section={section} onAdd={onAdd} />
    </section>
  );
}

export function ShortcutGrid({ section, isEditing, onAdd }: { section: Section; isEditing?: boolean; onAdd: () => void }) {
  const { t } = useLocale();
  const { setSections } = useHome();
  const [lifted, setLifted] = useState<{ feature: Feature; x: number; y: number }>();
  if (!section.shortcuts.length) {
    return (
      <Pressable className="text-button add-shortcuts" onClick={onAdd}>
        <Icon name={icon('Add')} size={18} />
        <Text of="label-large">{t('home_section_add_quick_features')}</Text>
      </Pressable>
    );
  }
  const change = (to: (shortcuts: readonly Feature[]) => readonly Feature[]) =>
    setSections((all) => all.map((one) => (one.id === section.id ? { ...one, shortcuts: to(one.shortcuts) } : one)));
  return (
    <div className="grid">
      {section.shortcuts.map((feature) => (
        <Card
          key={feature}
          feature={feature}
          isEditing={isEditing}
          lifted={lifted?.feature === feature ? lifted : undefined}
          onRemove={() => change((all) => all.filter((one) => one !== feature))}
          onDrag={(x, y) => setLifted({ feature, x, y })}
          onDrop={() => setLifted(undefined)}
          onMove={(from, to) => change((all) => moved(all, from, to))}
          count={section.shortcuts.length}
          index={section.shortcuts.indexOf(feature)}
        />
      ))}
    </div>
  );
}

function Card({ feature, isEditing, lifted, index, count, onRemove, onDrag, onDrop, onMove }: {
  feature: Feature; isEditing?: boolean; lifted?: { x: number; y: number }; index: number; count: number;
  onRemove: () => void; onDrag: (x: number, y: number) => void; onDrop: () => void; onMove: (from: number, to: number) => void;
}) {
  const { t } = useLocale();
  const name = t(FEATURES[feature].name);
  const card = useRef<HTMLDivElement>(null);
  /** Where it lies in the grid now, for the finger goes on while the cards change places under it. */
  const at = useRef(index);
  /** A browser takes a finger that goes up or down for a scroll, unless what it is on was there from its start to say otherwise. */
  const isHeld = useRef(false);
  useEffect(() => {
    const keep = (event: TouchEvent) => isHeld.current && event.cancelable && event.preventDefault();
    card.current?.addEventListener('touchmove', keep, { passive: false });
    return () => card.current?.removeEventListener('touchmove', keep);
  }, [isEditing]);
  const { openFeature } = useNav();
  const { handlers } = useFinger({
    onHold: (event) => {
      if (!('pointerId' in event)) return;
      const { offsetWidth, offsetHeight } = card.current!;
      const pitch = { x: offsetWidth + GAP, y: offsetHeight + GAP };
      let [takenX, takenY] = [0, 0];
      at.current = index;
      isHeld.current = true;
      onDrag(0, 0);
      const { pointerId, clientX, clientY, timeStamp } = event;
      track({ pointerId, clientX, clientY, timeStamp, currentTarget: card.current! }, {
        isHeld: true,
        onMove: (dx, dy) => {
          const from = at.current;
          const to = slotAt(from, count, dx - takenX, dy - takenY, pitch);
          if (to !== from) {
            onMove(from, to);
            at.current = to;
            takenX += ((to % 2) - (from % 2)) * pitch.x;
            takenY += (Math.floor(to / 2) - Math.floor(from / 2)) * pitch.y;
          }
          onDrag(dx - takenX, dy - takenY);
        },
        onEnd: () => {
          isHeld.current = false;
          onDrop();
        },
      });
    },
  });
  const face = (
    <>
      <Icon name={FEATURES[feature].icon} size={28} />
      <Text of="title-small" className="cut">{name}</Text>
    </>
  );
  if (!isEditing) return <Pressable className="shortcut" onClick={() => openFeature(feature)}>{face}</Pressable>;
  return (
    <div ref={card} className={`shortcut-place ${lifted ? 'lifted' : ''}`} style={lifted && { transform: `translate(${lifted.x}px, ${lifted.y}px)` } as CSSProperties} {...handlers}>
      <div className="shortcut">{face}</div>
      <Pressable className="shortcut-remove" aria-label={`${t('action_remove')} ${name}`} disabled={lifted !== undefined} onClick={onRemove}><span><Icon name={icon('Close')} size={16} /></span></Pressable>
      <Icon name={icon('DragHandle')} size={20} className="shortcut-handle" />
    </div>
  );
}
