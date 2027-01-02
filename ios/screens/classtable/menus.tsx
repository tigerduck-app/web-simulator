import type { ReactNode } from 'react';
import { useClubSubscriptions, type ClubOccurrence } from '../../lib/clubs';
import { IgnoredCourses } from '../../lib/assignments';
import { text, type DemoCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { withMark } from '../../lib/phoneState';
import { sf } from '../../ui/Icon';
import { NavStack } from '../../ui/NavStack';
import { useOverlays, type MenuSection } from '../../ui/overlays';
import { usePenPalBlocks } from '../penpals/blocks';
import { ColorSheet } from './ColorSheet';
import { OWN_ID, useClassTables, useOwnCourses, useSchoolCourses, type ShownPerson } from './tables';

/** The app's ClassTablePersonDialogs. */
export function usePersonDialogs() {
  const { t } = useLocale();
  const { alert } = useOverlays();
  const { rename, renameOwn, remove, ownNickname } = useClassTables();
  const { block } = usePenPalBlocks();
  const askName = (placeholder: string, value: string, save: (name: string) => void) =>
    alert({
      title: t('class_table_rename_title'),
      field: { placeholder, value },
      buttons: [
        { label: t('action_save'), onSelect: save },
        { label: t('action_cancel'), role: 'cancel' },
      ],
    });
  return {
    rename: (person: ShownPerson) => askName(person.fallback, person.name === person.fallback ? '' : person.name, (name) => rename(person.id, name)),
    renameOwn: () => askName(OWN_ID, ownNickname, renameOwn),
    remove: (person: ShownPerson) =>
      alert({
        title: t('class_table_remove_confirm', person.name),
        buttons: [
          { label: t('action_remove'), role: 'destructive', onSelect: () => remove(person.id) },
          { label: t('action_cancel'), role: 'cancel' },
        ],
      }),
    /** `answered` hears any answer. */
    end: (person: ShownPerson, answered?: () => void) => {
      const over = (ends?: () => void) => () => {
        ends?.();
        answered?.();
      };
      alert({
        title: t('pen_pal_end_confirm', person.name),
        message: t('pen_pal_end_message'),
        buttons: [
          { label: t('action_remove'), role: 'destructive', onSelect: over(() => remove(person.id)) },
          { label: t('pen_pal_end_and_block'), role: 'destructive', onSelect: over(() => { block(person.id, person.fallback); remove(person.id); }) },
          { label: t('action_cancel'), role: 'cancel', onSelect: over() },
        ],
      });
    },
  };
}

/** What a held course of the student's own offers. */
export function useCourseMenu(): (course: DemoCourse) => MenuSection[] {
  const { t, locale } = useLocale();
  const { alert, sheet } = useOverlays();
  const { term, names, renameCourse, setColor, deleteCourse } = useClassTables();
  const courses = useSchoolCourses(term);
  const [ignored, setIgnored] = IgnoredCourses.useValue();
  const ignore = (courseNo: string, on: boolean) => setIgnored((all) => withMark(all, courseNo, on));

  return (course) => {
    const { courseNo } = course;
    const own = text(courses.find((one) => one.courseNo === courseNo)?.name, locale);
    const name = text(course.name, locale);
    const rename = () =>
      alert({
        title: t('class_table_rename_title'),
        message: t('class_table_rename_default_label', own),
        field: { placeholder: t('class_table_course_name'), value: name },
        buttons: [
          { label: t('action_confirm'), onSelect: (typed) => renameCourse(courseNo, locale, typed.trim() === own ? undefined : typed.trim() || undefined) },
          ...(names[courseNo]?.[locale] ? [{ label: t('class_table_rename_revert'), role: 'destructive' as const, onSelect: () => renameCourse(courseNo, locale, undefined) }] : []),
          { label: t('action_cancel'), role: 'cancel' },
        ],
      });
    const all: MenuSection['items'] = [
        { label: t('class_table_rename_title'), icon: sf('pencil'), onSelect: rename },
        { label: t('course_color_picker_title'), icon: sf('paintpalette'), onSelect: () => sheet(<NavStack root={<CourseColor courseNo={courseNo} name={name} onPick={(color) => setColor(courseNo, color)} />} />, { detents: ['medium', 'large'], solid: true }) },
        ignored.has(courseNo)
          ? { label: t('assignment_ignore_course_undo'), icon: sf('eye'), onSelect: () => ignore(courseNo, false) }
          : { label: t('assignment_ignore_course'), icon: sf('eye.slash'), onSelect: () => ignore(courseNo, true) },
        {
          label: t('class_table_delete'), icon: sf('trash'), destructive: true,
          onSelect: () => alert({
            title: t('class_table_delete_confirm', name),
            buttons: [
              {
                label: t('class_table_delete'), role: 'destructive',
                onSelect: () => {
                  deleteCourse(courseNo);
                  ignore(courseNo, false);
                },
              },
              { label: t('action_cancel'), role: 'cancel' },
            ],
          }),
        },
    ];
    return [{ items: course.withdrawn ? all.slice(-1) : all }];
  };
}

/** Follows the course's color, which iOS's own picker changes while the sheet stays. */
function CourseColor({ courseNo, name, onPick }: { courseNo: string; name: string; onPick: (color: string) => void }) {
  const { t } = useLocale();
  const { term } = useClassTables();
  const color = useOwnCourses(term).find((course) => course.courseNo === courseNo)?.colorHex;
  return color ? (
    <ColorSheet
      title={t('course_color_picker_title')} name={name} detail={courseNo} color={color}
      custom={t('course_color_picker_custom_label')} badge={t('course_color_picker_custom_badge')} swatch={(place) => t('a11y_course_color_swatch', place)} onPick={onPick}
    />
  ) : null;
}

/** Opens the palette for a club. */
export function useClubColor(): (id: number, name: string) => void {
  const { sheet } = useOverlays();
  return (id, name) => sheet(<NavStack root={<ClubColor id={id} name={name} />} />, { detents: ['medium', 'large'], solid: true });
}

function ClubColor({ id, name }: { id: number; name: string }): ReactNode {
  const { t } = useLocale();
  const { color, setColor } = useClubSubscriptions();
  return (
    <ColorSheet
      title={t('class_table_club_color_picker_title')} name={name} color={color(id)}
      custom={t('class_table_club_color_custom_label')} badge={t('class_table_club_color_custom_badge')} swatch={(place) => t('a11y_class_table_club_color_swatch', place)} onPick={(picked) => setColor(id, picked)}
    />
  );
}

/** What a held activity of a subscribed club offers. */
export function useClubMenu(): (club: ClubOccurrence) => MenuSection[] {
  const { t } = useLocale();
  const { set, ignore } = useClubSubscriptions();
  const recolor = useClubColor();
  return (club) => [
    {
      items: [
        { label: t('class_table_club_color_picker_title'), icon: sf('paintpalette'), onSelect: () => recolor(club.clubId, club.clubName) },
        club.ignored
          ? { label: t('class_table_club_ignore_activity_undo'), icon: sf('arrow.uturn.backward'), onSelect: () => ignore(club.id, false) }
          : { label: t('class_table_club_ignore_activity'), icon: sf('archivebox'), onSelect: () => ignore(club.id, true) },
      ],
    },
    { items: [{ label: t('class_table_club_unsubscribe_action'), icon: sf('trash'), destructive: true, onSelect: () => set(club.clubId, false) }] },
  ];
}
