import { useEffect, useRef, useState } from 'react';
import { text, type Course } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { Dialog } from '../../ui/Dialog';
import { Pressable } from '../../ui/Pressable';
import { Text } from '../../ui/Text';
import { TextField } from '../../ui/TextField';
import { useTables } from './state';

/** Gives a course a name of the student's own, or its first one back (CourseRenameDialog). */
export function RenameDialog({ course, onClose }: { course?: Course; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { names, rename } = useTables();
  const last = useRef(course);
  if (course) last.current = course;
  const own = last.current && names[last.current.courseNo];
  const first = text(last.current?.name, locale);
  const [name, setName] = useState('');
  useEffect(() => {
    if (course) setName(names[course.courseNo] ?? text(course.name, locale));
  }, [course]);
  const typed = name.trim();
  const save = (value?: string) => {
    rename(last.current!.courseNo, value);
    onClose();
  };
  return (
    <Dialog isOpen={course !== undefined} title={t('class_table_rename_title')} confirm={{ label: t('action_confirm'), onConfirm: () => save(typed && typed !== first ? typed : undefined) }} dismiss={t('action_cancel')} onDismiss={onClose}>
      <div className="rename">
        <TextField label={t('class_table_course_name')} value={name} onChange={setName} />
        <div className="rename-first">
          <Text of="body-small" className="two-lines">{t('class_table_rename_default_label', first)}</Text>
          <Pressable className="text-button" disabled={!own && (!typed || typed === first)} onClick={() => (own ? save() : setName(first))}><Text of="label-large">{t('class_table_rename_revert')}</Text></Pressable>
        </div>
      </div>
    </Dialog>
  );
}
