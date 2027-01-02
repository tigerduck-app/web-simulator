import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { FEATURES, type Feature } from '../../features';
import { useArrange, type Lifted } from '../../lib/arrange';
import { useLocale } from '../../lib/i18n';
import { useLatest } from '../../lib/latest';
import { SNAPPY, useListMotion } from '../../lib/listMotion';
import { useSettings } from '../../lib/settings';
import { onto, type Way } from '../../lib/slots';
import { RemoveBadge } from '../../ui/controls';
import { BarButton, EditorCancel } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Shrunk } from '../../ui/Shrunk';
import { useArrival } from './jump';
import './settings.css';

export const DEFAULT_TABS: Feature[] = ['home', 'classTable', 'schoolMail', 'library'];
const MOST_TABS = 4;
const HOLD_MS = 150;
/** So far beside the row a finger still counts as over it. */
const BESIDE = 16;
/** Where the middle of the first tab is in the row, and how far the next one is from it. */
const [FIRST, NEXT] = [44, 68];
/** The app's AppFeature.pinnableFeatures. */
const PINNABLE: Feature[] = ['home', 'classTable', 'calendar', 'announcements', 'library', 'gpa', 'courseEvaluation', 'informationSystem', 'schoolMail', 'emptyClassroom', 'penPals'];
export const addable = (tabs: readonly Feature[]) => PINNABLE.filter((id) => !tabs.includes(id));

/** Of a drag the page is drawn anew only when an item is lifted or let go and when it leaves the row or comes back. */
const same = (was: Lifted | null, now: Lifted | null) => (was?.isLeaving === now?.isLeaving ? was : now);
const moves = (places: number) => (places ? { transform: `translateX(${places * NEXT}px)` } : undefined);
const on = (is: boolean) => (is ? '' : undefined);

export function TabEditor() {
  const { t } = useLocale();
  const sheet = useSheet()!;
  const { settings, set } = useSettings();
  const [opened] = useState<Feature[]>(settings.tabs);
  const [tabs, setTabs] = useState(opened);
  const [tab, setTab] = useState<Lifted | null>(null);
  const [card, setCard] = useState<Lifted | null>(null);
  /** The place that the row opens under a held card. */
  const [gap, setGap] = useState<number | null>(null);
  const latest = useLatest({ tabs, gap });
  const body = useRef<HTMLDivElement>(null);
  const listed = addable(tab?.isLeaving ? tabs.filter((id) => id !== tab.id) : tabs);
  const isFull = tabs.length >= MOST_TABS;
  const changed = tabs.join() !== opened.join();

  const strip = (): DOMRect => row.area.current!.getBoundingClientRect();
  const gapUnder = ({ x, y }: Way): number | null => {
    const { left, right, top, bottom } = strip();
    const { tabs, gap } = latest.current;
    if (tabs.length >= MOST_TABS || x < left || x > right || y < top - BESIDE || y > bottom + BESIDE) return null;
    return tabs.filter((_, i) => left + FIRST + NEXT * (gap !== null && i >= gap ? i + 1 : i) < x).length;
  };
  /** Its card in the list, which is there, unseen, as long as the tab is out of the row. */
  const cardOf = (id: string): HTMLElement | null | undefined => list.area.current?.querySelector(`[data-item='${id}']`);

  const row = useArrange('grid', tabs, (id, to, held) => {
    if (held) still();
    setTabs((all) => onto(all, id as Feature, to as Feature));
  }, HOLD_MS, {
    leavesBelow: () => strip().bottom + BESIDE,
    onFollow: (lifted) => setTab((was) => same(was, lifted)),
    elsewhere: ({ id, isLeaving }) => {
      if (!isLeaving) return;
      const box = cardOf(id)?.getBoundingClientRect();
      return {
        middle: box && { x: box.left + box.width / 2, y: box.top + box.height / 2 },
        take: () => {
          still();
          setTabs((all) => all.filter((other) => other !== id));
        },
      };
    },
  });
  const list = useArrange('column', listed, () => {}, undefined, {
    alone: true,
    onFollow: (lifted) => {
      setCard((was) => same(was, lifted));
      setGap(lifted && gapUnder(lifted.finger));
    },
    elsewhere: ({ id, finger }) => {
      const at = gapUnder(finger);
      if (at === null) return;
      const { left, top, height } = strip();
      return {
        middle: { x: left + FIRST + NEXT * at, y: top + height / 2 },
        take: () => {
          still();
          // It is in the row now: nothing of it fades out of the list.
          cardOf(id)?.style.setProperty('visibility', 'hidden');
          setTabs((all) => all.toSpliced(at, 0, id as Feature));
        },
      };
    },
  });
  const still = useListMotion(row.area, tabs.join());
  useListMotion(body, listed.join(), 'data-place');
  useArrival(body);
  const finish = () => {
    row.finish();
    list.finish();
  };
  const change = (to: (all: Feature[]) => Feature[]) => {
    finish();
    setTabs(to);
  };

  return (
    <Page
      title={t('tab_editor_title')}
      heading="center"
      leading={<EditorCancel changed={changed} close={sheet.dismiss} />}
      trailing={
        <BarButton
          label={t('tab_editor_apply_action')}
          strong
          disabled={!changed || !tabs.length}
          onClick={() => {
            finish();
            if (!latest.current.tabs.length) return;
            set('tabs', latest.current.tabs);
            sheet.dismiss();
          }}
        />
      }
    >
      <div ref={body} className="tab-editor" style={{ '--snappy': SNAPPY.easing } as CSSProperties}>
        <p className="caption settings-hint">{t('tab_editor_drag_reorder')}</p>
        <div ref={row.area} className="card tab-strip" data-sideways="" data-lifted={on(!!tab || !!card)}>
          {tabs.map((id, i) => (
            <div key={id} data-mark={t(FEATURES[id].title)} className="tab-preview" data-turned={on(tab?.id === id && tab.isLeaving)} style={moves(gap !== null && i >= gap ? 1 : 0)} {...row.item(id)}>
              {/* The remove button lies beside it, not in it: Chrome gives a finger near a button to that one rather than to what it lies in. */}
              <div className="tab-label" role="group" tabIndex={0} aria-label={t(FEATURES[id].title)} {...row.handle(id)}><Label id={id} /></div>
              {tab?.id === id ? <Other grab={tab.grab}><div className="card tab-card"><Card id={id} /></div></Other> : null}
              <RemoveBadge className="tab-remove" aria-label={t('action_remove')} onClick={() => change((all) => all.filter((other) => other !== id))} />
            </div>
          ))}
          <div data-item="more" className="tab-preview tab-preview-more" style={moves((gap === null ? 0 : 1) - (tab?.isLeaving ? 1 : 0))}><div className="tab-label"><Label id="more" /></div></div>
        </div>
        <h2 data-place="title" className="headline tab-title">{t('tab_editor_section_available_tabs')}</h2>
        <div ref={list.area} className="tab-grid">
          {listed.map((id) => (
            <div key={id} data-place={id} className="tab-slot" data-turned={on(card?.id === id && gap !== null)} style={{ visibility: tabs.includes(id) ? 'hidden' : undefined }} {...list.item(id)}>
              <Pressable
                press="none"
                near
                disabled={isFull}
                aria-label={t(FEATURES[id].title)}
                data-mark={t(FEATURES[id].title)}
                className="card tab-card"
                onClick={() => change((all) => (all.length < MOST_TABS && !all.includes(id) ? [...all, id] : all))}
                {...(isFull ? undefined : list.handle(id))}
              >
                <Card id={id} />
              </Pressable>
              {card?.id === id ? <Other grab={card.grab}><div className="tab-label"><Label id={id} /></div></Other> : null}
            </div>
          ))}
        </div>
        <Pressable data-place="reset" data-mark={t('tab_editor_reset_default')} press="fade" className="tab-reset" onClick={() => change(() => DEFAULT_TABS)}>{t('tab_editor_reset_default')}</Pressable>
      </div>
    </Page>
  );
}

function Label({ id }: { id: Feature }) {
  const { t } = useLocale();
  return <><span className="tab-icon"><Icon name={FEATURES[id].icon} size={20} /></span><Shrunk className="caption-2">{t(FEATURES[id].title)}</Shrunk></>;
}

function Card({ id }: { id: Feature }) {
  const { t } = useLocale();
  return <><span className="tab-icon"><Icon name={FEATURES[id].icon} size={17} /></span><Shrunk className="body">{t(FEATURES[id].title)}</Shrunk><Icon name={sf('plus.circle.fill')} size={17} /></>;
}

/** What a held tab turns into out of the row, and a held card over it, with its middle under the finger. */
const Other = ({ grab, children }: { grab: Way; children: ReactNode }) => <div className="tab-other" aria-hidden="true" style={{ left: `calc(50% + ${grab.x}px)`, top: `calc(50% + ${grab.y}px)` }}>{children}</div>;
