import { useRef, useState } from 'react';
import { comingDay, text, type Course } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useNav } from '../../lib/nav';
import { dayOf, midnightOf, MINUTE_MS, minutesOf } from '../../lib/time';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Menu, type MenuItem } from '../../ui/Menu';
import { TabPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { CourseSheet } from '../course/CourseSheet';
import { ClubSheet, type ClubItem } from '../home/ClubSheet';
import { ColorSheet } from './ColorSheet';
import { PersonNameDialog, RemoveDialog } from './PersonDialogs';
import { RenameDialog } from './RenameDialog';
import { useTables } from './state';
import { switcherItems } from './switcher';
import { nameOf, TERMS, type Activity, type Lesson, type Owner } from './table';
import { Timetable, type CourseAction } from './Timetable';

/** The class table (ClassTableScreen.kt): the student's own, or one of the people they keep, which nothing changes. */
export function ClassTableScreen() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { owner, show, ownName, people, open, share, courses, activities, names, term: ownTerm, setTerm, remove, reset } = useTables();
  const [menu, setMenu] = useState<'more' | 'term' | 'owner'>();
  const [asked, setAsked] = useState<{ action: CourseAction; course: Course }>();
  const [isResetting, setResetting] = useState(false);
  const [lesson, setLesson] = useState<Lesson>();
  const [club, setClub] = useState<ClubItem>();
  const [renamed, setRenamed] = useState<Owner>();
  const [removed, setRemoved] = useState<'classmate'>();
  const more = useRef<HTMLButtonElement>(null);
  const [term, whose] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)];
  const close = () => setMenu(undefined);
  const shownTerm = owner === 'own' ? ownTerm : TERMS[0];
  const isNow = shownTerm === TERMS[0];
  const hasTable = courses.length > 0 || activities.length > 0;
  const person = people.find(({ id }) => id === owner);
  const credits = courses.reduce((sum, course) => sum + (course.credits ?? 0), 0);
  const heading = `${person ? text(person.name, locale) : ownName} · ${t('class_table_total_credits_value', credits)}`;

  // What has no page here yet closes the menu and does nothing more.
  const none = () => {};
  const exports: MenuItem[] = [
    { label: t('class_table_export_screenshot'), icon: icon('Share'), isOff: !hasTable, onSelect: none },
    // The demo account has no calendar of the term, which the file needs.
    { label: t('class_table_export_ics'), icon: icon('CalendarMonth'), isOff: true, onSelect: none },
  ];
  const settings: MenuItem = { label: t('action_settings'), icon: icon('Settings'), onSelect: () => push('settings/class-table') };
  const items: MenuItem[][] = person ? [
    exports,
    [
      { label: t('class_table_rename_title'), icon: icon('Edit'), onSelect: () => setRenamed(owner) }, settings,
      ...(owner === 'classmate' ? [{ label: t('class_table_remove'), icon: icon('Delete'), isRisky: true, onSelect: () => setRemoved('classmate') }] : []),
    ],
  ] : [
    [{ label: t('add_course_title'), icon: icon('Add'), onSelect: () => open('course') }, { label: t('class_table_subscribe_clubs'), icon: icon('Groups'), isOff: !isNow, onSelect: () => open('clubs') }],
    [{ label: t('class_table_share'), icon: icon('QrCode'), onSelect: () => share('penPal') }],
    exports,
    [settings, { label: t('class_table_reset_title'), icon: icon('Sync'), isRisky: true, onSelect: () => setResetting(true) }],
  ];
  const openClub = ({ name, club: of, location, color, weekday, start, end }: Activity) => {
    const midnight = midnightOf(comingDay(weekday, dayOf(Date.now())));
    setClub({ title: text(name, locale), color, start: midnight + minutesOf(start) * MINUTE_MS, end: midnight + minutesOf(end) * MINUTE_MS, club: { name: text(of, locale), location: text(location, locale) } });
  };
  const ask = (action: CourseAction, course: Course) => setAsked({ action, course });
  const isAsked = (action: CourseAction) => asked?.action === action;
  const answer = () => setAsked(undefined);

  return (
    <TabPage
      title={t('feature_class_table')} className="class-table"
      actions={<>
        <Pressable ref={more} className="icon-button" aria-label={t('class_table_more_actions')} aria-expanded={menu === 'more'} onClick={() => setMenu('more')}><Icon name={icon('MoreVert')} /></Pressable>
        <Menu isOpen={menu === 'more'} from={more} onClose={close} sections={items} />
      </>}
    >
      <div className="table-bar">
        <Pressable className="table-term" aria-expanded={menu === 'term'} onClick={() => setMenu('term')}><i ref={term} className="menu-anchor" /><Text of="body-medium">{shownTerm}</Text><Icon name={icon('ArrowDropDown')} /></Pressable>
        <Menu isOpen={menu === 'term'} from={term} onClose={close} sections={[(owner === 'own' ? TERMS : [shownTerm]).map((one) => ({ label: one, isCurrent: one === shownTerm, // Somebody else's term is not the student's pick.
          onSelect: () => owner === 'own' && setTerm(one) }))]} />
        <Pressable className="table-owner" aria-label={`${t('a11y_class_table_switch')}, ${heading}`} aria-expanded={menu === 'owner'} onClick={() => setMenu('owner')}>
          <i ref={whose} className="menu-anchor" />
          <Text of="body-small">{heading}</Text><Icon name={icon('UnfoldMore')} size={18} />
        </Pressable>
        <Menu isOpen={menu === 'owner'} from={whose} onClose={close} sections={switcherItems({ first: { label: t('action_scan'), icon: icon('QrCodeScanner'), onSelect: () => open('scanner') }, owner, ownName, people, others: t('class_table_list_section_other'), locale, onShow: show })} />
      </div>
      {hasTable ? <Timetable onOpen={setLesson} onAct={ask} onClub={openClub} /> : (
        <div className="empty">
          <Icon name={icon('automirrored/filled/MenuBook')} size={48} />
          <Text of="title-medium">{t('home_time_slider_no_courses')}</Text>
          <Paragraph of="body-small">{t('class_table_empty_message')}</Paragraph>
        </div>
      )}

      <Dialog
        isOpen={isAsked('delete')} title={asked ? t('class_table_delete_confirm', nameOf(asked.course, names, locale)) : ''}
        confirm={{ label: t('class_table_delete'), isRisky: true, // It is pressed once more as it goes, and has its answer by then.
          onConfirm: () => { if (asked) remove(asked.course.courseNo); answer(); } }}
        dismiss={t('action_cancel')} onDismiss={answer}
      />
      <Dialog
        isOpen={isResetting} title={t('class_table_reset_title_with_semester', shownTerm)} message={t('class_table_reset_message')}
        confirm={{ label: t('action_reset'), onConfirm: () => { reset(); setResetting(false); } }}
        dismiss={t('action_cancel')} onDismiss={() => setResetting(false)}
      />
      <RenameDialog course={isAsked('rename') ? asked!.course : undefined} onClose={answer} />
      <ColorSheet course={isAsked('paint') ? asked!.course : undefined} onClose={answer} />
      <CourseSheet lesson={lesson} isTheirs={owner !== 'own'} isPal={owner === 'penPal'} onClose={() => setLesson(undefined)} />
      <PersonNameDialog who={renamed} onClose={() => setRenamed(undefined)} />
      <RemoveDialog who={removed} onClose={() => setRemoved(undefined)} />
      <ClubSheet item={club} onClose={() => setClub(undefined)} />
    </TabPage>
  );
}
