import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motionValue, useTransform, type MotionValue } from 'motion/react';
import { useLocale } from '../../lib/i18n';
import { later } from '../../lib/later';
import { currentTerm } from '../../lib/schedule';
import { animateTo, spring } from '../../lib/springs';
import { useNow } from '../../lib/time';
import { BackButton } from '../../ui/bar';
import { Segmented, TintBadge } from '../../ui/controls';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { Motion } from '../../ui/Motion';
import { useNav } from '../../ui/NavStack';
import { han, setText } from '../../ui/Lines';
import { useJoined } from '../../ui/list';
import { Page, refreshed } from '../../ui/Page';
import { restBefore } from '../../ui/pageEnd';
import { Pressable } from '../../ui/Pressable';
import { useCourseSheet } from '../course/CourseSheet';
import { useReadsInbox } from '../inbox/items';
import { GPAChart } from './GPAChart';
import { GradeMenu } from './GradeMenu';
import { GradeScaleButton } from './GradeScale';
import { ManualGrades } from './manual';
import { creditsOf, gpaText, shownGrade, termName, transcript, type Grade, type TermScores } from './scores';
import './scores.css';

const CourseScore = later(() => import('./CourseScore').then((module) => module.default));

/** `from`: what the way back is called, where the page lies over another. */
export default function ScoresScreen({ embedded, from }: { embedded?: boolean; from?: string }) {
  const { t, locale } = useLocale();
  const nav = useNav();
  const now = useNow();
  const term = currentTerm(now);
  const [manual] = ManualGrades.useValue();
  const { terms, earned, enrolled } = useMemo(() => transcript(locale, now, manual), [locale, term.year, term.semester, manual]);
  useReadsInbox(['termGrade']);
  const [scope, setScope] = useState<'semester' | 'cumulative'>('semester');
  const latest = terms.toReversed();
  // How much of each term's card is folded away while it opens or closes; the cards under it follow.
  const [folds] = useState(() => latest.map(() => motionValue(0)));

  return (
    <Page title={t('feature_score')} hidesBack={embedded} leading={from ? <BackButton label={from} onClick={nav.pop} /> : undefined} trailing={<GradeScaleButton />} onRefresh={refreshed}>
      <div className="scores">
        <div className="score-credits">
          <Credits label={t('score_credit_earned')} value={earned} color="var(--tint-green)" />
          <Credits label={t('score_credit_enrolled')} value={enrolled} color="var(--tint-cyan)" />
        </div>
        <div className="card score-trend">
          <div className="score-trend-top">
            <h2 className="headline">{t('score_gpa_trend_title')}</h2>
            <Segmented
              hugs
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

function Credits({ label, value, color }: { label: string; value: number; color: string }) {
  const { t } = useLocale();
  return (
    <div className="card score-credit">
      <span className="caption">{label}</span>
      <span><b className="large-title digits" style={{ color }}>{setText(String(value))}</b><span className="caption-2">{t('course_detail_credits_label')}</span></span>
    </div>
  );
}

/** How far the app's spring folds a term past its height, which leaves a page held at its end as much short of it: in the app's shots 4 pt of 366, 6 of 549 and 7.33 of 659. */
const OVERSHOOT = 0.0111;

function TermCard({ entry, startsOpen, fold, above }: { entry: TermScores; startsOpen: boolean; fold: MotionValue<number>; above: MotionValue<number>[] }) {
  const { t } = useLocale();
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

  const rank = entry.point?.semester;
  const gpa = rank && gpaText(rank, t);
  const name = termName(entry.term, t);
  const facts: { icon: Symbol; fact: string; spoken?: string }[] = [
    { icon: sf('number'), fact: t('score_course_credits', creditsOf(entry.courses)) },
    ...(gpa ? [{ icon: sf('chart.bar'), fact: `GPA ${gpa.shown}`, spoken: `GPA ${gpa.spoken}` }] : []),
    ...(rank?.deptRank && rank.classRank ? [{ icon: sf('person.2'), fact: t('score_semester_ranking', rank.deptRank, rank.classRank) }] : []),
  ];
  return (
    <Motion live={{ y }}>
      <div ref={card} className="card">
        <Pressable
          className="score-term"
          aria-expanded={open}
          aria-label={[name, ...facts.map(({ fact, spoken }) => spoken ?? fact)].join(', ')}
          onClick={() => {
            if (!open) setFilled(true);
            setOpen(!open);
          }}
        >
          <span className="score-lines">
            <span className="headline">{name}</span>
            <span className="score-facts">
              {facts.map(({ icon, fact }) => <span key={icon} className="caption-2"><Icon name={icon} size={11} />{setText(fact)}</span>)}
            </span>
          </span>
          <Icon name={open ? sf('chevron.up') : sf('chevron.down')} size={12} />
        </Pressable>
        {filled || open ? (
          <div ref={courses} className="score-courses">
            {entry.courses.map((course) => <CourseRow key={course.code} course={course} />)}
          </div>
        ) : null}
      </div>
    </Motion>
  );
}

function CourseRow({ course }: { course: Grade }) {
  const { t } = useLocale();
  const [manual] = ManualGrades.useValue();
  const joined = useJoined();
  const openSheet = useCourseSheet();
  const pending = course.status === 'pending';
  const credits = t('score_course_credits', course.credits);
  const badge = course.notCounted ? t('score_credit_type_not_counted_short') : undefined;
  return (
    <div className="score-row">
      <Pressable
        className="score-course"
        aria-label={joined(course.name, course.code, '·', credits, badge, course.dimension, pending ? undefined : shownGrade(course, manual, t).label)}
        onClick={() => openSheet(<CourseScore course={course} />, course.name)}
      >
        <span className="score-lines">
          <span className="score-name">
            <span key={pending ? shownGrade(course, manual, t).label : ''} className="body semibold lines">{setText(course.name, 2)}</span>
            {course.distance ? <Icon name={sf('dot.radiowaves.left.and.right')} size={11} /> : null}
          </span>
          <span className="score-code">
            <span className="caption">{setText(course.code)}</span><span>·</span><span className="caption">{credits}</span>
            {badge ? <TintBadge text={badge} tint="var(--tint-grey)" /> : null}
            {course.dimension ? <span className="score-dimension caption-2 semibold">{course.dimension}</span> : null}
          </span>
        </span>
        {pending ? null : <GradeChip course={course} />}
      </Pressable>
      {pending ? <GradeMenu course={course}><GradeChip course={course} /></GradeMenu> : null}
    </div>
  );
}

function GradeChip({ course }: { course: Grade }) {
  const { t } = useLocale();
  const [manual] = ManualGrades.useValue();
  const { label, color, icon } = shownGrade(course, manual, t);
  return (
    <span className="score-grade-place">
      <span className="score-grade title-3 bold" style={{ color }}>
        {icon ? <Icon name={icon} size={11} /> : null}
        <span>{han(label)}</span>
      </span>
    </span>
  );
}
