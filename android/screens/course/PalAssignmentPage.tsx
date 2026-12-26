import { text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { usePlace } from '../../lib/nav';
import { clock, MINUTE_MS, monthDay, useNow } from '../../lib/time';
import { PushedPage } from '../../ui/Page';
import { Text } from '../../ui/Text';
import { palAssignmentsOf } from './pal';

/** An assignment of a pen pal's (PenPalAssignmentScreen.kt): what it is, by when, and what is asked. */
export function PalAssignmentPage() {
  const { t, locale } = useLocale();
  const { of } = usePlace();
  const now = useNow(MINUTE_MS);
  const { title, due, description } = palAssignmentsOf(now).find(({ id }) => String(id) === of)!;
  return (
    <PushedPage title="">
      <article className="pal-assignment">
        <Text of="headline-small-semibold" className="lines">{text(title, locale)}</Text>
        <div><Text of="body-large">{t('assignment_detail_due')}</Text><Text of="body-large">{`${monthDay(due)} ${clock(due)}`}</Text></div>
        <hr />
        {text(description, locale).split('\n').map((line, i) => <Text key={i} of="body-large" className="lines">{line}</Text>)}
      </article>
    </PushedPage>
  );
}
