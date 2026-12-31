import { useState } from 'react';
import type { MoodleCourse } from '../../lib/demo';
import { useLocale } from '../../lib/i18n';
import { useBrowser } from '../browser/Browser';
import { ContextMenu } from '../../ui/ContextMenu';
import { Disclosure } from '../../ui/controls';
import { Icon, sf } from '../../ui/Icon';
import { useNav } from '../../ui/NavStack';
import { Pressable } from '../../ui/Pressable';
import { NothingFound } from '../../ui/NothingFound';
import { bodyUrl } from './files';
import { matching, materialsOf, moodlePage, type Material } from './moodle';
import { Clamped, FILE_INSET, FileRow, FOLDER_INDENT, ListRow, MoodleArticle, MoodleList, MoodleText, OPEN_ICON, Rows, Title } from './parts';

export function FilesPage({ course }: { course: MoodleCourse }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState('');
  const sections = matching(materialsOf(course, locale), query);
  return (
    <MoodleList className="files-list" title={t('course_detail_files_label')} page={moodlePage(`/course/view.php?id=${course.moodleId}`)} search={{ query, onChange: setQuery }}>
      {sections.length ? null : <NothingFound query={query.trim()} />}
      {sections.map(({ id, name, rows }) => (
        <section key={id} className="files-section">
          {name ? <h2 className="footnote semibold secondary"><Clamped>{name}</Clamped></h2> : null}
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
      <Pressable className="moodle-button moodle-held" aria-label={row.title} aria-description={site} onClick={() => open(row.url)}>
        <ListRow icon={sf('link')} color="var(--ios-teal)" title={row.title} subline={site} trailing={<Icon className="secondary" name={sf('arrow.up.right.square', 'semibold')} size={13} />} />
      </Pressable>
    </ContextMenu>
  );
}

/** A label or a section's summary, which opens its page when two lines cut its text or it holds more than text. */
function TextRow({ row, section }: { row: Extract<Material, { kind: 'text' }>; section: string }) {
  const { t } = useLocale();
  const nav = useNav();
  const [cut, setCut] = useState(false);
  const opens = cut || row.picture !== undefined || /<(a|table)\b/.test(row.html);
  const text = row.text || `[${t('moodle_materials_image_label')}]`;
  const content = (
    <span className="material-text subheadline secondary">
      <Clamped key={String(opens)} onCut={setCut}>{text}</Clamped>
      {opens ? <Disclosure /> : null}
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
      <Title className="title-2 bold">{section}</Title>
      <i className="moodle-line" />
      {row.text ? <MoodleText html={row.html} /> : null}
      {row.picture ? <img className="material-picture" src={bodyUrl(row.picture)} alt={t('moodle_materials_image_label')} draggable={false} /> : null}
    </MoodleArticle>
  );
}
