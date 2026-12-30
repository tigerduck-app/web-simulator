import './browser.css';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useBack } from '../../lib/back';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../../lib/link';
import { isInstant } from '../../lib/motion';
import { usePrefs } from '../../lib/prefs';
import { useTheme } from '../../lib/theme';
import { icon, Icon } from '../../ui/Icon';
import { Layer } from '../../ui/layers';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Sheet } from '../../ui/Sheet';
import { Text } from '../../ui/Text';
import { AddressPage, DownloadsPage, MenuPage, type BrowserPageState } from './BrowserSheets';

/** How long a window of its own takes to come and go. */
const MOVES = { duration: 300, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' } as const;
/** So long it tries for a page, which never comes: the simulator loads nothing. */
const TRIES_MS = 600;

/** What the phone's web view has for a title where no page came. */
const NO_PAGE = { zh: '網頁無法使用', en: 'Webpage not available' };

type Page = 'menu' | 'address' | 'downloads';

/** The app's own browser (InAppBrowserScreen.kt), as it is on a phone without a network: over all else, with the address and what to do about it. */
export function Browser() {
  const { url } = useBrowser();
  const [shown, setShown] = useState<string>();
  if (url && url !== shown) setShown(url);
  return shown ? <Window key={shown} url={shown} isOpen={url === shown} onGone={() => setShown(undefined)} /> : null;
}

function Window({ url, isOpen, onGone }: { url: string; isOpen: boolean; onGone: () => void }) {
  const { t, locale } = useLocale();
  const { close } = useBrowser();
  const { prefs: { browserLook } } = usePrefs();
  const theme = useTheme();
  /** The app's own unless the menu gives it another: it is light from the start, as most pages are. */
  const look = browserLook === 'auto' ? theme : browserLook;
  const box = useRef<HTMLDivElement>(null);
  const [isLoading, setLoading] = useState(true);
  const [pages, setPages] = useState<readonly Page[]>([]);
  const [hasSheet, setHasSheet] = useState(false);
  const { host } = new URL(url);
  const state: BrowserPageState = { url, host, title: isLoading ? undefined : NO_PAGE[locale] };
  useBack(isOpen, close);
  useEffect(() => {
    if (!isLoading) return;
    const timer = setTimeout(() => setLoading(false), isInstant() ? 0 : TRIES_MS);
    return () => clearTimeout(timer);
  }, [isLoading]);
  useLayoutEffect(() => {
    if (isInstant()) {
      if (!isOpen) onGone();
      return;
    }
    const frames = [{ transform: 'translateX(100%)' }, { transform: 'none' }];
    const way = box.current!.animate(isOpen ? frames : frames.reverse(), MOVES);
    if (isOpen) return;
    let isOver = false;
    way.finished.then(() => isOver || onGone(), () => {});
    return () => void (isOver = true);
  }, [isOpen]);
  const open = (page: Page) => {
    setPages((all) => (page === 'menu' ? [page] : [...(hasSheet ? all : []), page]));
    setHasSheet(true);
  };
  const back = pages.length > 1 ? () => setPages((all) => all.slice(0, -1)) : undefined;
  const dismiss = () => setHasSheet(false);
  const page = pages.at(-1);
  return (
    <Layer leaves={!isOpen}>
      <div ref={box} className={`browser look-${look}`} data-leaves={isOpen ? undefined : ""} role="dialog" aria-modal="true" aria-label={host}>
        <header className="browser-bar">
          <Pressable className="icon-button" aria-label={t('browser_close')} onClick={close}><Icon name={icon('Close')} /></Pressable>
          <Pressable className="browser-address" aria-label={[t('browser_address', host), host, ...(isLoading ? [] : [NO_PAGE[locale]])].join(', ')} onClick={() => open('address')}><span><Icon name={icon('Lock')} size={14} /><Text of="body-large" className="cut">{host}</Text></span>{isLoading ? null : <Text of="body-small" className="cut faint">{NO_PAGE[locale]}</Text>}</Pressable>
        </header>
        <div className="browser-progress">{isLoading ? <i role="progressbar" /> : null}</div>
        <main className="browser-page">
          {isLoading ? null : (
            <div className="browser-status">
              <span className="browser-mark"><Icon name={icon('ErrorOutline')} size={32} /></span>
              <Text of="title-large" className="lines">{t('browser_error_title')}</Text>
              <Paragraph of="body-medium">{t('browser_error_message', host)}</Paragraph>
              <div>
                <Pressable className="wide-button filled" onClick={() => setLoading(true)}><span><Text of="label-large">{t('action_retry')}</Text></span></Pressable>
                <Pressable className="wide-button outlined"><span><Text of="label-large">{t('browser_open_external')}</Text></span></Pressable>
              </div>
            </div>
          )}
        </main>
        <footer className="browser-foot">
          <Pressable className="icon-button" aria-label={t('browser_back')} disabled><Icon name={icon('automirrored/filled/ArrowBack')} /></Pressable>
          <Pressable className="icon-button" aria-label={t('browser_forward')} disabled><Icon name={icon('automirrored/filled/ArrowForward')} /></Pressable>
          {isLoading ? <Pressable className="icon-button" aria-label={t('browser_stop')} onClick={() => setLoading(false)}><Icon name={icon('Close')} /></Pressable>
            : <Pressable className="icon-button" aria-label={t('browser_reload')} onClick={() => setLoading(true)}><Icon name={icon('Refresh')} /></Pressable>}
          <Pressable className="icon-button" aria-label={t('browser_find')} disabled><Icon name={icon('Search')} /></Pressable>
          <Pressable className="icon-button" aria-label={t('browser_more')} onClick={() => open('menu')}><Icon name={icon('MoreVert')} /></Pressable>
        </footer>
      </div>
      <Sheet isOpen={hasSheet && isOpen} onClose={dismiss} onBack={back} className={`low look-${look}`}>
        {page === 'menu' ? <MenuPage state={state} onOpen={open} onReload={() => { dismiss(); setLoading(true); }} onDismiss={dismiss} />
          : page === 'address' ? <AddressPage state={state} onBack={back} onDismiss={dismiss} />
            : <DownloadsPage onBack={back} />}
      </Sheet>
    </Layer>
  );
}
