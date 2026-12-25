import { useRef, useState, type PointerEvent, type RefObject } from 'react';
import { track } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { moved, type Section } from './sections';
import { ShortcutGrid, useSectionTitle } from './Shortcuts';
import { useHome } from './state';

const GAP = 16;

/** Home's sections while it is arranged (EditableSection): their outlines, each with a handle that moves it and a cross that takes it away. */
export function EditableSections({ page, onAdd }: { page: RefObject<HTMLElement | null>; onAdd: () => void }) {
  const { sections, setSections } = useHome();
  const [lifted, setLifted] = useState<{ id: string; y: number }>();
  const boxes = useRef(new Map<string, HTMLElement>());
  const order = useRef(sections);
  order.current = sections;

  const lift = (event: PointerEvent<HTMLElement>, id: string) => {
    if (event.button || !event.isPrimary) return;
    let taken = 0;
    track(event, {
      onStart: () => setLifted({ id, y: 0 }),
      onMove: (_, dy) => {
        const from = order.current.findIndex((one) => one.id === id);
        const y = dy - taken;
        const neighbor = order.current[from + Math.sign(y)];
        const step = neighbor ? boxes.current.get(neighbor.id)!.offsetHeight + GAP : Infinity;
        if (Math.abs(y) <= step / 2) return setLifted({ id, y });
        // Past half of its neighbor it takes that one's place, and stays under the finger. The page stays where it is.
        order.current = moved(order.current, from, from + Math.sign(y));
        const top = page.current!.scrollTop;
        setSections(order.current);
        requestAnimationFrame(() => void (page.current && (page.current.scrollTop = top)));
        taken += Math.sign(y) * step;
        setLifted({ id, y: dy - taken });
      },
      onEnd: () => setLifted(undefined),
    });
  };
  return sections.map((section) => (
    <EditableSection
      key={section.id}
      section={section}
      box={(node) => void (node ? boxes.current.set(section.id, node) : boxes.current.delete(section.id))}
      lifted={lifted?.id === section.id ? lifted.y : undefined}
      onLift={(event) => lift(event, section.id)}
      onRemove={() => setSections((all) => all.filter(({ id }) => id !== section.id))}
      onAdd={onAdd}
    />
  ));
}

function EditableSection({ section, box, lifted, onLift, onRemove, onAdd }: {
  section: Section; box: (node: HTMLElement | null) => void; lifted?: number; onLift: (event: PointerEvent<HTMLElement>) => void; onRemove: () => void; onAdd: () => void;
}) {
  const { t } = useLocale();
  const title = useSectionTitle()(section);
  return (
    <section ref={box} className={`editable ${lifted === undefined ? '' : 'lifted'}`} style={lifted === undefined ? undefined : { transform: `translateY(${lifted}px)` }}>
      <div className="editable-bar">
        <div className="drag-handle" role="img" aria-label={title} onPointerDown={onLift}>
          <span aria-hidden="true"><Icon name={icon('DragHandle')} size={16} /><Text of="label-small">{t('home_section_drag_hint')}</Text></span>
        </div>
        <Pressable className="section-remove" aria-label={`${t('action_remove')} ${title}`} onClick={onRemove}><span><Icon name={icon('Close')} size={18} /></span></Pressable>
      </div>
      <Text of="title-medium" className="section-title" hidden>{title}</Text>
      {section.kind === 'today' ? <><Outline rows={1} /><i className="outline-bar track-outline" /></>
        : section.kind === 'assignments' ? <><i className="outline-bar tabs-outline" /><Outline rows={3} /></>
          : <ShortcutGrid section={section} isEditing onAdd={onAdd} />}
    </section>
  );
}

/** The shape of a card of so many rows, each of two lines. */
const Outline = ({ rows }: { rows: number }) => (
  <div className="outline-card" aria-hidden="true">{Array.from({ length: rows }, (_, i) => <div key={i}><i className="outline-bar" /><i className="outline-bar" /></div>)}</div>
);
