import { Fragment, useEffect, useRef, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { usePrefs } from '../../lib/prefs';
import { icon, Icon, type IconName } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Segments } from '../../ui/Segments';
import { Text } from '../../ui/Text';
import { toast } from '../../ui/toast';

export interface BrowserPageState {
  url: string;
  host: string;
  /** The page's own title, once there is one. */
  title?: string;
}

const copy = (words: string) => void navigator.clipboard?.writeText(words).catch(() => {});

/** The page's text goes from half its size to twice it (PageZoom). */
const ZOOM = { min: 50, max: 200, step: 10, plain: 100 };
/** So long after the last change of the zoom the menu comes back over the page. */
const PEEKS_MS = 1000;

/** What can be done with the page (BrowserMenuPage). While the zoom changes, the menu lets the page be seen. */
export function MenuPage({ state: { url, host, title }, onOpen, onReload, onDismiss }: { state: BrowserPageState; onOpen: (page: 'address' | 'downloads') => void; onReload: () => void; onDismiss: () => void }) {
  const { t } = useLocale();
  const { prefs: { browserZoom, desktopSites, browserLook }, set } = usePrefs();
  const zoom = browserZoom[host] ?? ZOOM.plain;
  const [peeks, setPeeks] = useState(0);
  const timer = useRef(0);
  useEffect(() => {
    if (!peeks) return;
    timer.current = window.setTimeout(() => setPeeks(0), PEEKS_MS);
    return () => clearTimeout(timer.current);
  }, [peeks]);
  const zoomTo = (to: number) => {
    set({ browserZoom: { ...browserZoom, [host]: Math.min(ZOOM.max, Math.max(ZOOM.min, to)) } });
    setPeeks((all) => all + 1);
  };
  const isDesktop = desktopSites.includes(host);
  return (
    <div className={`browser-sheet ${peeks ? 'peeks' : ''}`}>
      <div className="browser-head">
        <span><Icon name={icon('Lock')} size={18} /></span>
        <span><Text of="body-large" className="cut">{host}</Text>{title ? <Text of="body-small" className="cut faint">{title}</Text> : null}</span>
      </div>
      <div className="browser-quick">
        <Quick mark={icon('ContentCopy')} label={t('browser_copy_short')} onPick={() => { onDismiss(); copy(url); toast(t('browser_copied')); }} />
        <Quick mark={icon('Share')} label={t('browser_share_short')} onPick={onDismiss} />
        <Quick mark={icon('automirrored/filled/OpenInNew')} label={t('browser_open_external_short')} onPick={onDismiss} />
        <Quick mark={icon('Refresh')} label={t('browser_reload')} onPick={onReload} />
      </div>
      <hr />
      <div className="browser-row zoom">
        <Icon name={icon('ZoomIn')} /><Text of="body-large">{t('browser_zoom')}</Text>
        <span>
          <Pressable className="ring-button" aria-label={t('browser_zoom_out')} disabled={zoom <= ZOOM.min} onClick={() => zoomTo(zoom - ZOOM.step)}><span><Icon name={icon('Remove')} /></span></Pressable>
          <Pressable className="text-button" onClick={() => zoomTo(ZOOM.plain)}><Text of="label-large">{`${zoom}%`}</Text></Pressable>
          <Pressable className="ring-button" aria-label={t('browser_zoom_in')} disabled={zoom >= ZOOM.max} onClick={() => zoomTo(zoom + ZOOM.step)}><span><Icon name={icon('Add')} /></span></Pressable>
        </span>
      </div>
      <Pressable className="browser-row" role="switch" aria-checked={isDesktop} onClick={() => { set({ desktopSites: isDesktop ? desktopSites.filter((one) => one !== host) : [...desktopSites, host] }); }}>
        <Icon name={icon('DesktopWindows')} /><Text of="body-large">{t('browser_desktop_site')}</Text><i className="switch material" aria-hidden="true" />
      </Pressable>
      <div className="browser-look">
        <div><Icon name={icon('DarkMode')} /><Text of="body-large">{t('browser_appearance')}</Text></div>
        <Segments all={[['auto', t('common_automatic')], ['light', t('browser_appearance_light')], ['dark', t('browser_appearance_dark')]]} chosen={browserLook} onChoose={(browserLook) => set({ browserLook })} of="label-large" />
      </div>
      <Row mark={icon('Search')} label={t('browser_find')} />
      <Row mark={icon('Print')} label={t('browser_print')} />
      <Row mark={icon('Download')} label={t('browser_downloads')} onPick={() => onOpen('downloads')} />
      <Row mark={icon('VerifiedUser')} label={t('browser_security')} onPick={() => onOpen('address')} />
    </div>
  );
}

function Quick({ mark, label, onPick }: { mark: IconName; label: string; onPick: () => void }) {
  return <Pressable className="quick" onClick={onPick}><span><Icon name={mark} size={22} /></span><Text of="label-medium">{label}</Text></Pressable>;
}

/** A row of the menu, which opens another page of it. One that needs a page that has loaded is off. */
function Row({ mark, label, onPick }: { mark: IconName; label: string; onPick?: () => void }) {
  return <Pressable className="browser-row" disabled={!onPick} onClick={onPick}><Icon name={mark} /><Text of="body-large" className="lines">{label}</Text>{onPick ? <Icon name={icon('automirrored/filled/KeyboardArrowRight')} className="faint" /> : null}</Pressable>;
}

function Title({ words, onBack }: { words: string; onBack?: () => void }) {
  const { t } = useLocale();
  return <div className="browser-title">{onBack ? <Pressable className="icon-button plain" aria-label={t('action_back')} onClick={onBack}><Icon name={icon('automirrored/filled/ArrowBack')} /></Pressable> : null}<Text of="title-large">{words}</Text></div>;
}

/** The whole address (BrowserAddressPage), which goes on to another line before a dot, as Android has it. Nothing has loaded, so there is no certificate to show. */
export function AddressPage({ state: { url }, onBack, onDismiss }: { state: BrowserPageState; onBack?: () => void; onDismiss: () => void }) {
  const { t } = useLocale();
  return (
    <div className="browser-sheet address">
      <Title words={t('browser_address_title')} onBack={onBack} />
      <p className="text browser-url">{url.split(/(?=[.])/).map((part, i) => <Fragment key={i}>{i ? <wbr /> : null}{part}</Fragment>)}</p>
      <div className="browser-ways">
        <Pressable className="wide-button filled" onClick={() => { copy(url); toast(t('browser_copied')); }}><span><Text of="label-large">{t('browser_copy_short')}</Text></span></Pressable>
        <Pressable className="wide-button outlined"><span><Text of="label-large">{t('browser_share_short')}</Text></span></Pressable>
        <Pressable className="wide-button outlined" onClick={onDismiss}><span><Text of="label-large">{t('browser_open_external_short')}</Text></span></Pressable>
      </div>
      <div className="browser-facts">
        <div><Icon name={icon('Lock')} /><span><Text of="body-large">{t('browser_connection_secure')}</Text><Text of="body-small" className="lines">{t('browser_connection_secure_detail')}</Text></span></div>
        <hr />
        <Pressable className="browser-row" disabled><Icon name={icon('VerifiedUser')} /><Text of="body-large">{t('browser_certificate')}</Text><Icon name={icon('automirrored/filled/KeyboardArrowRight')} className="faint" /></Pressable>
      </div>
    </div>
  );
}

export function DownloadsPage({ onBack }: { onBack?: () => void }) {
  const { t } = useLocale();
  return <div className="browser-sheet"><Title words={t('browser_downloads')} onBack={onBack} /><Text of="body-medium" className="no-downloads">{t('browser_downloads_empty')}</Text></div>;
}
