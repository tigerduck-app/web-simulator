import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from '../../lib/i18n';
import { useSettings } from '../../lib/settings';
import { Segmented } from '../../ui/controls';
import { BarButton } from '../../ui/bar';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { List, Row, Section, ToggleRow } from '../../ui/list';
import { NavStack, useNav } from '../../ui/NavStack';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';

/** Safari's page zoom steps. */
const ZOOMS = [50, 75, 85, 100, 115, 125, 150, 175, 200];
const PEEK_MS = 1500;

/** A sheet as high as its content, and full once a page is pushed. */
function Fitted({ children }: { children: (push: (page: ReactNode) => void) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const { resize } = useSheet()!;
  const nav = useNav();
  const fit = useCallback(() => {
    // `offsetHeight` would drop the thirds of a point.
    if (box.current) resize([parseFloat(getComputedStyle(box.current).height)]);
  }, [resize]);
  useLayoutEffect(fit, [fit]);
  return <div ref={box} className="browser-sheet">{children((page) => nav.push(<Pushed onLeave={fit}>{page}</Pushed>))}</div>;
}

function Pushed({ onLeave, children }: { onLeave: () => void; children: ReactNode }) {
  const { resize } = useSheet()!;
  useLayoutEffect(() => {
    resize(['large']);
    return onLeave;
  }, [onLeave, resize]);
  return children;
}

/* ---------- The address ---------- */

export function AddressSheet({ url }: { url: string }) {
  return <NavStack root={<Address url={url} />} />;
}

/** The certificate page alone, over the address it goes back to. */
export function CertificateSheet({ url }: { url: string }) {
  return <NavStack root={<Address url={url} opensCertificate />} />;
}

function Address({ url, opensCertificate }: { url: string; opensCertificate?: boolean }) {
  return (
    <Fitted>
      {(push) => (
        <>
          <p className="browser-url subheadline lines">{url}</p>
          {opensCertificate ? <OpenAtOnce open={() => push(<Certificate />)} /> : null}
        </>
      )}
    </Fitted>
  );
}

function OpenAtOnce({ open }: { open: () => void }) {
  const opened = useRef(false);
  useLayoutEffect(() => {
    if (!opened.current) open();
    opened.current = true;
  }, [open]);
  return null;
}

/** The demo account's pages come over no connection, so there is no certificate to show. */
function Certificate() {
  const { t } = useLocale();
  return (
    <Page title={t('browser_certificate_title')} heading="center">
      <List><Section><Row><span className="list-subtitle lines">{t('browser_certificate_none')}</span></Row></Section></List>
    </Page>
  );
}

/* ---------- More ---------- */

export function MoreSheet(props: { host: string; usable: boolean; navigates: boolean; onFind: () => void; onSettings: () => void; onReload: () => void }) {
  return <NavStack root={<More {...props} />} />;
}

function More({ host, usable, navigates, onFind, onSettings, onReload }: Parameters<typeof MoreSheet>[0]) {
  const { t } = useLocale();
  const { settings, set } = useSettings();
  const sheet = useSheet()!;
  const peek = usePeek();
  const zoom = settings.browserZoom[host] ?? 100;
  const larger = ZOOMS.find((step) => step > zoom);
  const smaller = ZOOMS.findLast((step) => step < zoom);
  // The app keeps both choices by site, so on a page without an address nothing changes.
  const zoomTo = (percent: number) => peek(() => host && set('browserZoom', { ...settings.browserZoom, [host]: percent }));
  const closing = (then?: () => void) => () => {
    then?.();
    sheet.dismiss();
  };
  return (
    <Fitted>
      {(push) => (
        <>
          {navigates ? (
            <div className="browser-more-row">
              <Pressable aria-label={t('browser_back')} disabled><Icon name={sf('chevron.backward', 'semibold')} size={20} /></Pressable>
              <Pressable aria-label={t('browser_forward')} disabled><Icon name={sf('chevron.forward', 'semibold')} size={20} /></Pressable>
              <Pressable aria-label={t('browser_share')}><Icon name={sf('square.and.arrow.up', 'semibold')} size={20} /></Pressable>
            </div>
          ) : null}
          <div className="browser-card">
            <div className="browser-row">
              <span>{t('browser_zoom')}</span>
              <div className="browser-zoom">
                <Pressable aria-label={t('browser_zoom_out')} disabled={!smaller} onClick={() => zoomTo(smaller!)}><Icon name={sf('textformat.size.smaller', 'medium')} size={17} /></Pressable>
                <Pressable className="browser-zoom-reset digits" onClick={() => zoomTo(100)}>{zoom}%</Pressable>
                <Pressable aria-label={t('browser_zoom_in')} disabled={!larger} onClick={() => zoomTo(larger!)}><Icon name={sf('textformat.size.larger', 'medium')} size={17} /></Pressable>
              </div>
            </div>
            <div className="browser-row">
              <span>{t('browser_appearance')}</span>
              <Segmented
                label={t('browser_appearance')}
                value={settings.browserAppearance}
                onChange={(value) => set('browserAppearance', value)}
                options={[
                  { value: 'automatic', label: t('common_automatic') },
                  { value: 'light', label: t('browser_appearance_light') },
                  { value: 'dark', label: t('browser_appearance_dark') },
                ]}
              />
            </div>
            <div className="browser-row">
              <ToggleRow
                label={t('browser_desktop_site')}
                on={settings.browserDesktopSites.includes(host)}
                onChange={(on) => {
                  if (!host) return;
                  set('browserDesktopSites', on ? [...settings.browserDesktopSites, host] : settings.browserDesktopSites.filter((other) => other !== host));
                  onReload();
                }}
              />
            </div>
          </div>
          <div className="browser-card browser-actions">
            <Action icon={sf('magnifyingglass')} label={t('browser_find')} disabled={!usable} onClick={closing(onFind)} />
            <Action icon={sf('printer.inverse')} byNight={sf('printer')} label={t('browser_print')} disabled={!usable} onClick={closing()} />
            <Action icon={sf('arrow.down.circle')} label={t('browser_downloads')} opens onClick={() => push(<Downloads />)} />
          </div>
          <div className="browser-card browser-actions">
            <Action icon={sf('gearshape')} label={t('action_settings')} onClick={closing(onSettings)} />
          </div>
        </>
      )}
    </Fitted>
  );
}

function Action({ icon, byNight, label, opens, disabled, onClick }: { icon: Symbol; byNight?: Symbol; label: string; opens?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <Pressable className="browser-row" disabled={disabled} onClick={onClick}>
      <span className="browser-action-icon">
        <Icon className={byNight && 'browser-by-day'} name={icon} size={17} />
        {byNight ? <Icon className="browser-by-night" name={byNight} size={17} /> : null}
      </span>
      <span>{label}</span>
      {opens ? <Icon className="browser-opens" name={sf('chevron.right', 'semibold')} size={13} /> : null}
    </Pressable>
  );
}

/** A zoom change fades the sheet for a moment, all but its zoom buttons, so the page behind shows its new size. */
function usePeek() {
  const [until, setUntil] = useState(0);
  const layer = useRef<Element | null>(null);
  useEffect(() => {
    if (!until) return;
    const sheet = document.querySelector('.browser-zoom')?.closest('.layer');
    layer.current = sheet ?? null;
    sheet?.setAttribute('data-peeking', '');
    const timer = setTimeout(() => sheet?.removeAttribute('data-peeking'), PEEK_MS);
    return () => clearTimeout(timer);
  }, [until]);
  return (change: () => void) => {
    change();
    setUntil((n) => n + 1);
  };
}

function Downloads() {
  const { t } = useLocale();
  return (
    <Page title={t('browser_downloads')} heading="center" trailing={<BarButton label={t('browser_downloads_clear')} disabled onClick={() => {}} />}>
      <div className="browser-empty">
        <Icon name={sf('arrow.down.circle')} size={48} />
        <h2><LinesSpan className="title-2 bold">{t('browser_downloads_empty')}</LinesSpan></h2>
      </div>
    </Page>
  );
}
