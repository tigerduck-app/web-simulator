import type { MoodleFile } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { BarButtons } from '../../ui/bar';
import { sf } from '../../ui/Icon';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { useShowFile } from './files';
import { fileSubline, kindOf, symbolOf } from './moodle';
import { FILE_INSET, ListRow, Rows } from './parts';

/** The app's ArchiveBrowser: what is in an archive. The demo account's have no folders. */
export default function ArchiveBrowser({ name, entries }: { name: string; entries: NonNullable<MoodleFile['entries']> }) {
  const { t, locale } = useLocale();
  const show = useShowFile();
  const sheet = useSheet()!;
  return (
    <Page
      title={name}
      heading="center"
      leading={<BarButtons items={[{ label: t('action_close'), onClick: sheet.dismiss }]} />}
      trailing={<BarButtons items={[{ icon: sf('square.and.arrow.up', 'medium', 'large'), label: t('file_viewer_share'), onClick: () => {} }]} />}
    >
      <div className="archive">
        <Rows>
          {entries.map((entry) => {
            const symbol = symbolOf(kindOf(entry.name));
            const subline = fileSubline(entry, null, Date.now(), locale);
            return {
              key: entry.name,
              inset: FILE_INSET,
              row: (
                <Pressable className="moodle-button" aria-label={entry.name} aria-description={subline} onClick={() => show(entry)}>
                  <ListRow icon={symbol.name} color={symbol.color} title={entry.name} subline={subline} />
                </Pressable>
              ),
            };
          })}
        </Rows>
      </div>
    </Page>
  );
}
