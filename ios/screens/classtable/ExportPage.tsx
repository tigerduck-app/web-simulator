import { useMemo, useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { BackButton, BarButton } from '../../ui/bar';
import { List, PickerRow, Section, ToggleRow } from '../../ui/list';
import { sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { QrCode } from './QrCode';
import { encodeClassTable, encodeTat } from './shareCode';
import { OWN_ID, sameTerm, termLabel, useClassTables, useSharedTerms } from './tables';
import './classtable.css';

/** The app's ClassTableExportPage: the student's courses as a code that anyone may import. */
export function ExportPage() {
  const { t } = useLocale();
  const { pop } = useNav();
  const { toast } = useOverlays();
  const [opened] = useState(() => Date.now());
  const terms = useSharedTerms(opened);
  const { term: shown } = useClassTables();
  // The term that the class table shows, or `all`.
  const [chosen, setChosen] = useState(() => (terms.find(({ term }) => shown && sameTerm(term, shown)) ?? terms[0])?.semester ?? 'all');
  const [tat, setTat] = useState(false);
  const one = terms.find(({ semester }) => semester === chosen);
  const usesTat = tat && one !== undefined;
  const code = useMemo(
    () => (!terms.length ? '' : usesTat ? encodeTat(OWN_ID, one) : encodeClassTable(OWN_ID, opened, one ? [one] : terms)),
    [usesTat, one, terms, opened]
  );
  const label = one ? termLabel(one.term) : t('class_table_share_all_semesters');
  if (!terms.length) return <Page title={t('class_table_export')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />}>{null}</Page>;

  // Nothing here writes to the visitor's clipboard.
  const copy = <BarButton label={t('class_table_share_copy_link')} icon={sf('link', 'medium', 'large')} onClick={() => toast(t('class_table_share_link_copied'))} />;

  return (
    <Page title={t('class_table_export')} heading="center" leading={<BackButton label={t('feature_class_table')} onClick={pop} />} trailing={copy}>
      <List>
        <Section className="export-code">
          <QrCode text={code} label={t('a11y_class_table_share_qr')} />
          <p className="list-subtitle">{`${OWN_ID} · ${label}`}</p>
        </Section>
        <Section>
          <PickerRow
            title={t('class_table_semester_picker_label')}
            value={chosen}
            options={[{ value: 'all', label: t('class_table_share_all_semesters') }, ...terms.map(({ term, semester }) => ({ value: semester, label: termLabel(term) }))]}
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
