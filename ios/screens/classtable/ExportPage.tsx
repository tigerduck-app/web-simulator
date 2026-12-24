import { useMemo, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { BackButton } from '../../ui/bar';
import { currentTerm } from '../../lib/schedule';
import { List, PickerRow, Section, ToggleRow } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { CopyLink } from './CopyLink';
import { QrCode } from './QrCode';
import { encodeClassTable, encodeTat, linkOf } from './shareCode';
import { OWN_ID, termLabel, useOwnCourses } from './tables';
import './classtable.css';

/** The app's ClassTableExportPage: the student's courses as a code that anyone may import. */
export function ExportPage() {
  const { t } = useLocale();
  const { pop } = useNav();
  const courses = useOwnCourses();
  const [opened] = useState(() => Date.now());
  const term = currentTerm(opened);
  const semester = `${term.year}${term.semester}`;
  const [chosen, setChosen] = useState<'all' | 'term'>('term');
  const [tat, setTat] = useState(false);
  const usesTat = tat && chosen === 'term';
  const code = useMemo(
    () => usesTat ? encodeTat(OWN_ID, semester, courses) : encodeClassTable(OWN_ID, opened, semester, courses.map(({ courseNo }) => courseNo)),
    [usesTat, semester, courses, opened]
  );
  const label = chosen === 'all' ? t('class_table_share_all_semesters') : termLabel(term);
  if (!courses.length) return <Page title={t('class_table_export')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />}>{null}</Page>;

  return (
    <Page title={t('class_table_export')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />} trailing={<CopyLink link={linkOf(code)} />}>
      <List>
        <Section className="export-code">
          <QrCode text={code} level="M" label={t('a11y_class_table_share_qr')} />
          <p className="list-subtitle">{`${OWN_ID} · ${label}`}</p>
        </Section>
        <Section>
          <PickerRow
            title={t('class_table_semester_picker_label')}
            value={chosen}
            options={[{ value: 'all', label: t('class_table_share_all_semesters') }, { value: 'term', label: termLabel(term) }]}
            onChange={(next) => {
              setChosen(next);
              if (next === 'all') setTat(false);
            }}
          />
          <ToggleRow label={t('class_table_share_tat_compatible')} on={usesTat} disabled={chosen === 'all'} onChange={setTat} />
        </Section>
      </List>
    </Page>
  );
}
