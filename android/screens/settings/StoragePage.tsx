import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { usePrefs } from '../../lib/prefs';
import { Dialog } from '../../ui/Dialog';
import { PushedPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { ActionRow, Card, Gap, Note, Title, useFlash } from '../../ui/settings';
import { Text } from '../../ui/Text';
import { DOWNLOADED, KINDS, sizeOf, type Kind } from './storage';

/** What each kind of kept file takes, and the question before one is deleted that asks. */
function useStorage() {
  const { t } = useLocale();
  const { prefs: { cleared }, set } = usePrefs();
  const [asked, setAsked] = useState<Kind | 'downloaded'>('siteData');
  const [isAsking, setAsking] = useState(false);
  const sizeIs = (kind: Kind) => (cleared.includes(kind) ? 0 : KINDS[kind].size);
  const clear = (...kinds: Kind[]) => set({ cleared: [...new Set([...cleared, ...kinds])] });
  const ask = (what: Kind | 'downloaded') => {
    setAsked(what);
    setAsking(true);
  };
  const [title, message, confirm] = asked === 'downloaded' ? [t('settings_downloaded_files_delete_all_title'), t('settings_downloaded_files_delete_all_message'), t('action_delete')] : (KINDS[asked].asks ?? ['', '', '']).map((key) => (key ? t(key) : ''));
  const question = (
    <Dialog
      isOpen={isAsking} title={title} message={message} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)}
      confirm={{ label: confirm, isRisky: true, onConfirm: () => { setAsking(false); clear(...(asked === 'downloaded' ? DOWNLOADED : [asked])); } }}
    />
  );
  return { sizeIs, remove: (kind: Kind) => (KINDS[kind].asks ? ask(kind) : clear(kind)), ask, question };
}

function SizeRow({ label, size, action, told, onDelete }: { label: string; size: number; action?: string; told?: string; onDelete?: () => void }) {
  const row = useFlash(label);
  return (
    <div ref={row as React.RefObject<HTMLDivElement>} className={`size-row ${action ? 'acts' : ''}`}>
      <Text of="body-medium" className="settings-label lines">{label}</Text>
      <Text of="body-small" className="faint">{sizeOf(size)}</Text>
      {action ? <Pressable className="text-button" aria-label={told && `${told}, ${action}`} disabled={!size} onClick={onDelete}><Text of="label-large">{action}</Text></Pressable> : null}
    </div>
  );
}

function KindRow({ kind, size, onDelete }: { kind: Kind; size: number; onDelete: () => void }) {
  const { t } = useLocale();
  const label = t(KINDS[kind].name);
  if (kind === 'mailCache') return <SizeRow label={label} size={size} action={t('school_mail_clear_cache')} onDelete={onDelete} />;
  return <SizeRow label={label} size={size} action={kind === 'mailBodies' ? t('school_mail_delete') : t('action_delete')} told={t('settings_storage_delete_kind', label)} onDelete={onDelete} />;
}

/** What one page of the app keeps, at the end of its settings (PageStorageSection). */
export function PageStorage({ kinds, note }: { kinds: readonly Kind[]; note?: string }) {
  const { t } = useLocale();
  const { sizeIs, remove, question } = useStorage();
  return <><Title isLarge>{t('settings_storage_title')}</Title><Card>{kinds.map((kind) => <KindRow key={kind} kind={kind} size={sizeIs(kind)} onDelete={() => remove(kind)} />)}</Card>{note ? <Note>{note}</Note> : null}{question}</>;
}

/** What the app keeps on the phone (StorageScreen.kt). */
export function StoragePage() {
  const { t } = useLocale();
  const { sizeIs, remove, ask, question } = useStorage();
  const sum = (kinds: readonly Kind[]) => kinds.reduce((all, kind) => all + sizeIs(kind), 0);
  const row = (kind: Kind) => <KindRow key={kind} kind={kind} size={sizeIs(kind)} onDelete={() => remove(kind)} />;
  return (
    <PushedPage title={t('settings_storage_title')}>
      <div className="settings">
        <Card><SizeRow label={t('settings_storage_total')} size={sum(Object.keys(KINDS) as Kind[])} /></Card>
        <Gap />
        <Title>{t('settings_downloaded_files_title')}</Title>
        <Gap high={4} />
        <Card>{DOWNLOADED.map(row)}<ActionRow label={t('settings_downloaded_files_delete_all')} isRisky isOff={!sum(DOWNLOADED)} onDo={() => ask('downloaded')} /></Card>
        <Note>{t('settings_downloaded_files_footer')}</Note>
        <Gap high={16} />
        <Title>{t('feature_school_mail')}</Title>
        <Gap high={4} />
        <Card>{row('mailCache')}{row('mailBodies')}</Card>
        <Note>{t('school_mail_storage_footer')}</Note>
        <Gap high={16} />
        <Title>{t('settings_browser_in_app')}</Title>
        <Gap high={4} />
        <Card>{row('siteData')}</Card>
        {question}
      </div>
    </PushedPage>
  );
}
