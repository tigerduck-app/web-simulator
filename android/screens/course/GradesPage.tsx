import { useState } from 'react';
import { useLocale } from '../../lib/i18n';
import { useMoodleSite, useTextLink } from '../../lib/link';
import { icon, Icon } from '../../ui/Icon';
import { Pressable } from '../../ui/Pressable';
import { Rich } from '../../ui/Rich';
import { Text } from '../../ui/Text';
import { gradesOf, type Grade } from './moodle';
import { Held, MoodlePage, useCourse } from './parts';

/** A course's grades in Moodle (MoodleGradesScreen): the total, and each that counts for it. */
export function GradesPage() {
  const { t, locale } = useLocale();
  const { course } = useCourse();
  const { total, items } = gradesOf(course, locale);
  return (
    <MoodlePage title={t('course_detail_moodle_grades_label')} path={`/grade/report/user/index.php?id=${course.moodleId}`}>
      <div className="moodle-list wide">
        {total ? (
          <div className="grade-total">
            <Text of="label-medium" className="faint">{t('score_credit_total')}</Text>
            <div><Text of="headline-small-semibold">{total.grade}</Text>{total.max ? <Text of="label-large" className="faint">{`/ ${total.max}`}</Text> : null}</div>
          </div>
        ) : null}
        {items.length ? <div className="moodle-card">{items.map((one) => <Row key={one.id} grade={one} />)}</div> : null}
        {total || items.length ? null : <div className="empty"><Icon name={icon('outlined/BarChart')} size={48} /><Text of="title-medium">{t('course_moodle_grades_empty')}</Text></div>}
      </div>
    </MoodlePage>
  );
}

function Row({ grade: { name, module, grade, max, feedback } }: { grade: Grade }) {
  const { t } = useLocale();
  const { course } = useCourse();
  const openLink = useTextLink();
  const openSite = useMoodleSite();
  const [isOpen, setOpen] = useState(false);
  const words = (
    <>
      <Icon name={module === 'assign' ? icon('outlined/Description') : module === 'quiz' ? icon('outlined/Checklist') : icon('outlined/Numbers')} />
      <span className="grade-name"><Text of="body-large" className="two-lines">{name}</Text>{feedback ? <Icon name={icon('automirrored/outlined/Comment')} size={16} className="faint" /> : null}</span>
      <span className="grade-points"><Text of="title-medium">{grade}</Text>{max ? <Text of="label-medium" className="faint">{`/ ${max}`}</Text> : null}</span>
    </>
  );
  const spoken = [grade, max && t('course_moodle_grade_out_of', max), feedback && (isOpen ? t('course_moodle_grade_expanded') : t('course_moodle_grade_collapsed'))].filter(Boolean).join(', ');
  // Only what an activity in Moodle gives has a page there.
  if (!module && !feedback) return <Pressable className="grade" disabled aria-label={name} aria-description={spoken}>{words}</Pressable>;
  return (
    <div className="grade-place">
      <Held className="grade" label={name} state={spoken} onClick={feedback ? () => setOpen(!isOpen) : undefined} items={[{ label: t('action_open_in_moodle'), icon: icon('automirrored/filled/OpenInNew'), onSelect: () => openSite(`/grade/report/user/index.php?id=${course.moodleId}`) }]}>{words}</Held>
      {isOpen ? <div className="grade-feedback"><Rich html={feedback} isCompact onLink={openLink} /></div> : null}
    </div>
  );
}
