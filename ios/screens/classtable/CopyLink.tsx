import { useEffect, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { sf } from '../../ui/Icon';
import { BarButtons, type BarItem } from '../../ui/bar';

const SHOWN_MS = 1500;

/** The app's CopyLinkButton, whose link turns into a check mark for a moment. `beside` shares its glass. */
export function CopyLink({ link, beside = [] }: { link: string; beside?: BarItem[] }) {
  const { t } = useLocale();
  const [copies, setCopies] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copies) return;
    const timer = setTimeout(() => setCopied(false), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [copies]);
  useEffect(() => setCopied(false), [link]);
  return (
    <>
      <BarButtons
        items={[{
          label: t('class_table_share_copy_link'),
          icon: copied ? sf('checkmark', 'medium', 'large') : sf('link', 'medium', 'large'),
          onClick: () => {
            // A page that embeds the simulator may not let it use the clipboard.
            void navigator.clipboard?.writeText(link).catch(() => {});
            setCopied(true);
            setCopies((count) => count + 1);
          },
        }, ...beside]}
      />
      <span className="visually-hidden" role="status">{copied ? t('class_table_share_link_copied') : ''}</span>
    </>
  );
}
