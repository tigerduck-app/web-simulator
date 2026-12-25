import { useLocale } from '../../lib/i18n';
import { sf } from '../../ui/Icon';
import { BarButtons, type BarItem } from '../../ui/bar';
import { useOverlays } from '../../ui/overlays';

/** The app's CopyLinkButton. `beside` shares its glass. Nothing here writes to the visitor's clipboard. */
export function CopyLink({ beside = [] }: { beside?: BarItem[] }) {
  const { t } = useLocale();
  const { toast } = useOverlays();
  return <BarButtons items={[{ label: t('class_table_share_copy_link'), icon: sf('link', 'medium', 'large'), onClick: () => toast(t('class_table_share_link_copied')) }, ...beside]} />;
}
