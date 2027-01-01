import { useContext, useEffect, useMemo } from 'react';
import { FEATURES } from '../../features';
import { demoTime, text, type Shared } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { TabRoute } from '../../lib/tabRoute';
import { dateTime, fullDate, hhmm, spokenDate, spokenShortDate, useNow } from '../../lib/time';
import { Avatar } from '../../ui/Avatar';
import { BackButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { LinesSpan, setLine } from '../../ui/Lines';
import { List, Row, Section, ToggleRow, useJoined } from '../../ui/list';
import { NavStack, useNav } from '../../ui/NavStack';
import { useOverlays, useSheet } from '../../ui/overlays';
import { Page } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Ribbon } from '../../ui/Ribbon';
import { usePersonDialogs } from '../classtable/menus';
import { mayRead, penPalData, useClassTables } from '../classtable/tables';
import { relative } from '../home/HomeScreen';
import { ReportPage } from './ReportPage';
import { SharedAssignmentPage, type SharedAssignment } from './SharedAssignmentPage';
import './penpals.css';

const SHARED: [Shared, string, ReturnType<typeof sf>][] = [
  ['latest_class_table', k('pen_pal_switch_latest'), sf('calendar.day.timeline.left', 'regular', 'small')],
  ['past_class_tables', k('pen_pal_switch_past'), sf('clock.arrow.circlepath', 'regular', 'small')],
  ['clubs', k('pen_pal_switch_clubs'), sf('person.3', 'regular', 'small')],
  ['assignments', k('pen_pal_switch_assignments'), sf('doc.text', 'regular', 'small')],
];

/** The app's PenPalPage. `from` is the key of the page before's title; the pages of the pen pals list and the inbox show no way back but the swipe. */
export function PenPalPage({ id, from }: { id: string; from?: string }) {
  const { t, locale } = useLocale();
  const joined = useJoined();
  const nav = useNav();
  const inSheet = useSheet();
  const showTab = useContext(TabRoute);
  const { sheet } = useOverlays();
  const { people, allow, show } = useClassTables();
  const { rename, end } = usePersonDialogs();
  const person = people.find((one) => one.id === id);
  const penPal = penPalData(id);
  const gone = !person;
  const { pop, popTo, depth } = nav;
  useEffect(() => {
    // With what lies over it; React cannot draw the way back at once from inside an effect.
    if (gone) queueMicrotask(() => popTo(depth - 1));
  }, [gone, popTo, depth]);
  const assignments = useMemo((): SharedAssignment[] | null => penPal && mayRead(penPal, 'assignments')
    ? (penPal.assignments ?? []).map((one) => ({
        id: String(one.id),
        title: text(one.title, locale),
        courseName: text(penPal.courses?.find(({ courseNo }) => courseNo === one.courseNo)?.name, locale),
        due: demoTime(one.due)!,
        description: text(one.description, locale),
      })).sort((a, b) => a.due - b.due)
    : null, [penPal, locale]);

  const bar = from ? { heading: 'center', leading: <BackButton label={t(from)} onClick={pop} /> } as const : { heading: 'none', hidesBack: true, className: 'pen-pal-barless' } as const;
  if (!person?.allows || !penPal) return <Page title="" {...bar}>{null}</Page>;
  const { allows } = person;
  const paired = demoTime(penPal.pairedAt)!;
  const identity = [person.fallback, id].filter((one) => one !== person.name);
  const showClassTable = () => {
    show(id);
    // Such a sheet is over the class table itself.
    if (inSheet) inSheet.dismiss();
    else if (!showTab('classTable')) nav.push(FEATURES.classTable.page(true));
  };

  return (
    <Page title="" {...bar}>
      <List className="pen-pal-page">
        <Section className="pen-pal-head">
          <Pressable press="none" className="pen-pal-identity" aria-label={joined(person.name, identity.join(' '))} aria-description={t('class_table_rename_title')} onClick={() => rename(person)}>
            <Avatar name={person.fallback} studentId={id} size={88} />
            <span className="pen-pal-name"><LinesSpan className="title-2 bold">{person.name}</LinesSpan><Icon name={sf('pencil', 'black')} size={15} /></span>
            <span className="lines digits">{identity.map((line) => <span key={line}>{line}</span>)}</span>
          </Pressable>
        </Section>
        {mayRead(penPal, 'classTable') && penPal.courses?.length ? (
          <Section><Row icon={sf('calendar', 'regular', 'large')} title={t('pen_pal_show_class_table')} tint="accent" onClick={showClassTable} /></Section>
        ) : null}
        {assignments ? (
          <Section header={t('pen_pal_assignments_title')}>
            {assignments.length ? assignments.map((one) => (
              <AssignmentRow key={one.id} item={one} onClick={() => nav.push(<SharedAssignmentPage assignment={one} />)} />
            )) : <Row className="pen-pal-done" icon={sf('checkmark.circle', 'regular', 'large')} title={t('pen_pal_assignments_empty')} />}
          </Section>
        ) : null}
        <Section header={t('pen_pal_allow_section')}>
          {SHARED.map(([shared, label, icon]) => <ToggleRow key={shared} icon={icon} label={t(label)} on={allows[shared]} onChange={(on) => allow(id, shared, on)} />)}
        </Section>
        <Section>
          <Row title={t('pen_pal_report')} tint="accent" onClick={() => sheet(<NavStack root={<ReportPage studentId={id} name={person.fallback} />} />)} />
          <Row title={t('pen_pal_end_since', fullDate(paired))} label={t('pen_pal_end_since', spokenDate(paired, locale))} tint="destructive" onClick={() => end(person)} />
        </Section>
      </List>
    </Page>
  );
}

/** Home's row in a list of iOS's. */
function AssignmentRow({ item, onClick }: { item: SharedAssignment; onClick: () => void }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const past = item.due <= now;
  const left = past ? '' : relative(t, item.due - now);
  return (
    <Row navigates className="pen-pal-assignment" label={[item.title, item.courseName, left, `${spokenShortDate(item.due, locale, now)} ${hhmm(item.due)}`, past && t('assignment_status_overdue')].filter(Boolean).join(', ')} onClick={onClick}>
      <Ribbon status={past ? 'overdue' : undefined} />
      <span className="pen-pal-due">
        <span className="home-line"><LinesSpan className="home-name">{item.title}</LinesSpan><span className="caption">{left}</span></span>
        <span className="home-line caption secondary"><span className="one-line">{setLine(item.courseName)}</span><span>{dateTime(item.due, now)}</span></span>
      </span>
    </Row>
  );
}
