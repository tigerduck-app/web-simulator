import { useLocale } from '../../lib/i18n';
import { fullDateTime, spokenDateTime } from '../../lib/time';
import { Lines } from '../../ui/Lines';
import { Page } from '../../ui/Page';
import { Back, Title } from '../course/parts';
import './penpals.css';

export interface SharedAssignment {
  id: string;
  title: string;
  courseName: string;
  due: number;
  description: string;
}

/** The app's SharedAssignmentView: the viewer is not in the course on Moodle, so the description is all there is. */
export function SharedAssignmentPage({ assignment: { title, due, description }, from }: { assignment: SharedAssignment; from?: string }) {
  const { t, locale } = useLocale();
  return (
    <Page title="" heading="none" className="shared-assignment" leading={<Back to={from} />}>
      <Title className="title-2 bold">{title}</Title>
      <p className="shared-due">
        <span>{t('assignment_detail_due')}</span>
        <span className="digits" aria-label={spokenDateTime(due, locale)}>{fullDateTime(due)}</span>
      </p>
      {description ? <><i className="hairline" /><Lines className="body">{description}</Lines></> : null}
    </Page>
  );
}
