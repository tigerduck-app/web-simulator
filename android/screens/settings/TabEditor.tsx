import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { FEATURES, TABS, type Feature } from '../../lib/features';
import { follow } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { isInstant, run } from '../../lib/motion';
import { usePrefs } from '../../lib/prefs';
import { icon, Icon } from '../../ui/Icon';
import { PushedPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Title } from '../../ui/settings';
import { spanOf, Text } from '../../ui/Text';
import { available, canDrop, drop, MOST, tap, targetAt, type Target } from './tabs';

const SLOP = 8;
/** What the finger has, how large it was where it lay, and where on it the finger is. */
interface Lift {
  feature: Feature;
  fromBar: boolean;
  width: number;
  height: number;
  grabX: number;
  grabY: number;
}
const sameTarget = (a?: Target, b?: Target) => a === b || (typeof a === 'object' && typeof b === 'object' && a.tab === b.tab);

/** What the bar at the foot has (TabBarEditor). A feature goes there by a drag or by a tap on it and on its place; the page draws the bar itself. */
export function TabEditor() {
  const { t, locale } = useLocale();
  const { prefs: { tabs }, set } = usePrefs();
  const [picked, setPicked] = useState<Feature>();
  const [lift, setLift] = useState<Lift>();
  const [target, setTarget] = useState<Target>();
  const [isRefused, setRefused] = useState(false);
  const [isShowing, setShowing] = useState(false);
  const page = useRef<HTMLDivElement>(null);
  const ghost = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<Feature | 'slot', HTMLElement>());
  const at = useRef({ x: 0, y: 0 });
  const letGo = useRef(() => {});
  const stop = useRef(() => {});
  useEffect(() => () => {
    letGo.current();
    stop.current();
  }, []);

  /** What would be on the bar were the finger to lift now. */
  const shown = lift && target && target !== 'grid' ? drop(tabs, lift.feature, target) : tabs;
  const change = (next: readonly Feature[]) => {
    setPicked(undefined);
    if (next !== tabs) set({ tabs: next });
  };
  const place = (x: number, y: number) => {
    at.current = { x, y };
    if (ghost.current) ghost.current.style.transform = `translate(${x}px, ${y}px)`;
  };
  // It is drawn where the finger is from its first frame on.
  useLayoutEffect(() => {
    if (lift) place(at.current.x, at.current.y);
  }, [lift]);

  const hold = (feature: Feature, fromBar: boolean) => (event: PointerEvent<HTMLElement>) => {
    if (event.button || !event.isPrimary || lift) return;
    const element = event.currentTarget;
    const phone = page.current!.getBoundingClientRect();
    const scale = page.current!.offsetWidth / phone.width;
    const box = element.getBoundingClientRect();
    const from = { x: event.clientX, y: event.clientY };
    const local = (x: number, y: number) => ({ x: (x - phone.left) * scale, y: (y - phone.top) * scale });
    const one: Lift = { feature, fromBar, width: box.width * scale, height: box.height * scale, grabX: (from.x - box.left) * scale, grabY: (from.y - box.top) * scale };
    let isUp = false;
    let over: Target | undefined;
    /** The places as they were when the drag began: what it moves aside does not count. */
    let places: { target: Target; left: number; top: number; right: number; bottom: number }[] = [];
    const settle = () => {
      setTarget(undefined);
      setRefused(false);
    };
    letGo.current();
    letGo.current = follow(event.pointerId, element, {
      onMove: ({ clientX, clientY }) => {
        if (!isUp) {
          if (Math.hypot(clientX - from.x, clientY - from.y) <= SLOP) return;
          isUp = true;
          element.setPointerCapture(event.pointerId);
          places = [...cells.current].map(([id, cell]) => {
            const { left, top, right, bottom } = cell.getBoundingClientRect();
            const [start, end] = [local(left, top), local(right, bottom)];
            return { target: id === 'slot' ? 'slot' : { tab: id }, left: start.x, top: start.y, right: end.x, bottom: end.y };
          });
          setPicked(undefined);
          stop.current();
          at.current = local(clientX, clientY);
          setLift(one);
        }
        const now = local(clientX, clientY);
        place(now.x, now.y);
        const under = targetAt(now, places);
        const next = under && canDrop(tabs, feature, under) ? under : undefined;
        setRefused(fromBar && under === 'grid' && !next);
        if (!sameTarget(next, over)) setTarget(next);
        over = next;
      },
      onEnd: (_, isCancelled) => {
        if (!isUp) return;
        // The click that follows picks nothing.
        const spend = (click: Event) => click.stopPropagation();
        element.addEventListener('click', spend, { capture: true, once: true });
        setTimeout(() => element.removeEventListener('click', spend, { capture: true }), 0);
        settle();
        if (over && !isCancelled) {
          setLift(undefined);
          return change(drop(tabs, feature, over));
        }
        // Back to where it came from.
        const [{ x, y }, home] = [at.current, local(from.x, from.y)];
        stop.current = run(0, 1, (share) => place(x + (home.x - x) * share, y + (home.y - y) * share), { ms: 200, onEnd: () => setLift(undefined) });
      },
    });
  };
  const press = (feature: Feature) => {
    const [next, chosen] = tap(tabs, picked, feature);
    if (next !== tabs) change(next);
    else setPicked(chosen);
  };
  const names = (feature: Feature) => t(FEATURES[feature].short);
  const isAway = (feature: Feature) => lift?.feature === feature;
  return (
    <div ref={page} className="tab-editor">
      <PushedPage
        title={t('tab_editor_title')}
        actions={<Pressable className="text-button" onClick={() => change(TABS)}><Text of="label-large">{t('tab_editor_reset_default')}</Text></Pressable>}
      >
        <div className={`tab-editor-page ${target === 'grid' ? 'takes' : ''}`}>
          <div className="how-to">
            <div><Icon name={icon('outlined/TouchApp')} size={22} /><Paragraph of="body-medium">{t('tab_editor_how_to')}</Paragraph></div>
            {isInstant() ? null : <Pressable className="text-button" onClick={() => setShowing(true)}><Icon name={icon('outlined/PlayCircle')} size={18} /><Text of="label-large">{t('tab_editor_show_example')}</Text></Pressable>}
          </div>
          <Title>{t('tab_editor_section_available_tabs')}</Title>
          <div className="tiles">
            {available(tabs).map((feature) => (
              <Pressable key={feature} className="tile" aria-pressed={picked === feature} data-feature={feature} data-away={isAway(feature) || shown.includes(feature) ? '' : undefined} onPointerDown={hold(feature, false)} onClick={() => press(feature)}><Face feature={feature} name={names(feature)} /></Pressable>
            ))}
          </div>
          <Text of="label-small" className="tab-editor-note faint lines">{t('tab_editor_max_items_note', MOST + 1)}</Text>
          {isRefused ? <div className="refusal" role="status"><Icon name={icon('outlined/Block')} size={18} /><Text of="label-large">{t('tab_editor_min_one_tab')}</Text></div> : null}
        </div>
      </PushedPage>
      <div className="tab-editor-bar">
        <Title>{t('tab_editor_section_current_tabs')}</Title>
        <Arrow from={24 + spanOf('title-medium', t('tab_editor_section_current_tabs'))} high={locale === 'zh' ? 14.33 : 16} />
        <div className="tabs" role="tablist">
          {shown.map((feature) => (
            <Place key={feature} id={feature} cells={cells.current} isChosen={picked === feature || (isAway(feature) && target !== undefined)}>
              <Pressable className="tab" role="tab" aria-selected={picked === feature} data-away={isAway(feature) ? '' : undefined} onPointerDown={hold(feature, true)} onClick={() => press(feature)}>
                <span className="tab-icon"><Icon name={FEATURES[feature].icon} /></span><Text of="tab-label">{names(feature)}</Text>
              </Pressable>
              {picked === feature && canDrop(tabs, feature, 'grid') ? <Pressable className="tab-remove" aria-label={t('action_remove')} onClick={() => change(drop(tabs, feature, 'grid'))}><Icon name={icon('Remove')} size={14} /></Pressable> : null}
            </Place>
          ))}
          {shown.length < MOST ? <Place id="slot" cells={cells.current} isChosen={picked !== undefined}><Pressable className="tab" onClick={() => picked && change(drop(tabs, picked, 'slot'))}><span className="tab-icon"><Icon name={icon('Add')} /></span><Text of="tab-label">{t('action_add')}</Text></Pressable></Place> : null}
          <div className="tab-place locked"><Frame /><div className="tab" role="tab" aria-disabled="true" aria-description={t('tab_editor_locked')}><span className="tab-icon"><Icon name={icon('MoreHoriz')} /><i><Icon name={icon('Lock')} size={10} /></i></span><Text of="tab-label">{t('feature_more_short')}</Text></div></div>
        </div>
      </div>
      {lift ? <Ghost node={ghost} lift={lift} isDocked={target !== undefined && target !== 'grid'} mark={isRefused ? 'refused' : target === 'grid' ? 'removes' : undefined} name={names(lift.feature)} /> : null}
      {isShowing ? <Example page={page} tabs={tabs} feature={available(tabs)[0]} cells={cells.current} name={names} onEnd={() => setShowing(false)} /> : null}
    </div>
  );
}

/** A long name is written smaller, by halves of a point down to three quarters, before it is cut. */
function Face({ feature, name }: { feature: Feature; name: string }) {
  const wide = spanOf('label-medium', name);
  const size = Math.max(10.5, Math.min(14, Math.floor((14 * 73) / wide * 2) / 2));
  if (size === 10.5) return <><Icon name={FEATURES[feature].icon} size={28} /><Text of="label-tile" className="cut">{name}</Text></>;
  return <><Icon name={FEATURES[feature].icon} size={28} /><span className="tile-name" style={{ zoom: size / 14 }}><Text of="label-medium" className="cut">{name}</Text></span></>;
}

/** A place on the bar, in the dashes of what can be moved. */
function Place({ id, cells, isChosen, children }: { id: Feature | 'slot'; cells: Map<Feature | 'slot', HTMLElement>; isChosen: boolean; children: ReactNode }) {
  const cell = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    cells.set(id, cell.current!);
    return () => void cells.delete(id);
  }, [id]);
  return <div ref={cell} className={`tab-place ${isChosen ? 'chosen' : ''}`}><Frame />{children}</div>;
}

const Frame = () => <svg className="tab-frame" aria-hidden="true"><path d="M0 54V16A16 16 0 0 1 16 0H54A16 16 0 0 1 70 16V54A16 16 0 0 1 54 70H16A16 16 0 0 1 0 54Z" /></svg>;

/** What is lifted, under the finger as it lay there, and over the bar as it would be on it. */
function Ghost({ node, lift: { feature, fromBar, width, height, grabX, grabY }, isDocked, mark, name }: { node: React.Ref<HTMLDivElement>; lift: Lift; isDocked: boolean; mark?: 'refused' | 'removes'; name: string }) {
  return (
    <div ref={node} className="ghost">
      <div className={`${fromBar || isDocked ? 'docked' : ''} ${mark === 'refused' ? 'shakes' : ''}`} style={isDocked && !fromBar ? { left: -38, top: -88, width: 76, height: 80 } : { left: -grabX, top: -grabY, width, height }}>
        {fromBar || isDocked ? <><span className="tab-icon"><Icon name={FEATURES[feature].icon} /></span><Text of="tab-label">{name}</Text></> : <Face feature={feature} name={name} />}
        {mark ? <span className="ghost-mark"><Icon name={mark === 'refused' ? icon('Block') : icon('RemoveCircle')} size={20} /></span> : null}
      </div>
    </div>
  );
}

/** The line from the title to the bar, which draws itself as the page opens. */
/** From behind the words, which end at `from`, down to the bar. */
function Arrow({ from, high }: { from: number; high: number }) {
  return <svg className="tabs-arrow" width="412" height="54" aria-hidden="true"><path pathLength="1" d={`M${from} ${high}Q206 ${high} 206 52`} /><path className="head" d="M200 44.8L206 52L212 44.8" /></svg>;
}

const WAIT = { hold: 250, there: 1000, rest: 600, back: 900, fade: 250 };
/** Shows how it is done (TabEditorExample): the first feature goes to the middle of the bar and back. A touch anywhere ends it. */
function Example({ page, tabs, feature, cells, name, onEnd }: { page: React.RefObject<HTMLDivElement | null>; tabs: readonly Feature[]; feature?: Feature; cells: Map<Feature | 'slot', HTMLElement>; name: (feature: Feature) => string; onEnd: () => void }) {
  const node = useRef<HTMLDivElement>(null);
  const [isDocked, setDocked] = useState(false);
  const [box, setBox] = useState<Lift>();
  const latest = useRef(onEnd);
  latest.current = onEnd;
  useLayoutEffect(() => {
    const tile = page.current!.querySelector<HTMLElement>(`.tile[data-feature='${feature}']`);
    if (!tile || isInstant()) return latest.current();
    setBox({ feature: feature!, fromBar: false, width: tile.offsetWidth, height: tile.offsetHeight, grabX: tile.offsetWidth / 2, grabY: tile.offsetHeight / 2 });
  }, []);
  useEffect(() => {
    if (!box || !node.current) return;
    const phone = page.current!.getBoundingClientRect();
    const scale = page.current!.offsetWidth / phone.width;
    const middle = (element: Element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return { x: (left + width / 2 - phone.left) * scale, y: (top + height / 2 - phone.top) * scale };
    };
    const from = middle(page.current!.querySelector(`.tile[data-feature='${box.feature}']`)!);
    const places = [...cells].filter(([id]) => canDrop(tabs, box.feature, id === 'slot' ? 'slot' : { tab: id })).map(([, cell]) => middle(cell));
    const to = places.reduce((near, one) => (Math.abs(one.x - 206) < Math.abs(near.x - 206) ? one : near));
    const line = [WAIT.hold, WAIT.there, WAIT.rest, WAIT.back, WAIT.fade];
    const total = line.reduce((sum, ms) => sum + ms);
    const at = (share: number) => {
      let gone = share * total;
      const part = line.findIndex((ms, i) => (gone <= ms || i === line.length - 1 ? true : ((gone -= ms), false)));
      const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
      const way = [0, ease(Math.min(1, gone / line[1])), 1, 1 - ease(Math.min(1, gone / line[3])), 0][part];
      if (!node.current) return;
      node.current.style.transform = `translate(${from.x + (to.x - from.x) * way}px, ${from.y + (to.y - from.y) * way}px)`;
      node.current.parentElement!.style.opacity = part === 4 ? String(1 - gone / line[4]) : '1';
      setDocked(way > 0.93);
    };
    const stop = run(0, 1, at, { ms: total, isLinear: true, onEnd: () => latest.current() });
    const end = () => latest.current();
    addEventListener('pointerdown', end, { capture: true, once: true });
    return () => {
      stop();
      removeEventListener('pointerdown', end, { capture: true });
    };
  }, [box]);
  return box ? <div className="example" aria-hidden="true"><Ghost node={node} lift={box} isDocked={isDocked} name={name(box.feature)} /></div> : null;
}
