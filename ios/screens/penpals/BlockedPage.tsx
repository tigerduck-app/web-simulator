import { useLocale } from '../../lib/i18n';
import { EmptyState } from '../../ui/EmptyState';
import { sf } from '../../ui/Icon';
import { Page } from '../../ui/Page';

/** The app's PenPalBlockedView, where the demo account has nobody. */
export function BlockedPage() {
  const { t } = useLocale();
  return <Page title={t('pen_pal_blocked_title')} hidesBack overlay={<div className="page-empty"><EmptyState icon={sf('hand.raised')} title={t('pen_pal_blocked_empty')} /></div>}>{null}</Page>;
}
