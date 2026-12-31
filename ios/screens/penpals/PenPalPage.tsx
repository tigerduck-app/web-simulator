import { useEffect } from 'react';
import { k, useLocale } from '../../lib/i18n';
import { BackButton } from '../../ui/bar';
import { List, Row, Section, ToggleRow } from '../../ui/list';
import { han } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import type { Shared } from '../../lib/demo';
import { usePersonDialogs } from '../classtable/menus';
import { useClassTables } from '../classtable/tables';
import '../classtable/classtable.css';

const SHARED: [Shared, string][] = [
  ['latest_class_table', k('pen_pal_switch_latest')],
  ['past_class_tables', k('pen_pal_switch_past')],
  ['clubs', k('pen_pal_switch_clubs')],
  ['assignments', k('pen_pal_switch_assignments')],
];

/** The app's PenPalSwitchesView: what a pen pal may see of the student. `from` is the key of the page before's title. */
export function PenPalPage({ id, from }: { id: string; from: string }) {
  const { t } = useLocale();
  const { pop } = useNav();
  const { people, allow } = useClassTables();
  const { end } = usePersonDialogs();
  const person = people.find((one) => one.id === id);
  const gone = !person;
  useEffect(() => {
    if (gone) pop();
  }, [gone, pop]);
  if (!person?.allows) return <Page title="" heading="center" leading={<BackButton label={t(from)} onClick={pop} />}>{null}</Page>;
  const { allows } = person;

  return (
    <Page title={person.name} heading="center" leading={<BackButton label={t(from)} onClick={pop} />}>
      <List>
        <Section className="penpal-head">
          <p className="title-2 bold">{han(person.fallback)}</p>
          <p className="list-subtitle">{person.id}</p>
        </Section>
        <Section header={t('pen_pal_allow_section')}>
          {SHARED.map(([shared, label]) => <ToggleRow key={shared} label={t(label)} on={allows[shared]} onChange={(on) => allow(id, shared, on)} />)}
        </Section>
        <Section>
          <Row className="row-centered" title={t('pen_pal_end')} tint="destructive" onClick={() => end(person)} />
        </Section>
      </List>
    </Page>
  );
}
