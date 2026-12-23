import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motionValue, useTransform, type MotionValue } from 'motion/react';
import { demo, text } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { currentTerm } from '../../lib/schedule';
import { animateTo, spring } from '../../lib/springs';
import { useNow } from '../../lib/time';
import { Segmented } from '../../ui/controls';
import { Icon, StackedIcon, sf, type Symbol } from '../../ui/Icon';
import { Motion } from '../../ui/Motion';
import { useOverlays } from '../../ui/overlays';
import { setText } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { Page, restBefore } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { GPAChart } from './GPAChart';
import { gradeColor, termName, transcript, type Grade, type TermScores } from './scores';
import './scores.css';

export default function ScoresScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const now = useNow();
  const term = currentTerm(now);
  const { terms, earned, enrolled } = useMemo(() => transcript(locale, now), [locale, term.year, term.semester]);
  const [scope, setScope] = useState<'semester' | 'cumulative'>('semester');
  const latest = terms.toReversed();
  // How much of each term's card is folded away while it opens or closes; the cards under it follow.
  const [folds] = useState(() => latest.map(() => motionValue(0)));

  return (
    <Page title={t('feature_score')} hidesBack={embedded} onRefresh={refreshed}>
      <div className="scores">
        <div className="card score-student">
          <span className="score-cap"><StackedIcon name={sf('graduationcap.fill')} size={22} /></span>
          <span className="score-lines">
            <span className="headline">{text(demo.scores?.student, locale)}</span>
            <span className="caption">{termName(term, t)}</span>
          </span>
        </div>
        <div className="score-credits">
          <Credits label={t('score_credit_earned')} value={earned} color="var(--tint-green)" />
          <Credits label={t('score_credit_enrolled')} value={enrolled} color="var(--tint-cyan)" />
        </div>
        <div className="card score-trend">
          <div className="score-trend-top">
            <h2 className="headline">{t('score_gpa_trend_title')}</h2>
            <Segmented
              value={scope}
              onChange={setScope}
              label={t('score_gpa_trend_title')}
              options={[{ value: 'semester', label: t('score_scope_semester') }, { value: 'cumulative', label: t('score_scope_cumulative') }]}
            />
          </div>
          <GPAChart terms={terms} scope={scope} />
        </div>
        <div className="score-terms">
          {latest.map((entry, index) => <TermCard key={entry.key} entry={entry} startsOpen={index === 0} fold={folds[index]} above={folds.slice(0, index)} />)}
        </div>
      </div>
    </Page>
  );
}

const refreshed = () => new Promise<void>((resolve) => setTimeout(resolve, 600));

function Credits({ label, value, color }: { label: string; value: number; color: string }) {
  const { t } = useLocale();
  return (
    <div className="card score-credit">
      <span className="caption">{label}</span>
      <span><b className="large-title digits" style={{ color }}>{value}</b><span className="caption-2">{t('course_detail_credits_label')}</span></span>
    </div>
  );
}

/** How far the app's spring folds a term past its height, which leaves a page held at its end as much short of it: 4 pt in the app's shot of one of 366. */
const OVERSHOOT = 4 / 366;

function TermCard({ entry, startsOpen, fold, above }: { entry: TermScores; startsOpen: boolean; fold: MotionValue<number>; above: MotionValue<number>[] }) {
  const { t } = useLocale();
  const joined = useJoined();
  const { sheet } = useOverlays();
  const [open, setOpen] = useState(startsOpen);
  // The courses stay until the card has closed over them.
  const [filled, setFilled] = useState(startsOpen);
  const courses = useRef<HTMLDivElement>(null);
  /** Of the courses, while the card closes over them. */
  const height = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const settled = useRef(open);
  const y = useTransform(above, (folds: number[]) => -folds.reduce((sum, value) => sum + value, 0));

  useLayoutEffect(() => {
    if (settled.current === open) return;
    settled.current = open;
    height.current = courses.current!.offsetHeight;
    if (open && fold.get() === 0) fold.set(height.current);
    void animateTo(fold, open ? 0 : height.current, { ...spring('smooth'), onComplete: () => setFilled(open) });
  }, [open, fold]);
  useLayoutEffect(() => {
    if (!filled) fold.set(0);
  }, [filled, fold]);
  useLayoutEffect(() => {
    if (open || filled || !height.current) return;
    const page = card.current!.closest<HTMLElement>('.page-scroll')!;
    const short = height.current * OVERSHOOT;
    height.current = 0;
    if (page.scrollTop && page.scrollTop >= page.scrollHeight - page.clientHeight - short - 1) restBefore(page, short);
  }, [open, filled]);

  useEffect(() => fold.on('change', (hidden) => {
    const node = card.current!;
    node.style.clipPath = hidden ? `inset(-12px -12px ${hidden}px round 18px)` : '';
    // The page's end comes up with the cards, so nothing jumps when they are gone.
    const page = node.closest('.page-scroll')!;
    const most = Math.max(0, page.scrollHeight - page.clientHeight - Math.min(hidden, height.current * (1 + OVERSHOOT)));
    if (page.scrollTop > most) page.scrollTop = most;
  }), [fold]);

  const credits = entry.courses.reduce((sum, course) => sum + course.credits, 0);
  const { gpa, classRank, deptRank } = entry.semester;
  const name = termName(entry.term, t);
  const facts: [Symbol, string][] = [
    [sf('number'), t('score_course_credits', credits)],
    [sf('chart.bar'), `GPA ${gpa?.toFixed(2)}`],
    [sf('person.2'), t('score_semester_ranking', deptRank ?? '', classRank ?? '')],
  ];
  return (
    <Motion live={{ y }}>
      <div ref={card} className="card">
        <Pressable
          className="score-term"
          aria-expanded={open}
          aria-label={[name, ...facts.map(([, fact]) => fact)].join(', ')}
          onClick={() => {
            if (!open) setFilled(true);
            setOpen(!open);
          }}
        >
          <span className="score-lines">
            <span className="headline">{name}</span>
            <span className="score-facts">
              {facts.map(([icon, fact]) => <span key={fact} className="caption-2"><Icon name={icon} size={11} />{setText(fact)}</span>)}
            </span>
          </span>
          <Icon name={open ? sf('chevron.up') : sf('chevron.down')} size={12} />
        </Pressable>
        {filled || open ? (
          <div ref={courses} className="score-courses">
            {entry.courses.map((course) => (
              <Pressable key={course.code} className="score-course" aria-label={joined(course.name, course.code, '·', t('score_course_credits', course.credits), course.passed ? t('score_grade_passed') : course.grade)} onClick={() => sheet(<CourseScore course={course} />, { detents: ['medium', 'large'] })}>
                <span className="score-lines">
                  <span className="body semibold lines">{setText(course.name)}</span>
                  <span className="score-code">
                    <span className="caption">{course.code}</span><span>·</span><span className="caption">{t('score_course_credits', course.credits)}</span>
                  </span>
                </span>
                <span className="score-grade-place">
                  <span className="score-grade title-3" style={{ color: gradeColor(course) }}>
                    {course.passed ? <Icon name={sf('checkmark')} size={11} /> : null}
                    {course.passed ? <span className="score-passed">{t('score_grade_passed')}</span> : course.grade}
                  </span>
                </span>
              </Pressable>
            ))}
          </div>
        ) : null}
      </div>
    </Motion>
  );
}

function CourseScore({ course }: { course: Grade }) {
  const { t } = useLocale();
  const { toast } = useOverlays();
  const half = course.term.semester === 1 ? t('score_semester_first') : t('score_semester_second');
  return (
    <Page title={course.name} heading="none">
      <div className="score-detail">
        <div className="card score-detail-head">
          <span className="score-lines">
            <span className="title-2 bold lines">{course.name}</span>
            <span className="caption">{course.term.year} {half}</span>
          </span>
          <b className="large-title digits" style={{ color: gradeColor(course) }}>{course.grade}</b>
        </div>
        <div className="score-info">
          <Pressable className="score-info-row" aria-label={`${t('course_detail_code_label')}, ${course.code}`} aria-description={t('course_detail_copy_code')} onClick={() => toast(t('course_detail_code_copied'))}>
            <span>{t('course_detail_code_label')}</span><span>{course.code}</span>
          </Pressable>
          <div className="score-info-row"><span>{t('course_detail_credits_label')}</span><span>{course.credits}</span></div>
        </div>
        <div className="card score-no-roster">
          <Icon name={sf('tray')} size={17} />
          <span className="caption">{t('course_detail_no_roster')}</span>
        </div>
      </div>
    </Page>
  );
}
