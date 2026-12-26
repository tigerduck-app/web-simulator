/** A course's answers by question: an option's place, or what the student wrote. */
export type Answers = Readonly<Record<number, string>>;
export interface Question {
  options: string[];
}

const TEXT_LIMIT = 300;
/** The best answer is a question's first option, but for the hours of study outside class. */
const BEST = ['超過4小時', 'More Than Four Hours'];

const isText = ({ options }: Question) => !options.length;
/** The school counts a line break as two. */
const lengthOf = (text: string) => [...text].length + text.split('\n').length - 1;

export const bestAnswers = (questions: readonly Question[], comment: string): Answers =>
  Object.fromEntries(questions.map((question, index) => [index, isText(question) ? comment : String(Math.max(0, question.options.findIndex((option) => BEST.includes(option))))]));

export const isComplete = (questions: readonly Question[], answers: Answers) =>
  questions.every((question, index) => (isText(question) ? lengthOf(answers[index] ?? '') <= TEXT_LIMIT : answers[index] !== undefined));

/** Whether the best answers would change one that is given. */
export const wouldReplace = (answers: Answers, best: Answers) =>
  Object.entries(answers).some(([index, answer]) => answer.trim() !== '' && answer !== best[Number(index)]);
