import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite } from '../../lib/link';
import { useNav } from '../../lib/nav';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { SearchList } from '../../ui/SearchList';
import { Text } from '../../ui/Text';
import { useMail } from '../mail/mailbox';
import { useSession } from '../../lib/session';
import { DEPARTMENT_NAMES, memberIn, membersOf, OWN_ID, placeIn, ROLE_NAMES, type Person } from './moodle';
import { Avatar, MoodlePage, useCourse } from './parts';
import { useMoodle } from './state';
import { PushedPage } from '../../ui/Page';

/** The people of a course (MoodleMembersScreen). */
export function MembersPage() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { courseNo, course } = useCourse();
  const { isPinned, setPinned } = useMoodle();
  const [query, setQuery] = useState('');
  const sections = membersOf(course, locale, { query, isPinned, departmentOf: (key) => t(DEPARTMENT_NAMES[key][1]) });
  return (
    <MoodlePage title={t('course_detail_members_label')} path={`/user/index.php?id=${course.moodleId}`} items={[{ label: t('course_members_pin_myself'), checked: isPinned, onSelect: () => setPinned(!isPinned) }]}>
      <SearchList query={query} onQuery={setQuery} hasNone={!sections.length} className="members">
        {sections.map(({ role, people }) => (
          <section key={role}>
            <div className="members-head faint"><Text of="label-large">{t(ROLE_NAMES[role])}</Text><Text of="label-large">{String(people.length)}</Text></div>
            <div className="moodle-card">{people.map((one) => <Row key={one.id} person={one} onOpen={() => push('course/member', placeIn(courseNo, one.id))} />)}</div>
          </section>
        ))}
      </SearchList>
    </MoodlePage>
  );
}

function Row({ person: { id, name, studentId, department }, onOpen }: { person: Person; onOpen: () => void }) {
  const { t } = useLocale();
  const isMe = id === OWN_ID;
  const line = [studentId, department && t(DEPARTMENT_NAMES[department][1])].filter(Boolean).join(' · ');
  return (
    <Pressable className="member" aria-label={isMe ? `${name}, ${t('course_member_me')}` : name} aria-description={line} onClick={onOpen}>
      <Avatar name={name} size={40} />
      <span className="member-words">
        <span><Text of="body-large" className="cut">{name}</Text>{isMe ? <span className="tag"><Text of="label-small">{t('course_member_me')}</Text></span> : null}</span>
        {studentId ? <Text of="body-medium" className="cut">{line}</Text> : null}
      </span>
      <Icon name={icon('ChevronRight')} className="settings-chevron" />
    </Pressable>
  );
}

/** One of them (MoodleMemberScreen). What Moodle itself opens for is not drawn. */
export function MemberPage() {
  const { t, locale } = useLocale();
  const { push } = useNav();
  const { mail } = useSession();
  const { setDraft } = useMail();
  const { course, ids: [id] } = useCourse();
  const { name, role, studentId, department, email, description, interests } = memberIn(course, id, locale)!;
  const rows: [string, string][] = [];
  if (studentId) rows.push([t('sign_in_student_id'), studentId]);
  if (department) rows.push([t('course_member_department'), t(DEPARTMENT_NAMES[department][0])]);
  const openSite = useMoodleSite();
  // With no mailbox signed in, the app leaves it to another one.
  const write = () => {
    if (!mail) return;
    setDraft({ kind: 'new', to: email });
    push('mail/compose');
  };
  return (
    <PushedPage
      title="" className="moodle"
      actions={<Pressable className="icon-button" aria-label={t('action_open_in_moodle')} onClick={() => openSite(`/user/view.php?id=${id}&course=${course.moodleId}`)}><Icon name={icon('automirrored/filled/OpenInNew')} /></Pressable>}
      floating={id === OWN_ID ? <Pressable className="fab round" aria-label={t('course_member_edit_on_moodle')} onClick={() => openSite('/user/edit.php')}><Icon name={icon('Edit')} /></Pressable> : null}
    >
      <div className={`profile ${id === OWN_ID ? 'own' : ''}`}>
        <Avatar name={name} size={88} />
        <Text of="headline-small" className="profile-name">{name}</Text>
        <Text of="body-medium" className="faint">{t(ROLE_NAMES[role])}</Text>
        {rows.length || email ? (
          <div className="moodle-card profile-rows">
            {rows.map(([label, value]) => <div key={label}><Text of="body-medium" className="faint">{label}</Text><Text of="body-medium" className="lines">{value}</Text></div>)}
            {email ? <div><Text of="body-medium" className="faint">{t('course_member_email')}</Text><Pressable className="profile-mail" onClick={write}><Text of="body-medium" className="cut">{email}</Text></Pressable></div> : null}
          </div>
        ) : null}
        {description ? <Text of="body-medium" className="lines profile-words">{description}</Text> : null}
        {interests.length ? <div className="profile-tags">{interests.map((one, i) => <span key={i} className="tag"><Text of="label-medium">{`#${one}`}</Text></span>)}</div> : null}
      </div>
    </PushedPage>
  );
}
