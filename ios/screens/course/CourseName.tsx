/** A course's name, underlined with dashes when that day's class is an assessment. */
export function CourseName({ name, assessment }: { name: string; assessment: boolean }) {
  return assessment ? <span className="assessment-name">{name}</span> : name;
}
