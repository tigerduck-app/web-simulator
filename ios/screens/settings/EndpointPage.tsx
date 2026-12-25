import { useState } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { TextField } from '../../ui/fields';
import { Lines } from '../../ui/Lines';
import { Row, Section } from '../../ui/list';
import { Pressable } from '../../ui/Pressable';
import { SettingsPage } from './parts';

const EFFECTIVE = 'https://api.tigerduck.app/v4';
const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;

/** Why the app refuses an address, as a text key and its argument. Nothing is asked here, so one that reads well counts as unreachable. */
function refusal(draft: string): [key: string, detail?: string] {
  let url: URL;
  try {
    url = new URL(draft.trim());
  } catch {
    return [k('settings_api_endpoint_error_malformed')];
  }
  if (!/^https?:$/.test(url.protocol)) return [k('settings_api_endpoint_error_malformed')];
  if (url.protocol === 'http:' && !PRIVATE.test(url.hostname)) return [k('settings_api_endpoint_error_insecure')];
  return [k('settings_api_endpoint_error_unreachable'), url.host];
}

export function EndpointPage() {
  const { t } = useLocale();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<ReturnType<typeof refusal> | null>(null);
  return (
    <SettingsPage title={t('settings_api_endpoint')}>
      <Section header={t('settings_api_endpoint_effective_title')}>
        <Row mark={t('settings_api_endpoint_effective_title')}><span className="settings-mono callout">{EFFECTIVE}</span></Row>
      </Section>
      <Section header={t('settings_api_endpoint_change_title')} footer={t('settings_api_endpoint_https_note')}>
        <Row mark={t('settings_api_endpoint_change_title')}><TextField className="settings-mono" type="url" value={draft} onChange={setDraft} placeholder={t('settings_api_endpoint_placeholder')} aria-label={t('settings_api_endpoint_placeholder')} /></Row>
        {error ? <Row><Lines className="footnote settings-error">{t(error[0], ...error.slice(1) as string[])}</Lines></Row> : null}
        <Row>
          <span className="settings-pair">
            <Pressable press="fade" className="list-tinted" disabled={!draft.trim()} onClick={() => setError(refusal(draft))}>{t('action_save')}</Pressable>
            {/* Nothing but the default is ever stored here, so there is nothing to reset. */}
            <Pressable press="fade" className="list-destructive" disabled>{t('settings_api_endpoint_reset_action')}</Pressable>
          </span>
        </Row>
      </Section>
    </SettingsPage>
  );
}
