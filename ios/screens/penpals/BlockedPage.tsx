import { useLocale } from '../../lib/i18n';
import { EmptyState } from '../../ui/EmptyState';
import { sf } from '../../ui/Icon';
import { Section } from '../../ui/list';
import { Page } from '../../ui/Page';
import { usePenPalBlocks } from './blocks';
import { StudentRow, Students } from './StudentRow';

/** The app's PenPalBlockedView. */
export function BlockedPage() {
  const { t } = useLocale();
  const { blocked, unblock } = usePenPalBlocks();
  return (
    <Page title={t('pen_pal_blocked_title')} hidesBack overlay={blocked.length ? null : <div className="page-empty"><EmptyState icon={sf('hand.raised')} title={t('pen_pal_blocked_empty')} /></div>}>
      <Students ids={blocked.map(({ studentId }) => studentId)}>
        {blocked.length ? (
          <Section>
            {blocked.map(({ studentId, name }) => (
              <StudentRow key={studentId} studentId={studentId} name={name} label={[name, studentId].filter(Boolean).join(', ')} action={t('pen_pal_unblock')} onAction={() => unblock(studentId)} />
            ))}
          </Section>
        ) : null}
      </Students>
    </Page>
  );
}
