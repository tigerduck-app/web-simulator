import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFinger } from '../../lib/gesture';
import { useLocale } from '../../lib/i18n';
import { clock, dayLabel, dayOf, useNow } from '../../lib/time';
import { anchorsOf, shownAt, timeAt, xOf, type Shown } from '../../lib/scale';
import { timeline, type Item } from '../../lib/timeline';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { useTables } from '../classtable/state';
import type { Lesson } from '../classtable/table';
import { CourseSheet } from '../course/CourseSheet';
import { ClubSheet } from './ClubSheet';
import { drawTrack } from './track';
import { useHome } from './state';

const DOUBLE_TAP_MS = 300;
/** The thumb goes a hundredth of a point a second, which nobody sees. */
const TICK_MS = 10_000;

/** The time machine (TimeSliderSection): what is on at the time picked, and a track of classes to pick it on. */
export function TimeMachine() {
  const { t, locale } = useLocale();
  const { switches } = useHome();
  const now = useNow(TICK_MS);
  const today = dayOf(now);
  const { own, names } = useTables();
  const items = useMemo(() => timeline(now, locale, t('course_change_online'), own, names), [today, locale, own, names]);
  const anchors = useMemo(() => anchorsOf(items), [items]);
  const [picked, setPicked] = useState<number>();
  const [opened, setOpened] = useState<Item>();
  const [lesson, setLesson] = useState<Lesson>();
  const time = picked ?? now;
  const shown = shownAt(items, time);

  /** Between two frames of a drag the state may not be drawn yet. */
  const latest = useRef(time);
  latest.current = time;
  const tapped = useRef(0);
  const { handlers, spent } = useFinger({
    drag: {
      onStart: () => setPicked(latest.current),
      onMove: (dx) => {
        latest.current = timeAt(anchors, xOf(anchors, latest.current) + (switches.invertSlider ? dx : -dx));
        setPicked(latest.current);
      },
      onEnd: () => {},
    },
  });
  const onClick = () => {
    if (spent.current) return;
    const second = performance.now() - tapped.current < DOUBLE_TAP_MS;
    tapped.current = second ? 0 : performance.now();
    if (second) setPicked(undefined);
  };

  const track = useRef<HTMLCanvasElement>(null);
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme);
  useEffect(() => {
    const watch = new MutationObserver(() => setTheme(document.documentElement.dataset.theme));
    watch.observe(document.documentElement, { attributeFilter: ['data-theme'] });
    return () => watch.disconnect();
  }, []);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(track.current!);
    return () => watch.disconnect();
  }, []);
  useLayoutEffect(() => drawTrack(track.current!, items, anchors, time, theme === 'dark'), [items, anchors, time, theme, width]);

  /** The cards keep the height of the tallest seen, so that the track stays under the finger. */
  const cards = useRef<HTMLDivElement>(null);
  const tallest = useRef(0);
  useLayoutEffect(() => {
    tallest.current = Math.max(tallest.current, (cards.current!.firstElementChild as HTMLElement).offsetHeight);
    cards.current!.style.minHeight = `${tallest.current}px`;
  }, [shown.map(({ item }) => item.id).join()]);

  const label = dayOf(time) === today ? clock(time) : `${dayLabel(time, locale)} ${clock(time)}`;
  return (
    <section className="time-machine">
      <div className="time-machine-title">
        <Text of="title-medium">{t('home_time_slider_title')}</Text>
        {picked === undefined ? null : <Pressable className="now-chip" onClick={() => setPicked(undefined)}><span><Text of="label-medium">{t('home_time_slider_now')}</Text></span></Pressable>}
      </div>
      <div ref={cards}><div className="cards">{shown.map((one) => <Card key={one.item.id} {...one} today={today} onOpen={() => (one.item.club ? setOpened(one.item) : setLesson(one.item.lesson))} />)}</div></div>
      <Text of="label-small-bold" className="time-picked">{label}</Text>
      <canvas ref={track} className="track" role="slider" aria-label={`${t('home_time_slider_title')}. ${t('a11y_time_slider_swipe_hint')}`} aria-valuetext={label} onClick={onClick} {...handlers} />
      <CourseSheet lesson={lesson} onClose={() => setLesson(undefined)} />
      <ClubSheet item={opened} onClose={() => setOpened(undefined)} />
    </section>
  );
}

function Card({ item, muted, today, onOpen }: Shown<Item> & { today: number; onOpen: () => void }) {
  const { t, locale } = useLocale();
  const hours = `${clock(item.start)} - ${clock(item.end)}`;
  const strength = muted ? 'muted' : '';
  return (
    <Pressable className={`card ${strength}`} onClick={onOpen} style={{ '--tint': item.color } as React.CSSProperties}>
      <span className="card-time">
        <Text of="label-small-bold">{hours}</Text>
        {dayOf(item.start) === today ? null : <Text of="label-small">{dayLabel(item.start, locale)}</Text>}
      </span>
      <Text of="title-medium-bold" className="two-lines" label={item.isAssessment ? `${item.title}, ${t('course_change_assessment')}` : undefined}>{item.isAssessment ? <span className="assessment">{shorten(item, locale)}</span> : shorten(item, locale)}</Text>
      <Place item={item} />
    </Pressable>
  );
}

/** An English name keeps its two ends, 30 letters in all (courseNameForDisplay). */
function shorten({ title, club }: Item, locale: string) {
  if (club || locale !== 'en' || title.length <= 30) return title;
  return `${title.slice(0, 15)}…${title.slice(-14)}`;
}

/** The room and the teacher on one line, or on two where they do not fit (InlineOrStackText). */
function Place({ item }: { item: Item }) {
  const place = useRef<HTMLSpanElement>(null);
  const [isStacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    // The card grows once it is the only one, and with it the room for one line.
    const watch = new ResizeObserver(([card]) => setStacked((place.current?.lastElementChild as HTMLElement).offsetWidth > card.contentRect.width));
    watch.observe(place.current!.parentElement!);
    return () => watch.disconnect();
  }, [item]);
  const room = item.isMoved ? [<Icon key="moved" name={icon('SwapHoriz')} size={13} />, `\u00a0${item.place}`] : item.place;
  if (item.club) return <span ref={place} className="place"><Text of="label-small" className="cut">{item.place}</Text><i /></span>;
  return (
    <span ref={place} className="place">
      {isStacked
        ? <><Text of="label-small" className={`cut ${item.isMoved ? 'moved' : ''}`}>{room}</Text>{item.person ? <Text of="label-small" className="cut">{item.person}</Text> : null}</>
        : <Text of="label-small" className="cut" label={item.isMoved ? `⇄ ${item.place}${item.person && ` · ${item.person}`}` : undefined}>{[item.isMoved ? <b key="room" className="moved">{room}</b> : item.place, item.person && ` · ${item.person}`]}</Text>}
      <span className="measure" aria-hidden="true"><Text of="label-small">{[item.isMoved ? 'MM' : '', item.place, item.person && ` · ${item.person}`]}</Text></span>
    </span>
  );
}
