import { fileSize } from '../../lib/fileSize';
import { k, useLocale } from '../../lib/i18n';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { Row, Section, useJoined } from '../../ui/list';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { SettingsPage } from './parts';
import { useStorage, type StorageKind } from './storage';

const KINDS: Record<StorageKind, { title: string; icon: Symbol; color: string; ask?: [title: string, message?: string] }> = {
  moodleFiles: { title: k('settings_downloaded_files_moodle'), icon: sf('folder.fill', 'semibold'), color: 'var(--ios-orange)' },
  moodleData: { title: k('settings_storage_moodle_data'), icon: sf('person.crop.circle.fill', 'semibold'), color: 'var(--ios-yellow)' },
  mailAttachments: { title: k('settings_downloaded_files_mail'), icon: sf('paperclip', 'semibold'), color: 'var(--ios-teal)' },
  mailCache: { title: k('school_mail_cache_size'), icon: sf('envelope.fill', 'semibold'), color: 'var(--ios-blue)' },
  mail: { title: k('school_mail_storage_title'), icon: sf('tray.fill', 'semibold'), color: 'var(--ios-purple)', ask: [k('school_mail_storage_delete_title'), k('school_mail_storage_delete_message')] },
  browserDownloads: { title: k('browser_downloads'), icon: sf('arrow.down.circle.fill', 'semibold'), color: 'var(--green)', ask: [k('browser_downloads_delete_title')] },
  websiteData: { title: k('settings_storage_browser_data'), icon: sf('globe', 'semibold'), color: 'var(--gray)', ask: [k('settings_storage_browser_data_delete_title'), k('settings_storage_browser_data_delete_message')] },
};
export const STORAGE_SECTIONS: { title: string; kinds: StorageKind[] }[] = [
  { title: k('settings_downloaded_files_title'), kinds: ['moodleFiles', 'moodleData', 'mailAttachments'] },
  { title: k('feature_school_mail'), kinds: ['mailCache', 'mail'] },
  { title: k('settings_browser_in_app'), kinds: ['browserDownloads', 'websiteData'] },
];
export const storageTitle = (kind: StorageKind) => KINDS[kind].title;

function StorageRow({ kind }: { kind: StorageKind }) {
  const { t, locale } = useLocale();
  const { alert } = useOverlays();
  const { sizes, clear } = useStorage(locale);
  const { title, icon, color, ask } = KINDS[kind];
  const remove = () => {
    if (!ask) return clear(kind);
    alert({
      title: t(ask[0]),
      message: ask[1] && t(ask[1]),
      buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_delete'), role: 'destructive', onSelect: () => clear(kind) }],
    });
  };
  return (
    <Row className="settings-storage">
      <span className="settings-tile" style={{ background: color }}><Icon name={icon} size={15} /></span>
      <span className="list-texts"><span className="lines">{t(title)}</span></span>
      <span className="list-value body digits">{fileSize(sizes[kind])}</span>
      <Pressable className="settings-trash" aria-label={t('settings_storage_delete_kind', t(title))} disabled={!sizes[kind]} onClick={remove}><Icon name={sf('trash')} size={17} /></Pressable>
    </Row>
  );
}

export const StorageSection = ({ header, kinds }: { header: string; kinds: StorageKind[] }) => (
  <Section header={header}>{kinds.map((kind) => <StorageRow key={kind} kind={kind} />)}</Section>
);

export function StoragePage() {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const { sizes, total } = useStorage(locale);
  const used = (Object.keys(KINDS) as StorageKind[]).filter((kind) => sizes[kind]);
  return (
    <SettingsPage title={t('settings_storage_title')}>
      <Section>
        <Row mark={t('settings_storage_total')}>
          <span className="settings-total">
            <span className="settings-total-texts" role="group" aria-label={joined(t('settings_storage_total'), fileSize(total))}>
              <span>{t('settings_storage_total')}</span><span className="title-2 bold digits">{fileSize(total)}</span>
            </span>
            <span className="settings-bar" role={used.length ? 'img' : undefined} aria-hidden={!used.length} aria-label={joined(...used.map((kind) => `${t(KINDS[kind].title)} ${fileSize(sizes[kind])}`))}>
              {used.map((kind) => <i key={kind} style={{ width: `${(sizes[kind] / total) * 100}%`, background: KINDS[kind].color }} />)}
            </span>
          </span>
        </Row>
      </Section>
      {STORAGE_SECTIONS.map(({ title, kinds }) => <StorageSection key={title} header={t(title)} kinds={kinds} />)}
    </SettingsPage>
  );
}
