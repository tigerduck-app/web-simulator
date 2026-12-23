import { useLocale } from '../../lib/i18n';
import { BarButtons } from '../../ui/bar';
import { useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { bodyUrl } from './files';

/** A document as its pages. iOS shows these in Quick Look, whose own controls are the system's. */
export default function FilePreview({ name, body }: { name: string; body: string }) {
  const { t } = useLocale();
  const sheet = useSheet()!;
  return (
    <Page title={name} heading="center" className="preview" leading={<BarButtons items={[{ label: t('action_close'), onClick: sheet.dismiss }]} />}>
      <img src={bodyUrl(body)} alt={name} draggable={false} />
    </Page>
  );
}
