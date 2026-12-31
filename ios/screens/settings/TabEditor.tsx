import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { FEATURES, type Feature } from '../../features';
import { useSwallowNextClick } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { SMOOTH, useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { prefersReducedMotion } from '../../lib/springs';
import { RemoveBadge } from '../../ui/controls';
import { BarButton } from '../../ui/bar';
import { Icon, iconHeight, sf, type Symbol } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useArrival } from './jump';
import './settings.css';

export const DEFAULT_TABS: Feature[] = ['home', 'classTable', 'schoolMail', 'library'];
const MOST_TABS = 4;
/** The app's AppFeature.pinnableFeatures. */
const PINNABLE: Feature[] = ['home', 'classTable', 'calendar', 'announcements', 'library', 'gpa', 'courseEvaluation', 'informationSystem', 'schoolMail', 'emptyClassroom', 'penPals'];
export const addable = (tabs: readonly Feature[]) => (tabs.length < MOST_TABS ? PINNABLE.filter((id) => !tabs.includes(id)) : []);

export function TabEditor() {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const { settings, set } = useSettings();
  const [tabs, setTabs] = useState<Feature[]>(settings.tabs);
  const [dragged, setDragged] = useState<Feature | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const swallow = useSwallowNextClick();
  const body = useRef<HTMLDivElement>(null);
  useListMotion(body, dragged ? 'dragging' : tabs.join());
  useArrival(body);

  /** The app lifts a tab as soon as the finger moves, and swaps places with whichever tab the finger is over. */
  const drag = (id: Feature, event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    // Chrome gives a finger near the remove button to the button, so a drag may start on it, though not by a tap's tremble.
    const slop = (event.target as Element).closest('button') ? 10 : 1;
    const { pointerId, clientX, clientY } = event;
    const box = event.currentTarget.getBoundingClientRect();
    const origin = strip.current!.getBoundingClientRect();
    let lifted = false;
    const place = (e: { clientX: number; clientY: number }) => {
      at.current = { x: box.left - origin.left + e.clientX - clientX, y: box.top - origin.top + e.clientY - clientY };
      if (copy.current) copy.current.style.translate = `${at.current.x}px ${at.current.y}px`;
    };
    const moved = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      place(e);
      if (!lifted) {
        if (Math.hypot(e.clientX - clientX, e.clientY - clientY) < slop) return;
        lifted = true;
        setDragged(id);
      }
      const over = [...strip.current!.querySelectorAll<HTMLElement>('[data-tab]')].find((node) => {
        const frame = node.getBoundingClientRect();
        return node.dataset.tab !== id && e.clientX >= frame.left && e.clientX <= frame.right && e.clientY >= frame.top && e.clientY <= frame.bottom;
      })?.dataset.tab as Feature | undefined;
      if (over) setTabs((all) => {
        const to = all.indexOf(over);
        const rest = all.filter((other) => other !== id);
        rest.splice(to, 0, id);
        return rest;
      });
    };
    const ended = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      removeEventListener('pointermove', moved);
      removeEventListener('pointerup', ended);
      removeEventListener('pointercancel', ended);
      if (lifted) {
        swallow(e);
        const ghost = copy.current?.cloneNode(true) as HTMLElement | undefined;
        if (ghost && !prefersReducedMotion()) {
          strip.current!.append(ghost);
          void ghost.animate([{ opacity: 1 }, { opacity: 0 }], { ...SMOOTH, fill: 'forwards' }).finished.finally(() => ghost.remove());
          strip.current!.querySelector(`[data-tab='${id}']`)?.animate([{ opacity: 0 }, { opacity: 1 }], SMOOTH);
        }
      }
      setDragged(null);
    };
    addEventListener('pointermove', moved);
    addEventListener('pointerup', ended);
    addEventListener('pointercancel', ended);
  };

  const more = addable(tabs);
  return (
    <Page
      title={t('tab_editor_title')}
      heading="center"
      leading={<BarButton label={t('action_cancel')} onClick={sheet.dismiss} />}
      trailing={
        <BarButton
          label={t('tab_editor_apply_action')}
          strong
          onClick={() => {
            // An empty bar is the first one again, as in the app.
            if (tabs.join() !== settings.tabs.join()) set('tabs', tabs.length ? tabs : DEFAULT_TABS);
            sheet.dismiss();
          }}
        />
      }
    >
      <div ref={body} className="tab-editor">
        <p className="caption settings-hint">{t('tab_editor_drag_reorder')}</p>
        <div ref={strip} className="card tab-strip" data-no-sheet-drag="">
          {tabs.map((id) => (
            <div key={id} data-item={id} data-tab={id} data-mark={t(FEATURES[id].title)} className="tab-preview" data-lifted={dragged === id ? '' : undefined} onPointerDown={(event) => drag(id, event)}>
              <TabIcon name={FEATURES[id].icon} size={20} /><TabLabel>{t(FEATURES[id].title)}</TabLabel>
              <RemoveBadge className="tab-remove" aria-label={t('action_remove')} onClick={() => setTabs((all) => all.filter((other) => other !== id))} />
            </div>
          ))}
          <div data-item="more" className="tab-preview tab-preview-more"><TabIcon name={FEATURES.more.icon} size={20} /><TabLabel>{t(FEATURES.more.title)}</TabLabel></div>
          {dragged ? (
            <div ref={copy} className="tab-preview tab-copy" style={{ translate: `${at.current.x}px ${at.current.y}px` }}>
              <TabIcon name={FEATURES[dragged].icon} size={20} /><TabLabel>{t(FEATURES[dragged].title)}</TabLabel>
            </div>
          ) : null}
        </div>
        {more.length ? <>
          <h2 data-item="title" className="headline tab-title">{t('tab_editor_section_available_tabs')}</h2>
          <div className="tab-grid">
            {more.map((id) => (
              <Pressable key={id} data-item={id} data-mark={t(FEATURES[id].title)} press="fade" className="card" onClick={() => setTabs((all) => [...all, id])}>
                <TabIcon name={FEATURES[id].icon} size={17} />
                <span className="one-line">{t(FEATURES[id].title)}</span>
                <Icon name={sf('plus.circle.fill')} size={17} />
              </Pressable>
            ))}
          </div>
        </> : null}
        <Pressable data-item="reset" data-mark={t('tab_editor_reset_default')} press="fade" className="tab-reset" onClick={() => setTabs(DEFAULT_TABS)}>{t('tab_editor_reset_default')}</Pressable>
      </div>
    </Page>
  );
}

const TabIcon = ({ name, size }: { name: Symbol; size: number }) => <span className="tab-icon" style={{ height: iconHeight(name, size) }}><Icon name={name} size={size} /></span>;

const TAB_WIDTH = 56;
/** iOS cuts a name that does not fit and centres what is left, which `text-overflow` does not. */
function TabLabel({ children }: { children: string }) {
  const node = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const label = node.current!;
    label.textContent = children;
    for (let end = children.length - 1; label.offsetWidth > TAB_WIDTH && end > 0; end -= 1) label.textContent = `${children.slice(0, end).trimEnd()}…`;
  }, [children]);
  return <span ref={node} className="caption-2">{children}</span>;
}
