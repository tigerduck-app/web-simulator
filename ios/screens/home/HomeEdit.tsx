import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { FEATURES, type Feature } from '../../features';
import { useArrange } from '../../lib/arrange';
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
import './homeedit.css';

const BAR = 116;

/** The section at the top of what shows, the app's HomeScrollAnchor; none while that is the first, which starts the page. */
function sectionShown(page: Element): string | null {
  const line = page.getBoundingClientRect().top + BAR + 17;
  return [...page.querySelectorAll<HTMLElement>('[data-section]')].slice(1).filter((node) => node.getBoundingClientRect().top <= line).at(-1)?.dataset.section ?? null;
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
    // A page stays at its top for its own first section, too.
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

/** What a shortcut shows of its feature. */
function Widget({ id }: { id: Feature }) {
  const { t } = useLocale();
  return <><span className="more-icon"><Icon name={FEATURES[id].icon} size={22} /></span><span className="headline one-line">{t(FEATURES[id].title)}</span></>;
}

/** The shortcuts of a section, which open their features. */
export function Shortcuts({ section }: { section: HomeSection }) {
  const nav = useNav();
  return (
    <div className="more-grid home-widgets">
      {section.widgets.map((id) => (
        <Pressable key={id} press="card" className="more-card card" onClick={() => nav.push(FEATURES[id].page())}><Widget id={id} /></Pressable>
      ))}
    </div>
  );
}

/** The app's HomeEditPage: each section as an outline to drag, with a button that removes it. */
export function HomeEditPage({ title, hidesBack, sections, root, onDone }: { title: string; hidesBack?: boolean; sections: HomeSection[]; root: RefObject<HTMLDivElement | null>; onDone: () => void }) {
  const { t } = useLocale();
  const { sheet } = useOverlays();
  const { move, remove, moveShortcut, removeShortcut } = useHomeLayout();
  const { area, item, handle, finish } = useArrange('column', sections.map(({ id }) => id), (id, to, held) => {
    if (held) still();
    move(id, to);
  });
  const still = useListMotion(area, sections.map(({ id, widgets }) => [id, ...widgets]).join());

  // Leaving Home by another tab ends editing, as Done does.
  const done = useLatest(onDone);
  useEffect(() => {
    const tab = area.current!.closest('.tab-page');
    if (!tab) return;
    const watch = new MutationObserver(() => tab.hasAttribute('inert') && done.current());
    watch.observe(tab, { attributeFilter: ['inert'] });
    return () => watch.disconnect();
  }, []);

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
    >
      <div ref={area} className="home-outlines">
        {sections.map((section) => {
          const name = titleOf(section, t);
          return (
            <div key={section.id} data-section={section.id} className="home-outline" {...item(section.id)} {...handle(section.id)}>
              <div className="home-handle" tabIndex={0} role="group" aria-label={name}>
                <Icon name={sf('line.3.horizontal', 'bold')} size={12} /><span className="caption-2">{setText(t('home_section_drag_hint'))}</span>
              </div>
              <SectionHeader title={name} />
              {section.type === 'todayCourses' ? <div className="home-shapes" aria-hidden="true"><Card /><i className="home-track" /></div>
                : section.type === 'upcomingAssignments' ? <div className="home-shapes" aria-hidden="true"><i className="home-picker" /><Card /><Card /><Card /></div>
                  : <EditedShortcuts section={section} onMove={(id, to, held) => {
                    if (held) still();
                    moveShortcut(section.id, id, to);
                  }} onRemove={(id) => removeShortcut(section.id, id)} />}
              <Remove name={name} onClick={() => { finish(); remove(section.id); }} />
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

function EditedShortcuts({ section, onMove, onRemove }: { section: HomeSection; onMove: (id: Feature, to: Feature, held: boolean) => void; onRemove: (id: Feature) => void }) {
  const { t } = useLocale();
  const { area, item, handle, finish } = useArrange('grid', section.widgets, (id, to, held) => onMove(id as Feature, to as Feature, held));
  return (
    <div ref={area} className="more-grid home-widgets">
      {section.widgets.map((id) => (
        <div key={id} className="home-widget" {...item(id)}>
          <div className="more-card card" role="group" tabIndex={0} aria-label={t(FEATURES[id].title)} {...handle(id)}>
            <Widget id={id} />
          </div>
          <Remove name={t(FEATURES[id].title)} onClick={() => { finish(); onRemove(id); }} />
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
