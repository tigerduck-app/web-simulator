import { useRef, useState } from 'react';
import news from '../../../demo/whats-new.json';
import { useLocale } from '../../lib/i18n';
import { SNAPPY_LONG } from '../../lib/listMotion';
import { Icon, sf } from '../../ui/Icon';
import { han, LinesSpan } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pager, type PagerHandle } from '../../ui/Pager';
import { Pressable } from '../../ui/Pressable';

interface Release {
  title: string;
  /** The oldest releases have only sentences, without a symbol. */
  items: { symbol?: string; title?: string; body: string }[];
}
const RELEASES: { version: string; zh: Release; en: Release }[] = news;
const NEWEST = RELEASES.length - 1;

/** The app's WhatsNewFlowView from the settings: it opens on this release, and the earlier ones lie before it. */
export default function WhatsNew() {
  const { t, locale } = useLocale();
  const sheet = useSheet()!;
  const pager = useRef<PagerHandle>(null);
  const [turned, setTurned] = useState<number>();
  const at = turned ?? NEWEST;
  const next = at === NEWEST ? t('whats_new_continue') : t('action_next');
  return (
    <div className="news" data-turned={turned === undefined ? undefined : ''}>
      {at > 0 ? <Pressable className="news-back" aria-label={t('action_back')} onClick={() => pager.current!.step(-1)}><Icon name={sf('chevron.left', 'semibold')} size={17} /></Pressable> : null}
      <div className="news-pages">
        <Pager ref={pager} start={NEWEST} count={RELEASES.length} onPage={setTurned}>
          {(page) => <Summary release={RELEASES[page][locale]} active={page === at} />}
        </Pager>
      </div>
      <Dots count={RELEASES.length} at={at} />
      <Pressable press="fade" className="news-go semibold" onClick={() => (at === NEWEST ? sheet.dismiss() : pager.current!.step(1))}><span key={next}>{next}</span></Pressable>
    </div>
  );
}

/** What was new in a release. Its rows come in once it is the page shown. */
function Summary({ release: { title, items }, active }: { release: Release; active: boolean }) {
  const joined = useJoined();
  const [shown, setShown] = useState(active);
  if (active && !shown) setShown(true);
  return (
    <Page title={title} heading="none">
      <h1 className="large-title bold news-title">{han(title)}</h1>
      <div className="news-items" data-shown={shown ? '' : undefined}>
        {items.map((item, index) => (
          <div key={index} role="group" aria-label={joined(item.title, item.body)} data-plain={item.symbol ? undefined : ''} style={{ animationDelay: `${0.1 + index * 0.07}s` }}>
            {/* npm run icons draws the symbols that whats-new.json names. */}
            <span className="news-icon">{item.symbol ? <Icon name={sf(item.symbol, 'regular', 'layers')} size={30} /> : <Icon name={sf('circle.fill')} size={6} />}</span>
            {item.title ? <span className="news-texts"><span className="headline">{item.title}</span><LinesSpan className="subheadline settings-second">{item.body}</LinesSpan></span> : <LinesSpan className="news-texts">{item.body}</LinesSpan>}
          </div>
        ))}
      </div>
    </Page>
  );
}

const MOST_DOTS = 9;
const DOT = 15;

/** The app's WhatsNewPageDots: of many pages those around the one shown, smaller towards an end that is not the last. */
function Dots({ count, at }: { count: number; at: number }) {
  const { locale } = useLocale();
  const shown = Math.min(count, MOST_DOTS);
  const first = Math.min(Math.max(at - (MOST_DOTS >> 1), 0), count - shown);
  const scale = (step: number) => {
    const fromEnd = Math.min(first > 0 ? step - first : Infinity, first + shown < count ? first + shown - 1 - step : Infinity);
    return fromEnd < 0 || step < first || step >= first + shown ? 0 : Math.min(1, 0.5 + fromEnd / 4);
  };
  // One more on each side, for those that come and go.
  const steps = Array.from({ length: shown + 2 }, (_, i) => first - 1 + i).filter((step) => step >= 0 && step < count);
  const { duration, easing } = SNAPPY_LONG;
  return (
    // The app has these words in its code, not in its texts.
    <div className="news-dots" role="img" aria-label={locale === 'zh' ? `第 ${at + 1} 頁，共 ${count} 頁` : `Page ${at + 1} of ${count}`} style={{ width: shown * DOT - 8 }}>
      {steps.map((step) => (
        <i key={step} data-on={step === at ? '' : undefined} style={{ transform: `translateX(${(step - first) * DOT}px) scale(${scale(step)})`, opacity: scale(step) ? 1 : 0, transition: `transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}` }} />
      ))}
    </div>
  );
}
