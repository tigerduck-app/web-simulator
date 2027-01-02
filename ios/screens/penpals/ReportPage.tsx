import { useState } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { BarButton, EditorCancel } from '../../ui/bar';
import { TextBox } from '../../ui/fields';
import { Icon, sf } from '../../ui/Icon';
import { List, Row, Section, ToggleRow } from '../../ui/list';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import './penpals.css';

const REASONS = [k('pen_pal_report_harassment'), k('pen_pal_report_impersonation'), k('pen_pal_report_other')];
/** Of code points, as the backend counts them. */
const MOST = 500;

/** The app's PenPalReportView, whose report the demo account cannot send. */
export function ReportPage({ studentId, name }: { studentId: string; name?: string }) {
  const { t } = useLocale();
  const { alert } = useOverlays();
  const sheet = useSheet();
  const [reason, setReason] = useState(REASONS[0]);
  const [details, setDetails] = useState('');
  const [blocks, setBlocks] = useState(true);
  return (
    <Page
      title={t('pen_pal_report')}
      heading="center"
      leading={<EditorCancel changed={reason !== REASONS[0] || details !== '' || !blocks} close={() => sheet?.dismiss()} />}
      trailing={<BarButton label={t('action_send')} strong onClick={() => alert({ title: t('demo_account_unavailable'), buttons: [{ label: t('action_got_it'), role: 'cancel' }] })} />}
    >
      <List>
        <Section>{name ? <Row title={name} value={studentId} /> : <Row title={studentId} />}</Section>
        <Section header={t('pen_pal_report_reason')}>
          {REASONS.map((one) => (
            <Row
              key={one} title={t(one)} selected={one === reason} onClick={() => setReason(one)}
              trailing={one === reason ? <Icon className="report-picked" name={sf('checkmark', 'semibold')} size={17} /> : null}
            />
          ))}
        </Section>
        <Section header={t('pen_pal_report_details')}>
          <label className="list-row"><TextBox rows={4} value={details} placeholder={t('pen_pal_report_details_hint')} aria-label={t('pen_pal_report_details_hint')} onChange={(value) => setDetails([...value].slice(0, MOST).join(''))} /></label>
        </Section>
        <Section footer={t('pen_pal_report_footer')}><ToggleRow label={t('pen_pal_report_block')} on={blocks} onChange={setBlocks} /></Section>
      </List>
    </Page>
  );
}
