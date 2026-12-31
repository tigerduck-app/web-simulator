import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { motionValue, useTransform, type MotionValue } from 'motion/react';
import { useLocale } from '../../lib/i18n';
import { text } from '../../lib/demo';
import { currentTerm, PERIODS } from '../../lib/schedule';
import { animateTo, spring } from '../../lib/springs';
import { useNow } from '../../lib/time';
import { BackButton } from '../../ui/bar';
import { SectionHeader, Segmented, TintBadge } from '../../ui/controls';
import { CopyValue, Fact } from '../../ui/detail';
import { Icon, sf, type Symbol } from '../../ui/Icon';
import { Motion } from '../../ui/Motion';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { han, setText } from '../../ui/Lines';
import { pickerMenu, useJoined } from '../../ui/list';
import { Page, refreshed } from '../../ui/Page';
import { restBefore } from '../../ui/pageEnd';
import { Pressable } from '../../ui/Pressable';
import { useSchoolCourses, useWithdrawnCourses } from '../classtable/tables';
import { useReadsInbox } from '../inbox/items';
import { langOf } from '../mail/mailbox';
import { GPAChart } from './GPAChart';
import { ManualGrades } from './manual';
import { creditsOf, gpaText, MANUAL_GRADES, manualName, shownGrade, termName, transcript, type Grade, type TermScores } from './scores';
import './scores.css';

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
    <Page title={t('feature_score')} hidesBack={embedded} leading={from ? <BackButton label={from} onClick={nav.pop} /> : undefined} onRefresh={refreshed}>
      <div className="scores">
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

function Credits({ label, value, color }: { label: string; value: number; color: string }) {
  const { t } = useLocale();
  return (
    <div className="card score-credit">
      <span className="caption">{label}</span>
      <span><b className="large-title digits" style={{ color }}>{value}</b><span className="caption-2">{t('course_detail_credits_label')}</span></span>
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

/** A name of two lines at most. iOS fills the second to the letter where it cuts it, which CSS does only with a line of its own. */
function CourseName({ children }: { children: string }) {
  const node = useRef<HTMLSpanElement>(null);
  const [second, setSecond] = useState(0);
  useLayoutEffect(() => {
    const range = document.createRange();
    const walk = document.createTreeWalker(node.current!, NodeFilter.SHOW_TEXT);
    const starts: number[] = [];
    let last = -Infinity;
    let at = 0;
    for (let text = walk.nextNode() as Text | null; text; text = walk.nextNode() as Text | null) {
      for (let i = 0; i < text.length; i += 1, at += 1) {
        range.setStart(text, i);
        range.setEnd(text, i + 1);
        const { top, height } = range.getBoundingClientRect();
        if (top > last + height / 2) starts.push(at);
        if (height) last = top;
      }
    }
    if (starts.length > 2) setSecond(starts[1]);
  }, []);
  return (
    <span ref={node} className="body semibold lines">
      {second ? <>{children.slice(0, second)}<span className="one-line">{children.slice(second)}</span></> : setText(children)}
    </span>
  );
}

function CourseRow({ course }: { course: Grade }) {
  const { t } = useLocale();
  const [manual] = ManualGrades.useValue();
  const joined = useJoined();
  const { sheet } = useOverlays();
  const pending = course.status === 'pending';
  const credits = t('score_course_credits', course.credits);
  const badge = course.notCounted ? t('score_credit_type_not_counted_short') : undefined;
  return (
    <div className="score-row">
      <Pressable
        className="score-course"
        aria-label={joined(course.name, course.code, '·', credits, badge, course.dimension, pending ? undefined : shownGrade(course, manual, t).label)}
        onClick={() => sheet(<CourseScore course={course} />, { detents: ['medium', 'large'], flicks: true })}
      >
        <span className="score-lines">
          <span className="score-name">
            <CourseName key={pending ? shownGrade(course, manual, t).label : ''}>{course.name}</CourseName>
            {course.distance ? <Icon name={sf('dot.radiowaves.left.and.right')} size={11} /> : null}
          </span>
          <span className="score-code">
            <span className="caption">{course.code}</span><span>·</span><span className="caption">{credits}</span>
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

/** Sets the grade of a course that has none yet (the app's ManualGradeMenu). */
function GradeMenu({ course, children }: { course: Grade; children: ReactNode }) {
  const { t } = useLocale();
  const { menu } = useOverlays();
  const [manual, setManual] = ManualGrades.useValue();
  const picked = manual[course.code] ?? '';
  const pending = t('score_grade_pending');
  const options = [{ value: '', label: pending }, ...MANUAL_GRADES.map((value) => ({ value, label: manualName(value, t) }))];
  return (
    <Pressable
      className="score-pick"
      aria-haspopup="menu"
      aria-label={`${course.name}, ${t('desktop_score_grade_column')}`}
      aria-description={picked ? `${pending}, ${manualName(picked, t)}` : pending}
      onClick={(event) => menu(event.currentTarget, pickerMenu(options, picked, (grade) => setManual((all) => ({ ...all, [course.code]: grade || undefined }))))}
    >
      {children}
    </Pressable>
  );
}

/** The letters the school's course pages write a weekday with (the app's CourseRoster). */
const DAYS = ' MTWRFSU';
const ORDER = PERIODS.map(({ id }) => id);

/** Half of a score card's width, less what is between the name and the grade. */
const HALF = 157;

/** Shares the card out as SwiftUI does: a grade wider than half of it leaves the name as much at most, and shrinks into the rest.
    Answers for which grade it has done so. */
function useShared(head: RefObject<HTMLElement | null>, label: string): string {
  const [shared, setShared] = useState('');
  useLayoutEffect(() => {
    const card = head.current!;
    const grade = card.querySelector<HTMLElement>('.large-title')!;
    delete card.dataset.wide;
    grade.style.fontSize = '';
    if ((card.lastElementChild as HTMLElement).offsetWidth > HALF) {
      card.dataset.wide = '';
      const range = document.createRange();
      range.selectNodeContents(grade);
      const share = grade.getBoundingClientRect().width / range.getBoundingClientRect().width;
      if (share < 0.999) grade.style.fontSize = `${parseFloat(getComputedStyle(grade).fontSize) * share}px`;
    }
    setShared(label);
  }, [head, label]);
  return shared;
}

function CourseScore({ course }: { course: Grade }) {
  const { t, locale } = useLocale();
  const [manual] = ManualGrades.useValue();
  const roster = [...useSchoolCourses(course.term), ...useWithdrawnCourses(course.term)].find(({ courseNo }) => courseNo === course.code);
  const { label, color } = shownGrade(course, manual, t);
  const head = useRef<HTMLDivElement>(null);
  const shared = useShared(head, label);
  const grade = <b className="large-title bold digits" style={{ color: course.status === 'withdrew' || (course.status === 'pending' && !manual[course.code]) ? 'var(--text-2)' : color }}>{han(label)}</b>;
  const instructor = text(roster?.instructor, locale);
  const room = [...new Set(roster?.classroom?.split(', '))].join(', ');
  const periods = Object.entries(roster?.schedule ?? {}).flatMap(([day, ids]) => ids.toSorted((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((id) => DAYS[Number(day)] + id)).join(', ');
  return (
    <Page title={course.name} heading="none">
      <div className="score-detail">
        <div ref={head} className="card score-detail-head">
          <span className="score-lines">
            <span key={shared} className="title-2 bold lines">{setText(course.name, undefined, true)}</span>
            <span className="caption">{course.term.year} {course.term.semester === 1 ? t('score_semester_first') : t('score_semester_second')}</span>
          </span>
          {course.status === 'pending' ? <GradeMenu course={course}>{grade}<Icon name={sf('chevron.up.chevron.down', 'semibold')} size={12} /></GradeMenu> : grade}
        </div>
        <div className="detail-facts">
          {roster ? (
            <CopyValue label={t('course_detail_instructor_label')} value={instructor} hint={t('course_detail_copy_instructor')} toast={t('course_detail_instructor_copied')}>
              <Fact label={t('course_detail_instructor_label')} value={instructor || '—'} />
            </CopyValue>
          ) : null}
          <CopyValue label={t('course_detail_code_label')} value={course.code} hint={t('course_detail_copy_code')} toast={t('course_detail_code_copied')}>
            <Fact label={t('course_detail_code_label')} value={course.code} />
          </CopyValue>
          <Fact label={t('course_detail_credits_label')} value={String(course.credits)} />
          {roster ? (
            <>
              {roster.capacity ? <Fact label={t('score_course_detail_enrollment_label')} value={`${roster.students ?? 0} / ${roster.capacity}`} /> : null}
              <CopyValue label={t('course_detail_location_label')} value={room} hint={t('class_table_copy_location')} toast={t('class_table_location_copied')}>
                <Fact label={t('course_detail_location_label')} value={room || '—'} />
              </CopyValue>
              {periods ? <Fact label={t('score_course_detail_schedule_label')} value={periods} /> : null}
            </>
          ) : null}
        </div>
        {roster ? null : (
          <div className="card score-no-roster">
            <Icon name={sf('tray')} size={17} />
            <span className="caption">{t('course_detail_no_roster')}</span>
          </div>
        )}
        {course.remark ? (
          <div className="score-remark">
            <SectionHeader title={t('score_info_note')} />
            <div className="card" lang={langOf(course.remark, locale)}>{course.remark}</div>
          </div>
        ) : null}
      </div>
    </Page>
  );
}
