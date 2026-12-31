import { useEffect, useRef, useState } from 'react';
import { demo, text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { BarButton } from '../../ui/bar';
import { sf } from '../../ui/Icon';
import { han } from '../../ui/Lines';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { RoundedQr } from '../../ui/RoundedQr';
import { qrCells } from '../classtable/qr';
import { OWN_ID } from '../classtable/tables';
import { PrimaryIcon } from '../settings/AppIconPage';
import './penpals.css';

// A code the backend never issues, which the app shows the demo account.
const CELLS = qrCells(`HTTPS://SHARE.TIGERDUCK.APP/PENPAL/${'0'.repeat(26)}`, 'H');
const SAVED_MS = 2000;

/** The app's PenPalCodePage: the code of the student's own link, over all of the page below. */
export function CodePage({ onScan }: { onScan: () => void }) {
  const { t, locale } = useLocale();
  const sheet = useSheet();
  const { menu, toast } = useOverlays();
  const [saved, setSaved] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The picture goes to iOS's own photos, and the shared link to iOS's own sheet.
  const save = () => {
    setSaved(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setSaved(false), SAVED_MS);
  };
  const share = t('pen_pal_link_share');
  return (
    <Page
      title=""
      heading="center"
      className="code-page"
      leading={<BarButton label={t('a11y_pen_pal_scan_code')} icon={sf('qrcode.viewfinder', 'medium', 'large')} plain onClick={() => { onScan(); sheet?.dismiss(); }} />}
      trailing={<BarButton label={t('action_close')} icon={sf('xmark', 'medium', 'large')} plain onClick={() => sheet?.dismiss()} />}
      overlay={
        <>
          <div className="code-owner">
            <RoundedQr className="code-card" cells={CELLS} label={t('a11y_pen_pal_code_qr')} emptyMiddle={0.24}><span><PrimaryIcon /></span></RoundedQr>
            <div className="code-names">
              <p className="title-1 bold">{han(text(demo.scores?.student, locale))}</p>
              <p className="title-3 digits">{OWN_ID}</p>
            </div>
          </div>
          <div className="bottom-bar">
            <BarButton
              label={share} icon={sf('square.and.arrow.up', 'medium', 'large')} plain menu
              onClick={(button) => menu(button, [{ items: [
                { label: t('pen_pal_link_copy'), icon: sf('link'), onSelect: () => toast(t('pen_pal_link_copied')) },
                { label: share, icon: sf('square.and.arrow.up') },
              ] }], 'bottom')}
            />
            <BarButton label={saved ? t('pen_pal_code_saved') : t('a11y_pen_pal_code_save')} icon={saved ? sf('checkmark', 'medium', 'large') : sf('arrow.down.to.line', 'medium', 'large')} plain onClick={save} />
          </div>
        </>
      }
    >
      {null}
    </Page>
  );
}
