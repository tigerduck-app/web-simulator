import './scores.css';
import { useState } from 'react';
import { COURSES } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { TabPage } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { colorOf, creditsOf, NOW, studentOf, termsOf, type Grade, type Term } from './scores';
import { Trend } from './Trend';

/** The transcript (ScoreScreen.kt): the credits, how the GPA went, and each term's courses, of which the last stand open. */
export function ScoresScreen() {
  const { t, locale } = useLocale();
  const terms = termsOf(locale);
  const [closed, setClosed] = useState<ReadonlySet<string>>(() => new Set(terms.slice(0, -1).map(({ term }) => term)));
  const [opened, setOpened] = useState<{ grade: Grade; term: string }>();
  const [isOpen, setOpen] = useState(false);
  const earned = creditsOf(terms.flatMap(({ grades }) => grades));
  const enrolled = creditsOf(COURSES);
  const toggle = (term: string) => setClosed((all) => new Set(all.has(term) ? [...all].filter((one) => one !== term) : [...all, term]));
  return (
    <TabPage title={t('feature_score')} className="scores">
      <div className="box student">
        <span className="student-mark"><Icon name={icon('School')} /></span>
        <div><Text of="title-medium" className="lines">{studentOf(locale)}</Text><Text of="body-small" className="faint">{t('score_term_format', ...NOW.split('-'))}</Text></div>
      </div>
      <div className="box credits">
        <Text of="title-medium">{t('score_credit_summary_title')}</Text>
        <div>
          {([[t('score_credit_earned'), earned], [t('score_credit_enrolled'), enrolled], [t('score_credit_total'), earned + enrolled]] as const).map(([label, count]) => (
            <div key={label} className="credit"><Text of="headline-large">{String(count)}</Text><Text of="title-small-medium">{label}</Text></div>
          ))}
        </div>
      </div>
      <Trend terms={terms} />
      {terms.toReversed().map((term) => <Section key={term.term} term={term} isOpen={!closed.has(term.term)} onToggle={() => toggle(term.term)} onOpen={(grade) => { setOpened({ grade, term: term.term }); setOpen(true); }} />)}
      <Dialog isOpen={isOpen} title={opened?.grade.name ?? ''} confirm={{ label: t('action_close'), onConfirm: () => setOpen(false) }} onDismiss={() => setOpen(false)}>
        {opened ? <Details {...opened} /> : null}
      </Dialog>
    </TabPage>
  );
}

/** A term by its year and half, as a heading writes it. */
function useTermName(): (term: string) => string {
  const { t } = useLocale();
  return (term) => t('score_academic_year_semester', term.slice(0, 3), term.endsWith('1') ? t('score_semester_upper') : t('score_semester_lower'));
}

function Section({ term: { term, semester, grades }, isOpen, onToggle, onOpen }: { term: Term; isOpen: boolean; onToggle: () => void; onOpen: (grade: Grade) => void }) {
  const { t } = useLocale();
  const nameOf = useTermName();
  return (
    <section className="box term">
      <Pressable className="term-head" aria-expanded={isOpen} onClick={onToggle}>
        <span><Text of="title-small" className="lines">{nameOf(term)}</Text><Text of="label-small" className="faint lines">{[t('score_semester_total_credits', creditsOf(grades)), `GPA ${semester.gpa.toFixed(2)}`, t('score_semester_ranking', semester.deptRank, semester.classRank)].join(' · ')}</Text></span>
        <Icon name={isOpen ? icon('ExpandLess') : icon('ExpandMore')} />
      </Pressable>
      <div className="fold" data-open={isOpen ? '' : undefined} inert={!isOpen}><div>
        {grades.map((grade) => (
          <Pressable key={grade.code} className="scored" onClick={() => onOpen(grade)}>
            <span><Text of="body-large-semibold" className="two-lines">{grade.name}</Text><Text of="label-small" className="faint">{`${grade.code} · ${t('score_course_credits', grade.credits)}`}</Text></span>
            <span className="grade-mark" style={{ '--color': colorOf(grade) } as React.CSSProperties}>{grade.isPassed ? <Icon name={icon('Check')} size={16} /> : null}<Text of="title-medium-bold">{grade.isPassed ? t('score_grade_passed') : grade.grade}</Text></span>
          </Pressable>
        ))}
      </div></div>
    </section>
  );
}

/** What the transcript has of a course. The demo account keeps no class table of the terms before this one to add to it (ScoreCourseRoster). */
function Details({ grade, term }: { grade: Grade; term: string }) {
  const { t } = useLocale();
  const nameOf = useTermName();
  return (
    <div className="grade-details">
      <div>
        <span><span className="text grade-code">{grade.code}</span><Text of="body-small" className="lines">{t('score_course_credits_meta', nameOf(term), grade.credits)}</Text></span>
        <span style={{ color: colorOf(grade) }}><Text of="headline-small">{grade.isPassed ? t('score_grade_passed') : grade.grade}</Text></span>
      </div>
      <div className="no-roster"><Icon name={icon('outlined/Inbox')} size={20} /><Text of="body-small" className="lines">{t('course_detail_no_roster')}</Text></div>
    </div>
  );
}
