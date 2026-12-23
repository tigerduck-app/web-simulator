import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { Icon, sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { AppIcon } from '../settings/AppIconPage';
import { BarButton } from '../../ui/bar';
import { CopyLink } from './CopyLink';
import { QrCode } from './QrCode';
import { OWN_ID } from './tables';
import './classtable.css';

const LIVES_MS = 600_000;
// The demo account's code never pairs anyone: the app gives it one of zeros.
const CODE = `HTTPS://SHARE.TIGERDUCK.APP/PENPAL/${'0'.repeat(26)}`;

/** The app's PenPalCodeSheet: a code that makes whoever scans it a pen pal, for ten minutes. */
export function CodeSheet({ onScan }: { onScan: () => void }) {
  const { t } = useLocale();
  const sheet = useSheet();
  const [until, setUntil] = useState(() => Date.now() + LIVES_MS);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      const at = Date.now();
      setNow(at);
      setUntil((end) => (at >= end ? at + LIVES_MS : end));
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((until - now) / 1000));

  return (
    <Page
      title={t('class_table_share')}
      heading="center"
      className="code-page"
      leading={<BarButton label={t('action_scan')} icon={sf('qrcode.viewfinder', 'medium', 'large')} onClick={() => { sheet?.dismiss(); onScan(); }} />}
      trailing={<CopyLink link={CODE.replace('HTTPS://SHARE.TIGERDUCK.APP', 'https://share.tigerduck.app')} beside={[{ label: t('action_done'), onClick: () => sheet?.dismiss() }]} />}
    >
      <div className="pairing">
        <div className="pairing-qr">
          <QrCode text={CODE} level="H" label={t('a11y_pen_pal_code_qr')} />
          <span className="pairing-icon"><AppIcon /></span>
        </div>
        <p>{OWN_ID}</p>
        <p className="pairing-time secondary digits">
          <span role="img" aria-label={t('a11y_pen_pal_code_time')}><Icon name={sf('clock')} size={17} /></span>
          {`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}
        </p>
      </div>
    </Page>
  );
}
