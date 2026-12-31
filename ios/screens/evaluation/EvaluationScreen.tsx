import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { demo, text } from '../../lib/demo';
import { k, useLocale } from '../../lib/i18n';
import { words } from '../../lib/words';
import { BackButton } from '../../ui/bar';
import { Icon, sf } from '../../ui/Icon';
import { LinesSpan } from '../../ui/Lines';
import { List, pickerMenu, Row, Section, useJoined } from '../../ui/list';
import { useNav } from '../../ui/NavStack';
import { useOverlays } from '../../ui/overlays';
import { Page, refreshed } from '../../ui/Page';
import { Pressable } from '../../ui/Pressable';
import { bestAnswers, isComplete, wouldReplace, type Answers } from './answers';
import './evaluation.css';

type Course = { courseNo: string; name: string; teacher: string };
const SENDING_MS = 1000;

export default function EvaluationScreen({ embedded }: { embedded?: boolean }) {
  const { t, locale } = useLocale();
  const { alert } = useOverlays();
  const joined = useJoined();
  const nav = useNav();
  const all = demo.courseEvaluations?.courses ?? [];
  // As in the app, the demo account forgets what it sent once the page is left.
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(all.filter((course) => course.done).map((course) => course.courseNo)));
  const [sending, setSending] = useState<readonly string[]>([]);
  const pending = all.filter(({ courseNo, withdrawn }) => !withdrawn && !done.has(courseNo)).map(({ courseNo }) => courseNo);
  const finish = (sent: readonly string[]) => setDone((now) => new Set([...now, ...sent]));

  useEffect(() => {
    if (!sending.length) return;
    const timer = setTimeout(() => {
      finish(sending);
      setSending([]);
    }, SENDING_MS);
    return () => clearTimeout(timer);
  }, [sending]);

  return (
    <Page title={t('feature_course_evaluation')} bar="edge" hidesBack={embedded} onRefresh={refreshed} className="evaluation-list">
      <List>
        <Section
          header={
            <span className="evaluation-header">
              {t('course_evaluation_section_general')}
              {pending.length ? (
                <Pressable
                  className="subheadline semibold touch-area"
                  disabled={sending.length > 0}
                  onClick={() => alert({
                    title: t('course_evaluation_fill_all'),
                    message: t('course_evaluation_fill_all_message', pending.length),
                    buttons: [{ label: t('action_cancel'), role: 'cancel' }, { label: t('action_send'), onSelect: () => setSending(pending) }],
                  })}
                >
                  {t('course_evaluation_fill_all')}
                </Pressable>
              ) : null}
            </span>
          }
        >
          {all.map((entry) => {
            const course: Course = { courseNo: entry.courseNo, name: text(entry.name, locale), teacher: text(entry.teacher, locale) };
            const isDone = done.has(course.courseNo);
            const isSending = sending.includes(course.courseNo);
            const about = `${course.courseNo}・${course.teacher}`;
            const state = t(isDone ? k('a11y_course_evaluation_done') : isSending ? k('a11y_course_evaluation_sending') : k('a11y_course_evaluation_pending'));
            return (
              <Row
                key={course.courseNo}
                navigates={!isDone && !isSending && !entry.withdrawn}
                className={entry.withdrawn ? 'evaluation-withdrawn' : undefined}
                label={joined(course.name, about, isDone || isSending ? state : undefined)}
                disabled={!isDone && !isSending && !entry.withdrawn && sending.length > 0}
                onClick={isDone || isSending || entry.withdrawn ? undefined : () => nav.push(<FormPage course={course} onSent={() => finish([course.courseNo])} />)}
                trailing={isDone ? <Icon className="evaluation-done" name={sf('checkmark.circle.fill')} size={17} /> : isSending ? <i className="evaluation-sending" /> : null}
              >
                <span className="list-texts">
                  <LinesSpan className="evaluation-name">{course.name}</LinesSpan>
                  <span className="evaluation-about subheadline lines"><span>{course.courseNo}</span>・{course.teacher}</span>
                </span>
              </Row>
            );
          })}
        </Section>
      </List>
    </Page>
  );
}

function FormPage({ course, onSent }: { course: Course; onSent: () => void }) {
  const { t, locale } = useLocale();
  const { alert } = useOverlays();
  const nav = useNav();
  const [answers, setAnswers] = useState<Answers>({});
  const questions = (demo.courseEvaluations?.questions ?? []).map((question, index) => ({
    index, title: text(question.title, locale), section: text(question.section, locale), options: (question.options ?? []).map((option) => text(option, locale)),
  }));
  const sections = [...new Set(questions.map(({ section }) => section))];
  const answer = (index: number, value: string) => setAnswers((now) => {
    const { [index]: _, ...others } = now;
    return value ? { ...others, [index]: value } : others;
  });
  const best = bestAnswers(questions, locale === 'zh' ? '無' : 'None');
  const cancel = { label: t('action_cancel'), role: 'cancel' as const };

  return (
    <Page
      title={course.name}
      heading="center"
      leading={<BackButton label={t('feature_course_evaluation')} onClick={nav.pop} />}
      className="evaluation-form"
      overlay={
        <div className="evaluation-actions">
          <Pressable
            press="glass"
            className="evaluation-best glass"
            aria-label={t('a11y_course_evaluation_fill_best')}
            onClick={() => {
              if (!wouldReplace(answers, best)) return setAnswers(best);
              alert({ title: t('course_evaluation_replace_answers_title'), buttons: [cancel, { label: t('action_replace'), role: 'destructive', onSelect: () => setAnswers(best) }] });
            }}
          >
            {/* iOS turns the wand's light and dark halves around with the theme. */}
            <Icon className="evaluation-by-day" name={sf('wand.and.rays.inverse')} size={17} />
            <Icon className="evaluation-by-night" name={sf('wand.and.rays')} size={17} />
          </Pressable>
          <Pressable
            press="glass"
            className="evaluation-send glass glass-tinted"
            disabled={!isComplete(questions, answers)}
            onClick={() => alert({
              title: t('action_send'),
              message: t('course_evaluation_send_message'),
              buttons: [cancel, { label: t('action_send'), onSelect: () => {
                onSent();
                nav.pop();
              } }],
            })}
          >
            {t('action_send')}
          </Pressable>
        </div>
      }
    >
      <List>
        {sections.map((section) => (
          <Section key={section} header={section}>
            {questions.filter((question) => question.section === section).map(({ index, title, options }) => options.length ? (
              <Choice
                key={index}
                title={title}
                value={answers[index] ?? ''}
                onChange={(value) => answer(index, value)}
                options={[{ value: '', label: t('course_evaluation_not_selected') }, ...options.map((label, position) => ({ value: String(position), label }))]}
              />
            ) : (
              <Row key={index}>
                <span className="evaluation-text">
                  <Question text={title} />
                  <TextBox label={title} value={answers[index] ?? ''} onChange={(value) => answer(index, value)} />
                </span>
              </Row>
            ))}
          </Section>
        ))}
      </List>
    </Page>
  );
}

/** The app's Picker with a long title: its answer goes below when both do not fit on one line, and only the answer opens the menu. */
function Choice({ title, value, options, onChange }: { title: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  const joined = useJoined();
  const { menu } = useOverlays();
  const button = useRef<HTMLButtonElement>(null);
  const answer = useRef<HTMLSpanElement>(null);
  const chosen = options.find((option) => option.value === value)?.label ?? '';
  // The two wrap by themselves; the row is taller once they have, and the button as wide as the longest line.
  useLayoutEffect(() => {
    const node = button.current!;
    const question = node.querySelector<HTMLElement>('.lines')!;
    node.style.width = '';
    const below = answer.current!.offsetTop > question.offsetTop;
    node.parentElement!.toggleAttribute('data-below', below);
    if (!below) return;
    const lines = document.createRange();
    lines.selectNodeContents(question);
    const scale = node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).height) || 1;
    // iOS counts the mark that ends a single line only up to its ink, and in English some of the space a line breaks at.
    const wraps = question.offsetHeight > 30;
    const more = !/\p{Script=Han}/u.test(title) ? (wraps ? 4.7 : 0.2) : /[。：]$/.test(title) && !wraps ? -3.8 : 1.3;
    node.style.width = `${Math.max(lines.getBoundingClientRect().width / scale + more, answer.current!.offsetWidth)}px`;
  }, [title, chosen]);
  return (
    <div className="evaluation-choice list-row">
      <Pressable
        ref={button}
        press="none"
        aria-label={joined(title, chosen)}
        aria-haspopup="menu"
        onClick={() => menu(answer.current!, pickerMenu(options, value, onChange), 'picker')}
      >
        <span className="evaluation-question"><Question text={title} /></span>
        <span ref={answer} className="list-picked"><span>{chosen}</span><Icon name={sf('chevron.up.chevron.down')} size={13.36} /></span>
      </Pressable>
    </div>
  );
}

/** A text set as iOS sets it: a quarter of an em and a little between a Chinese full stop and a narrow bracket, an eighth around a slash. */
function Question({ text }: { text: string }) {
  if (!/\p{Script=Han}/u.test(text)) return <LinesSpan>{text}</LinesSpan>;
  const parts = words(text.replace(/。(?=[()])/g, '。\u2005'), 3);
  return (
    <span className="lines">
      <span className="words">
        {parts.map((part, i) => <Fragment key={i}>{i ? <wbr /> : null}{parts.length > 1 && part === '/' ? <span className="evaluation-slash">/</span> : part.split(/(?<=\u2005)/).map((piece, j) => (piece.endsWith('\u2005') ? <span key={j} className="evaluation-stop">{piece}</span> : piece))}</Fragment>)}
      </span>
    </span>
  );
}

/** A field of three lines that grows to eight. */
function TextBox({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const node = field.current!;
    node.style.height = '';
    node.style.height = `${node.scrollHeight}px`;
  }, [value]);
  return <textarea ref={field} aria-label={label} rows={3} value={value} onChange={(event) => onChange(event.target.value)} />;
}
