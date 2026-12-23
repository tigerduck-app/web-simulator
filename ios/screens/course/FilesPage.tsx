import { useLayoutEffect, useRef, useState } from 'react';
import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../browser/Browser';
import { ContextMenu } from '../../ui/ContextMenu';
import { Icon, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { bodyUrl } from './files';
import { matching, materialsOf, moodlePage, type Material } from './moodle';
import { Chevron, FILE_INSET, FileRow, FOLDER_INDENT, ListRow, MoodleArticle, MoodleList, MoodleText, NoMatches, OPEN_ICON, Rows } from './parts';

export function FilesPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState('');
  const sections = matching(materialsOf(course, locale), query);
  return (
    <MoodleList title={t('course_detail_files_label')} page={moodlePage(`/course/view.php?id=${course.moodleId}`)} search={{ query, onChange: setQuery }}>
      {sections.length ? null : <NoMatches />}
      {sections.map(({ id, name, rows }) => (
        <section key={id} className="files-section">
          <h2 className="footnote semibold secondary lines two-lines">{name}</h2>
          <Rows>{rows.map((row) => ({ key: row.id, inset: row.kind === 'text' ? 16 : row.kind === 'file' && row.indent ? FILE_INSET + FOLDER_INDENT : FILE_INSET, row: <MaterialRow row={row} section={name} /> }))}</Rows>
        </section>
      ))}
    </MoodleList>
  );
}

function MaterialRow({ row, section }: { row: Material; section: string }) {
  const { t } = useLocale();
  const open = useBrowser();
  if (row.kind === 'text') return <TextRow row={row} section={section} />;
  if (row.kind === 'file') return <FileRow title={row.title} item={row.ref} indent={row.indent ? FOLDER_INDENT : 0} page={row.page} />;
  if (row.kind === 'folder') {
    return <ListRow icon={sf('folder.fill')} color="var(--text-2)" title={row.title} titleClass="subheadline semibold secondary" trailing={<span className="caption secondary digits">{row.count}</span>} />;
  }
  const site = new URL(row.url).host.replace(/^www\./, '');
  return (
    <ContextMenu
      sections={() => [{
        items: [
          { label: t('school_mail_attachment_share'), icon: sf('square.and.arrow.up') },
          { label: t('action_open_in_moodle'), icon: OPEN_ICON, onSelect: () => open(row.page) },
        ],
      }]}
    >
      <Pressable className="moodle-button" aria-label={row.title} aria-description={site} onClick={() => open(row.url)}>
        <ListRow icon={sf('link')} color="var(--teal)" title={row.title} subline={site} trailing={<Icon className="secondary" name={sf('arrow.up.right', 'semibold')} size={13} />} />
      </Pressable>
    </ContextMenu>
  );
}

/** A label or a section's summary, which opens its page when two lines cut its text or it holds more than text. */
function TextRow({ row, section }: { row: Extract<Material, { kind: 'text' }>; section: string }) {
  const { t } = useLocale();
  const nav = useNav();
  const line = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false);
  useLayoutEffect(() => setCut(line.current!.scrollHeight > line.current!.clientHeight + 1), [row.text]);
  const opens = cut || row.picture !== undefined || /<(a|table)\b/.test(row.html);
  const text = row.text || `[${t('moodle_materials_image_label')}]`;
  const content = (
    <span className="material-text subheadline secondary">
      <span ref={line} className="lines two-lines">{text}</span>
      {opens ? <Chevron /> : null}
    </span>
  );
  if (!opens) return content;
  return (
    <Pressable className="moodle-button" aria-label={row.text || t('moodle_materials_image_label')} onClick={() => nav.push(<TextPage row={row} section={section} />)}>
      {content}
    </Pressable>
  );
}

function TextPage({ row, section }: { row: Extract<Material, { kind: 'text' }>; section: string }) {
  const { t } = useLocale();
  return (
    <MoodleArticle page={row.page} from={t('course_detail_files_label')}>
      <h1 className="title-2 bold lines">{section}</h1>
      <i className="moodle-line moodle-line-strong" />
      <MoodleText html={row.html} />
      {row.picture ? <img className="material-picture" src={bodyUrl(row.picture)} alt={t('moodle_materials_image_label')} draggable={false} /> : null}
    </MoodleArticle>
  );
}
