import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { FEATURES, type Feature } from '../../features';
import { useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { SMOOTH, useListMotion } from '../../lib/listMotion';
import { prefersReducedMotion } from '../../lib/springs';
import { BarButton, BarButtons } from '../../ui/bar';
import { RemoveBadge, SectionHeader } from '../../ui/controls';
import { TextField } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { setText } from '../../ui/Lines';
import { List, Row, Section } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { LIST_ICONS, SECTION_TYPES, titleOf, useHomeLayout, WIDGETS, type HomeSection, type SectionType } from './layout';
import { useDragOnto } from './useDragOnto';
import './homeedit.css';

const BAR = 116;

/** The section at the top of what shows, the app's HomeScrollAnchor; none while the page is at its start. */
function sectionShown(page: Element): string | null {
  const line = page.getBoundingClientRect().top + BAR + 17;
  return [...page.querySelectorAll<HTMLElement>('[data-section]')].filter((node) => node.getBoundingClientRect().top <= line).at(-1)?.dataset.section ?? null;
}

/** Turns Home's editing on and off. The page that opens starts at the section the other one showed, and the two fade over each other. */
export function useHomeEdit() {
  const [editing, setEditing] = useState(false);
  const place = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const left = useRef<{ copy: HTMLElement; top: number } | null>(null);
  const turn = (on: boolean) => {
    place.current = root.current && sectionShown(root.current);
    const content = root.current?.querySelector<HTMLElement>('.page-content');
    left.current = content && !prefersReducedMotion() ? { copy: content.cloneNode(true) as HTMLElement, top: content.getBoundingClientRect().top } : null;
    setEditing(on);
  };
  useLayoutEffect(() => {
    const target = root.current?.querySelector<HTMLElement>(`[data-section="${place.current}"]`);
    // The first section starts the page, which stays at its top.
    if (target?.previousElementSibling?.matches('[data-section]')) root.current!.scrollTop += target.getBoundingClientRect().top - root.current!.getBoundingClientRect().top - BAR;
    place.current = null;
    if (!left.current) return;
    const [page, { copy, top }] = [root.current!, left.current];
    left.current = null;
    page.querySelector('.page-content')!.animate([{ opacity: 0 }, { opacity: 1 }], SMOOTH);
    copy.inert = true;
    copy.setAttribute('aria-hidden', 'true');
    Object.assign(copy.style, { position: 'absolute', left: '0', right: '0', top: `${top - page.getBoundingClientRect().top + page.scrollTop}px` });
    page.append(copy);
    copy.animate([{ opacity: 1 }, { opacity: 0 }], { ...SMOOTH, fill: 'forwards' }).finished.finally(() => copy.remove());
  }, [editing]);
  return { editing, turn, root };
}

/** The shortcuts of a section, which open their features. */
export function Shortcuts({ section }: { section: HomeSection }) {
  const { t } = useLocale();
  const nav = useNav();
  return (
    <div className="more-grid home-widgets">
      {section.widgets.map((id) => (
        <Pressable key={id} press="card" className="more-card card" onClick={() => nav.push(FEATURES[id].page())}><Widget id={id} /></Pressable>
      ))}
    </div>
  );
  function Widget({ id }: { id: Feature }) {
    return <><span className="more-icon"><Icon name={FEATURES[id].icon} size={22} /></span><span className="headline one-line">{t(FEATURES[id].title)}</span></>;
  }
}

/** The app's HomeEditPage: each section as an outline to drag, with a button that removes it. */
export function HomeEditPage({ title, hidesBack, sections, root, onDone }: { title: string; hidesBack?: boolean; sections: HomeSection[]; root: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const { t } = useLocale();
  const { sheet } = useOverlays();
  const { move, remove, moveShortcut, removeShortcut } = useHomeLayout();
  const list = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  useListMotion(list, sections.map(({ id }) => id).join());
  const { lifted, onPointerDown } = useDragOnto(preview, (kind, id, over) => (kind === 'section' ? move(id, over) : moveShortcut(kind, id as Feature, over as Feature)));

  // Leaving Home by another tab ends editing, as Done does.
  const done = useLatest(onDone);
  useEffect(() => {
    const tab = list.current!.closest('.tab-page');
    if (!tab) return;
    const watch = new MutationObserver(() => tab.hasAttribute('inert') && done.current());
    watch.observe(tab, { attributeFilter: ['inert'] });
    return () => watch.disconnect();
  }, []);

  /** What VoiceOver's actions do in the app: one place up or down. */
  const step = (event: KeyboardEvent, ids: string[], id: string, to: (over: string) => void) => {
    const over = ids[ids.indexOf(id) + ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[event.key] ?? NaN)];
    if (!over) return;
    event.preventDefault();
    to(over);
  };
  const shown = lifted && (lifted.kind === 'section' ? sections.find(({ id }) => id === lifted.id) : FEATURES[lifted.id as Feature]);

  return (
    <Page
      title={title}
      hidesBack={hidesBack}
      scrollRef={root}
      className="home-edit"
      trailing={
        <BarButtons items={[
          { label: t('home_add_section_title'), icon: sf('plus', 'medium', 'large'), onClick: () => sheet(<AddSection />, { detents: ['medium'] }) },
          { label: t('action_done'), onClick: onDone },
        ]} />
      }
      overlay={shown ? (
        <div ref={preview} className="home-lifted" aria-hidden="true">
          <Icon name={'type' in shown ? SECTION_TYPES[shown.type].icon : shown.icon} size={20} />
          <span className="headline one-line">{'type' in shown ? titleOf(shown, t) : t(shown.title)}</span>
        </div>
      ) : null}
    >
      <div ref={list} className="home-outlines" onPointerDown={onPointerDown}>
        {sections.map((section) => {
          const name = titleOf(section, t);
          return (
            <div key={section.id} data-section={section.id} data-item={section.id} data-drag="section" data-id={section.id} className="home-outline" data-lifted={lifted?.id === section.id ? '' : undefined}>
              <div className="home-handle" tabIndex={0} role="group" aria-label={name} onKeyDown={(event) => step(event, sections.map(({ id }) => id), section.id, (over) => move(section.id, over))}>
                <Icon name={sf('line.3.horizontal', 'bold')} size={12} /><span className="caption-2">{setText(t('home_section_drag_hint'))}</span>
              </div>
              <SectionHeader title={name} />
              {section.type === 'todayCourses' ? <div className="home-shapes" aria-hidden="true"><Card /><i className="home-track" /></div>
                : section.type === 'upcomingAssignments' ? <div className="home-shapes" aria-hidden="true"><i className="home-picker" /><Card /><Card /><Card /></div>
                  : <EditedShortcuts section={section} lifted={lifted?.kind === section.id ? lifted.id : null} step={step} onMove={(id, over) => moveShortcut(section.id, id, over)} onRemove={(id) => removeShortcut(section.id, id)} />}
              <Remove name={name} onClick={() => remove(section.id)} />
            </div>
          );
        })}
      </div>
    </Page>
  );
}

const Card = () => <span className="card"><i /><i /></span>;

function Remove({ name, onClick }: { name: string; onClick: () => void }) {
  const { t } = useLocale();
  return <RemoveBadge className="home-remove" aria-label={t('action_remove')} aria-description={name} onClick={onClick} />;
}

function EditedShortcuts({ section, lifted, step, onMove, onRemove }: {
  section: HomeSection;
  lifted: string | null;
  step: (event: KeyboardEvent, ids: string[], id: string, to: (over: string) => void) => void;
  onMove: (id: Feature, over: Feature) => void;
  onRemove: (id: Feature) => void;
}) {
  const { t } = useLocale();
  const grid = useRef<HTMLDivElement>(null);
  useListMotion(grid, section.widgets.join(), 'data-widget');
  return (
    <div ref={grid} className="more-grid home-widgets">
      {section.widgets.map((id) => (
        <div key={id} data-widget={id} data-drag={section.id} data-id={id} className="home-widget" data-lifted={lifted === id ? '' : undefined}>
          <div className="more-card card" role="group" tabIndex={0} aria-label={t(FEATURES[id].title)} onKeyDown={(event) => step(event, section.widgets, id, (over) => onMove(id, over as Feature))}>
            <span className="more-icon"><Icon name={FEATURES[id].icon} size={22} /></span><span className="headline one-line">{t(FEATURES[id].title)}</span>
          </div>
          <Remove name={t(FEATURES[id].title)} onClick={() => onRemove(id)} />
        </div>
      ))}
    </div>
  );
}

const BUILT_IN: SectionType[] = ['todayCourses', 'upcomingAssignments', 'quickWidgets'];

/** The app's AddSectionSheet. */
function AddSection() {
  const { t, locale } = useLocale();
  const sheet = useSheet()!;
  const { sections, add, addShortcut } = useHomeLayout();
  const [name, setName] = useState('');
  const missing = BUILT_IN.filter((type) => sections.every((section) => section.type !== type));
  const shortcuts = WIDGETS.filter((id) => sections.every(({ widgets }) => !widgets.includes(id)));
  const then = (change: () => void) => () => {
    change();
    sheet.dismiss();
  };
  return (
    <Page title={t('home_add_section_title')} heading="center" className="glass-sheet" leading={<BarButton label={t('action_cancel')} onClick={sheet.dismiss} />}>
      <List>
        {missing.length ? (
          <Section header={t('home_builtin_sections')}>
            {missing.map((type) => <Row key={type} icon={LIST_ICONS[type]} title={t(SECTION_TYPES[type].title)} tint="accent" onClick={then(() => add(type))} />)}
          </Section>
        ) : null}
        <Section header={t('home_custom_section')}>
          <Row>
            <TextField value={name} onChange={setName} placeholder={t('home_section_name')} aria-label={t('home_section_name')} />
            {/* iOS names the symbol. */}
            <Pressable className="home-add touch-area" aria-label={locale === 'zh' ? '加號' : 'Add'} disabled={!name} onClick={then(() => add('custom', name))}><Icon name={sf('plus.circle.fill')} size={17} /></Pressable>
          </Row>
        </Section>
        <Section header={t('home_section_add_quick_features')}>
          {shortcuts.length
            ? shortcuts.map((id) => <Row key={id} icon={LIST_ICONS[id]} title={t(FEATURES[id].title)} tint="accent" onClick={then(() => addShortcut(id))} />)
            : <Row><span className="secondary">{t('home_section_all_widgets_added')}</span></Row>}
        </Section>
      </List>
    </Page>
  );
}
