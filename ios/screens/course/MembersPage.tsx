import { useEffect, useState } from 'react';
import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { Avatar } from '../../ui/Avatar';
import { BarButtons } from '../../ui/bar';
import { Disclosure, FloatingCircle, TintBadge } from '../../ui/controls';
import { useSettings } from '../../lib/settings';
import { sf } from '../../ui/Icon';
import { han, Lines, setLine } from '../../ui/Lines';
import { useNav } from '../../ui/NavStack';
import { Page } from '../../ui/Page';
import { useOverlays } from '../../ui/overlays';
import { Pressable } from '../../ui/Pressable';
import { NothingFound } from '../../ui/NothingFound';
import { useBrowser } from '../browser/Browser';
import { formatAddress } from '../mail/addresses';
import { ComposeSheet } from '../mail/ComposeSheet';
import '../mail/mail.css';
import { HoldBar } from '../mail/sendHold';
import { useKeepMembers } from '../settings/storage';
import { DEPARTMENT_NAMES, isOwn, memberSections, moodlePage, roleTitle, type Member } from './moodle';
import { Back, MoodleList } from './parts';

export function MembersPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const { settings, set } = useSettings();
  const [query, setQuery] = useState('');
  const sections = memberSections(course, query, settings, locale, t);
  const keep = useKeepMembers();
  useEffect(() => keep(course.courseNo), [course.courseNo]);
  return (
    <MoodleList
      className="members-list"
      title={t('course_detail_members_label')}
      page={moodlePage(`/user/index.php?id=${course.moodleId}`)}
      menu={[{
        items: [
          { label: t('course_members_pin_myself'), icon: sf('pin'), checked: settings.pinMyself, onSelect: () => set('pinMyself', !settings.pinMyself) },
          { label: t('course_members_show_guessed_departments'), icon: sf('graduationcap'), checked: settings.guessDepartments, onSelect: () => set('guessDepartments', !settings.guessDepartments) },
        ],
      }]}
      search={{ query, onChange: setQuery }}
    >
      {sections.length ? null : <NothingFound query={query.trim()} />}
      {sections.map(({ role, title, members }) => (
        <section key={role} className="members-section">
          <h2 className="members-head footnote secondary" aria-label={t(title)}>
            <span className="semibold">{t(title)}</span>
            <span className="digits">{members.length}</span>
          </h2>
          <div className="members-rows">
            <i className="card" />
            {members.map((member) => (
              <MemberRow key={member.id} member={member} open={() => nav.push(<MemberPage member={member} course={course} from={t('course_detail_members_label')} />)} />
            ))}
          </div>
        </section>
      ))}
    </MoodleList>
  );
}

function MemberRow({ member, open }: { member: Member; open: () => void }) {
  const { t } = useLocale();
  const own = isOwn(member);
  const department = member.department ? t(DEPARTMENT_NAMES[member.department][1]) : null;
  const subline = [member.studentId, department].filter(Boolean).join(' · ');
  return (
    <Pressable className="member-row" aria-label={own ? `${member.name}, ${t('course_member_me')}` : member.name} aria-description={subline} onClick={open}>
      <Avatar name={member.name} studentId={member.studentId} size={36} />
      <span className="member-text">
        <span className="member-name">
          <span className="one-line">{setLine(member.name)}</span>
          {own ? <TintBadge text={t('course_member_me')} /> : null}
        </span>
        {subline ? <span className="caption secondary digits one-line">{setLine(subline)}</span> : null}
      </span>
      <Disclosure />
    </Pressable>
  );
}

/** iOS measures a text that can be selected too narrow and cuts it. Its answers for the English departments: how wide, and where each line begins. */
const CUTS: Record<string, readonly [width: number, ...starts: number[]]> = { ba: [158, 0, 14], mi: [157, 0, 14], et: [162, 0, 14], cs: [157, 0, 14, 31] };

const CutValue = ({ children, cut: [width, ...starts] }: { children: string; cut: readonly [number, ...number[]] }) => (
  <span className="lines" style={{ width }}>
    {starts.map((start, i) => <span key={start} className="one-line member-cut">{children.slice(start, starts[i + 1])}</span>)}
  </span>
);

export function MemberPage({ member, course, from }: { member: Member; course: MoodleCourse; from?: string }) {
  const { locale, t } = useLocale();
  const open = useBrowser();
  const overlays = useOverlays();
  const { settings } = useSettings();
  const own = isOwn(member);
  const page = moodlePage(`/user/view.php?id=${member.id}&course=${course.moodleId}`);
  // Without the school mailbox the app hands the address to the phone's own mail app, which is not here.
  const write = () => {
    if (settings.mailSignedIn) overlays.sheet(<ComposeSheet mode="new" to={formatAddress({ name: member.name, address: member.email! })} />);
  };
  const rows = [
    member.studentId ? { label: t('sign_in_student_id'), value: member.studentId, cut: undefined } : null,
    member.department ? { label: t('course_member_department'), value: t(DEPARTMENT_NAMES[member.department][0]), cut: locale === 'en' ? CUTS[member.department] : undefined } : null,
    member.email ? { label: t('course_member_email'), value: member.email, email: true, cut: undefined } : null,
  ].filter((row) => row !== null);
  return (
    <Page
      title=""
      heading="none"
      leading={<Back to={from} />}
      className="moodle-article member"
      trailing={<BarButtons items={[{ icon: sf('arrow.up.right.square', 'medium', 'large'), label: t('action_open_in_moodle'), onClick: () => open(page) }]} />}
      overlay={
        <>
          <div className="mail-bottom member-hold"><HoldBar /></div>
          {own ? (
            <div className="member-edit"><FloatingCircle icon={sf('pencil', 'black')} label={t('course_member_edit_on_moodle')} onClick={() => open(moodlePage('/user/edit.php'))} /></div>
          ) : null}
        </>
      }
    >
      <div className="member-profile" data-own={own ? '' : undefined}>
        <div className="member-head">
          <Avatar name={member.name} studentId={member.studentId} size={88} />
          <h1 className="title-2 bold one-line">{han(member.name)}</h1>
          <p className="subheadline secondary">{t(roleTitle(member.role))}</p>
        </div>
        {rows.length ? (
          <div className="card member-details">
            {rows.map((row) => (
              <div key={row.label} className="detail-fact body">
                <span className="secondary">{row.label}</span>
                {row.email ? <Pressable className="member-email" role="link" data-shown={row.value} onClick={write}>{row.value}</Pressable> : row.cut ? <CutValue cut={row.cut}>{row.value}</CutValue> : <span>{row.value}</span>}
              </div>
            ))}
          </div>
        ) : null}
        {member.description ? <Lines className="member-about">{member.description}</Lines> : null}
        {member.interests.length ? (
          <div className="member-interests">
            {member.interests.map((interest) => <TintBadge key={interest} text={`#${interest}`} large />)}
          </div>
        ) : null}
      </div>
    </Page>
  );
}
