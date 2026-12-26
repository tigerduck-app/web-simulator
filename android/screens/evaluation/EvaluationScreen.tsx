import './evaluation.css';
import { useEffect, useRef, useState } from 'react';
import demo from '../../demo/demo.json';
import { useBack } from '../../lib/back';
import { text, type DemoText } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { usePlace } from '../../lib/nav';
import { Dialog } from '../../ui/Dialog';
import { icon, Icon } from '../../ui/Icon';
import { Menu } from '../../ui/Menu';
import { PushedPage, TabPage } from '../../ui/Page';
import { Paragraph } from '../../ui/Paragraph';
import { Pressable } from '../../ui/Pressable';
import { Spinner } from '../../ui/Spinner';
import { Text } from '../../ui/Text';
import { bestAnswers, isComplete, wouldReplace, type Answers } from './answers';

interface Course {
  courseNo: string;
  name: DemoText;
  teacher: DemoText;
  done?: boolean;
}
const { courses, questions } = demo.courseEvaluations as unknown as { courses: Course[]; questions: { section: DemoText; title: DemoText; options?: DemoText[] }[] };
/** So long the demo account takes to send all (CourseEvaluations). */
const SENDS_MS = 1000;

/** The school's course evaluations (CourseEvaluationScreen.kt). The demo account sends none anywhere: it marks them done, for as long as the page is there. */
export function EvaluationScreen() {
  const { t, locale } = useLocale();
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(courses.flatMap((course) => (course.done ? course.courseNo : []))));
  const [sending, setSending] = useState<readonly string[]>([]);
  const [isAsking, setAsking] = useState(false);
  const [open, setOpen] = useState<Course>();
  const left = courses.filter(({ courseNo }) => !done.has(courseNo) && !sending.includes(courseNo)).map(({ courseNo }) => courseNo);
  useEffect(() => {
    if (!sending.length) return;
    const timer = setTimeout(() => {
      setDone((all) => new Set([...all, ...sending]));
      setSending([]);
    }, SENDS_MS);
    return () => clearTimeout(timer);
  }, [sending]);
  if (open) return <Form course={open} onBack={() => setOpen(undefined)} onSend={() => { setDone((all) => new Set(all).add(open.courseNo)); setOpen(undefined); }} />;
  return (
    <TabPage title={t('feature_course_evaluation')} className="evaluation">
      <div className="evaluation-head">
        <Text of="label-large">{t('course_evaluation_section_general')}</Text>
        {left.length ? <Pressable className="text-button" onClick={() => setAsking(true)}><Text of="label-large">{t('course_evaluation_fill_all')}</Text></Pressable> : null}
      </div>
      {courses.map((course) => {
        const { courseNo } = course;
        const state = done.has(courseNo) ? 'done' : sending.includes(courseNo) ? 'sending' : 'pending';
        const words = { done: t('a11y_course_evaluation_done'), sending: t('a11y_course_evaluation_sending'), pending: t('a11y_course_evaluation_pending') }[state];
        return (
          <Pressable key={courseNo} className="evaluated" disabled={state !== 'pending' || sending.length > 0} aria-description={words} onClick={() => setOpen(course)}>
            <span><Text of="body-large" className="lines">{text(course.name, locale)}</Text><Text of="body-medium" className="lines">{`${courseNo}・${text(course.teacher, locale)}`}</Text></span>
            {state === 'done' ? <Icon name={icon('CheckCircle')} className="done" /> : state === 'sending' ? <Spinner size={20} /> : null}
          </Pressable>
        );
      })}
      <Dialog
        isOpen={isAsking} title={t('course_evaluation_fill_all')} message={t('course_evaluation_fill_all_message', left.length)} dismiss={t('action_cancel')} onDismiss={() => setAsking(false)}
        confirm={{ label: t('action_send'), onConfirm: () => { setAsking(false); setSending(left); } }}
      />
    </TabPage>
  );
}

/** A course's form (CourseEvaluationFormPage). What is in it goes with it. */
function Form({ course, onBack, onSend }: { course: Course; onBack: () => void; onSend: () => void }) {
  const { t, locale } = useLocale();
  const { isTop } = usePlace();
  const [answers, setAnswers] = useState<Answers>({});
  const [asks, setAsks] = useState<'send' | 'fill'>();
  useBack(isTop, onBack);
  const form = questions.map(({ options = [], ...question }) => ({ title: text(question.title, locale), section: text(question.section, locale), options: options.map((option) => text(option, locale)) }));
  const best = bestAnswers(form, locale === 'zh' ? '無' : 'None');
  const close = () => setAsks(undefined);
  const answer = (index: number, value?: string) => setAnswers(({ [index]: _, ...others }) => (value === undefined ? others : { ...others, [index]: value }));
  return (
    <PushedPage
      title={text(course.name, locale)} onBack={onBack} isOneLine className="evaluation-form"
      foot={
        <div className="evaluation-foot">
          <Pressable className="tonal-button" aria-label={t('a11y_course_evaluation_fill_best')} onClick={() => (wouldReplace(answers, best) ? setAsks('fill') : setAnswers(best))}><Icon name={icon('AutoFixHigh')} /></Pressable>
          <Pressable className="wide-button filled" disabled={!isComplete(form, answers)} onClick={() => setAsks('send')}><span><Text of="label-large">{t('action_send')}</Text></span></Pressable>
        </div>
      }
    >
      <div className="questions">
        {form.map(({ title, section, options }, i) => [
          section && section !== form[i - 1]?.section ? <Text key={section} of="label-large" className="question-section lines">{section}</Text> : null,
          <div key={i} className="question">
            <Paragraph of="body-large">{title}</Paragraph>
            {options.length ? <Choice options={options} answer={answers[i]} onAnswer={(value) => answer(i, value)} /> : (
              <div className="field area square question-text">
                <textarea value={answers[i] ?? ''} aria-label={title} spellCheck={false} onChange={({ target }) => answer(i, target.value)} />
                <fieldset aria-hidden="true" />
              </div>
            )}
          </div>,
        ])}
      </div>
      <Dialog isOpen={asks === 'send'} title={t('action_send')} message={t('course_evaluation_send_message')} confirm={{ label: t('action_send'), onConfirm: onSend }} dismiss={t('action_cancel')} onDismiss={close} />
      <Dialog isOpen={asks === 'fill'} title={t('course_evaluation_replace_answers_title')} confirm={{ label: t('action_replace'), isRisky: true, onConfirm: () => { close(); setAnswers(best); } }} dismiss={t('action_cancel')} onDismiss={close} />
    </PushedPage>
  );
}

function Choice({ options, answer, onAnswer }: { options: readonly string[]; answer?: string; onAnswer: (answer?: string) => void }) {
  const { t } = useLocale();
  const [isOpen, setOpen] = useState(false);
  const face = useRef<HTMLButtonElement>(null);
  return (
    <>
      <Pressable ref={face} className="wide-button outlined" aria-expanded={isOpen} onClick={() => setOpen(true)}><span><Text of="label-large">{answer === undefined ? t('course_evaluation_not_selected') : options[Number(answer)]}</Text></span></Pressable>
      <Menu isOpen={isOpen} from={face} onClose={() => setOpen(false)} sections={[[{ label: t('course_evaluation_not_selected'), onSelect: () => onAnswer() }, ...options.map((label, i) => ({ label, onSelect: () => onAnswer(String(i)) }))]]} />
    </>
  );
}
