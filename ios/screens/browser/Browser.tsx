import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useMotionValue } from 'motion/react';
import { demo, text } from '../../lib/demo';
import { UIKIT_SLOP, past, usePan } from '../../lib/gesture';
import { k, useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { animateTo, prefersReducedMotion, rubberBand, spring, unband } from '../../lib/springs';
import { ContextMenu } from '../../ui/ContextMenu';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { han, setLine } from '../../ui/Lines';
import { Motion } from '../../ui/Motion';
import { useOverlays, useSheet } from '../../ui/overlays';
import { useJoined } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import { moodlePage } from '../course/moodle';
import { usePageSettings } from '../settings/pageSettings';
import { AddressSheet, CertificateSheet, MoreSheet } from './BrowserSheets';
import { FindBar, useFind } from './FindBar';
import { shrinks } from './shrinks';
import './browser.css';

/** Opens the app's browser on a school page. The app hands any other link to the system, so nothing happens. */
export function useBrowser(): (url: string, title?: string) => void {
  const { sheet } = useOverlays();
  return useCallback((url, title) => {
    const { protocol, hostname } = new URL(url, 'about:blank');
    if (protocol === 'https:' && hostname.endsWith('.ntust.edu.tw')) sheet(<Browser url={url} title={title} />, { full: true });
  }, [sheet]);
}

export const CATEGORIES: Record<string, string> = {
  'service-1': k('information_system_category_curriculum'),
  'service-2': k('information_system_category_personal_info'),
  'service-3': k('information_system_category_campus_life'),
  'service-4': k('information_system_category_financial_support'),
  'service-5': k('information_system_category_activities'),
  'service-6': k('information_system_category_resources'),
};

const LOAD_MS = 350;
const HEIGHT = 874;

/** A page that loads for a moment, as the demo account's own pages do; nothing is fetched. A page that is `refused` never starts. */
function useLoading(refused: boolean) {
  const [run, setRun] = useState({ count: 0, loading: !refused && !prefersReducedMotion() });
  useEffect(() => {
    if (!run.loading) return;
    const timer = setTimeout(() => setRun((now) => ({ ...now, loading: false })), LOAD_MS);
    return () => clearTimeout(timer);
  }, [run]);
  return {
    loading: run.loading,
    /** Nothing has been painted yet. */
    blank: refused || (run.loading && run.count === 0),
    reloadOrStop: () => setRun(({ count, loading }) => ({ count: count + 1, loading: !refused && !loading && !prefersReducedMotion() })),
  };
}

/** Shows the browser, and what it opens, in the appearance chosen for its pages. */
function useAppearance(browser: RefObject<HTMLDivElement | null>, chosen: 'automatic' | 'light' | 'dark') {
  useEffect(() => {
    if (chosen === 'automatic') return;
    const node = browser.current!;
    const root = document.documentElement;
    let own = root.dataset.theme;
    const apply = () => {
      if (root.dataset.theme === chosen) return;
      own = root.dataset.theme;
      node.dataset.phone = own;
      root.dataset.theme = chosen;
    };
    apply();
    // The page around the simulator may change its theme meanwhile, which counts again afterwards.
    const watch = new MutationObserver(apply);
    watch.observe(root, { attributeFilter: ['data-theme'] });
    return () => {
      watch.disconnect();
      root.dataset.theme = own;
      delete node.dataset.phone;
    };
  }, [browser, chosen]);
}

/**
 * A finger pulls the page past its end, for the demo account's pages are shorter than the screen, and it springs back.
 * On the way down the bars shrink, as when a longer page scrolls.
 */
function usePull(box: RefObject<HTMLDivElement | null>, ground: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const pull = useMotionValue(0);
  const shrunk = useMotionValue(0);
  const [small, setSmall] = useState(false);
  const from = useRef(0);
  usePan(ground, {
    axis: 'y',
    slop: UIKIT_SLOP,
    onStart: () => {
      pull.stop();
      from.current = unband(pull.get(), HEIGHT);
    },
    onMove: ({ dy }) => pull.set(rubberBand(from.current + past(dy), HEIGHT)),
    onEnd: () => void animateTo(pull, 0, spring('rubber')),
  }, { enabled });
  useEffect(() => {
    let last = -pull.get();
    return pull.on('change', (now) => {
      const before = last;
      last = -now;
      setSmall((was) => shrinks(was, before, -now));
    });
  }, [pull]);
  useEffect(() => shrunk.on('change', (now) => {
    // The address has it too, for its copy over a menu is on its own.
    for (const node of [box.current!, box.current!.querySelector<HTMLElement>('.browser-address')!]) node.style.setProperty('--shrunk', `${now}`);
  }), [box, shrunk]);
  useEffect(() => void animateTo(shrunk, small ? 1 : 0, spring('bars')), [small, shrunk]);
  return { pull, small, expand: () => setSmall(false) };
}

export function Browser({ url, title }: { url: string; title?: string }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const { settings } = useSettings();
  const { sheet } = useOverlays();
  const { dismiss } = useSheet()!;
  const openSettings = usePageSettings();
  const [copied, setCopied] = useState(0);
  // The demo account's browser has a page of its own for each service, which has no address, and reaches nothing else.
  const service = demo.informationSystem?.find((entry) => entry.url === new URL(url).href);
  // Moodle asks for a session first, which the demo account has not: the app never loads the page, and a retry ends the same.
  const refused = url.startsWith(moodlePage(''));
  const { loading, blank, reloadOrStop } = useLoading(refused);
  const shown = service ? 'about:blank' : url;
  const { host } = new URL(shown);
  const name = service ? text(service.name, locale) : title ?? '';
  const texts = useMemo(() => (service ? [t(CATEGORIES[service.category]), name] : []), [service, name, t]);
  const find = useFind(texts);
  const box = useRef<HTMLDivElement>(null);
  useAppearance(box, settings.browserAppearance);
  const ground = useRef<HTMLDivElement>(null);
  // What says that a page did not load covers it, and does not move.
  const { pull, small, expand } = usePull(box, ground, service !== undefined || refused);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 1400);
    return () => clearTimeout(timer);
  }, [copied]);

  const top = settings.addressBar === 'top';
  const usable = service !== undefined;
  const more = () => {
    // What a row starts waits until the sheet has gone, as in the app.
    let after: (() => void) | undefined;
    sheet(
      <MoreSheet host={host} usable={usable} navigates={!top} onFind={() => (after = find.start)} onSettings={() => (after = () => openSettings('browser'))} onReload={reloadOrStop} />,
      { detents: [160], grabber: true, onDismiss: () => after?.() }
    );
  };
  const address = (tools?: ReactNode) => (
    <div className="browser-address-place">
      <div className="browser-address-shape">
        <ContextMenu
          sections={() => [{
            items: [
              { label: t('browser_copy'), icon: sf('doc.on.doc'), onSelect: () => setCopied((n) => n + 1) },
              { label: t('browser_share'), icon: sf('square.and.arrow.up') },
              { label: t('browser_certificate'), icon: sf('lock'), onSelect: () => sheet(<CertificateSheet url={shown} />, { detents: ['large'], grabber: true }) },
            ],
          }]}
        >
          <Pressable
            press="glass"
            className="browser-address glass"
            aria-label={t('browser_address', host)}
            onClick={() => (small ? expand() : sheet(<AddressSheet url={shown} />, { detents: [160], grabber: true }))}
          >
            <span className="browser-host one-line" data-raised={top && name && usable ? '' : undefined}>{host}</span>
            <span className="browser-clip"><span className="browser-progress" data-shown={loading ? '' : undefined} /></span>
          </Pressable>
        </ContextMenu>
        {tools}
      </div>
      {top && usable ? <span className="browser-title one-line" aria-hidden="true">{setLine(name)}</span> : null}
    </div>
  );
  const close = (
    <Pressable press="glass" className="browser-circle glass" inert={small} aria-label={t('browser_close')} onClick={dismiss}><Icon name={sf('xmark', 'bold')} size={16} /></Pressable>
  );
  const reload = (size: number) => (
    <Tool icon={loading ? sf('xmark', 'semibold') : sf('arrow.clockwise', 'semibold')} size={size} label={t(loading ? k('browser_stop') : k('browser_reload'))} onClick={reloadOrStop} />
  );

  return (
    <div ref={box} className="browser" data-bar={settings.addressBar} data-light-page={blank ? '' : undefined}>
      <div ref={ground} className="browser-ground">
        {service ? (
          <Motion className="browser-pulled" live={{ y: pull }}>
            <div className="browser-page" data-loading={loading ? '' : undefined} style={{ zoom: (settings.browserZoom[host] ?? 100) / 100 }}>
              <p><Marked piece={0} find={find} /></p>
              <h1 className="large-title bold"><Marked piece={1} find={find} /></h1>
            </div>
          </Motion>
        ) : loading || refused ? null : (
          <div className="browser-failure">
            <Icon name={sf('exclamationmark.triangle')} size={36} />
            <h2 className="headline lines">{t('browser_error_title')}</h2>
            <p className="caption lines">{t('browser_error_message', host)}</p>
            <Pressable className="browser-retry bordered" onClick={reloadOrStop}>{t('action_retry')}</Pressable>
          </div>
        )}
      </div>
      {top ? (
        <div className="browser-top">
          {close}
          {address()}
          <Pressable press="glass" className="browser-circle glass" inert={small} aria-label={t('browser_share')}><Icon name={sf('square.and.arrow.up', 'semibold')} size={17} /></Pressable>
        </div>
      ) : null}
      {refused ? (
        <div className="browser-notice browser-refused glass subheadline semibold" role="status">
          {/* The app reads the notice as one button; only its own button takes a touch. */}
          <button type="button" aria-label={joined(t('browser_sign_in_failed_short'), t('action_retry'))} />
          <Icon name={sf('exclamationmark.triangle', 'semibold')} size={15} />
          <span>{t('browser_sign_in_failed_short')}</span>
          <Pressable className="browser-retry bordered" tabIndex={-1}>{t('action_retry')}</Pressable>
        </div>
      ) : copied ? (
        <div key={copied} className="browser-notice glass subheadline semibold" role="status">
          <Icon name={sf('checkmark', 'semibold')} size={15} />
          <span>{t('browser_copied')}</span>
        </div>
      ) : null}
      {find.active || find.leaves ? <FindBar find={find} leaves={find.leaves} /> : null}
      {find.active ? null : top ? (
        <div data-returns={find.leaves ? '' : undefined} className="browser-tools glass" inert={small}>
          <Tool icon={sf('chevron.backward', 'semibold')} size={20} label={t('browser_back')} disabled />
          <Tool icon={sf('chevron.forward', 'semibold')} size={20} label={t('browser_forward')} disabled />
          {reload(21)}
          <Tool icon={sf('magnifyingglass', 'semibold')} size={20} label={t('browser_find')} disabled={!usable} onClick={find.start} />
          <Tool icon={sf('ellipsis', 'semibold')} size={20} label={t('browser_more')} onClick={more} />
        </div>
      ) : (
        <div data-returns={find.leaves ? '' : undefined} className="browser-bottom">
          {close}
          {address(
            <div className="browser-address-tools" inert={small}>
              <Tool icon={sf('magnifyingglass', 'semibold')} size={16} label={t('browser_find')} disabled={!usable} onClick={find.start} />
              {reload(16)}
            </div>
          )}
          <Pressable press="glass" className="browser-circle browser-tinted glass" inert={small} aria-label={t('browser_more')} onClick={more}><Icon name={sf('ellipsis', 'bold')} size={19} /></Pressable>
        </div>
      )}
    </div>
  );
}

function Tool({ icon, size, label, disabled, onClick }: { icon: Symbol; size: number; label: string; disabled?: boolean; onClick?: () => void }) {
  return <Pressable className="browser-tool" aria-label={label} disabled={disabled} onClick={onClick}><Icon name={icon} size={size} /></Pressable>;
}

/** One of the page's texts, with what the find bar found in it. */
function Marked({ piece, find }: { piece: number; find: ReturnType<typeof useFind> }) {
  const whole = find.texts[piece];
  const drawn = piece ? han : (text: string) => text;
  let at = 0;
  const parts = find.matches.flatMap(({ text: of, start, end }, index) => {
    if (of !== piece) return [];
    const before = whole.slice(at, start);
    at = end;
    return [drawn(before), <mark key={index} data-current={index === find.index ? '' : undefined}>{drawn(whole.slice(start, end))}</mark>];
  });
  return <>{parts}{drawn(whole.slice(at))}</>;
}
